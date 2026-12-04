import { json, readBody, route } from '@/lib/api'
import { checkDailyLimit, requireSession, sgtFor } from '@/lib/guards'
import { assembleReport, buildPathA, checkInputReport } from '@/lib/report'
import { getSponsor, latestBlockhash } from '@/lib/solana'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Path A: builds the unsigned devnet transaction the reporter signs. The server sets r and (if verified) sgt. */
export const POST = route('post', async (req) => {
  const body = await readBody(req)
  const address = requireSession(body.session)
  const base = checkInputReport(body.report)
  await checkDailyLimit(address)
  const [sgt, sponsor, lifetime] = await Promise.all([sgtFor(address), getSponsor(), latestBlockhash()])
  const report = assembleReport(base, address, sgt.mint)
  const built = buildPathA(report, sponsor.address, lifetime)
  return json({ ...built, seekerCheck: sgt.check })
})
