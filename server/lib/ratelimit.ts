/** Per-IP token buckets in function memory. Best effort: each server instance has its own buckets. */

interface Bucket {
  tokens: number
  at: number
}

export interface BucketSpec {
  /** Burst size. */
  capacity: number
  /** Tokens added per second. */
  refillPerSec: number
}

export const LIMITS = {
  post: { capacity: 20, refillPerSec: 0.2 },
  read: { capacity: 60, refillPerSec: 1 },
} satisfies Record<string, BucketSpec>

const buckets = new Map<string, Bucket>()
const MAX_KEYS = 10_000

/** Takes one token. Returns 0 when allowed, else the seconds to wait. */
export function take(key: string, spec: BucketSpec, now = Date.now()): number {
  let b = buckets.get(key)
  if (!b) {
    if (buckets.size >= MAX_KEYS) {
      const first = buckets.keys().next().value
      if (first !== undefined) buckets.delete(first)
    }
    b = { tokens: spec.capacity, at: now }
    buckets.set(key, b)
  }
  b.tokens = Math.min(spec.capacity, b.tokens + ((now - b.at) / 1000) * spec.refillPerSec)
  b.at = now
  if (b.tokens >= 1) {
    b.tokens -= 1
    return 0
  }
  return Math.ceil((1 - b.tokens) / spec.refillPerSec)
}

export function resetBuckets() {
  buckets.clear()
}
