import http from "node:http"
import type { AddressInfo } from "node:net"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { clientAddressHeader, installClientAddressStamp } from "../lib/server/client-address"

describe("installClientAddressStamp", () => {
  let server: http.Server
  let port = 0

  beforeAll(async () => {
    installClientAddressStamp()
    server = http.createServer((req, res) => {
      const name = clientAddressHeader() ?? ""
      res.end(String(req.headers[name] ?? ""))
    })
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    port = (server.address() as AddressInfo).port
  })

  afterAll(() => {
    server.close()
  })

  it("stamps the socket address and overwrites a client-sent header", async () => {
    const name = clientAddressHeader()
    expect(name).toMatch(/^x-comp-addr-[0-9a-f]{16}$/)
    const res = await fetch(`http://127.0.0.1:${port}/`, {
      headers: { [name ?? ""]: "6.6.6.6" },
    })
    expect(await res.text()).toMatch(/127\.0\.0\.1$/)
  })
})
