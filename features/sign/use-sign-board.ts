/**
 * `useSignBoard(draft)`: the "Sign this board" flow for one confirmed board.
 * Returns the phase (DESIGN §3.2), the sealed result { signature, explorer, path, … } and the error, plus the
 * hold handlers the control wires up: pressIn starts the 600 ms timer (the timer decides, not the animation),
 * pressOut before it cancels and shows "Keep holding to sign" for 2 s; `activate` signs at once (TalkBack,
 * Switch Access, or Settings → Sign with a single tap).
 */
import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { motion } from '@/constants/theme'
import { api, type ReportDraft } from '@/lib/api'
import { useT } from '@/lib/i18n'
import { announce } from '@/utils/a11y'
import { haptic } from '@/utils/haptics'
import { clearSession, useStoredSession } from '@/features/session/session-store'
import { confirmSignature } from './confirm'
import { saveSealed } from './sealed-store'
import { runSignFlow, type SignOutcome } from './sign-flow'
import {
  canStart,
  initialSignState,
  isBusy,
  phaseAnnouncementKey,
  signReducer,
  type SealedResult,
  type SignError,
  type SignPhase,
  type SignRetry,
  type SignState,
} from './sign-machine'

/** Why signing cannot start right now (the control shows the matching action or reason). */
export type SignBlocker = 'no-draft' | 'no-session' | null

export interface UseSignBoard {
  phase: SignPhase
  path: SignState['path']
  result: SealedResult | null
  error: SignError | null
  /** The server's answer while confirming. */
  sent: SignState['sent']
  /** Why the wallet is asked a second time in this attempt: set from the retry until the server answers. */
  retry?: SignRetry | null
  blocker: SignBlocker
  busy: boolean
  /** "Keep holding to sign" is showing (2 s after an early release or a short tap). */
  hint: boolean
  pressIn: () => void
  pressOut: () => void
  /** Sign without the hold (screen reader activation, single-tap setting). */
  activate: () => void
  /** Clears a declined/failed card. */
  reset: () => void
}

const HINT_MS = 2_000

export function useSignBoard(
  draft: ReportDraft | null,
  opts: { onSealed?: (r: SealedResult) => void } = {},
): UseSignBoard {
  const { t } = useT()
  const wallet = useSeekerWallet()
  const session = useStoredSession()
  const [state, dispatch] = useReducer(signReducer, initialSignState)
  const [hint, setHint] = useState(false)
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const running = useRef(false)
  const onSealed = useRef(opts.onSealed)
  useEffect(() => {
    onSealed.current = opts.onSealed
  }, [opts.onSealed])

  const blocker: SignBlocker = !draft ? 'no-draft' : !session ? 'no-session' : null

  useEffect(
    () => () => {
      if (holdTimer.current) clearTimeout(holdTimer.current)
      if (hintTimer.current) clearTimeout(hintTimer.current)
    },
    [],
  )

  // Live-region style announcements for each real phase change.
  const lastAnnounced = useRef<SignPhase>('idle')
  useEffect(() => {
    if (state.phase === lastAnnounced.current) return
    lastAnnounced.current = state.phase
    if (state.phase === 'failed' && state.error) return announce(t(state.error.key))
    // The second wallet ask says why the wallet opens again, not just "Approve in your wallet".
    const key = phaseAnnouncementKey(state.phase, state.retry)
    if (key) announce(t(key))
  }, [state.phase, state.error, state.retry, t])

  const start = useCallback(async () => {
    if (!draft || !session || running.current) return
    running.current = true
    setHint(false)
    dispatch({ type: 'start' })
    let outcome: SignOutcome
    try {
      outcome = await runSignFlow(draft, session, {
        api,
        wallet: {
          account: wallet.account,
          capabilities: wallet.capabilities,
          connect: wallet.connect,
          signTransactions: wallet.signTransactions,
          signMessages: wallet.signMessages,
        },
        confirm: (sig) => confirmSignature(sig),
        dispatch,
      })
    } catch {
      // runSignFlow maps every expected error itself; this is a bug path, still shown honestly as not recorded.
      outcome = { type: 'failed', error: { kind: 'failed', key: 'error.unknown', code: 'internal' } }
      dispatch(outcome)
    } finally {
      running.current = false
    }
    // `start` runs as `void start()`: nothing below may reject unhandled. The outcome is already dispatched.
    try {
      if (outcome.type === 'sealed') {
        haptic('sealed')
        await saveSealed(outcome.result)
        onSealed.current?.(outcome.result)
      } else if (outcome.type === 'declined') {
        haptic('declined')
      } else {
        haptic('failed')
        if (outcome.error.code.startsWith('session-')) await clearSession()
      }
    } catch {
      // Storage and navigation failures leave the phase as it is; the receipt is still in memory.
    }
  }, [draft, session, wallet])

  const showHint = useCallback(() => {
    setHint(true)
    if (hintTimer.current) clearTimeout(hintTimer.current)
    hintTimer.current = setTimeout(() => setHint(false), HINT_MS)
  }, [])

  const pressIn = useCallback(() => {
    if (blocker || !canStart(state.phase) || running.current) return
    dispatch({ type: 'pressIn' })
    haptic('holdStart')
    if (holdTimer.current) clearTimeout(holdTimer.current)
    holdTimer.current = setTimeout(() => {
      holdTimer.current = null
      haptic('holdComplete')
      void start()
    }, motion.holdToSealMs)
  }, [blocker, state.phase, start])

  const pressOut = useCallback(() => {
    if (!holdTimer.current) return
    clearTimeout(holdTimer.current)
    holdTimer.current = null
    dispatch({ type: 'release' })
    showHint()
  }, [showHint])

  const activate = useCallback(() => {
    if (blocker || !canStart(state.phase) || running.current) return
    haptic('holdComplete')
    void start()
  }, [blocker, state.phase, start])

  const reset = useCallback(() => dispatch({ type: 'reset' }), [])

  return {
    phase: state.phase,
    path: state.path,
    result: state.result,
    error: state.error,
    sent: state.sent,
    retry: state.retry,
    blocker,
    busy: isBusy(state.phase),
    hint,
    pressIn,
    pressOut,
    activate,
    reset,
  }
}
