/**
 * "Sign this board" phases (DESIGN §3.2). Phases follow the real state, never ahead:
 *   idle -> holding -> building -> wallet -> sending -> confirming -> sealed | declined | failed
 * The reducer is pure; anything not listed as a transition is ignored (the state is returned unchanged).
 */
import type { Report } from '@/shared/gold'
import type { I18nKey } from '@/lib/i18n'
import type { SignPath } from '@/features/wallet/capabilities'

export type SignPhase =
  'idle' | 'holding' | 'building' | 'wallet' | 'sending' | 'confirming' | 'sealed' | 'declined' | 'failed'

export interface SealedResult {
  signature: string
  explorer: string
  path: SignPath
  /** The canonical report that was signed (with r and, if verified, sgt). */
  report: Report
  /** When the app saw the confirmation (ms since epoch). Not the chain's blockTime. */
  confirmedAt: number
}

export interface SignError {
  /** declined: nothing signed. failed: not recorded. pending: sent, outcome unknown (may still land). */
  kind: 'declined' | 'failed' | 'pending'
  code: string
  key: I18nKey
  /** Known only for pending outcomes where the server named the transaction. */
  signature?: string
  explorer?: string
}

export interface SignState {
  phase: SignPhase
  path: SignPath | null
  /** Set once the server answered with a signature (confirming, sealed). */
  sent: { signature: string; explorer: string } | null
  result: SealedResult | null
  error: SignError | null
}

export type SignEvent =
  | { type: 'pressIn' }
  | { type: 'release' }
  | { type: 'start' }
  | { type: 'wallet'; path: SignPath }
  | { type: 'sending' }
  | { type: 'confirming'; signature: string; explorer: string }
  | { type: 'sealed'; result: SealedResult }
  | { type: 'declined'; error: SignError }
  | { type: 'failed'; error: SignError }
  | { type: 'reset' }

export const initialSignState: SignState = { phase: 'idle', path: null, sent: null, result: null, error: null }

const BUSY: readonly SignPhase[] = ['building', 'wallet', 'sending', 'confirming']

/** True while a report is in flight: the control is disabled and a second report needs a new hold. */
export function isBusy(phase: SignPhase): boolean {
  return BUSY.includes(phase)
}

/** Phases from which a new hold (or a single tap) may begin. */
export function canStart(phase: SignPhase): boolean {
  return phase === 'idle' || phase === 'holding' || phase === 'declined' || phase === 'failed'
}

export function signReducer(state: SignState, event: SignEvent): SignState {
  switch (event.type) {
    case 'pressIn':
      // The decline/fail card stays until a new attempt really starts.
      return state.phase === 'idle' || state.phase === 'declined' || state.phase === 'failed'
        ? { ...state, phase: 'holding' }
        : state
    case 'release':
      return state.phase === 'holding'
        ? { ...state, phase: state.error ? (state.error.kind === 'declined' ? 'declined' : 'failed') : 'idle' }
        : state
    case 'start':
      return canStart(state.phase) ? { ...initialSignState, phase: 'building' } : state
    case 'wallet':
      // building -> wallet; wallet -> wallet when Path A falls back to Path B.
      return state.phase === 'building' || state.phase === 'wallet'
        ? { ...state, phase: 'wallet', path: event.path }
        : state
    case 'sending':
      return state.phase === 'wallet' ? { ...state, phase: 'sending' } : state
    case 'confirming':
      return state.phase === 'sending'
        ? { ...state, phase: 'confirming', sent: { signature: event.signature, explorer: event.explorer } }
        : state
    case 'sealed':
      // Only from confirming: "sealed" never comes before the server returned a confirmed signature.
      return state.phase === 'confirming' ? { ...state, phase: 'sealed', result: event.result, error: null } : state
    case 'declined':
      return state.phase === 'building' || state.phase === 'wallet'
        ? { ...state, phase: 'declined', error: event.error }
        : state
    case 'failed':
      return isBusy(state.phase) ? { ...state, phase: 'failed', error: event.error } : state
    case 'reset':
      return isBusy(state.phase) ? state : initialSignState
  }
}

/** The words on the control for each phase (DESIGN §3.2). */
export function phaseLabelKey(phase: SignPhase, opts: { singleTap?: boolean } = {}): I18nKey {
  switch (phase) {
    case 'holding':
      return 'sign.holding'
    case 'building':
      return 'sign.preparing'
    case 'wallet':
      return 'sign.approve'
    case 'sending':
      return 'sign.sending'
    case 'confirming':
      return 'sign.confirming'
    case 'sealed':
      return 'sealed.heading'
    default:
      return opts.singleTap ? 'sign.tap' : 'sign.hold'
  }
}

/** What the screen reader hears when a phase starts (null = nothing). */
export function phaseAnnouncementKey(phase: SignPhase): I18nKey | null {
  switch (phase) {
    case 'building':
      return 'sign.preparingA11y'
    case 'wallet':
      return 'sign.approve'
    case 'sending':
      return 'sign.sendingA11y'
    case 'confirming':
      return 'sign.confirming'
    case 'sealed':
      return 'sealed.heading'
    case 'declined':
      return 'sign.declined'
    default:
      return null
  }
}
