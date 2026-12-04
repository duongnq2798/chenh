import { json, readBody, route } from '@/lib/api'
import { noteSent } from '@/lib/feed'
import { checkDailyLimit, requireSession } from '@/lib/guards'
import { checkAndCosignPathA } from '@/lib/report'
import { explorerUrl, getSponsor, sendAndConfirm } from '@/lib/solana'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Path A: checks the bytes are ours (HMAC) and the reporter signed them, adds the sponsor signature, sends. */
export const POST = route('post', async (req) => {
  const body = await readBody(req)
  const address = requireSession(body.session)
  const sponsor = await getSponsor()
  const { wire, signature, report } = await checkAndCosignPathA(
    { tx: body.tx, mac: body.mac, sessionAddress: address },
    sponsor,
  )
  await checkDailyLimit(address)
  await sendAndConfirm(wire, signature)
  noteSent(signature, report.r)
  return json({ signature, explorer: explorerUrl(signature) })
})
