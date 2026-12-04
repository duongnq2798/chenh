/**
 * The signed-in person, for any screen: `useSession()` gives the valid session (or null), the honest Seeker
 * state, and `signIn()` / `signOut()`. Sign-in is one wallet approval (SIWS), see sign-in.ts.
 * Progress and the last error are shared by every caller, so the header chip and a screen agree.
 */
import { useCallback, useSyncExternalStore } from 'react'
import { useSeekerWallet } from '@/components/seeker-wallet-provider'
import { api } from '@/lib/api'
import { errorCopy, type ErrorCopy } from '@/utils/error-copy'
import { seekerState, type SeekerState, type StoredSession } from './session'
import { clearSession, saveSession, useStoredSession } from './session-store'
import { signInWithWallet, type SignInStep } from './sign-in'

export type SessionStatus = 'idle' | SignInStep

interface UiState {
  status: SessionStatus
  error: ErrorCopy | null
}

let ui: UiState = { status: 'idle', error: null }
let inFlight: Promise<StoredSession | null> | null = null
const listeners = new Set<() => void>()

function setUi(next: Partial<UiState>) {
  ui = { ...ui, ...next }
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

const getUi = () => ui

export interface UseSession {
  session: StoredSession | null
  /** The signed-in address, else the connected wallet's address, else null. */
  address: string | null
  seeker: SeekerState
  status: SessionStatus
  busy: boolean
  error: ErrorCopy | null
  /** Resolves with the new session, or null when it did not happen (declined, failed: see `error`). */
  signIn: () => Promise<StoredSession | null>
  signOut: () => Promise<void>
  clearError: () => void
}

export function useSession(): UseSession {
  const wallet = useSeekerWallet()
  const session = useStoredSession()
  const state = useSyncExternalStore(subscribe, getUi, getUi)

  const signIn = useCallback(() => {
    // One sign-in at a time, whoever asks.
    if (inFlight) return inFlight
    setUi({ error: null })
    inFlight = (async () => {
      try {
        const { session: next } = await signInWithWallet(
          { signIn: wallet.signIn, connect: wallet.connect, signMessages: wallet.signMessages },
          { authNonce: (address) => api.authNonce(address), authVerify: (input) => api.authVerify(input) },
          { address: wallet.account?.address, onStep: (status) => setUi({ status }) },
        )
        await saveSession(next)
        return next
      } catch (e) {
        // Closing the wallet's overlay is a normal outcome, not an error (seeker-connect skill).
        const code = (e as { code?: unknown } | null)?.code
        if (code !== 'cancelled') setUi({ error: errorCopy(e) })
        return null
      } finally {
        inFlight = null
        setUi({ status: 'idle' })
      }
    })()
    return inFlight
  }, [wallet])

  const signOut = useCallback(async () => {
    setUi({ error: null })
    await clearSession()
    try {
      await wallet.disconnect()
    } catch {
      // Forgetting the local authorization cannot really fail; the session is cleared either way.
    }
  }, [wallet])

  const clearError = useCallback(() => setUi({ error: null }), [])

  return {
    session,
    address: session?.address ?? wallet.account?.address ?? null,
    seeker: seekerState(session),
    status: state.status,
    busy: state.status !== 'idle',
    error: state.error,
    signIn,
    signOut,
    clearError,
  }
}
