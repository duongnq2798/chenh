/**
 * "Sign this board" phases (DESIGN §3.2). Phases follow the real state, never ahead:
 *   idle -> holding -> building -> wallet -> sending -> confirming -> sealed | declined | failed
 * One way back: sending -> building (`retry`) when the server refused what the wallet signed before anything was
 * sent, so the flow asks the wallet once more (a rebuilt transaction, or Path B). Nothing was recorded at that point,
 * and "sealed" still needs a new server signature (sending -> confirming) first.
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

/**
 * Why the wallet is asked a second time in one attempt:
 * - expired: devnet did not take the first transaction (it refused the send, or the blockhash ran out before it
 *   landed); nothing was recorded, so a new one is built and the wallet asked again, Path A.
 * - wallet-changed: the wallet returned a transaction the server would not co-sign (changed, unsigned or a bad
 *   signature), so the report is signed as a message instead (Path B).
 */
export type SignRetry = 'expired' | 'wallet-changed'

export interface SignState {
  phase: SignPhase
  path: SignPath | null
  /** Set once the server answered with a signature (confirming, sealed). */
  sent: { signature: string; explorer: string } | null
  result: SealedResult | null
  error: SignError | null
  /**
   * Set while this attempt asks the wallet again (see SignRetry): from the retry until the server answers. Cleared on
   * confirming, failed and declined, and by a new attempt, so no later card says "approve once more".
   */
  retry: SignRetry | null
}

export type SignEvent =
  | { type: 'pressIn' }
  | { type: 'release' }
  | { type: 'start' }
  | { type: 'wallet'; path: SignPath }
  | { type: 'sending' }
  | { type: 'retry'; reason: SignRetry }
  | { type: 'confirming'; signature: string; explorer: string }
  | { type: 'sealed'; result: SealedResult }
  | { type: 'declined'; error: SignError }
  | { type: 'failed'; error: SignError }
  | { type: 'reset' }

export const initialSignState: SignState = {
  phase: 'idle',
  path: null,
  sent: null,
  result: null,
  error: null,
  retry: null,
}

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
    case 'retry':
      // Only while the request is out and no signature came back: the server refused before sending anything.
      return state.phase === 'sending' ? { ...state, phase: 'building', retry: event.reason } : state
    case 'confirming':
      return state.phase === 'sending'
        ? { ...state, phase: 'confirming', sent: { signature: event.signature, explorer: event.explorer }, retry: null }
        : state
    case 'sealed':
      // Only from confirming: "sealed" never comes before the server returned a confirmed signature.
      return state.phase === 'confirming' ? { ...state, phase: 'sealed', result: event.result, error: null } : state
    case 'declined':
      return state.phase === 'building' || state.phase === 'wallet'
        ? { ...state, phase: 'declined', error: event.error, retry: null }
        : state
    case 'failed':
      return isBusy(state.phase) ? { ...state, phase: 'failed', error: event.error, retry: null } : state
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

/** Why the wallet opens again, shown and announced only while it is being asked again (preparing or wallet). */
export function retryNoteKey(phase: SignPhase, retry: SignRetry | null | undefined): I18nKey | null {
  if (!retry || (phase !== 'building' && phase !== 'wallet')) return null
  return retry === 'expired' ? 'sign.retryExpired' : 'sign.retryWalletChanged'
}

/** What the screen reader hears when a phase starts (null = nothing). */
export function phaseAnnouncementKey(phase: SignPhase, retry?: SignRetry | null): I18nKey | null {
  switch (phase) {
    case 'building':
      return 'sign.preparingA11y'
    case 'wallet':
      return retryNoteKey(phase, retry) ?? 'sign.approve'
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
