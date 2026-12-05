import { json, readBody, route } from '@/lib/api'
import { forgetSent } from '@/lib/feed'
import { checkDailyLimitForSubmit, requireSession } from '@/lib/guards'
import { checkAndCosignPathA } from '@/lib/report'
import { explorerUrl, getSponsor, landedNothing, ROUTE_BUDGET_MS, sendAndConfirm } from '@/lib/solana'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
/** The send waits up to ~30 s for `confirmed`; leave room for the RPC round trips around it. */
export const maxDuration = 60

/** Path A: checks the bytes are ours (HMAC) and the reporter signed them, adds the sponsor signature, sends. */
export const POST = route('post', async (req) => {
  const started = Date.now()
  const body = await readBody(req)
  const address = requireSession(body.session)
  const sponsor = await getSponsor()
  const { wire, signature, report, blockhash } = await checkAndCosignPathA(
    { tx: body.tx, mac: body.mac, sessionAddress: address },
    sponsor,
  )
  // Usually no chain scan here: the instance that built this message read the chain moments ago.
  const reserved = await checkDailyLimitForSubmit(report.r, signature)
  await sendAndConfirm(wire, signature, undefined, { blockhash, deadline: started + ROUTE_BUDGET_MS }).catch((e) => {
    // Only this request's own reservation: a resubmitted copy must not erase the one for a send that landed.
    if (reserved && landedNothing(e)) forgetSent(signature)
    throw e
  })
  return json({ signature, explorer: explorerUrl(signature) })
})
