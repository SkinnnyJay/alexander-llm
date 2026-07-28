import { describe, it, expect } from "vitest"
import { assertSafeRemoteUrl } from "../src/normalizers/ssrf-guard"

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
    expect(() => assertSafeRemoteUrl("http://metadata.google.internal/")).toThrow("Blocked metadata")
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
