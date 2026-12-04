/** Route helpers: one JSON error format, per-IP limits, body parsing. */
import { UpstreamError } from './coingecko'
import { ConfigError } from './env'
import { LIMITS, take, type BucketSpec } from './ratelimit'

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}

export function json(data: unknown, init: { status?: number; cache?: string; headers?: Record<string, string> } = {}) {
  return new Response(JSON.stringify(data), {
    status: init.status ?? 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': init.cache ?? 'no-store',
      ...init.headers,
    },
  })
}

export function errorResponse(status: number, code: string, message: string, headers?: Record<string, string>) {
  return json({ error: { code, message } }, { status, headers })
}

/** Client IP from the platform's forwarding header (Vercel sets x-forwarded-for), else a shared key. */
export function clientIp(req: Request): string {
  const xff = req.headers.get('x-forwarded-for')
  if (xff) return xff.split(',')[0].trim()
  return req.headers.get('x-real-ip')?.trim() || 'local'
}

export async function readBody(req: Request, maxBytes = 8_192): Promise<Record<string, unknown>> {
  // Refuse a declared oversize body before reading it into memory.
  const declared = Number(req.headers.get('content-length') ?? '0')
  if (declared > maxBytes) throw new ApiError(413, 'too-large', 'Request body is too large')
  const text = await req.text()
  if (Buffer.byteLength(text, 'utf8') > maxBytes) throw new ApiError(413, 'too-large', 'Request body is too large')
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    throw new ApiError(400, 'bad-json', 'Body must be JSON')
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body))
    throw new ApiError(400, 'bad-json', 'Body must be a JSON object')
  return body as Record<string, unknown>
}

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>

/** Wraps a route: rate limit first (cheap), then the handler, mapping errors to the contract's format. */
export function route(limit: keyof typeof LIMITS | BucketSpec, handler: Handler): Handler {
  const spec = typeof limit === 'string' ? LIMITS[limit] : limit
  const name = typeof limit === 'string' ? limit : 'custom'
  return async (req, ctx) => {
    const wait = take(`${name}:${clientIp(req)}`, spec)
    if (wait > 0)
      return errorResponse(429, 'rate-limited', 'Too many requests, slow down', { 'retry-after': String(wait) })
    try {
      return await handler(req, ctx)
    } catch (e) {
      if (e instanceof ApiError) return errorResponse(e.status, e.code, e.message)
      if (e instanceof ConfigError) {
        console.error('config error:', e.message)
        return errorResponse(500, 'server-config', 'Server is not configured')
      }
      if (e instanceof UpstreamError) {
        console.error('upstream:', e.message)
        return errorResponse(502, 'upstream', 'CoinGecko did not answer, try again shortly')
      }
      console.error('unhandled:', e instanceof Error ? e.message : 'unknown')
      return errorResponse(500, 'internal', 'Something went wrong')
    }
  }
}
