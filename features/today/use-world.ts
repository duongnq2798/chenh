/**
 * Server reads shared by Today, Result and Boards (React Query; the client lives in components/app-providers).
 * React Query keeps the last answer when a refetch fails, so a screen can show "Offline. World price from 09:41"
 * with the old value, as long as that value is under 24 hours old (the screen checks with freshness.ts).
 */
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { Kind } from '@/shared/gold'
import { api, isApiError } from '@/lib/api'

export const goldKeys = {
  ref: ['gold', 'ref'] as const,
  history: (days: number) => ['gold', 'history', days] as const,
  solana: ['gold', 'solana'] as const,
  feed: (kind: Kind | null, limit: number) => ['feed', kind ?? 'all', limit] as const,
}

export function useGoldRef() {
  return useQuery({ queryKey: goldKeys.ref, queryFn: ({ signal }) => api.goldRef({ signal }), staleTime: 60_000 })
}

export function useGoldHistory(days = 30) {
  return useQuery({
    queryKey: goldKeys.history(days),
    queryFn: ({ signal }) => api.goldHistory(days, { signal }),
    staleTime: 10 * 60_000,
  })
}

export function useGoldSolana() {
  return useQuery({
    queryKey: goldKeys.solana,
    queryFn: ({ signal }) => api.goldSolana({ signal }),
    staleTime: 60_000,
  })
}

export function useFeed(kind: Kind | null, limit: number) {
  return useQuery({
    queryKey: goldKeys.feed(kind, limit),
    queryFn: ({ signal }) => api.feed({ kind: kind ?? undefined, limit }, { signal }),
    staleTime: 30_000,
  })
}

/**
 * True when the last request failed because the phone could not reach the server at all.
 * There is no network-state module in the app (no NetInfo), so this is the honest signal we have.
 */
export function isOfflineError(error: unknown): boolean {
  return isApiError(error) && error.code === 'network'
}

/** The current time, updated every `everyMs`, so ages ("23 min ago") and the 24 h rule stay true on screen. */
export function useNow(everyMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs)
    return () => clearInterval(id)
  }, [everyMs])
  return now
}
