import { describe, expect, it, vi } from 'vitest'
import { ApiError, type ReportBuild, type ReportDraft } from '@/lib/api'
import { canonicalReport, type Report } from '@/shared/gold'
import { fromBase58, toBase64 } from '@/features/wallet/bytes'
import { confirmSignature, readStatus } from './confirm'
import { runSignFlow, SEND_TIMEOUT_MS, type SignFlowDeps, type SignFlowWallet } from './sign-flow'
import { initialSignState, signReducer, type SignEvent } from './sign-machine'
import { withShop } from './shop'
import { addReceipt, parseReceipts } from './sealed-store'

// Test fixtures only (never shown in the app): a structurally valid report and fake bytes.
const ADDR = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'
const SGT = '5mXbkqKz883aufhAsx3p5Z1NcvD2ppZbdTTznM6oUKLj'
const SIG = '5'.repeat(88)
const draft: ReportDraft = {
  v: 1,
  t: '2026-12-04T09:41Z',
  u: 'luong',
  rows: [{ k: 'sjc', b: 100_000_000, s: 110_000_000 }],
}
const report: Report = { ...draft, r: ADDR, sgt: SGT }
const txBytes = Uint8Array.from({ length: 300 }, (_, i) => i % 251)
const built: ReportBuild = { tx: toBase64(txBytes), mac: 'mac', report }
const session = { session: 'session-token', address: ADDR }

function setup(
  over: {
    wallet?: Partial<SignFlowWallet>
    api?: Partial<SignFlowDeps['api']>
    confirm?: SignFlowDeps['confirm']
  } = {},
) {
  const events: SignEvent[] = []
  const signedTx = new Uint8Array([...txBytes, 1])
  const api = {
    reportBuild: vi.fn(async () => built),
    reportSubmit: vi.fn(async () => ({
      signature: SIG,
      explorer: `https://explorer.solana.com/tx/${SIG}?cluster=devnet`,
    })),
    reportAnchor: vi.fn(async () => ({
      signature: SIG,
      explorer: `https://explorer.solana.com/tx/${SIG}?cluster=devnet`,
    })),
    ...over.api,
  }
  const wallet = {
    account: { address: ADDR },
    capabilities: { features: ['solana:signTransactions'], supportedTransactionVersions: ['legacy', 0] },
    connect: vi.fn(async () => ({ address: ADDR })),
    signTransactions: vi.fn(async () => [signedTx]),
    signMessages: vi.fn(async () => [new Uint8Array(64).fill(3)]),
    ...over.wallet,
  }
  const deps: SignFlowDeps = {
    api,
    wallet,
    confirm: over.confirm ?? vi.fn(async () => 'confirmed' as const),
    dispatch: (e) => events.push(e),
    now: () => 1234,
  }
  return { api, wallet, deps, events, signedTx }
}

/** Replays the events through the reducer, as the hook does after its own `start`. */
function finalState(events: SignEvent[]) {
  return [{ type: 'start' } as SignEvent, ...events].reduce(signReducer, initialSignState)
}

describe('runSignFlow, Path A', () => {
  it('build -> signTransactions (reporter slot) -> submit -> confirm -> sealed', async () => {
    const { api, wallet, deps, events, signedTx } = setup()
    const out = await runSignFlow(draft, session, deps)

    expect(api.reportBuild).toHaveBeenCalledWith('session-token', draft)
    expect(wallet.signTransactions).toHaveBeenCalledOnce()
    expect(Array.from(vi.mocked(wallet.signTransactions).mock.calls[0][0][0])).toEqual(Array.from(txBytes))
    expect(api.reportSubmit).toHaveBeenCalledWith(
      { session: 'session-token', tx: Buffer.from(signedTx).toString('base64'), mac: 'mac' },
      { timeoutMs: SEND_TIMEOUT_MS },
    )
    expect(api.reportAnchor).not.toHaveBeenCalled()
    expect(deps.confirm).toHaveBeenCalledWith(SIG)
    expect(out).toEqual({
      type: 'sealed',
      result: { signature: SIG, explorer: expect.stringContaining(SIG), path: 'A', report, confirmedAt: 1234 },
    })
    expect(events.map((e) => e.type)).toEqual(['wallet', 'sending', 'confirming', 'sealed'])
    expect(finalState(events).phase).toBe('sealed')
  })

  it('falls back to Path B when the wallet cannot sign transactions', async () => {
    const { api, wallet, deps, events } = setup({
      wallet: {
        signTransactions: vi.fn(async () => {
          throw Object.assign(new Error('signTransactions not supported'), { code: 'wallet-error' })
        }),
      },
    })
    const out = await runSignFlow(draft, session, deps)
    expect(out.type).toBe('sealed')
    expect(out.type === 'sealed' && out.result.path).toBe('B')
    expect(wallet.signMessages).toHaveBeenCalledOnce()
    expect(api.reportSubmit).not.toHaveBeenCalled()
    expect(events.filter((e) => e.type === 'wallet')).toEqual([
      { type: 'wallet', path: 'A' },
      { type: 'wallet', path: 'B' },
    ])
  })

  it('a decline in the wallet records nothing', async () => {
    const { api, deps, events } = setup({
      wallet: {
        signTransactions: vi.fn(async () => {
          throw Object.assign(new Error('User declined'), { code: 'request-declined' })
        }),
      },
    })
    const out = await runSignFlow(draft, session, deps)
    expect(out).toEqual({
      type: 'declined',
      error: { kind: 'declined', key: 'sign.declined', code: 'request-declined' },
    })
    expect(api.reportSubmit).not.toHaveBeenCalled()
    expect(api.reportAnchor).not.toHaveBeenCalled()
    expect(finalState(events).phase).toBe('declined')
  })

  it('a timeout after sending is "may still be recorded", not a plain failure', async () => {
    const { deps } = setup({
      api: {
        reportSubmit: vi.fn(async () => {
          throw new ApiError(
            'not-confirmed',
            `Sent as ${SIG}, but not confirmed within 30 s; check the explorer later`,
            504,
          )
        }),
      },
    })
    const out = await runSignFlow(draft, session, deps)
    expect(out).toEqual({
      type: 'failed',
      error: {
        kind: 'pending',
        key: 'sign.pending',
        code: 'not-confirmed',
        signature: SIG,
        explorer: `https://explorer.solana.com/tx/${SIG}?cluster=devnet`,
      },
    })
    const { deps: d2 } = setup({
      api: { reportSubmit: vi.fn(async () => Promise.reject(new ApiError('timeout', 't'))) },
    })
    expect((await runSignFlow(draft, session, d2)).type === 'failed').toBe(true)
  })

  it('a transaction that failed onchain is not sealed', async () => {
    const { deps, events } = setup({ confirm: vi.fn(async () => 'failed' as const) })
    const out = await runSignFlow(draft, session, deps)
    expect(out).toMatchObject({ type: 'failed', error: { kind: 'failed', code: 'tx-failed', signature: SIG } })
    expect(finalState(events).phase).toBe('failed')
  })

  it('build errors fail before the wallet opens', async () => {
    const { wallet, deps, events } = setup({
      api: { reportBuild: vi.fn(async () => Promise.reject(new ApiError('daily-limit', 'limit', 429))) },
    })
    const out = await runSignFlow(draft, session, deps)
    expect(out).toEqual({ type: 'failed', error: { kind: 'failed', key: 'error.dailyLimit', code: 'daily-limit' } })
    expect(wallet.signTransactions).not.toHaveBeenCalled()
    expect(events.map((e) => e.type)).toEqual(['failed'])
  })

  it('an expired session maps to "sign in again"', async () => {
    const { deps } = setup({
      api: { reportBuild: vi.fn(async () => Promise.reject(new ApiError('session-expired', 'Sign in again', 401))) },
    })
    expect(await runSignFlow(draft, session, deps)).toMatchObject({
      type: 'failed',
      error: { key: 'error.sessionExpired', code: 'session-expired' },
    })
  })

  it('refuses a built report for another reporter, and a bad tx encoding', async () => {
    const { deps } = setup({ api: { reportBuild: vi.fn(async () => ({ ...built, report: { ...report, r: SGT } })) } })
    expect(await runSignFlow(draft, session, deps)).toMatchObject({
      type: 'failed',
      error: { code: 'not-your-report' },
    })
    const { deps: d2 } = setup({ api: { reportBuild: vi.fn(async () => ({ ...built, tx: '***' })) } })
    expect(await runSignFlow(draft, session, d2)).toMatchObject({ type: 'failed' })
  })

  it('connects first when the wallet lost its authorization, and refuses another address', async () => {
    const ok = setup({ wallet: { account: undefined } })
    expect((await runSignFlow(draft, session, ok.deps)).type).toBe('sealed')
    expect(ok.wallet.connect).toHaveBeenCalledOnce()
    const other = setup({ wallet: { account: undefined, connect: vi.fn(async () => ({ address: SGT })) } })
    expect(await runSignFlow(draft, session, other.deps)).toMatchObject({
      type: 'failed',
      error: { code: 'wallet-mismatch' },
    })
  })
})

describe('runSignFlow, Path B', () => {
  it('signs utf8(canonicalReport(report)) and anchors it with a base58 signature', async () => {
    const sig = Uint8Array.from({ length: 64 }, (_, i) => i + 1)
    const { api, wallet, deps } = setup({
      wallet: {
        capabilities: { features: ['solana:signInWithSolana'], supportedTransactionVersions: [] },
        signMessages: vi.fn(async (payloads: Uint8Array[]) => [new Uint8Array([...payloads[0], ...sig])]),
      },
    })
    const out = await runSignFlow(draft, session, deps)
    expect(wallet.signTransactions).not.toHaveBeenCalled()
    const [[payloads, address]] = vi.mocked(wallet.signMessages).mock.calls
    expect(new TextDecoder().decode(payloads[0])).toBe(canonicalReport(report))
    expect(address).toBe(ADDR)
    const anchored = vi.mocked(api.reportAnchor).mock.calls[0][0]
    expect(anchored.report).toEqual(report)
    expect(Array.from(fromBase58(anchored.signature))).toEqual(Array.from(sig))
    expect(out.type === 'sealed' && out.result.path).toBe('B')
  })
})

describe('confirm', () => {
  it('reads getSignatureStatuses answers', () => {
    expect(readStatus({ result: { value: [{ err: null, confirmationStatus: 'confirmed' }] } })).toBe('confirmed')
    expect(readStatus({ result: { value: [{ err: null, confirmationStatus: 'finalized' }] } })).toBe('confirmed')
    expect(readStatus({ result: { value: [{ err: null, confirmationStatus: 'processed' }] } })).toBe('unknown')
    expect(readStatus({ result: { value: [{ err: { InstructionError: [0, 'x'] } }] } })).toBe('failed')
    expect(readStatus({ result: { value: [null] } })).toBe('unknown')
    expect(readStatus(null)).toBe('unknown')
  })

  it('polls until confirmed, and gives up as unknown within its budget', async () => {
    let t = 0
    const answers = [{ value: [null] }, { value: [{ err: null, confirmationStatus: 'confirmed' }] }]
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ result: answers.shift() })))
    const sleep = vi.fn(async (ms: number) => {
      t += ms
    })
    expect(await confirmSignature(SIG, { fetchImpl: fetchImpl as never, sleep, now: () => t })).toBe('confirmed')
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(JSON.parse((fetchImpl.mock.calls[0] as unknown as [string, RequestInit])[1].body as string)).toMatchObject({
      method: 'getSignatureStatuses',
      params: [[SIG], { searchTransactionHistory: true }],
    })

    t = 0
    const down = vi.fn(async () => Promise.reject(new Error('offline')))
    expect(await confirmSignature(SIG, { fetchImpl: down as never, sleep, now: () => t, budgetMs: 3000 })).toBe(
      'unknown',
    )
    expect(down.mock.calls.length).toBeLessThanOrEqual(4)
  })
})

describe('shop name and receipts', () => {
  it('trims, NFC-normalises and caps the shop name; blank drops it', () => {
    expect(withShop(draft, '  Tiệm A  ').shop).toBe('Tiệm A')
    expect(withShop(draft, 'Tiệm').shop).toBe('Tiệm')
    expect([...(withShop(draft, 'x'.repeat(60)).shop ?? '')].length).toBe(40)
    expect('shop' in withShop({ ...draft, shop: 'old' }, '   ')).toBe(false)
  })

  it('keeps receipts newest first, one per signature, and drops malformed ones', () => {
    const r1 = { signature: 'a', explorer: 'e', path: 'A' as const, report, confirmedAt: 1 }
    const r2 = { ...r1, signature: 'b', confirmedAt: 2 }
    const list = addReceipt(addReceipt(addReceipt([], r1), r2), { ...r1, confirmedAt: 3 })
    expect(list.map((r) => r.signature)).toEqual(['a', 'b'])
    expect(parseReceipts(JSON.stringify([r1, { ...r2, report: { v: 2 } }, 'x']))).toEqual([r1])
    expect(parseReceipts('{')).toEqual([])
  })
})
