import { execFileSync } from "node:child_process"
import dns from "node:dns"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import http from "node:http"
import https from "node:https"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { TLSSocket } from "node:tls"
import { gzipSync } from "node:zlib"
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { createPinnedFetch } from "../src/normalizers/pinned-fetch"
import { normalize } from "../src/normalizers/router"
import { safeFetch } from "../src/normalizers/safe-fetch"
import type { ResolvedAddress } from "../src/normalizers/ssrf-guard"
import { stubTransport } from "./fake-transport"

const PUBLIC = "93.184.216.34"
const PRIVATE = "10.0.0.5"
const LOOPBACK = "127.0.0.1"

/** A resolver that answers each lookup with the next address, then repeats the last. */
function rebindingResolver(...answers: string[]) {
  let calls = 0
  return async (): Promise<ResolvedAddress[]> => {
    const address = answers[Math.min(calls++, answers.length - 1)] ?? ""
    return [{ address, family: 4 }]
  }
}

const signal = () => ({ signal: AbortSignal.timeout(5_000) })

describe("DNS rebinding through safeFetch", () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it("connects to the address it checked, not to a second answer", async () => {
    vi.spyOn(dns.promises, "lookup").mockImplementation(rebindingResolver(PUBLIC, PRIVATE) as never)
    const connected: string[] = []
    // How a fetch that resolves the host again on its own would behave.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL) => {
        const [answer] = await dns.promises.lookup(new URL(input).hostname, { all: true })
        connected.push(answer?.address ?? "")
        return new Response("<h1>Internal</h1>")
      }),
    )
    const connections = stubTransport({
      "https://rebind.example/": () => ({ body: "<h1>Public</h1>" }),
    })

    await expect(normalize("https://rebind.example/", { profile: "article" })).resolves.toBe(
      "# Public",
    )
    connected.push(...connections.map((c) => c.address))
    expect(connected).toEqual([PUBLIC])
  })

  it("refuses when the answer at connect time is private", async () => {
    vi.spyOn(dns.promises, "lookup").mockImplementation(rebindingResolver(PRIVATE) as never)
    const connections = stubTransport({})
    await expect(normalize("https://rebind.example/", { profile: "article" })).rejects.toThrow(
      "private address",
    )
    expect(connections).toEqual([])
  })
})

/** Local servers stand in for the remote host; the policy treats only 127.0.0.1 as public. */
const isBlocked = (address: string) => address !== LOOPBACK

function listen(server: http.Server): Promise<number> {
  return new Promise((resolve) => {
    server.listen(0, LOOPBACK, () => resolve((server.address() as AddressInfo).port))
  })
}

const seen: { host?: string | undefined; servername?: string | false | null | undefined }[] = []
const handler: http.RequestListener = (req, res) => {
  seen.push({ host: req.headers.host, servername: (req.socket as TLSSocket).servername })
  res.end("ok")
}

function hasOpenssl(): boolean {
  try {
    execFileSync("openssl", ["version"], { stdio: "ignore" })
    return true
  } catch {
    return false
  }
}

describe("pinned connections to a local server", () => {
  const plain = http.createServer(handler)
  let plainPort = 0

  beforeAll(async () => {
    plainPort = await listen(plain)
  })
  afterAll(() => plain.close())
  afterEach(() => {
    seen.length = 0
  })

  it("sends the hostname in the Host header while connecting to the checked address", async () => {
    const fetchHop = createPinnedFetch({ isBlocked, resolve: rebindingResolver(LOOPBACK) })
    const res = await safeFetch(`http://pinned.test:${plainPort}/x`, signal(), fetchHop)
    expect(await res.text()).toBe("ok")
    expect(seen).toEqual([{ host: `pinned.test:${plainPort}`, servername: undefined }])
  })

  it("never reaches the server when the answer is blocked", async () => {
    const fetchHop = createPinnedFetch({ isBlocked, resolve: rebindingResolver("127.0.0.2") })
    await expect(
      safeFetch(`http://pinned.test:${plainPort}/x`, signal(), fetchHop),
    ).rejects.toThrow("private address")
    expect(seen).toEqual([])
  })

  it("decompresses a gzip response as fetch would", async () => {
    const gzipped = http.createServer((_req, res) => {
      res.writeHead(200, { "content-encoding": "gzip" }).end(gzipSync("<h1>Zipped</h1>"))
    })
    const port = await listen(gzipped)
    try {
      const fetchHop = createPinnedFetch({ isBlocked, resolve: rebindingResolver(LOOPBACK) })
      const res = await safeFetch(`http://pinned.test:${port}/`, signal(), fetchHop)
      expect(res.headers.get("content-encoding")).toBeNull()
      expect(await res.text()).toBe("<h1>Zipped</h1>")
    } finally {
      gzipped.close()
    }
  })

  it("re-checks the host of every redirect hop at connect time", async () => {
    const lookups: string[] = []
    const resolve = async (host: string): Promise<ResolvedAddress[]> => {
      lookups.push(host)
      return [{ address: host === "pinned.test" ? LOOPBACK : PRIVATE, family: 4 }]
    }
    const redirecting = http.createServer((_req, res) => {
      res.writeHead(302, { location: `http://elsewhere.test:${plainPort}/` }).end()
    })
    const port = await listen(redirecting)
    try {
      const fetchHop = createPinnedFetch({ isBlocked, resolve })
      await expect(safeFetch(`http://pinned.test:${port}/`, signal(), fetchHop)).rejects.toThrow(
        "private address",
      )
      expect(lookups).toEqual(["pinned.test", "elsewhere.test"])
      expect(seen).toEqual([])
    } finally {
      redirecting.close()
    }
  })
})

describe("redirects that carry a body", () => {
  it.each([
    ["a completed body", true],
    ["a body left open", false],
  ])("follows a redirect with %s and closes the socket", async (_name, complete) => {
    let closed = 0
    const server = http.createServer((req, res) => {
      if (req.url === "/final") {
        res.writeHead(200).end("final")
        return
      }
      res.writeHead(302, { location: "/final" })
      if (complete) res.end("redirect body ".repeat(1000))
      else res.write("redirect body")
    })
    server.on("connection", (socket) => socket.on("close", () => closed++))
    const port = await listen(server)
    try {
      const fetchHop = createPinnedFetch({ isBlocked, resolve: rebindingResolver(LOOPBACK) })
      const res = await safeFetch(`http://pinned.test:${port}/`, signal(), fetchHop)
      expect(await res.text()).toBe("final")
      await vi.waitFor(() => expect(closed).toBe(2))
    } finally {
      server.close()
    }
  })
})

describe.skipIf(!hasOpenssl())("pinned connections over TLS", () => {
  const dir = mkdtempSync(join(tmpdir(), "pinned-tls-"))
  let cert = ""
  let server: https.Server | undefined
  let port = 0

  beforeAll(async () => {
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "ec",
        "-pkeyopt",
        "ec_paramgen_curve:P-256",
        "-nodes",
        "-keyout",
        join(dir, "key.pem"),
        "-out",
        join(dir, "cert.pem"),
        "-days",
        "1",
        "-subj",
        "/CN=pinned.test",
        "-addext",
        "subjectAltName=DNS:pinned.test",
      ],
      { stdio: "ignore" },
    )
    cert = readFileSync(join(dir, "cert.pem"), "utf8")
    server = https.createServer({ cert, key: readFileSync(join(dir, "key.pem")) }, handler)
    port = await listen(server)
  })
  afterEach(() => {
    seen.length = 0
  })
  afterAll(() => {
    server?.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it("sends SNI and verifies the certificate for the hostname", async () => {
    const fetchHop = createPinnedFetch({
      isBlocked,
      resolve: rebindingResolver(LOOPBACK),
      ca: cert,
    })
    const res = await safeFetch(`https://pinned.test:${port}/`, signal(), fetchHop)
    expect(await res.text()).toBe("ok")
    expect(seen).toEqual([{ host: `pinned.test:${port}`, servername: "pinned.test" }])
  })

  it("rejects a certificate that does not name the requested host", async () => {
    const fetchHop = createPinnedFetch({
      isBlocked,
      resolve: rebindingResolver(LOOPBACK),
      ca: cert,
    })
    await expect(safeFetch(`https://other.test:${port}/`, signal(), fetchHop)).rejects.toThrow(
      /altnames|other\.test/,
    )
    expect(seen).toEqual([])
  })
})
