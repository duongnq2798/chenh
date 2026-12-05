import { json, readBody, route } from '@/lib/api'
import { checkDailyLimit, requireSession, sgtFor } from '@/lib/guards'
import { assembleReport, buildPathA, checkInputReport } from '@/lib/report'
import { getSponsor, latestBlockhash } from '@/lib/solana'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
/** A cold chain scan plus a slow mainnet SGT answer can take a while; the host default may be shorter. */
export const maxDuration = 60

/** Path A: builds the unsigned devnet transaction the reporter signs. The server sets r and (if verified) sgt. */
export const POST = route('post', async (req) => {
  const body = await readBody(req)
  const address = requireSession(body.session)
  const base = checkInputReport(body.report)
  // The slow lookups run side by side and finish first; only then is the blockhash fetched, so the transaction's
  // ~60-90 s lifetime starts as late as possible. The person still has to read it and approve it in the wallet.
  const [, sgt, sponsor] = await Promise.all([checkDailyLimit(address), sgtFor(address), getSponsor()])
  const lifetime = await latestBlockhash()
  const report = assembleReport(base, address, sgt.mint)
  const built = buildPathA(report, sponsor.address, lifetime)
  return json({ ...built, seekerCheck: sgt.check })
})
