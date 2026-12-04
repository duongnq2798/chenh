import { ApiError, json, readBody, route } from '@/lib/api'
import { issueNonce } from '@/lib/auth'
import { BASE58_ADDRESS } from '@/lib/seeker'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Issues a SIWS payload (domain = this host) and an HMAC token binding it for 5 minutes. */
export const POST = route('post', async (req) => {
  const body = await readBody(req).catch(() => ({}) as Record<string, unknown>)
  const addr = body.address
  if (addr !== undefined && (typeof addr !== 'string' || !BASE58_ADDRESS.test(addr)))
    throw new ApiError(400, 'bad-address', 'address must be base58')
  const host = (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '').split(',')[0].trim()
  if (!host || host.length > 255) throw new ApiError(400, 'bad-host', 'Missing host')
  const proto =
    req.headers.get('x-forwarded-proto')?.split(',')[0].trim() ??
    (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? 'http' : 'https')
  return json(issueNonce({ host, proto, address: addr as string | undefined }))
})
