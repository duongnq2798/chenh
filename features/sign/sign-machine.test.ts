import { describe, expect, it } from 'vitest'
import {
  canStart,
  initialSignState,
  isBusy,
  phaseAnnouncementKey,
  phaseLabelKey,
  retryNoteKey,
  signReducer,
  type SealedResult,
  type SignEvent,
  type SignState,
} from './sign-machine'

const R = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'
const result: SealedResult = {
  signature: 'sig',
  explorer: 'https://explorer.solana.com/tx/sig?cluster=devnet',
  path: 'A',
  report: { v: 1, t: '2026-12-04T09:41Z', u: 'luong', rows: [{ k: 'sjc', s: 100_000_000 }], r: R },
  confirmedAt: 0,
}
const declined: SignEvent = {
  type: 'declined',
  error: { kind: 'declined', key: 'sign.declined', code: 'request-declined' },
}
const failed: SignEvent = { type: 'failed', error: { kind: 'failed', key: 'error.network', code: 'network' } }

function run(events: SignEvent[], from: SignState = initialSignState): SignState {
  return events.reduce(signReducer, from)
}

describe('signReducer', () => {
  it('walks the happy path in order and seals only after confirming', () => {
    const s = run([
      { type: 'pressIn' },
      { type: 'start' },
      { type: 'wallet', path: 'A' },
      { type: 'sending' },
      { type: 'confirming', signature: 'sig', explorer: 'x' },
      { type: 'sealed', result },
    ])
    expect(s.phase).toBe('sealed')
    expect(s.result).toEqual(result)
    expect(s.path).toBe('A')
    expect(s.sent).toEqual({ signature: 'sig', explorer: 'x' })
  })

  it('never reaches sealed without a server signature first', () => {
    for (const phase of ['idle', 'holding', 'building', 'wallet', 'sending'] as const) {
      expect(signReducer({ ...initialSignState, phase }, { type: 'sealed', result }).phase).toBe(phase)
    }
  })

  it('does not skip phases', () => {
    expect(run([{ type: 'start' }, { type: 'sending' }]).phase).toBe('building')
    expect(run([{ type: 'start' }, { type: 'confirming', signature: 's', explorer: 'e' }]).phase).toBe('building')
    expect(run([{ type: 'wallet', path: 'A' }]).phase).toBe('idle')
  })

  it('an early release goes back to idle', () => {
    expect(run([{ type: 'pressIn' }, { type: 'release' }]).phase).toBe('idle')
  })

  it('maps a wallet decline to declined, and keeps its card through an aborted hold', () => {
    const s = run([{ type: 'start' }, { type: 'wallet', path: 'A' }, declined])
    expect(s.phase).toBe('declined')
    expect(s.error?.key).toBe('sign.declined')
    const again = run([{ type: 'pressIn' }, { type: 'release' }], s)
    expect(again.phase).toBe('declined')
    expect(again.error?.kind).toBe('declined')
  })

  it('a new attempt clears the previous error', () => {
    const s = run([{ type: 'start' }, failed, { type: 'pressIn' }, { type: 'start' }])
    expect(s.phase).toBe('building')
    expect(s.error).toBeNull()
  })

  it('fails from any busy phase, not from idle or sealed', () => {
    for (const phase of ['building', 'wallet', 'sending', 'confirming'] as const)
      expect(signReducer({ ...initialSignState, phase }, failed).phase).toBe('failed')
    expect(signReducer(initialSignState, failed).phase).toBe('idle')
    expect(signReducer({ ...initialSignState, phase: 'sealed' }, failed).phase).toBe('sealed')
  })

  it('a decline after the report was sent is ignored (the wallet already signed)', () => {
    expect(signReducer({ ...initialSignState, phase: 'sending' }, declined).phase).toBe('sending')
  })

  it('allows the Path A to Path B fallback inside the wallet phase', () => {
    const s = run([{ type: 'start' }, { type: 'wallet', path: 'A' }, { type: 'wallet', path: 'B' }])
    expect(s).toMatchObject({ phase: 'wallet', path: 'B' })
  })

  it('retry: when the server refused what the wallet signed, goes back to building and keeps why', () => {
    const s = run([
      { type: 'start' },
      { type: 'wallet', path: 'A' },
      { type: 'sending' },
      { type: 'retry', reason: 'expired' },
    ])
    expect(s).toMatchObject({ phase: 'building', path: 'A', retry: 'expired', sent: null, error: null })
    expect(run([{ type: 'wallet', path: 'A' }], s)).toMatchObject({ phase: 'wallet', retry: 'expired' })
    const toB = run(
      [
        { type: 'wallet', path: 'A' },
        { type: 'sending' },
        { type: 'retry', reason: 'wallet-changed' },
        { type: 'wallet', path: 'B' },
      ],
      s,
    )
    expect(toB).toMatchObject({ phase: 'wallet', path: 'B', retry: 'wallet-changed' })
  })

  it('retry only from sending: never once the server named a signature, never outside an attempt', () => {
    for (const phase of [
      'idle',
      'holding',
      'building',
      'wallet',
      'confirming',
      'sealed',
      'declined',
      'failed',
    ] as const)
      expect(signReducer({ ...initialSignState, phase }, { type: 'retry', reason: 'wallet-changed' }).phase).toBe(phase)
  })

  it('never seals after a retry without a new server signature', () => {
    const s = run([
      { type: 'start' },
      { type: 'wallet', path: 'A' },
      { type: 'sending' },
      { type: 'retry', reason: 'wallet-changed' },
      { type: 'sealed', result },
    ])
    expect(s.phase).toBe('building')
    expect(s.result).toBeNull()
  })

  it('the retry reason lasts only while the wallet is asked again: cleared once the server answers', () => {
    const asked = run([
      { type: 'start' },
      { type: 'wallet', path: 'A' },
      { type: 'sending' },
      { type: 'retry', reason: 'expired' },
      { type: 'wallet', path: 'A' },
      { type: 'sending' },
    ])
    expect(asked.retry).toBe('expired')
    const sealed = run(
      [
        { type: 'confirming', signature: 's', explorer: 'e' },
        { type: 'sealed', result },
      ],
      asked,
    )
    expect(sealed).toMatchObject({ phase: 'sealed', retry: null })
  })

  it('a failed or declined second ask clears the retry reason (no "approve once more" on the card)', () => {
    const asked = run([
      { type: 'start' },
      { type: 'wallet', path: 'A' },
      { type: 'sending' },
      { type: 'retry', reason: 'expired' },
    ])
    expect(run([failed], asked)).toMatchObject({ phase: 'failed', retry: null })
    expect(run([{ type: 'wallet', path: 'A' }, declined], asked)).toMatchObject({ phase: 'declined', retry: null })
  })

  it('a new attempt clears the retry reason', () => {
    const s: SignState = { ...initialSignState, phase: 'failed', retry: 'expired' }
    expect(run([{ type: 'start' }], s).retry).toBeNull()
    expect(initialSignState.retry).toBeNull()
  })

  it('one sign at a time: start and reset are ignored while busy', () => {
    const busy = run([{ type: 'start' }, { type: 'wallet', path: 'B' }])
    expect(signReducer(busy, { type: 'start' })).toBe(busy)
    expect(signReducer(busy, { type: 'reset' })).toBe(busy)
    expect(signReducer(busy, { type: 'pressIn' })).toBe(busy)
  })

  it('reset clears a finished attempt', () => {
    expect(run([{ type: 'start' }, failed, { type: 'reset' }])).toEqual(initialSignState)
  })
})

describe('phase helpers', () => {
  it('busy and startable phases', () => {
    expect(isBusy('building')).toBe(true)
    expect(isBusy('confirming')).toBe(true)
    expect(isBusy('idle')).toBe(false)
    expect(isBusy('failed')).toBe(false)
    expect(canStart('declined')).toBe(true)
    expect(canStart('sending')).toBe(false)
    expect(canStart('sealed')).toBe(false)
  })

  it('labels follow DESIGN §3.2', () => {
    expect(phaseLabelKey('idle')).toBe('sign.hold')
    expect(phaseLabelKey('idle', { singleTap: true })).toBe('sign.tap')
    expect(phaseLabelKey('declined')).toBe('sign.hold')
    expect(phaseLabelKey('building')).toBe('sign.preparing')
    expect(phaseLabelKey('wallet')).toBe('sign.approve')
    expect(phaseLabelKey('sending')).toBe('sign.sending')
    expect(phaseLabelKey('confirming')).toBe('sign.confirming')
    expect(phaseAnnouncementKey('idle')).toBeNull()
    expect(phaseAnnouncementKey('declined')).toBe('sign.declined')
  })

  it('the second wallet ask says why the wallet opens again', () => {
    expect(phaseAnnouncementKey('wallet', 'expired')).toBe('sign.retryExpired')
    expect(phaseAnnouncementKey('wallet', 'wallet-changed')).toBe('sign.retryWalletChanged')
    expect(phaseAnnouncementKey('wallet', null)).toBe('sign.approve')
    expect(retryNoteKey('wallet', 'expired')).toBe('sign.retryExpired')
    expect(retryNoteKey('building', 'wallet-changed')).toBe('sign.retryWalletChanged')
    for (const phase of ['sending', 'confirming', 'sealed', 'failed', 'declined', 'idle'] as const)
      expect(retryNoteKey(phase, 'expired')).toBeNull()
    expect(retryNoteKey('wallet', null)).toBeNull()
  })
})
