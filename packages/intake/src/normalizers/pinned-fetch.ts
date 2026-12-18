import type { LookupAddress, LookupOptions } from "node:dns"
import http from "node:http"
import https from "node:https"
import type { LookupFunction } from "node:net"
import { type Readable, Transform, type TransformCallback } from "node:stream"
import zlib from "node:zlib"
import { BYTES_PER_MIB } from "../constants"
import {
  type AddressPolicy,
  assertSafeRemoteUrl,
  blockedError,
  resolvePublicAddresses,
  stripBrackets,
} from "./ssrf-guard"

/** Fetches one URL without following redirects. */
export type FetchHop = (uri: string, init: { signal: AbortSignal }) => Promise<Response>

/** Policy plus TLS trust; `ca` lets tests trust a self-signed certificate. */
export interface PinnedFetchOptions extends AddressPolicy {
  ca?: string
}

const HTTPS_PROTOCOL = "https:"
const HEADER_PAIR = 2
const NO_CONTENT = 204
const RESET_CONTENT = 205
const NOT_MODIFIED = 304
const NULL_BODY_STATUSES = new Set([NO_CONTENT, RESET_CONTENT, NOT_MODIFIED])
const REQUEST_HEADERS = {
  accept: "*/*",
  "accept-encoding": "gzip, deflate, br",
  "user-agent": "alexander-llm",
}
const CONTENT_ENCODING = "content-encoding"
const IDENTITY = "identity"
/** Most content codings a response may stack (`gzip, gzip`); more is refused. */
const MAX_ENCODING_LAYERS = 2
const MAX_DECODED_MIB = 64
/** Decompressed bodies stop here, so a small compressed reply cannot expand without bound. */
export const MAX_DECODED_BYTES = MAX_DECODED_MIB * BYTES_PER_MIB
/** Decoders for the encodings asked for above, as `fetch` would apply them. */
const DECODERS: Record<string, () => Transform> = {
  gzip: () => zlib.createGunzip(),
  "x-gzip": () => zlib.createGunzip(),
  deflate: () => zlib.createInflate(),
  br: () => zlib.createBrotliDecompress(),
}

type LookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: string | LookupAddress[],
  family?: number,
) => void

/**
 * The socket's own DNS lookup: it resolves once, rejects private answers, and hands the
 * connection exactly the addresses it checked. The URL keeps the hostname, so the Host
 * header, TLS SNI and certificate verification still use the name, not the address.
 */
function validatingLookup(uri: string, policy: AddressPolicy): LookupFunction {
  return (hostname: string, options: LookupOptions, callback: LookupCallback) => {
    resolvePublicAddresses(hostname, uri, policy).then(
      (resolved) => {
        const wanted = options.family
        const usable = wanted ? resolved.filter((entry) => entry.family === wanted) : resolved
        const [first] = usable
        if (options.all) callback(null, usable)
        else if (first) callback(null, first.address, first.family)
        else
          callback(
            Object.assign(new Error(`No address for ${hostname}`), { code: "ENOTFOUND" }),
            "",
          )
      },
      (error: NodeJS.ErrnoException) => callback(error, ""),
    )
  }
}

/** Fails the stream once more than `limit` bytes have passed through. */
function byteLimit(limit: number): Transform {
  let total = 0
  return new Transform({
    transform(chunk: Buffer, _encoding, callback: TransformCallback) {
      total += chunk.length
      if (total > limit) callback(new Error(`Decoded body exceeds ${limit} bytes`))
      else callback(null, chunk)
    },
  })
}

/** Decoders for the listed codings, outermost (last applied) first; throws if unsupported. */
function decodersFor(header: string): Transform[] {
  const codings = header
    .split(",")
    .map((coding) => coding.trim().toLowerCase())
    .filter((coding) => coding && coding !== IDENTITY)
  if (codings.length > MAX_ENCODING_LAYERS) {
    throw blockedError(`Too many content encodings: ${header}`)
  }
  return codings.reverse().map((coding) => {
    const decoder = DECODERS[coding]
    if (!decoder) throw blockedError(`Unsupported content encoding: ${coding}`)
    return decoder()
  })
}

/** The body as a web stream, size-capped and decompressed when the server encoded it. */
function decodedBody(res: http.IncomingMessage, headers: Headers): ReadableStream<Uint8Array> {
  const decoders = decodersFor(headers.get(CONTENT_ENCODING) ?? "")
  if (decoders.length > 0) {
    headers.delete(CONTENT_ENCODING)
    headers.delete("content-length")
  }
  const stages = [...decoders, byteLimit(MAX_DECODED_BYTES)]
  let tail: Readable = res
  for (const stage of stages) {
    tail.on("error", (error) => stage.destroy(error))
    tail = tail.pipe(stage)
  }
  return toWebStream(res, tail)
}

/**
 * A web stream over `tail`. `Readable.toWeb` throws an uncaught error when the stream is
 * cancelled while data is still flowing, so this pulls instead and, on cancel, destroys the
 * response so the socket closes.
 */
function toWebStream(res: http.IncomingMessage, tail: Readable): ReadableStream<Uint8Array> {
  const chunks = tail[Symbol.asyncIterator]()
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const next = await chunks.next()
        if (next.done) controller.close()
        else controller.enqueue(new Uint8Array(next.value as Buffer))
      } catch (error) {
        controller.error(error)
      }
    },
    cancel() {
      res.destroy()
      tail.destroy()
    },
  })
}

function toResponse(res: http.IncomingMessage): Response {
  const headers = new Headers()
  for (let i = 0; i + 1 < res.rawHeaders.length; i += HEADER_PAIR) {
    headers.append(res.rawHeaders[i] ?? "", res.rawHeaders[i + 1] ?? "")
  }
  const status = res.statusCode ?? 0
  const hasBody = !NULL_BODY_STATUSES.has(status)
  if (!hasBody) res.resume()
  const body = hasBody ? decodedBody(res, headers) : null
  return new Response(body, { status, statusText: res.statusMessage ?? "", headers })
}

/**
 * Settles once: a reply `Response` cannot represent (bad status or reason phrase, unknown
 * encoding) rejects instead of throwing inside the socket callback, and a request that
 * closes without a usable reply (an Upgrade, an abort) rejects instead of hanging.
 */
function settleRequest(
  req: http.ClientRequest,
  uri: string,
  resolve: (res: Response) => void,
  reject: (error: unknown) => void,
): void {
  let settled = false
  const fail = (error: unknown) => {
    if (settled) return
    settled = true
    reject(error)
  }
  req.on("response", (res: http.IncomingMessage) => {
    try {
      const response = toResponse(res)
      settled = true
      resolve(response)
    } catch (error) {
      res.destroy()
      fail(error)
    }
  })
  req.on("upgrade", (_res: http.IncomingMessage, socket: NodeJS.Socket & { destroy(): void }) => {
    socket.destroy()
    fail(blockedError(`Protocol upgrade refused: ${uri}`))
  })
  req.on("error", fail)
  req.on("close", () => fail(blockedError(`Connection closed without a response: ${uri}`)))
}

/** A `FetchHop` that connects only to addresses that passed the SSRF check. */
export function createPinnedFetch(options: PinnedFetchOptions = {}): FetchHop {
  const { ca, ...policy } = options
  return (uri, init) => {
    assertSafeRemoteUrl(uri)
    const url = new URL(uri)
    const transport = url.protocol === HTTPS_PROTOCOL ? https : http
    return new Promise<Response>((resolve, reject) => {
      const req = transport.request({
        protocol: url.protocol,
        hostname: stripBrackets(url.hostname),
        port: url.port,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers: REQUEST_HEADERS,
        // No shared pool: every socket comes from this request's checked lookup.
        agent: false,
        lookup: validatingLookup(uri, policy),
        signal: init.signal,
        ...(ca ? { ca } : {}),
      })
      settleRequest(req, uri, resolve, reject)
      req.end()
    })
  }
}

/** The default transport for untrusted URLs. */
export const pinnedFetch: FetchHop = createPinnedFetch()
