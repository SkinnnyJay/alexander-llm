import { describe, expect, it } from "vitest"
import { redisConnection } from "../src/queues"

describe("redisConnection", () => {
  it("defaults the port", () => {
    expect(redisConnection("redis://localhost")).toEqual({ host: "localhost", port: 6379 })
  })

  it("decodes credentials", () => {
    expect(redisConnection("redis://app:p%40ss@cache.test:6380")).toEqual({
      host: "cache.test",
      port: 6380,
      username: "app",
      password: "p@ss",
    })
  })

  it("enables TLS for rediss", () => {
    expect(redisConnection("rediss://:pw@cache.test")).toMatchObject({ tls: {} })
  })
})
