import { ApiError, json, readBody, route } from '@/lib/api'
import { verifyAuth } from '@/lib/auth'
import { sgtFor } from '@/lib/guards'
import { skrNameOrNull } from '@/lib/seeker'
import { issueSession } from '@/lib/tokens'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
/** The SGT and .skr lookups on mainnet are time-limited (lib/solana.ts), but a lookup can take a few round trips. */
export const maxDuration = 60

/**
 * Verifies a SIWS sign-in (or a plain signMessages over the issued statement), then checks SGT and .skr
 * on mainnet and returns a 24 h session. `seekerCheck: 'unavailable'` means mainnet did not answer.
 */
export const POST = route('post', async (req) => {
  const body = await readBody(req)
  const v = verifyAuth(body)
  if (!v.ok) throw new ApiError(401, v.code, v.message)
  const [sgt, skr] = await Promise.all([sgtFor(v.address), skrNameOrNull(v.address)])
  return json({
    session: issueSession(v.address),
    address: v.address,
    sgt: sgt.mint ? { mint: sgt.mint } : null,
    skr,
    seekerCheck: sgt.check,
    method: v.method,
  })
})
