/**
 * Pure helpers for Boards (DESIGN §9.7). The server's /api/feed answer carries a few fields beyond
 * docs/CONTRACT.md (`premiums` for every row, `explorer`, `premiumSource`, and `unit`/`basis` on consensus lines,
 * where `area` can be null); these helpers read them defensively, so a missing field never breaks a row.
 */
import { KINDS, type Kind, type Report, type Unit } from '@/shared/gold'
import type { Feed, FeedItem, FeedPremium } from '@/lib/api'

// Untrusted text (other people's shop names)

const CONTROL = /[\u0000-\u001F\u007F-\u009F]/g
/** Bidi overrides and isolates, marks, zero-width characters and the BOM: they can reorder or hide text. */
const INVISIBLE = /[؜​-‏‪-‮⁠-⁩﻿]/g

/** Plain, NFC, single-spaced, at most `max` characters; empty when nothing printable is left. */
export function cleanUntrusted(value: unknown, max = 40): string {
  if (typeof value !== 'string') return ''
  let s = value
  try {
    s = s.normalize('NFC')
  } catch {
    // keep as is
  }
  s = s.replace(CONTROL, ' ').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim()
  return [...s].slice(0, max).join('').trim()
}

// Feed items

/** Kept as an alias: `premiums` and `explorer` are now on FeedItem itself. */
export type FeedItemX = FeedItem

const SIG = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/

/** The devnet explorer link for a feed item: the server's when it points at Solana Explorer, else built here. */
export function explorerUrl(item: { signature: string; explorer?: string }): string | null {
  if (typeof item.explorer === 'string' && item.explorer.startsWith('https://explorer.solana.com/tx/'))
    return item.explorer
  return SIG.test(item.signature) ? `https://explorer.solana.com/tx/${item.signature}?cluster=devnet` : null
}

/** The recomputed premium for one row kind of a report, or null when the server could not compute it. */
export function premiumFor(item: FeedItemX, kind: Kind): FeedPremium | null {
  if (Array.isArray(item.premiums)) {
    const hit = item.premiums.find((p) => p && p.kind === kind)
    if (hit) return hit
  }
  return item.premium && item.premium.kind === kind ? item.premium : null
}

/** The row a feed line leads with: the filtered kind when it is on the board, else the board's first row. */
export function leadKind(item: FeedItem, filter: Kind | null): Kind | null {
  if (filter && item.report.rows.some((r) => r.k === filter)) return filter
  return item.report.rows[0]?.k ?? null
}

/** Newest first by chain time, then by observed time; items with an unreadable time go last. */
export function newestFirst<T extends { at: string | null; report: { t: string } }>(items: readonly T[]): T[] {
  const key = (i: T) => {
    const a = i.at ? Date.parse(i.at) : NaN
    return Number.isNaN(a) ? Date.parse(i.report.t) : a
  }
  return [...items].sort((x, y) => {
    const a = key(x)
    const b = key(y)
    if (Number.isNaN(a)) return 1
    if (Number.isNaN(b)) return -1
    return b - a
  })
}

// Own boards not in the feed yet (PLAN-TOP1 S6)

/** A board this phone sealed: the shape features/sign keeps in 'chenh.sealed' (SealedResult). */
export interface OwnReceipt {
  signature: string
  explorer: string
  path: 'A' | 'B'
  /** The canonical report that was signed, with `r` and, when the server verified one, `sgt`. */
  report: Report
  /** When this phone saw the devnet confirmation (ms since epoch). */
  confirmedAt: number
}

/** After a day a receipt the feed still does not list is no longer called pending (it may have left the page). */
export const PENDING_MAX_AGE_MS = 24 * 3_600_000

const itemTime = (i: { at: string | null; report: { t: string } }) => {
  const a = i.at ? Date.parse(i.at) : NaN
  return Number.isNaN(a) ? Date.parse(i.report.t) : a
}

/**
 * Receipts sealed on this phone that the feed page does not list yet, newest first: confirmed on devnet within the
 * last day, matching the kind filter, and, when the page is full (it may have cut older boards off), no older than
 * the page's oldest row.
 */
export function pendingReceipts<R extends OwnReceipt>(
  receipts: readonly R[],
  items: readonly { signature: string; at: string | null; report: { t: string } }[],
  opts: { kind: Kind | null; limit: number; now: number },
): R[] {
  const listed = new Set(items.map((i) => i.signature))
  const times = items.map(itemTime).filter((t) => !Number.isNaN(t))
  const oldest = items.length >= opts.limit && times.length > 0 ? Math.min(...times) : -Infinity
  return receipts
    .filter(
      (r) =>
        !listed.has(r.signature) &&
        (!opts.kind || r.report.rows.some((row) => row.k === opts.kind)) &&
        opts.now - r.confirmedAt <= PENDING_MAX_AGE_MS &&
        r.confirmedAt >= oldest,
    )
    .sort((a, b) => b.confirmedAt - a.confirmedAt)
}

/**
 * A receipt drawn as a feed row: no chain time and no premium (the server computes those when its feed reads the
 * board), the reporter by address, and Verified Seeker only when the server put an SGT into the signed report.
 */
export function receiptAsFeedItem(r: OwnReceipt): FeedItemX {
  return {
    signature: r.signature,
    at: null,
    path: r.path,
    report: r.report,
    skr: null,
    verifiedSeeker: typeof r.report.sgt === 'string' && r.report.sgt.length > 0,
    premium: null,
    premiums: null,
    explorer: r.explorer,
  }
}

/** Rows from reporters this phone hid (Boards → "Hide this reporter") are left out. */
export function withoutHidden<T extends { report: { r: string } }>(
  items: readonly T[],
  hidden: readonly string[],
): T[] {
  if (hidden.length === 0) return [...items]
  const set = new Set(hidden)
  return items.filter((i) => !set.has(i.report.r))
}

/** When the feed's premiums were computed (they are CoinGecko-derived and expire after 24 h). */
export function premiumComputedAt(feed: Feed): string {
  const src = (feed as Feed & { premiumSource?: { fetchedAt?: unknown } | null }).premiumSource
  return src && typeof src.fetchedAt === 'string' ? src.fetchedAt : feed.fetchedAt
}

// Consensus lines

export interface ConsensusLine {
  kind: Kind
  area: string | null
  unit: Unit | null
  /** Median Bán ra, VND per unit. */
  s: number
  devices: number
  /** 'verified' = counted once per Seeker Genesis Token; 'unverified' = reporter addresses (no Seeker check). */
  basis: 'verified' | 'unverified'
}

const GEOHASH5 = /^[0-9b-hjkmnp-z]{5}$/

/** Consensus lines the screen can state honestly; anything malformed is left out rather than guessed. */
export function consensusLines(feed: Feed): ConsensusLine[] {
  const list = (feed as { consensus?: unknown }).consensus
  if (!Array.isArray(list)) return []
  const out: ConsensusLine[] = []
  for (const raw of list) {
    if (typeof raw !== 'object' || raw === null) continue
    const c = raw as Record<string, unknown>
    if (!KINDS.includes(c.kind as Kind)) continue
    if (typeof c.s !== 'number' || !Number.isFinite(c.s) || c.s <= 0) continue
    if (typeof c.devices !== 'number' || !Number.isInteger(c.devices) || c.devices < 1) continue
    const area = typeof c.area === 'string' && GEOHASH5.test(c.area) ? c.area : null
    const unit = c.unit === 'luong' || c.unit === 'chi' ? c.unit : null
    // Older servers sent no basis: then the count cannot be called "verified".
    const basis = c.basis === 'verified' ? 'verified' : 'unverified'
    out.push({ kind: c.kind as Kind, area, unit, s: Math.round(c.s), devices: c.devices, basis })
  }
  return out
}
