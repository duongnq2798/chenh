import { ApiError, json, readBody, route } from '@/lib/api'
import { forgetSent } from '@/lib/feed'
import { checkDailyLimit, checkDailyLimitForSubmit, requireSession } from '@/lib/guards'
import { buildPathB, checkPathBReport, verifyPathBSignature } from '@/lib/report'
import { sgtMints } from '@/lib/seeker'
import {
  explorerUrl,
  getSponsor,
  landedNothing,
  latestBlockhash,
  MIN_SEND_BUDGET_MS,
  ROUTE_BUDGET_MS,
  sendAndConfirm,
} from '@/lib/solana'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
/** SGT check on mainnet, chain scan, then a send that waits up to ~30 s for `confirmed`. */
export const maxDuration = 60

/** Path B: verifies the reporter's signature over the canonical report and anchors it in a sponsor memo. */
export const POST = route('post', async (req) => {
  const started = Date.now()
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
  // A refused blockhash read is asked again (within BLOCKHASH_BUDGET_MS), but never into the send's minimum budget
  // (plus ~2 s for building the memo).
  const [sponsor, lifetime] = await Promise.all([
    getSponsor(),
    latestBlockhash({ deadline: started + ROUTE_BUDGET_MS - MIN_SEND_BUDGET_MS - 2_000 }),
  ])
  const { wire, signature } = await buildPathB(report, body.signature as string, sponsor, lifetime)
  // Check again and count this send in one step, so parallel requests cannot all pass the limit. It counts the chain
  // snapshot read just above plus the sends noted since, like the Path A submit: a blockhash retry that outlasts the
  // 30 s scan cache must not start a second, unbounded chain scan this late in the route.
  const reserved = await checkDailyLimitForSubmit(address, signature)
  // The SGT check and a cold chain scan come first, so the send and its poll get what is left of the route budget.
  await sendAndConfirm(wire, signature, undefined, {
    blockhash: lifetime.blockhash,
    deadline: started + ROUTE_BUDGET_MS,
  }).catch((e) => {
    if (reserved && landedNothing(e)) forgetSent(signature)
    throw e
  })
  return json({ signature, explorer: explorerUrl(signature) })
})
