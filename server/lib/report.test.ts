/**
 * Path A round trip in-process: build -> reporter signs its slot -> submit route checks and co-signs.
 * The Solana send, the sponsor and the chain scan are stubbed; no network.
 * Report values below are TEST FIXTURES, not real board prices.
 */
import {
  generateKeyPairSigner,
  getBase58Decoder,
  getBase64EncodedWireTransaction,
  getTransactionDecoder,
  getTransactionEncoder,
  partiallySignTransaction,
  signBytes,
  type Blockhash,
  type KeyPairSigner,
} from '@solana/kit'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { canonicalReport, memoForPathA, type Report } from './gold'
import { assembleReport, buildPathA, checkAndCosignPathA, checkInputReport, verifyPathBSignature } from './report'
import { issueSession } from './tokens'

const SECRET = 'report-test-secret'.padEnd(64, 'k')
process.env.HMAC_SECRET = SECRET

const mocks = vi.hoisted(() => ({ sponsor: null as unknown, sent: [] as string[] }))

vi.mock('./solana', async (orig) => ({
  ...(await orig<typeof import('./solana')>()),
  getSponsor: async () => mocks.sponsor,
  latestBlockhash: async () => LIFETIME,
  sendAndConfirm: async (_wire: string, sig: string) => void mocks.sent.push(sig),
}))
vi.mock('./guards', async (orig) => ({
  ...(await orig<typeof import('./guards')>()),
  checkDailyLimit: async () => undefined,
  sgtFor: async () => ({ check: 'ok' }),
}))

const LIFETIME = { blockhash: 'EETubP5AKHgjPAhzPAFcb8BAY1hMH639CWCFTqi3hq1k' as Blockhash, lastValidBlockHeight: 100n }

// Fixture report (made-up numbers, inside the valid range).
const fixture = () => ({
  v: 1 as const,
  t: new Date(Date.now() - 60_000).toISOString().slice(0, 16) + 'Z',
  u: 'luong' as const,
  rows: [{ k: 'sjc' as const, b: 130_000_000, s: 135_000_000 }],
  shop: 'TEST FIXTURE',
})

let sponsor: KeyPairSigner
let reporter: KeyPairSigner

beforeAll(async () => {
  sponsor = await generateKeyPairSigner()
  reporter = await generateKeyPairSigner()
  mocks.sponsor = sponsor
})
beforeEach(() => {
  mocks.sent.length = 0
})

async function reporterSigns(txB64: string, who: KeyPairSigner = reporter) {
  const tx = getTransactionDecoder().decode(new Uint8Array(Buffer.from(txB64, 'base64')))
  const signed = await partiallySignTransaction([who.keyPair], tx)
  return getBase64EncodedWireTransaction(signed) as string
}

const post = (body: unknown) =>
  new Request('http://localhost/api', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'x-forwarded-for': `t${Math.random()}` },
  })
const ctx = { params: Promise.resolve({}) }

describe('Path A', () => {
  it('builds an unsigned v0 tx with the sponsor as fee payer and [reporter, sponsor] as memo signers', () => {
    const report = assembleReport(checkInputReport(fixture()), reporter.address)
    const built = buildPathA(report, sponsor.address, LIFETIME, SECRET)
    const tx = getTransactionDecoder().decode(new Uint8Array(Buffer.from(built.tx, 'base64')))
    expect(Object.keys(tx.signatures)).toEqual([sponsor.address, reporter.address])
    expect(Object.values(tx.signatures).every((s) => s === null || s.every((b) => b === 0))).toBe(true)
    expect(Buffer.from(tx.messageBytes).includes(Buffer.from(memoForPathA(report)))).toBe(true)
  })

  it('round trip: build route -> reporter signs -> submit route co-signs and sends', async () => {
    const { POST: build } = await import('../app/api/report/build/route')
    const { POST: submit } = await import('../app/api/report/submit/route')
    const session = issueSession(reporter.address)
    const b = await build(post({ session, report: fixture() }), ctx)
    expect(b.status).toBe(200)
    const built = await b.json()
    expect(built.report.r).toBe(reporter.address)
    expect(built.report.sgt).toBeUndefined()

    const signedTx = await reporterSigns(built.tx)
    const s = await submit(post({ session, tx: signedTx, mac: built.mac }), ctx)
    const out = await s.json()
    expect(s.status).toBe(200)
    expect(out.explorer).toBe(`https://explorer.solana.com/tx/${out.signature}?cluster=devnet`)
    expect(mocks.sent).toEqual([out.signature])
  })

  it('co-signs: both signatures present and the fee payer signature is the tx id', async () => {
    const report = assembleReport(checkInputReport(fixture()), reporter.address)
    const built = buildPathA(report, sponsor.address, LIFETIME, SECRET)
    const res = await checkAndCosignPathA(
      { tx: await reporterSigns(built.tx), mac: built.mac, sessionAddress: reporter.address },
      sponsor,
      SECRET,
    )
    const tx = getTransactionDecoder().decode(new Uint8Array(Buffer.from(res.wire, 'base64')))
    expect(Object.values(tx.signatures).every((s) => s && s.length === 64)).toBe(true)
    expect(res.signature).toBe(getBase58Decoder().decode(tx.signatures[sponsor.address]!))
  })

  it('rejects a tampered message even when the reporter re-signs it', async () => {
    const report = assembleReport(checkInputReport(fixture()), reporter.address)
    const built = buildPathA(report, sponsor.address, LIFETIME, SECRET)
    const tx = getTransactionDecoder().decode(new Uint8Array(Buffer.from(built.tx, 'base64')))
    const bytes = new Uint8Array(tx.messageBytes)
    const at = Buffer.from(bytes).indexOf(Buffer.from('135000000'))
    bytes[at] = '9'.charCodeAt(0) // 135M -> 935M
    const forged = getTransactionDecoder().decode(
      getTransactionEncoder().encode({ messageBytes: bytes as never, signatures: tx.signatures }),
    )
    const resigned = getBase64EncodedWireTransaction(await partiallySignTransaction([reporter.keyPair], forged))
    await expect(
      checkAndCosignPathA({ tx: resigned, mac: built.mac, sessionAddress: reporter.address }, sponsor, SECRET),
    ).rejects.toMatchObject({ code: 'tampered' })
  })

  it('rejects a tx the reporter did not sign, or signed by someone else', async () => {
    const report = assembleReport(checkInputReport(fixture()), reporter.address)
    const built = buildPathA(report, sponsor.address, LIFETIME, SECRET)
    await expect(
      checkAndCosignPathA({ tx: built.tx, mac: built.mac, sessionAddress: reporter.address }, sponsor, SECRET),
    ).rejects.toMatchObject({ code: 'unsigned' })
    const other = await generateKeyPairSigner()
    const tx = getTransactionDecoder().decode(new Uint8Array(Buffer.from(built.tx, 'base64')))
    const fake = {
      ...tx,
      signatures: {
        ...tx.signatures,
        [reporter.address]: new Uint8Array(await signBytes(other.keyPair.privateKey, tx.messageBytes)),
      },
    }
    await expect(
      checkAndCosignPathA(
        { tx: getBase64EncodedWireTransaction(fake as never), mac: built.mac, sessionAddress: reporter.address },
        sponsor,
        SECRET,
      ),
    ).rejects.toMatchObject({ code: 'bad-signature' })
  })

  it('rejects a submit from another session', async () => {
    const report = assembleReport(checkInputReport(fixture()), reporter.address)
    const built = buildPathA(report, sponsor.address, LIFETIME, SECRET)
    const other = await generateKeyPairSigner()
    await expect(
      checkAndCosignPathA(
        { tx: await reporterSigns(built.tx), mac: built.mac, sessionAddress: other.address },
        sponsor,
        SECRET,
      ),
    ).rejects.toMatchObject({ code: 'not-your-report' })
  })

  it('refuses input reports that carry r or sgt, and out-of-range values', () => {
    expect(() => checkInputReport({ ...fixture(), r: reporter.address })).toThrow(/must not contain r or sgt/)
    expect(() => checkInputReport({ ...fixture(), rows: [{ k: 'sjc', s: 13_500_000 }] })).toThrow(/rows.0.s/)
  })

  it('build route requires a session', async () => {
    const { POST: build } = await import('../app/api/report/build/route')
    const res = await build(post({ session: 'bogus', report: fixture() }), ctx)
    expect(res.status).toBe(401)
    expect((await res.json()).error.code).toBe('session-malformed')
  })
})

describe('Path B', () => {
  it('verifies the base58 signature of the canonical bytes by r', async () => {
    const report: Report = { ...fixture(), r: reporter.address }
    const sig = await signBytes(reporter.keyPair.privateKey, new TextEncoder().encode(canonicalReport(report)))
    const b58 = getBase58Decoder().decode(sig)
    expect(verifyPathBSignature(report, b58)).toBe(true)
    expect(verifyPathBSignature({ ...report, rows: [{ k: 'sjc', b: 130_000_000, s: 136_000_000 }] }, b58)).toBe(false)
    const other = await generateKeyPairSigner()
    expect(verifyPathBSignature({ ...report, r: other.address }, b58)).toBe(false)
    expect(verifyPathBSignature(report, 'not-base58!')).toBe(false)
  })

  it('anchor route sends a sponsor memo for a valid signature and rejects a bad one', async () => {
    const { POST: anchor } = await import('../app/api/report/anchor/route')
    const session = issueSession(reporter.address)
    const report: Report = assembleReport(checkInputReport(fixture()), reporter.address)
    const sig = getBase58Decoder().decode(
      await signBytes(reporter.keyPair.privateKey, new TextEncoder().encode(canonicalReport(report))),
    )
    const ok = await anchor(post({ session, report, signature: sig }), ctx)
    expect(ok.status).toBe(200)
    expect(mocks.sent).toHaveLength(1)
    const bad = await anchor(post({ session, report: { ...report, shop: 'Other' }, signature: sig }), ctx)
    expect(bad.status).toBe(400)
    expect((await bad.json()).error.code).toBe('bad-signature')
  })
})
