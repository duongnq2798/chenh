/**
 * In-memory TTL cache with in-flight coalescing (same approach as apps/exit-plan/src/lib/http.ts).
 * Failures are never cached. Per server instance only; nothing is persisted.
 *
 * Each key prefix (the text before the first ":", e.g. "cg", "series", "sgt", "skr") has its own bounded
 * store, so keys built from user input (addresses) can never evict CoinGecko entries and force refetches.
 * Expired entries are deleted (not just ignored), so no upstream value outlives its TTL in memory; CoinGecko
 * values must not be kept longer than 24 h (API Terms 6.1/6.2).
 */

interface Entry<T> {
  value: T
  expires: number
}

const stores = new Map<string, Map<string, Entry<unknown>>>()
const inflight = new Map<string, Promise<unknown>>()
const MAX_ENTRIES = 5000
/** No entry lives longer than this, whatever TTL a caller asks for. */
export const MAX_TTL_MS = 20 * 60 * 60_000
const SWEEP_EVERY_MS = 60_000
let lastSweep = 0

const prefixOf = (key: string) => {
  const i = key.indexOf(':')
  return i < 0 ? '' : key.slice(0, i)
}

function storeFor(key: string) {
  const p = prefixOf(key)
  let s = stores.get(p)
  if (!s) stores.set(p, (s = new Map()))
  return s
}

/** Deletes every expired entry. Runs at most once a minute (O(entries)). */
function sweep(now: number, force = false) {
  if (!force && now - lastSweep < SWEEP_EVERY_MS) return
  lastSweep = now
  for (const s of stores.values()) for (const [k, e] of s) if (e.expires <= now) s.delete(k)
}

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now()
  sweep(now)
  const store = storeFor(key)
  const hit = store.get(key) as Entry<T> | undefined
  if (hit) {
    if (hit.expires > now) return hit.value
    store.delete(key)
  }
  const pending = inflight.get(key) as Promise<T> | undefined
  if (pending) return pending
  const p = load()
    .then((value) => {
      // Delete first so a refreshed key moves to the end (oldest-inserted is evicted first).
      store.delete(key)
      if (store.size >= MAX_ENTRIES) {
        sweep(Date.now(), true)
        if (store.size >= MAX_ENTRIES) {
          const first = store.keys().next().value
          if (first !== undefined) store.delete(first)
        }
      }
      store.set(key, { value, expires: Date.now() + Math.min(ttlMs, MAX_TTL_MS) })
      return value
    })
    .finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

/** For tests: number of entries held in memory (expired or not). */
export function cacheSize(prefix?: string): number {
  if (prefix !== undefined) return stores.get(prefix)?.size ?? 0
  let n = 0
  for (const s of stores.values()) n += s.size
  return n
}

/** For tests: runs the expiry sweep now. */
export function sweepCache(now = Date.now()) {
  sweep(now, true)
}

const clearHooks: Array<() => void> = []
/** Lets modules with their own short-lived state (failure backoffs) reset with the cache in tests. */
export function onClearCache(fn: () => void) {
  clearHooks.push(fn)
}

/** For tests. */
export function clearCache() {
  stores.clear()
  inflight.clear()
  lastSweep = 0
  for (const fn of clearHooks) fn()
}

/** Runs at most `concurrency` promises at a time. */
export function limiter(concurrency: number) {
  let active = 0
  const queue: Array<() => void> = []
  const next = () => {
    if (active >= concurrency) return
    const run = queue.shift()
    if (run) {
      active++
      run()
    }
  }
  return function limit<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      queue.push(() => {
        fn()
          .then(resolve, reject)
          .finally(() => {
            active--
            next()
          })
      })
      next()
    })
  }
}
