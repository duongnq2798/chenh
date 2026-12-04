/**
 * In-memory TTL cache with in-flight coalescing (same approach as apps/exit-plan/src/lib/http.ts).
 * Failures are never cached. Per server instance only; nothing is persisted.
 */

interface Entry<T> {
  value: T
  expires: number
}

const store = new Map<string, Entry<unknown>>()
const inflight = new Map<string, Promise<unknown>>()
const MAX_ENTRIES = 5000

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key) as Entry<T> | undefined
  if (hit && hit.expires > Date.now()) return hit.value
  const pending = inflight.get(key) as Promise<T> | undefined
  if (pending) return pending
  const p = load()
    .then((value) => {
      if (store.size >= MAX_ENTRIES) {
        const first = store.keys().next().value
        if (first !== undefined) store.delete(first)
      }
      store.set(key, { value, expires: Date.now() + ttlMs })
      return value
    })
    .finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

/** For tests. */
export function clearCache() {
  store.clear()
  inflight.clear()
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
