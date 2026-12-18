import http from "node:http"
import net, { type AddressInfo } from "node:net"
import { gzipSync } from "node:zlib"
import { afterEach, describe, expect, it } from "vitest"
import { createPinnedFetch, MAX_DECODED_BYTES } from "../src/normalizers/pinned-fetch"
import type { ResolvedAddress } from "../src/normalizers/ssrf-guard"

const LOOPBACK = "127.0.0.1"
const fetchHop = createPinnedFetch({
  isBlocked: (address) => address !== LOOPBACK,
  resolve: async (): Promise<ResolvedAddress[]> => [{ address: LOOPBACK, family: 4 }],
})
const servers: net.Server[] = []

afterEach(() => {
  for (const server of servers.splice(0)) server.close()
})

function listen(server: net.Server): Promise<string> {
  servers.push(server)
  return new Promise((resolve) => {
    server.listen(0, LOOPBACK, () => {
      resolve(`http://reply.test:${(server.address() as AddressInfo).port}/`)
    })
  })
}

/** A server that answers every request with exactly these bytes. */
function raw(reply: string): Promise<string> {
  return listen(
    net.createServer((socket) => {
      socket.once("data", () => socket.end(reply))
      socket.on("error", () => {})
    }),
  )
}

function encoded(encoding: string, body: Buffer): Promise<string> {
  return listen(
    http.createServer((_req, res) =>
      res.writeHead(200, { "content-encoding": encoding }).end(body),
    ),
  )
}

const SLOW_TEST_TIMEOUT_MS = 30_000
const init = () => ({ signal: AbortSignal.timeout(SLOW_TEST_TIMEOUT_MS) })

describe("replies a Response cannot represent", () => {
  it("rejects a status outside 200-599 instead of throwing in the socket callback", async () => {
    const url = await raw("HTTP/1.1 999 Odd\r\nContent-Length: 0\r\n\r\n")
    await expect(fetchHop(url, init())).rejects.toThrow(RangeError)
  })

  it("rejects a control byte in the reason phrase", async () => {
    const url = await raw("HTTP/1.1 200 O\u0001K\r\nContent-Length: 0\r\n\r\n")
    await expect(fetchHop(url, init())).rejects.toThrow("Invalid statusText")
  })

  it("rejects a 101 Upgrade instead of hanging", async () => {
    const url = await raw(
      "HTTP/1.1 101 Switching Protocols\r\nUpgrade: x\r\nConnection: Upgrade\r\n\r\n",
    )
    await expect(fetchHop(url, init())).rejects.toThrow("Protocol upgrade refused")
  })

  it("rejects when the server closes without replying", async () => {
    const url = await listen(net.createServer((socket) => socket.destroy()))
    await expect(fetchHop(url, init())).rejects.toThrow(/ECONNRESET|socket hang up|closed/)
  })
})

describe("content encodings", () => {
  it("decodes stacked encodings", async () => {
    const url = await encoded("gzip, gzip", gzipSync(gzipSync("<h1>Twice</h1>")))
    const res = await fetchHop(url, init())
    expect(await res.text()).toBe("<h1>Twice</h1>")
  })

  it("refuses more layers than allowed, and unknown codings", async () => {
    const thrice = gzipSync(gzipSync(gzipSync("x")))
    await expect(fetchHop(await encoded("gzip, gzip, gzip", thrice), init())).rejects.toThrow(
      "Too many content encodings",
    )
    await expect(fetchHop(await encoded("zstd", Buffer.from("x")), init())).rejects.toThrow(
      "Unsupported content encoding",
    )
  })

  it(
    "stops an unencoded body at the size cap",
    async () => {
      const url = await listen(
        http.createServer((_req, res) =>
          res.writeHead(200).end(Buffer.alloc(MAX_DECODED_BYTES + 1)),
        ),
      )
      const res = await fetchHop(url, init())
      await expect(res.arrayBuffer()).rejects.toThrow("Decoded body exceeds")
    },
    SLOW_TEST_TIMEOUT_MS,
  )

  it(
    "stops a decompressed body at the size cap",
    async () => {
      const bomb = gzipSync(Buffer.alloc(MAX_DECODED_BYTES + 1))
      const res = await fetchHop(await encoded("gzip", bomb), init())
      await expect(res.arrayBuffer()).rejects.toThrow("Decoded body exceeds")
    },
    SLOW_TEST_TIMEOUT_MS,
  )
})
