/**
 * Live smoke test against a running server (next start) that uses the TEST sponsor.
 * Sends two devnet reports labelled shop "SMOKE TEST" (prices are test values derived from the live world price,
 * not real board prices). Refuses to run against the production sponsor, whose history is the public feed.
 * Prints signatures and explorer links (public), never secrets.
 * Run: SMOKE_BASE=http://localhost:3399 npx tsx scripts/smoke.ts
 */
import {
  generateKeyPairSigner,
  getBase58Decoder,
  getBase64EncodedWireTransaction,
  getTransactionDecoder,
  partiallySignTransaction,
  signBytes,
} from '@solana/kit'
import { createSignInMessage } from '@solana/wallet-standard-util'
import { canonicalReport, type Report } from '../lib/gold'

const BASE = process.env.SMOKE_BASE ?? 'http://localhost:3399'
const PRODUCTION_SPONSOR = 'LbGwykwhdSxYTdNwx9PUTsS2NntzpLsVCyKWdid4hQy'
const SGT_HOLDER = 'D2ehKLUQApN8ZxcANjwuTJC7bk7BMJn2voofXy17tCrs'
const results: Array<{ route: string; ok: boolean; note: string }> = []
const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64')

async function call(method: 'GET' | 'POST', path: string, body?: unknown) {
  const res = await fetch(BASE + path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = (await res.json().catch(() => null)) as Record<string, any> | null
  return { status: res.status, json, cache: res.headers.get('cache-control') }
}

function record(route: string, ok: boolean, note = '') {
  results.push({ route, ok, note })
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${route}${note ? '  ' + note : ''}`)
}

async function main() {
  // 0. Safety: never write smoke reports through the production sponsor.
  const health = await call('GET', '/api/health')
  const sponsor = health.json?.sponsor
  if (!sponsor || sponsor === PRODUCTION_SPONSOR) {
    console.error(
      'ABORT: server sponsor is missing or is the PRODUCTION sponsor; smoke tests must use the test sponsor',
    )
    process.exit(2)
  }
  record(
    'GET /api/health',
    health.status === 200 && health.json?.ok === true,
    `sponsor ${sponsor}, ${health.json?.sponsorLamports} lamports`,
  )

  const reporter = await generateKeyPairSigner()
  console.log('throwaway reporter', reporter.address)

  // 1. Sign in (SIWS-style: the SIWS text for the issued payload, signed by the reporter key).
  const nonce = await call('POST', '/api/auth/nonce', { address: reporter.address })
  record(
    'POST /api/auth/nonce',
    nonce.status === 200 && !!nonce.json?.token && nonce.json?.payload?.chainId === 'solana:devnet',
  )
  const message = createSignInMessage({ ...nonce.json!.payload, address: reporter.address })
  const siwsSig = await signBytes(reporter.keyPair.privateKey, message)
  const verify = await call('POST', '/api/auth/verify', {
    token: nonce.json!.token,
    address: reporter.address,
    signedMessage: b64(message),
    signature: b64(new Uint8Array(siwsSig)),
  })
  const session = verify.json?.session as string
  record(
    'POST /api/auth/verify',
    verify.status === 200 && !!session,
    `sgt=${JSON.stringify(verify.json?.sgt)} skr=${verify.json?.skr} check=${verify.json?.seekerCheck}`,
  )

  // Test prices (not real): about 15% over the live world value per lượng.
  const ref = await call('GET', '/api/gold/ref')
  record(
    'GET /api/gold/ref',
    ref.status === 200 && ref.json?.vndPerLuong > 0,
    `vndPerLuong=${Math.round(ref.json?.vndPerLuong)} change24hPct=${ref.json?.change24hPct} cache="${ref.cache}"`,
  )
  const world = Math.round(ref.json?.vndPerLuong ?? 118_000_000)
  const s = Math.round((world * 1.15) / 100_000) * 100_000
  const b = s - 3_000_000
  const t = new Date().toISOString().slice(0, 16) + 'Z'

  // 2. Path A: build -> reporter signs -> submit.
  const build = await call('POST', '/api/report/build', {
    session,
    report: { v: 1, t, u: 'luong', rows: [{ k: 'sjc', b, s }], shop: 'SMOKE TEST' },
  })
  record(
    'POST /api/report/build',
    build.status === 200 && build.json?.report?.r === reporter.address,
    build.status !== 200 ? JSON.stringify(build.json) : '',
  )
  const tx = getTransactionDecoder().decode(new Uint8Array(Buffer.from(build.json!.tx, 'base64')))
  const signed = getBase64EncodedWireTransaction(await partiallySignTransaction([reporter.keyPair], tx))

  const tampered = await call('POST', '/api/report/submit', { session, tx: signed, mac: 'A'.repeat(43) })
  record(
    'POST /api/report/submit (bad mac rejected)',
    tampered.status === 400 && tampered.json?.error?.code === 'tampered',
  )

  const submit = await call('POST', '/api/report/submit', { session, tx: signed, mac: build.json!.mac })
  const sigA = submit.json?.signature as string
  record(
    'POST /api/report/submit',
    submit.status === 200 && !!sigA,
    sigA ? submit.json!.explorer : JSON.stringify(submit.json),
  )

  // 3. Path B: sign canonical bytes, anchor.
  const reportB: Report = {
    v: 1,
    t,
    u: 'chi',
    rows: [{ k: 'nhan9999', b: Math.round(b / 10), s: Math.round(s / 10) }],
    shop: 'SMOKE TEST',
    r: reporter.address,
  }
  const sigBytes = await signBytes(reporter.keyPair.privateKey, new TextEncoder().encode(canonicalReport(reportB)))
  const anchor = await call('POST', '/api/report/anchor', {
    session,
    report: reportB,
    signature: getBase58Decoder().decode(sigBytes),
  })
  const sigB = anchor.json?.signature as string
  record(
    'POST /api/report/anchor',
    anchor.status === 200 && !!sigB,
    sigB ? anchor.json!.explorer : JSON.stringify(anchor.json),
  )

  // 4. Feed: both reports appear (feed is cached 30 s, so poll).
  let feedOk = false
  let feed: Awaited<ReturnType<typeof call>> | null = null
  for (let i = 0; i < 16 && !feedOk; i++) {
    feed = await call('GET', '/api/feed?limit=50')
    const sigs = new Set((feed.json?.items ?? []).map((x: { signature: string }) => x.signature))
    feedOk = feed.status === 200 && sigs.has(sigA) && sigs.has(sigB)
    if (!feedOk) await new Promise((r) => setTimeout(r, 5_000))
  }
  const mine = (feed?.json?.items ?? []).filter((x: { report: Report }) => x.report.r === reporter.address)
  record(
    'GET /api/feed',
    feedOk,
    `${feed?.json?.items?.length} items; ours: ${mine.map((x: any) => `${x.path} premiumSellPct=${x.premium?.premiumSellPct?.toFixed(4)}`).join(', ')}; consensus groups ${feed?.json?.consensus?.length}`,
  )

  // 5. Read-only routes.
  const hist = await call('GET', '/api/gold/history?days=30')
  record(
    'GET /api/gold/history',
    hist.status === 200 && hist.json?.points?.length > 100,
    `${hist.json?.points?.length} points`,
  )
  const sol = await call('GET', '/api/gold/solana')
  record(
    'GET /api/gold/solana',
    sol.status === 200 && sol.json?.tokens?.length >= 1,
    (sol.json?.tokens ?? [])
      .map((x: any) => `${x.symbol} ${x.mint} $${x.priceUsd?.toFixed(2)} vsXau=${x.vsXauPct?.toFixed(4)}`)
      .join(' | '),
  )
  const seeker = await call('GET', `/api/seeker/${SGT_HOLDER}`)
  record(
    `GET /api/seeker/${SGT_HOLDER}`,
    seeker.status === 200 && !!seeker.json?.sgt?.mint,
    JSON.stringify(seeker.json),
  )
  const health2 = await call('GET', '/api/health')
  record(
    'GET /api/health (after)',
    health2.status === 200 && health2.json?.ok === true,
    `${health2.json?.sponsorLamports} lamports`,
  )

  console.log('\nPath A signature:', sigA)
  console.log('Path B signature:', sigB)
  const failed = results.filter((r) => !r.ok)
  console.log(`\nSMOKE: ${results.length - failed.length}/${results.length} OK`)
  process.exit(failed.length ? 1 : 0)
}

main().catch((e) => {
  console.error('smoke crashed:', e instanceof Error ? e.message : 'unknown')
  process.exit(1)
})
