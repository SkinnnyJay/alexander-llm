import dns from "node:dns"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { normalize } from "../src/normalizers/router"
import {
  assertSafeRemoteUrl,
  assertSafeRemoteUrlAsync,
  isPrivateIp,
} from "../src/normalizers/ssrf-guard"

describe("isPrivateIp: other private and reserved forms", () => {
  it.each([
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:a9fe:a9fe",
    "0:0:0:0:0:ffff:10.0.0.1",
    "::127.0.0.1",
    "0:0:0:0:0:0:0:1",
    "64:ff9b::7f00:1",
    "2002:7f00:1::",
    "2001:0:4136:e378::1",
    "fe90::1",
    "febf::1",
    "fec0::1",
    "ff02::1",
    "fe80::1%en0",
    "0.1.2.3",
    "100.64.0.1",
    "192.0.0.1",
    "198.18.0.1",
    "224.0.0.1",
    "255.255.255.255",
  ])("blocks %s", (ip) => {
    expect(isPrivateIp(ip)).toBe(true)
  })

  it.each(["2606:4700:4700::1111", "64:ff9b::808:808", "100.128.0.1"])("allows %s", (ip) => {
    expect(isPrivateIp(ip)).toBe(false)
  })

  it("does not treat hostnames as addresses", () => {
    expect(isPrivateIp("fdic.gov")).toBe(false)
    expect(isPrivateIp("10.example.com")).toBe(false)
  })

  it("blocks a mapped loopback URL and localhost with a trailing dot", () => {
    expect(() => assertSafeRemoteUrl("http://[::ffff:127.0.0.1]/")).toThrow("Blocked private")
    expect(() => assertSafeRemoteUrl("http://localhost./")).toThrow("Blocked localhost")
  })
})

describe("remote fetches", () => {
  beforeEach(() => {
    vi.spyOn(dns.promises, "lookup").mockImplementation((async (host: string) => {
      if (host === "nowhere.example") throw new Error("ENOTFOUND")
      if (host === "empty.example") return []
      return [{ address: host === "internal.example" ? "10.0.0.5" : "93.184.216.34", family: 4 }]
    }) as never)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  const redirect = (location: string) => new Response(null, { status: 302, headers: { location } })

  /** Follows redirects the way fetch does unless the caller asks for manual handling. */
  function stubFetch(routes: Record<string, () => Response>) {
    const requested: string[] = []
    const impl = async (input: string | URL, init?: RequestInit): Promise<Response> => {
      const url = String(input)
      requested.push(url)
      const res = (routes[url] ?? (() => new Response("<p>secret</p>")))()
      const location = res.headers.get("location")
      if (location && init?.redirect !== "manual") return impl(new URL(location, url), init)
      return res
    }
    vi.stubGlobal("fetch", vi.fn(impl))
    return requested
  }

  it("blocks when the DNS lookup fails or returns nothing", async () => {
    await expect(assertSafeRemoteUrlAsync("https://nowhere.example/")).rejects.toThrow(
      "DNS lookup failed",
    )
    await expect(assertSafeRemoteUrlAsync("https://empty.example/")).rejects.toThrow(
      "DNS lookup failed",
    )
  })

  it.each(["article", "pdf"] as const)(
    "re-checks a redirect to a private address (%s)",
    async (profile) => {
      const requested = stubFetch({
        "https://public.example/a": () => redirect("http://127.0.0.1/admin"),
      })
      await expect(normalize("https://public.example/a", { profile })).rejects.toThrow(
        "Blocked private",
      )
      expect(requested).toEqual(["https://public.example/a"])
    },
  )

  it("re-checks every hop, including DNS", async () => {
    const requested = stubFetch({
      "https://public.example/a": () => redirect("/b"),
      "https://public.example/b": () => redirect("https://internal.example/c"),
    })
    await expect(normalize("https://public.example/a", { profile: "article" })).rejects.toThrow(
      "private address",
    )
    expect(requested).toEqual(["https://public.example/a", "https://public.example/b"])
  })

  it("follows a redirect between public URLs", async () => {
    stubFetch({
      "https://public.example/a": () => redirect("https://other.example/b"),
      "https://other.example/b": () => new Response("<h1>Hello</h1>"),
    })
    await expect(normalize("https://public.example/a", { profile: "article" })).resolves.toBe(
      "# Hello",
    )
  })

  it("stops a redirect loop", async () => {
    stubFetch({ "https://public.example/a": () => redirect("/a") })
    await expect(normalize("https://public.example/a", { profile: "article" })).rejects.toThrow(
      "Too many redirects",
    )
  })
})
