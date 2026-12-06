/**
 * RPC time limits (PLAN-TOP1 M1): a slow Solana RPC must end as the existing "unavailable" outcomes, not hang a
 * route until the host kills it. No network: global fetch is stubbed and never reaches an RPC.
 */
import {
  createDefaultRpcTransport,
  createSolanaRpcFromTransport,
  SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR,
  SolanaError,
  type RpcTransport,
} from '@solana/kit'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './api'
import { clearCache } from './cache'
import { sgtFor } from './guards'
import { skrNameOrNull } from './seeker'
import {
  BLOCKHASH_BUDGET_MS,
  DEVNET_TIMEOUT_MS,
  landedNothing,
  latestBlockhash,
  MAINNET_TIMEOUT_MS,
  MAX_RETRY_AFTER_MS,
  READ_RETRY_DELAYS_MS,
  retryAfterMs,
  ROUTE_BUDGET_MS,
  sendAndConfirm,
  withTimeout,
} from './solana'

// A documented SGT holder address from the Solana Mobile docs, used only as a well-formed input here.
const OWNER = 'D2ehKLUQApN8ZxcANjwuTJC7bk7BMJn2voofXy17tCrs'
const BLOCKHASH = 'EETubP5AKHgjPAhzPAFcb8BAY1hMH639CWCFTqi3hq1k'
const realTimeout = AbortSignal.timeout.bind(AbortSignal)

/** Records the time limit each RPC request asked for; `shortenTo` makes the test wait that long instead. */
function spyTimeouts(shortenTo?: number) {
  const seen: number[] = []
  vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms: number) => {
    seen.push(ms)
    return realTimeout(shortenTo ?? ms)
  })
  return seen
}

/** fetch that never answers until its signal aborts, like an RPC that stopped responding. */
function stubHangingFetch() {
  const calls: Array<AbortSignal | undefined> = []
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (_url: string, init: RequestInit) =>
        new Promise((_, reject) => {
          calls.push(init.signal ?? undefined)
          init.signal?.addEventListener('abort', () => reject(init.signal?.reason))
        }),
    ),
  )
  return calls
}

beforeEach(() => {
  clearCache()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('withTimeout', () => {
  const hang = (({ signal }: { payload: unknown; signal?: AbortSignal }) =>
    new Promise<never>((_, reject) => signal?.addEventListener('abort', () => reject(signal.reason)))) as RpcTransport

  it('aborts a request that takes longer than the limit with a TimeoutError', async () => {
    await expect(withTimeout(hang, 20)({ payload: {} })).rejects.toMatchObject({ name: 'TimeoutError' })
  })

  it("keeps the caller's own abort signal working", async () => {
    const ac = new AbortController()
    const p = withTimeout(hang, 10_000)({ payload: {}, signal: ac.signal })
    ac.abort(new Error('caller gave up'))
    await expect(p).rejects.toThrow('caller gave up')
  })
})

describe('RPC time limits', () => {
  it('limits each devnet request to DEVNET_TIMEOUT_MS (about 8 s)', async () => {
    const seen = spyTimeouts()
    const signals: Array<AbortSignal | null | undefined> = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        signals.push(init.signal)
        const { id } = JSON.parse(String(init.body))
        return Response.json({
          jsonrpc: '2.0',
          id,
          result: { context: { slot: 1 }, value: { blockhash: BLOCKHASH, lastValidBlockHeight: 100 } },
        })
      }),
    )
    const lifetime = await latestBlockhash()
    expect(lifetime.blockhash).toBe(BLOCKHASH)
    expect(DEVNET_TIMEOUT_MS).toBe(8_000)
    expect(seen).toEqual([DEVNET_TIMEOUT_MS])
    expect(signals[0]).toBeInstanceOf(AbortSignal)
  })

  it('a mainnet SGT lookup that does not answer within MAINNET_TIMEOUT_MS (about 6 s) reads as unavailable', async () => {
    const seen = spyTimeouts(15)
    const calls = stubHangingFetch()
    expect(await sgtFor(OWNER)).toEqual({ check: 'unavailable' })
    expect(MAINNET_TIMEOUT_MS).toBe(6_000)
    expect(seen[0]).toBe(MAINNET_TIMEOUT_MS)
    expect(calls.length).toBeGreaterThan(0)
  })

  it('a .skr lookup that times out reads as no name', async () => {
    spyTimeouts(15)
    stubHangingFetch()
    expect(await skrNameOrNull(OWNER)).toBeNull()
  })

  it('a devnet blockhash request that times out is a 503 devnet-unavailable, not a 500', async () => {
    spyTimeouts(15)
    const calls = stubHangingFetch()
    await expect(latestBlockhash({ sleep: async () => {} })).rejects.toMatchObject({
      status: 503,
      code: 'devnet-unavailable',
    })
    expect(calls).toHaveLength(1 + READ_RETRY_DELAYS_MS.length)
  })
})

/**
 * Staging run 47588743867 (6 Dec 2026): the public devnet RPC answered getLatestBlockhash with HTTP 429 once and the
 * build failed with 503, which the app shows as "a service is not answering" with no retry button. The blockhash is
 * an idempotent read, so it is asked again a bounded number of times. Real @solana/kit transport, fetch stubbed.
 */
describe('latestBlockhash asks again after a refused or failed read', () => {
  type Step = (id: unknown, init: RequestInit) => Response | Promise<Response>
  const ok: Step = (id) =>
    Response.json({
      jsonrpc: '2.0',
      id,
      result: { context: { slot: 1 }, value: { blockhash: BLOCKHASH, lastValidBlockHeight: 100 } },
    })
  const tooMany =
    (retryAfter?: string): Step =>
    () =>
      new Response('Too Many Requests', { status: 429, headers: retryAfter ? { 'retry-after': retryAfter } : {} })
  const hang: Step = (_id, init) =>
    new Promise((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason)))

  /** Answers the n-th request with steps[n] (the last step repeats); returns the methods asked, in order. */
  function stubSteps(...steps: Step[]) {
    const methods: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        const { method, id } = JSON.parse(String(init.body))
        methods.push(method)
        return steps[Math.min(methods.length - 1, steps.length - 1)](id, init)
      }),
    )
    return methods
  }
  function fakeSleep() {
    const waited: number[] = []
    return { waited, sleep: async (ms: number) => void waited.push(ms), random: () => 0.5 }
  }

  it('one HTTP 429, then an answer: the blockhash, after waiting the first back-off', async () => {
    const methods = stubSteps(tooMany(), ok)
    const { waited, ...fake } = fakeSleep()
    expect((await latestBlockhash(fake)).blockhash).toBe(BLOCKHASH)
    expect(methods).toEqual(['getLatestBlockhash', 'getLatestBlockhash'])
    expect(waited).toEqual([READ_RETRY_DELAYS_MS[0]])
  })

  it('HTTP 429 every time: 503 devnet-unavailable after 1 + READ_RETRY_DELAYS_MS.length requests', async () => {
    const methods = stubSteps(tooMany())
    const { waited, ...fake } = fakeSleep()
    await expect(latestBlockhash(fake)).rejects.toMatchObject({ status: 503, code: 'devnet-unavailable' })
    expect(READ_RETRY_DELAYS_MS).toEqual([1_000, 3_000])
    expect(methods).toHaveLength(3)
    expect(waited).toEqual(READ_RETRY_DELAYS_MS)
  })

  it('waits the Retry-After the RPC asks for', async () => {
    stubSteps(tooMany('2'), ok)
    const { waited, ...fake } = fakeSleep()
    await latestBlockhash(fake)
    expect(waited).toEqual([2_000])
  })

  it('does not wait out a Retry-After longer than MAX_RETRY_AFTER_MS: 503 at once', async () => {
    const methods = stubSteps(tooMany(String(MAX_RETRY_AFTER_MS / 1_000 + 20)), ok)
    const { waited, ...fake } = fakeSleep()
    await expect(latestBlockhash(fake)).rejects.toMatchObject({ code: 'devnet-unavailable' })
    expect(methods).toHaveLength(1)
    expect(waited).toEqual([])
  })

  it('never starts an attempt that could run past the deadline', async () => {
    const methods = stubSteps(tooMany(), ok)
    const { waited, ...fake } = fakeSleep()
    await expect(latestBlockhash({ ...fake, deadline: Date.now() + DEVNET_TIMEOUT_MS })).rejects.toMatchObject({
      code: 'devnet-unavailable',
    })
    expect(methods).toHaveLength(1)
    expect(waited).toEqual([])
  })

  it('all attempts fit in BLOCKHASH_BUDGET_MS from the call, even when the route deadline is later', async () => {
    // A first attempt that used its whole DEVNET_TIMEOUT_MS leaves no room for another inside the budget.
    let clock = 1_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => clock)
    const methods = stubSteps(() => {
      clock += DEVNET_TIMEOUT_MS
      return new Response('Gateway Timeout', { status: 504 })
    }, ok)
    const { waited, ...fake } = fakeSleep()
    await expect(latestBlockhash({ ...fake, deadline: clock + 60_000 })).rejects.toMatchObject({
      code: 'devnet-unavailable',
    })
    expect(BLOCKHASH_BUDGET_MS).toBe(15_000)
    expect(methods).toHaveLength(1)
    expect(waited).toEqual([])
  })

  it('spreads the back-off by up to 20% either way, so two callers do not ask again at the same moment', async () => {
    stubSteps(tooMany(), tooMany(), ok)
    const low = fakeSleep()
    await latestBlockhash({ ...low, random: () => 0 })
    expect(low.waited).toEqual([800, 2_400])
    stubSteps(tooMany(), ok)
    const high = fakeSleep()
    await latestBlockhash({ ...high, random: () => 1 })
    expect(high.waited).toEqual([1_200])
  })

  it('a request that timed out is asked again', async () => {
    spyTimeouts(15)
    const methods = stubSteps(hang, ok)
    const fake = fakeSleep()
    expect((await latestBlockhash(fake)).blockhash).toBe(BLOCKHASH)
    expect(methods).toHaveLength(2)
    expect(vi.mocked(console.error).mock.calls.flat().join(' ')).toContain('timeout')
  })

  it('a dropped connection and a node error (JSON-RPC -32005) are asked again', async () => {
    const methods = stubSteps(
      () => {
        throw new TypeError('fetch failed')
      },
      (id) => Response.json({ jsonrpc: '2.0', id, error: { code: -32005, message: 'Node is behind' } }),
      ok,
    )
    const fake = fakeSleep()
    expect((await latestBlockhash(fake)).blockhash).toBe(BLOCKHASH)
    expect(methods).toHaveLength(3)
  })

  it('logs the status and Retry-After, never an RPC URL (a private RPC URL carries its API key)', async () => {
    stubSteps(tooMany('0'), ok)
    await latestBlockhash(fakeSleep())
    const logged = vi.mocked(console.error).mock.calls.flat().join(' ')
    expect(logged).toContain('HTTP 429 retry-after 0')
    expect(logged).not.toMatch(/https?:\/\/|api-key/i)
  })
})

describe('retryAfterMs', () => {
  const httpError = (headers: Record<string, string>) =>
    new SolanaError(SOLANA_ERROR__RPC__TRANSPORT_HTTP_ERROR, {
      headers: new Headers(headers),
      message: '',
      statusCode: 429,
    })

  it('reads delta-seconds and HTTP dates; anything else is undefined', () => {
    const now = Date.parse('2026-12-06T02:00:00Z')
    expect(retryAfterMs(httpError({ 'retry-after': '7' }), now)).toBe(7_000)
    expect(retryAfterMs(httpError({ 'retry-after': 'Sun, 06 Dec 2026 02:00:05 GMT' }), now)).toBe(5_000)
    expect(retryAfterMs(httpError({ 'retry-after': 'soon' }), now)).toBeUndefined()
    expect(retryAfterMs(httpError({}), now)).toBeUndefined()
    expect(retryAfterMs(new Error('x'), now)).toBeUndefined()
  })
})

describe('sendAndConfirm and time limits', () => {
  const statuses = (value: unknown[]) => ({ send: async () => ({ value }) })
  const timedOut = () => ({
    send: async () => {
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError')
    },
  })

  it('a send that timed out may still have reached devnet: it polls, and succeeds when confirmed', async () => {
    const rpc = {
      sendTransaction: timedOut,
      getSignatureStatuses: () => statuses([{ confirmationStatus: 'confirmed', err: null }]),
    }
    await expect(sendAndConfirm('w' as never, 's' as never, rpc as never, { pollMs: 1 })).resolves.toBeUndefined()
  })

  it('a timed-out send that never shows up is "not confirmed" (may still land), never "send-failed" (rebuild)', async () => {
    const rpc = { sendTransaction: timedOut, getSignatureStatuses: () => statuses([null]) }
    await expect(
      sendAndConfirm('w' as never, 's' as never, rpc as never, { pollMs: 1, timeoutMs: 20 }),
    ).rejects.toMatchObject({ code: 'not-confirmed', status: 504 })
  })

  it('an unknown send error may have reached devnet: it polls, never "send-failed"', async () => {
    const rpc = {
      sendTransaction: () => ({
        send: async () => {
          throw new Error('something went wrong')
        },
      }),
      getSignatureStatuses: () => statuses([null]),
    }
    await expect(
      sendAndConfirm('w' as never, 's' as never, rpc as never, { pollMs: 1, timeoutMs: 20 }),
    ).rejects.toMatchObject({ code: 'not-confirmed' })
  })
})

/**
 * Which send errors mean "devnet refused it, nothing landed" (send-failed: the app rebuilds and asks the wallet
 * again) and which may hide a transaction the RPC already forwarded (polled, then not-confirmed: "may still land").
 * These drive the real @solana/kit HTTP transport with fetch stubbed, so the classification is checked on the errors
 * kit really throws, not on hand-made ones.
 */
describe('sendAndConfirm on the real RPC transport', () => {
  const SIG = '5'.repeat(88)
  type Answer = (method: string, id: unknown) => Response | Promise<Response>
  const rpcResult = (id: unknown, result: unknown) => Response.json({ jsonrpc: '2.0', id, result })
  const ok =
    (send: Answer, { landed = false, blockhashValid = true } = {}): Answer =>
    (method, id) => {
      if (method === 'sendTransaction') return send(method, id)
      if (method === 'getSignatureStatuses')
        return rpcResult(id, {
          context: { slot: 1 },
          value: [landed ? { confirmationStatus: 'confirmed', err: null, slot: 1, confirmations: 1 } : null],
        })
      if (method === 'isBlockhashValid') return rpcResult(id, { context: { slot: 1 }, value: blockhashValid })
      throw new Error(`unexpected ${method}`)
    }
  function realRpc(answer: Answer) {
    const methods: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        const { method, id } = JSON.parse(String(init.body))
        methods.push(method)
        return answer(method, id)
      }),
    )
    return { rpc: createSolanaRpcFromTransport(createDefaultRpcTransport({ url: 'http://devnet.invalid' })), methods }
  }
  const send = (rpc: unknown, opts: Record<string, unknown> = {}) =>
    sendAndConfirm('AQ==' as never, SIG as never, rpc as never, { pollMs: 1, timeoutMs: 30, ...opts })

  it('a socket closed mid-answer (TypeError: fetch failed) is polled, never "send-failed"', async () => {
    const { rpc } = realRpc(
      ok(() => {
        throw new TypeError('fetch failed', {
          cause: Object.assign(new Error('other side closed'), { code: 'UND_ERR_SOCKET' }),
        })
      }),
    )
    await expect(send(rpc)).rejects.toMatchObject({ code: 'not-confirmed', status: 504 })
  })

  it('a socket closed mid-answer whose transaction landed ends as confirmed', async () => {
    const { rpc } = realRpc(
      ok(
        () => {
          throw new TypeError('fetch failed')
        },
        { landed: true },
      ),
    )
    await expect(send(rpc)).resolves.toBeUndefined()
  })

  it.each([502, 504, 500])('a gateway HTTP %i on send is polled, never "send-failed"', async (status) => {
    const { rpc } = realRpc(ok(() => new Response('Bad Gateway', { status })))
    await expect(send(rpc)).rejects.toMatchObject({ code: 'not-confirmed' })
  })

  it('a JSON-RPC internal error (-32603, a gateway can send it after forwarding) is polled', async () => {
    const { rpc } = realRpc(
      ok((_m, id) => Response.json({ jsonrpc: '2.0', id, error: { code: -32603, message: 'Internal error' } })),
    )
    await expect(send(rpc)).rejects.toMatchObject({ code: 'not-confirmed' })
  })

  it('a preflight refusal from the node (JSON-RPC -32002, blockhash not found) is "send-failed"', async () => {
    const { rpc, methods } = realRpc(
      ok((_m, id) =>
        Response.json({
          jsonrpc: '2.0',
          id,
          error: {
            code: -32002,
            message: 'Transaction simulation failed: Blockhash not found',
            data: { err: 'BlockhashNotFound', logs: [], accounts: null, unitsConsumed: 0 },
          },
        }),
      ),
    )
    await expect(send(rpc)).rejects.toMatchObject({ code: 'send-failed', status: 502 })
    expect(methods).toEqual(['sendTransaction'])
  })

  it('an HTTP 429 from the RPC (rate limited, not forwarded) is "send-failed", and the send is never repeated', async () => {
    const { rpc, methods } = realRpc(ok(() => new Response('Too Many Requests', { status: 429 })))
    await expect(send(rpc)).rejects.toMatchObject({ code: 'send-failed' })
    expect(methods).toEqual(['sendTransaction'])
  })
})

describe('sendAndConfirm when the blockhash runs out in flight', () => {
  const BH = 'EETubP5AKHgjPAhzPAFcb8BAY1hMH639CWCFTqi3hq1k'
  const call = (value: unknown) => ({ send: async () => ({ value }) })

  it('status still null after devnet says the blockhash is no longer valid: "expired" (safe to rebuild)', async () => {
    const asked: string[] = []
    const rpc = {
      sendTransaction: () => call('sig'),
      getSignatureStatuses: () => call([null]),
      isBlockhashValid: (bh: string) => {
        asked.push(bh)
        return call(false)
      },
    }
    await expect(
      sendAndConfirm('w' as never, 's' as never, rpc as never, { pollMs: 1, timeoutMs: 5_000, blockhash: BH }),
    ).rejects.toMatchObject({ code: 'expired', status: 502 })
    expect(asked[0]).toBe(BH)
  })

  it('while the blockhash is still valid it keeps waiting and ends as "not-confirmed"', async () => {
    const rpc = {
      sendTransaction: () => call('sig'),
      getSignatureStatuses: () => call([null]),
      isBlockhashValid: () => call(true),
    }
    await expect(
      sendAndConfirm('w' as never, 's' as never, rpc as never, { pollMs: 1, timeoutMs: 30, blockhash: BH }),
    ).rejects.toMatchObject({ code: 'not-confirmed' })
  })

  it('a status that shows up after the blockhash ran out still counts (it landed in time)', async () => {
    let polls = 0
    const rpc = {
      sendTransaction: () => call('sig'),
      getSignatureStatuses: () => call([++polls >= 2 ? { confirmationStatus: 'confirmed', err: null } : null]),
      isBlockhashValid: () => call(false),
    }
    await expect(
      sendAndConfirm('w' as never, 's' as never, rpc as never, { pollMs: 1, timeoutMs: 5_000, blockhash: BH }),
    ).resolves.toBeUndefined()
  })
})

describe('sendAndConfirm inside the route time budget', () => {
  const call = (value: unknown) => ({ send: async () => ({ value }) })

  it('does not send when too little of the route budget is left; nothing was sent, so it is a 503', async () => {
    let sent = 0
    const rpc = {
      sendTransaction: () => {
        sent++
        return call('sig')
      },
      getSignatureStatuses: () => call([null]),
    }
    await expect(
      sendAndConfirm('w' as never, 's' as never, rpc as never, { pollMs: 1, deadline: Date.now() + 1_000 }),
    ).rejects.toMatchObject({ code: 'devnet-unavailable', status: 503 })
    expect(sent).toBe(0)
  })

  it('stops polling at the route deadline, before its own 30 s', async () => {
    const rpc = { sendTransaction: () => call('sig'), getSignatureStatuses: () => call([null]) }
    const t0 = Date.now()
    await expect(
      sendAndConfirm('w' as never, 's' as never, rpc as never, {
        pollMs: 5,
        timeoutMs: 30_000,
        deadline: Date.now() + 80,
        minSendBudgetMs: 20,
      }),
    ).rejects.toMatchObject({ code: 'not-confirmed' })
    expect(Date.now() - t0).toBeLessThan(1_000)
  })

  it("the route budget plus one last request stays inside the routes' 60 s maxDuration", () => {
    expect(ROUTE_BUDGET_MS + DEVNET_TIMEOUT_MS).toBeLessThanOrEqual(58_000)
  })
})

describe('reports that never reached the chain', () => {
  it('nothing landed for send-failed, expired, or a refusal before sending', () => {
    expect(landedNothing(new ApiError(502, 'send-failed', 'x'))).toBe(true)
    expect(landedNothing(new ApiError(502, 'expired', 'x'))).toBe(true)
    expect(landedNothing(new ApiError(503, 'devnet-unavailable', 'x'))).toBe(true)
  })
  it('a send that may still land, or failed onchain, is not "nothing landed"', () => {
    expect(landedNothing(new ApiError(504, 'not-confirmed', 'x'))).toBe(false)
    expect(landedNothing(new ApiError(502, 'tx-failed', 'x'))).toBe(false)
    expect(landedNothing(new Error('x'))).toBe(false)
  })
})
