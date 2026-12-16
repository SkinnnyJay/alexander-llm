import { describe, expect, it, vi } from "vitest"
import {
  assertSafeRemoteUrl,
  assertSafeRemoteUrlAsync,
  isPrivateIp,
} from "../src/normalizers/ssrf-guard"

describe("isPrivateIp", () => {
  it("detects loopback", () => {
    expect(isPrivateIp("127.0.0.1")).toBe(true)
    expect(isPrivateIp("127.0.0.2")).toBe(true)
    expect(isPrivateIp("::1")).toBe(true)
  })

  it("detects RFC-1918 ranges", () => {
    expect(isPrivateIp("10.0.0.1")).toBe(true)
    expect(isPrivateIp("172.16.0.1")).toBe(true)
    expect(isPrivateIp("172.31.255.255")).toBe(true)
    expect(isPrivateIp("192.168.1.1")).toBe(true)
  })

  it("detects link-local", () => {
    expect(isPrivateIp("169.254.169.254")).toBe(true)
  })

  it("allows public IPs", () => {
    expect(isPrivateIp("8.8.8.8")).toBe(false)
    expect(isPrivateIp("172.32.0.1")).toBe(false)
    expect(isPrivateIp("93.184.216.34")).toBe(false)
  })
})

describe("assertSafeRemoteUrl", () => {
  it("allows normal https URLs", () => {
    expect(() => assertSafeRemoteUrl("https://example.com/page")).not.toThrow()
    expect(() => assertSafeRemoteUrl("http://example.com/page")).not.toThrow()
    expect(() => assertSafeRemoteUrl("https://github.com/user/repo")).not.toThrow()
  })

  it("blocks file: scheme", () => {
    expect(() => assertSafeRemoteUrl("file:///etc/passwd")).toThrow("Blocked scheme")
  })

  it("blocks data: scheme", () => {
    expect(() => assertSafeRemoteUrl("data:text/html,<h1>hi</h1>")).toThrow("Blocked scheme")
  })

  it("blocks ftp: scheme", () => {
    expect(() => assertSafeRemoteUrl("ftp://evil.com/file")).toThrow("Blocked scheme")
  })

  it("blocks localhost", () => {
    expect(() => assertSafeRemoteUrl("http://localhost/admin")).toThrow("Blocked localhost")
    expect(() => assertSafeRemoteUrl("http://localhost:3000/admin")).toThrow("Blocked localhost")
    expect(() => assertSafeRemoteUrl("http://sub.localhost/x")).toThrow("Blocked localhost")
  })

  it("blocks loopback IPs", () => {
    expect(() => assertSafeRemoteUrl("http://127.0.0.1/admin")).toThrow("Blocked private")
    expect(() => assertSafeRemoteUrl("http://127.0.0.2:8080/")).toThrow("Blocked private")
  })

  it("blocks 10.x private range", () => {
    expect(() => assertSafeRemoteUrl("http://10.0.0.1/secret")).toThrow("Blocked private")
  })

  it("blocks 172.16-31 private range", () => {
    expect(() => assertSafeRemoteUrl("http://172.16.0.1/")).toThrow("Blocked private")
    expect(() => assertSafeRemoteUrl("http://172.31.255.255/")).toThrow("Blocked private")
  })

  it("allows 172.32.x (not private)", () => {
    expect(() => assertSafeRemoteUrl("http://172.32.0.1/")).not.toThrow()
  })

  it("blocks 192.168.x", () => {
    expect(() => assertSafeRemoteUrl("http://192.168.1.1/")).toThrow("Blocked private")
  })

  it("blocks AWS metadata endpoint 169.254.169.254", () => {
    expect(() => assertSafeRemoteUrl("http://169.254.169.254/latest/meta-data/")).toThrow(
      "Blocked private",
    )
  })

  it("blocks link-local range", () => {
    expect(() => assertSafeRemoteUrl("http://169.254.0.1/")).toThrow("Blocked private")
  })

  it("blocks GCP metadata host", () => {
    expect(() => assertSafeRemoteUrl("http://metadata.google.internal/")).toThrow(
      "Blocked metadata",
    )
  })

  it("blocks 0.0.0.0", () => {
    expect(() => assertSafeRemoteUrl("http://0.0.0.0/")).toThrow("Blocked private")
  })

  it("blocks IPv6 loopback", () => {
    expect(() => assertSafeRemoteUrl("http://[::1]/")).toThrow("Blocked private")
  })

  it("blocks credentials in URL", () => {
    expect(() => assertSafeRemoteUrl("http://user:pass@example.com/")).toThrow("Credentials")
  })

  it("rejects malformed URLs", () => {
    expect(() => assertSafeRemoteUrl("not-a-url")).toThrow("Invalid URL")
  })
})

describe("assertSafeRemoteUrlAsync", () => {
  it("passes for safe public URLs", async () => {
    await expect(assertSafeRemoteUrlAsync("https://example.com")).resolves.toBeUndefined()
  })

  it("rejects sync checks (scheme/host) before DNS", async () => {
    await expect(assertSafeRemoteUrlAsync("ftp://evil.com")).rejects.toThrow("Blocked scheme")
    await expect(assertSafeRemoteUrlAsync("http://localhost/x")).rejects.toThrow(
      "Blocked localhost",
    )
  })

  it("rejects when DNS resolves to private IP", async () => {
    const dns = await import("node:dns")
    const lookupSpy = vi.spyOn(dns.promises, "lookup")
    lookupSpy.mockResolvedValueOnce([{ address: "127.0.0.1", family: 4 }] as never)

    await expect(
      assertSafeRemoteUrlAsync("https://evil-redirect.example.com/payload"),
    ).rejects.toThrow("private address")

    lookupSpy.mockRestore()
  })

  it("rejects when any resolved address is private", async () => {
    const dns = await import("node:dns")
    const lookupSpy = vi.spyOn(dns.promises, "lookup")
    lookupSpy.mockResolvedValueOnce([
      { address: "93.184.216.34", family: 4 },
      { address: "10.0.0.1", family: 4 },
    ] as never)

    await expect(assertSafeRemoteUrlAsync("https://dual-homed.example.com")).rejects.toThrow(
      "private address",
    )

    lookupSpy.mockRestore()
  })

  it("passes when DNS resolves to public IPs only", async () => {
    const dns = await import("node:dns")
    const lookupSpy = vi.spyOn(dns.promises, "lookup")
    lookupSpy.mockResolvedValueOnce([{ address: "93.184.216.34", family: 4 }] as never)

    await expect(assertSafeRemoteUrlAsync("https://safe.example.com")).resolves.toBeUndefined()

    lookupSpy.mockRestore()
  })
})
