/** Feed parsing of real built transactions (Path A and B), consensus and the daily count. Values are TEST FIXTURES. */
import {
  generateKeyPairSigner,
  getBase58Decoder,
  getBase64EncodedWireTransaction,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  signBytes,
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
  SolanaError,
  type Blockhash,
  type KeyPairSigner,
} from '@solana/kit'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import {
  consensus,
  countToday,
  isTestReport,
  noteSent,
  parseFeedTx,
  premiumsFor,
  visibleItems,
  withRetry,
  type ChainItem,
  type TxJson,
} from './feed'
import { canonicalReport, type Report } from './gold'
import { buildPathA, buildPathB } from './report'
import { MEMO_PROGRAM, vnDay } from './solana'

const SECRET = 'feed-test-secret'.padEnd(64, 'f')
const LIFETIME = { blockhash: 'EETubP5AKHgjPAhzPAFcb8BAY1hMH639CWCFTqi3hq1k' as Blockhash, lastValidBlockHeight: 1n }
const b58 = getBase58Decoder()

let sponsor: KeyPairSigner
let reporter: KeyPairSigner
const fixture = (r: string, extra: Partial<Report> = {}): Report => ({
  v: 1,
  t: '2026-12-07T02:41Z',
  u: 'luong',
  rows: [{ k: 'sjc', b: 130_000_000, s: 135_000_000 }],
  shop: 'TEST FIXTURE',
  area: 'w3gv2',
  r,
  ...extra,
})

/** Turns wire bytes into the getTransaction(encoding json) shape. */
function asJson(wireB64: string, blockTime = 1796611260): TxJson {
  const tx = getTransactionDecoder().decode(new Uint8Array(Buffer.from(wireB64, 'base64')))
  const m = getCompiledTransactionMessageDecoder().decode(tx.messageBytes)
  if (m.version !== 0) throw new Error('v0 expected')
  return {
    blockTime,
    meta: { err: null },
    transaction: {
      message: {
        accountKeys: m.staticAccounts as string[],
        header: { numRequiredSignatures: m.header.numSignerAccounts },
        instructions: m.instructions.map((ix) => ({
          programIdIndex: ix.programAddressIndex,
          accounts: [...(ix.accountIndices ?? [])],
          data: b58.decode(ix.data ?? new Uint8Array()),
        })),
      },
    },
  }
}

beforeAll(async () => {
  sponsor = await generateKeyPairSigner()
  reporter = await generateKeyPairSigner()
})

describe('parseFeedTx', () => {
  it('reads a Path A memo from the SPL Memo v2 instruction data and checks the reporter signed', () => {
    const report = fixture(reporter.address)
    const built = buildPathA(report, sponsor.address, LIFETIME, SECRET)
    const json = asJson(built.tx)
    expect(json.transaction.message.accountKeys).toContain(MEMO_PROGRAM)
    const item = parseFeedTx(json, 'sigA', sponsor.address)
    expect(item).toMatchObject({ signature: 'sigA', path: 'A', report, at: new Date(1796611260 * 1000).toISOString() })
  })

  it('drops a Path A memo whose reporter is not a signer, a failed tx, and a tx not paid by the sponsor', () => {
    const report = fixture(reporter.address)
    const json = asJson(buildPathA(report, sponsor.address, LIFETIME, SECRET).tx)
    const notSigner = structuredClone(json)
    notSigner.transaction.message.header.numRequiredSignatures = 1
    expect(parseFeedTx(notSigner, 's', sponsor.address)).toBeNull()
    expect(parseFeedTx({ ...json, meta: { err: { InstructionError: [0, 'x'] } } }, 's', sponsor.address)).toBeNull()
    expect(parseFeedTx(json, 's', reporter.address)).toBeNull()
  })

  it('reads a Path B memo and verifies the embedded signature', async () => {
    const report = fixture(reporter.address)
    const sig = b58.decode(
      await signBytes(reporter.keyPair.privateKey, new TextEncoder().encode(canonicalReport(report))),
    )
    const { wire } = await buildPathB(report, sig, sponsor, LIFETIME)
    expect(parseFeedTx(asJson(wire), 'sigB', sponsor.address)).toMatchObject({ path: 'B', report })

    const forged = await buildPathB({ ...report, shop: 'Other' }, sig, sponsor, LIFETIME)
    expect(parseFeedTx(asJson(forged.wire), 'sigB2', sponsor.address)).toBeNull()
  })

  it('drops a sponsor memo whose shop name hides a bidi override, even with a valid reporter signature', async () => {
    const report = fixture(reporter.address, { shop: 'PNJ' + String.fromCodePoint(0x202e) + 'Q3' })
    const sig = b58.decode(
      await signBytes(reporter.keyPair.privateKey, new TextEncoder().encode(canonicalReport(report))),
    )
    const { wire } = await buildPathB(report, sig, sponsor, LIFETIME)
    expect(parseFeedTx(asJson(wire), 'sigBidi', sponsor.address)).toBeNull()
  })

  it('ignores memos without the chenh:v1 prefix', async () => {
    const report = fixture(reporter.address)
    const json = asJson(buildPathA(report, sponsor.address, LIFETIME, SECRET).tx)
    json.transaction.message.instructions[0].data = b58.decode(new TextEncoder().encode('hello'))
    expect(parseFeedTx(json, 's', sponsor.address)).toBeNull()
    expect(getBase64EncodedWireTransaction).toBeTypeOf('function')
  })
})

describe('premiumsFor', () => {
  it('recomputes from the nearest CoinGecko point at or before the observed time', () => {
    const t = Date.parse('2026-12-07T02:41Z')
    const series = [
      { t: t - 3_600_000, vndPerOz: 98_000_000 },
      { t: t + 60_000, vndPerOz: 99_000_000 },
    ]
    const [g] = premiumsFor(fixture(reporter.address), series)!
    expect(g.worldValue).toBeCloseTo(98_000_000 * (37.5 / 31.1034768) * 0.9999, 0)
    expect(premiumsFor(fixture(reporter.address), [{ t: t + 1, vndPerOz: 1 }])).toBeNull()
    expect(premiumsFor(fixture(reporter.address), null)).toBeNull()
  })
})

describe('consensus and daily count', () => {
  const now = Date.parse('2026-12-07T05:00:00Z') // 12:00 in Vietnam
  // Consensus skips shops named TEST, so these fixtures use a neutral (still made-up) shop name.
  const item = (sig: string, r: string, s: number, extra: Partial<Report> = {}, atMs = now - 60_000): ChainItem => ({
    signature: sig,
    at: new Date(atMs).toISOString(),
    atMs,
    path: 'A',
    report: fixture(r, { rows: [{ k: 'sjc', s }], t: '2026-12-07T04:00Z', shop: 'Fixture shop', ...extra }),
  })

  it('counts each SGT mint once, reporters without SGT once each, and takes the median', () => {
    const mint = 'D2ehKLUQApN8ZxcANjwuTJC7bk7BMJn2voofXy17tCrs'
    const items = [
      item('1', 'Rep1111111111111111111111111111111111111111', 135_000_000, { sgt: mint }),
      item('2', 'Rep2222222222222222222222222222222222222222', 136_000_000, { sgt: mint }, now - 30_000), // same device, later
      item('3', 'Rep3333333333333333333333333333333333333333', 134_000_000),
      item('4', 'Rep3333333333333333333333333333333333333333', 133_000_000, {}, now - 90_000), // older, same reporter
      item('5', 'Rep4444444444444444444444444444444444444444', 140_000_000, { t: '2026-12-06T10:00Z' }), // yesterday in VN
    ]
    expect(consensus(items, now)).toEqual([
      {
        kind: 'sjc',
        area: 'w3gv2',
        unit: 'luong',
        s: 136_000_000, // only the verified device's latest vote; the unverified 134M does not move it
        basis: 'verified',
        devices: 1,
        verifiedDevices: 1,
        unverifiedReporters: 1,
      },
    ])
  })

  it('fresh keypairs without an SGT cannot move a verified consensus (Sybil)', () => {
    const mint = 'D2ehKLUQApN8ZxcANjwuTJC7bk7BMJn2voofXy17tCrs'
    const honest = item('h', 'Rep1111111111111111111111111111111111111111', 135_000_000, { sgt: mint })
    const sybils = Array.from({ length: 30 }, (_, i) =>
      item(`s${i}`, `Syb${String(i).padStart(2, '0')}`.padEnd(43, '1'), 300_000_000),
    )
    const [c] = consensus([honest, ...sybils], now)
    expect(c).toMatchObject({ s: 135_000_000, basis: 'verified', devices: 1, unverifiedReporters: 30 })
    const [u] = consensus(sybils, now)
    expect(u).toMatchObject({ s: 300_000_000, basis: 'unverified', devices: 30, verifiedDevices: 0 })
  })

  it('leaves reports from shops named TEST (smoke tests, fixtures) out of the consensus', () => {
    const honest = item('h', 'Rep1111111111111111111111111111111111111111', 135_000_000)
    const tests = [
      item('t1', 'Rep2222222222222222222222222222222222222222', 300_000_000, { shop: 'SMOKE TEST' }),
      item('t2', 'Rep3333333333333333333333333333333333333333', 300_000_000, { shop: 'test' }),
      item('t3', 'Rep4444444444444444444444444444444444444444', 300_000_000, { shop: 'Tiệm Test Q3' }),
    ]
    expect(consensus([honest, ...tests], now)).toEqual([
      expect.objectContaining({ s: 135_000_000, devices: 1, unverifiedReporters: 1 }), // the honest one only
    ])
    expect(consensus(tests, now)).toEqual([])
  })

  it('TEST is a whole word: Testing, Contest and Latest shops are not test reports', () => {
    expect(isTestReport(fixture('r', { shop: 'SMOKE TEST' }))).toBe(true)
    expect(isTestReport(fixture('r', { shop: 'TEST FIXTURE' }))).toBe(true)
    expect(isTestReport(fixture('r', { shop: 'Test' }))).toBe(true)
    for (const shop of ['Testing Gold', 'Contest', 'Latest', 'PNJ Q3'])
      expect(isTestReport(fixture('r', { shop }))).toBe(false)
    const { shop: _drop, ...noShop } = fixture('r')
    expect(isTestReport(noShop)).toBe(false)
  })

  it('counts today per reporter by UTC+7 day, including sends not yet scanned', () => {
    const r = 'Rep1111111111111111111111111111111111111111'
    const yesterdayVN = Date.parse('2026-12-06T16:30:00Z') // 23:30 on 6 Dec in Vietnam
    const items = [item('a', r, 1), item('b', r, 1, {}, yesterdayVN)]
    expect(vnDay(now)).toBe('2026-12-07')
    expect(countToday(items, r, now)).toBe(1)
    noteSent('c', r, now)
    noteSent('a', r, now) // already on chain, not double counted
    expect(countToday(items, r, now)).toBe(2)
  })
})

describe('feed denylist (FEED_DENYLIST)', () => {
  const now = Date.parse('2026-12-07T05:00:00Z')
  const R1 = 'Rep1111111111111111111111111111111111111111'
  const R2 = 'Rep2222222222222222222222222222222222222222'
  const item = (sig: string, r: string): ChainItem => ({
    signature: sig,
    at: new Date(now).toISOString(),
    atMs: now,
    path: 'A',
    report: fixture(r, { shop: 'Fixture shop' }),
  })

  it('hides items by reporter address or by transaction signature', () => {
    const items = [item('sigA', R1), item('sigB', R2), item('sigC', R2)]
    expect(visibleItems(items, `${R1}, sigC`).map((i) => i.signature)).toEqual(['sigB'])
  })

  it('an unset, blank or comma-only list hides nothing', () => {
    const items = [item('sigA', R1), item('sigB', R2)]
    for (const raw of [undefined, '', '  ', ', ,'])
      expect(visibleItems(items, raw).map((i) => i.signature)).toEqual(['sigA', 'sigB'])
  })

  it('matches whole entries only, never a prefix', () => {
    expect(visibleItems([item('sigAB', R1)], 'sigA,Rep1')).toHaveLength(1)
  })
})

describe('chain scan reads that fail', () => {
  it('are logged with their HTTP status (never the RPC URL) and asked again', async () => {
    const logs = vi.spyOn(console, 'error').mockImplementation(() => {})
    let calls = 0
    const value = await withRetry(async () => {
      if (calls++ === 0)
        throw new SolanaError(SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR, {
          headers: new Headers(),
          message: '',
          statusCode: 429,
        })
      return 7
    }, 'getTransaction')
    expect(value).toBe(7)
    const logged = logs.mock.calls.flat().join(' ')
    expect(logged).toContain('getTransaction failed (attempt 1 of 3')
    expect(logged).toContain('HTTP 429')
    expect(logged).not.toMatch(/https?:\/\/|api-key/i)
    logs.mockRestore()
  })
})
