import { ApiError, json, readBody, route } from '@/lib/api'
import { noteSent } from '@/lib/feed'
import { checkDailyLimit, requireSession } from '@/lib/guards'
import { buildPathB, checkPathBReport, verifyPathBSignature } from '@/lib/report'
import { sgtMints } from '@/lib/seeker'
import { explorerUrl, getSponsor, latestBlockhash, sendAndConfirm } from '@/lib/solana'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Path B: verifies the reporter's signature over the canonical report and anchors it in a sponsor memo. */
export const POST = route('post', async (req) => {
  const body = await readBody(req)
  const address = requireSession(body.session)
  const report = checkPathBReport(body.report, address)
  if (!verifyPathBSignature(report, body.signature))
    throw new ApiError(400, 'bad-signature', 'signature is not a valid ed25519 signature of the canonical report by r')
  if (report.sgt) {
    let mints: string[]
    try {
      mints = await sgtMints(address)
    } catch {
      throw new ApiError(
        503,
        'seeker-check-unavailable',
        'Could not check the Seeker Genesis Token on mainnet; try again',
      )
    }
    if (!mints.includes(report.sgt))
      throw new ApiError(403, 'sgt-not-held', 'This address does not hold that Seeker Genesis Token')
  }
  await checkDailyLimit(address)
  const [sponsor, lifetime] = await Promise.all([getSponsor(), latestBlockhash()])
  const { wire, signature } = await buildPathB(report, body.signature as string, sponsor, lifetime)
  await sendAndConfirm(wire, signature)
  noteSent(signature, report.r)
  return json({ signature, explorer: explorerUrl(signature) })
})
