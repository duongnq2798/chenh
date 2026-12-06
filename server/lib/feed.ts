/**
 * The feed: the sponsor's devnet history is the database. Memos are read from the Memo instruction data
 * (not from logs). Premiums are recomputed on read from CoinGecko history; nothing from CoinGecko is onchain.
 */
import { getBase58Encoder, type Address, type Signature } from '@solana/kit'
import { cached, limiter } from './cache'
import { vndPerOzAt, type SeriesPoint } from './coingecko'
import { env } from './env'
import { gap, parseMemo, type Gap, type Kind, type Report } from './gold'
import { serverReportProblems, verifyPathBSignature } from './report'
import { describeRpcError, devnetRpc, getSponsor, MEMO_PROGRAM, vnDay } from './solana'

export interface ChainItem {
  signature: string
  at: string | null
  atMs: number
  path: 'A' | 'B'
  report: Report
}

/** The subset of a getTransaction (encoding json) result this module reads. */
export interface TxJson {
  blockTime?: number | bigint | null
  meta?: { err?: unknown } | null
  transaction: {
    message: {
      accountKeys: string[]
      header: { numRequiredSignatures: number }
      instructions: Array<{ programIdIndex: number; accounts: number[]; data: string }>
    }
  }
}

/** Reads one sponsor transaction. Returns null for anything that is not a valid Chênh report sent by the sponsor. */
export function parseFeedTx(tx: TxJson | null, signature: string, sponsor: string): ChainItem | null {
  if (!tx || tx.meta?.err) return null
  const { accountKeys, header, instructions } = tx.transaction.message
  if (accountKeys[0] !== sponsor) return null
  for (const ix of instructions) {
    if (accountKeys[ix.programIdIndex] !== MEMO_PROGRAM) continue
    let text: string
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(getBase58Encoder().encode(ix.data)))
    } catch {
      continue
    }
    const parsed = parseMemo(text)
    if (!parsed || serverReportProblems(parsed.report).length) continue
    if (parsed.path === 'A') {
      // The reporter must be a signer of this transaction and an account of this memo instruction.
      const idx = accountKeys.indexOf(parsed.report.r)
      if (idx < 0 || idx >= header.numRequiredSignatures || !ix.accounts.includes(idx)) continue
    } else if (!verifyPathBSignature(parsed.report, parsed.signature)) continue
    const bt = tx.blockTime == null ? null : Number(tx.blockTime)
    return {
      signature,
      at: bt === null ? null : new Date(bt * 1000).toISOString(),
      atMs: bt === null ? Date.parse(parsed.report.t) : bt * 1000,
      path: parsed.path,
      report: parsed.report,
    }
  }
  return null
}

/* ---------- chain scan ---------- */

const MAX_PAGES = 3
const PAGE = 1000
/** Valid reports kept per scan (the feed and the daily counts read these). */
const MAX_TX = 200
/** New getTransaction calls per scan. Results (also "not a report") are remembered, so each costs one call. */
const MAX_FETCH_PER_SCAN = 400
const parsedTx = new Map<string, ChainItem | null>()
const rpcLimit = limiter(4)

/** Runs a chain-scan read up to `tries` times; each failure is logged (HTTP status or "timeout", never the RPC URL). */
export async function withRetry<T>(fn: () => Promise<T>, label = 'chain read', tries = 3): Promise<T> {
  let last: unknown
  for (let i = 0; i < tries; i++) {
    try {
      return await fn()
    } catch (e) {
      last = e
      console.error(`${label} failed (attempt ${i + 1} of ${tries}):`, describeRpcError(e))
      await new Promise((r) => setTimeout(r, 500 * 2 ** i))
    }
  }
  throw last
}

/**
 * Anyone can send a devnet transaction that mentions the sponsor address and carries a "chenh:v1" memo, so the
 * candidate list can hold junk. The window is filled with the newest MAX_TX *valid* reports, fetching further
 * candidates (in batches, up to MAX_FETCH_PER_SCAN) while junk takes their place, instead of the newest MAX_TX
 * candidates whatever they turn out to be.
 */
export async function pickReports(
  candidates: string[],
  fetchOne: (sig: string) => Promise<ChainItem | null | undefined>,
  known: Map<string, ChainItem | null> = parsedTx,
): Promise<ChainItem[]> {
  const skipped = new Set<string>()
  let budget = MAX_FETCH_PER_SCAN
  for (;;) {
    const pending: string[] = []
    let valid = 0
    for (const sig of candidates) {
      if (known.has(sig)) {
        if (known.get(sig)) valid++
      } else if (!skipped.has(sig)) pending.push(sig)
      if (valid + pending.length >= MAX_TX) break
    }
    const batch = pending.slice(0, budget)
    if (!batch.length) break
    budget -= batch.length
    await Promise.all(
      batch.map((sig) =>
        rpcLimit(async () => {
          const item = await fetchOne(sig)
          if (item === undefined) return void skipped.add(sig) // not visible yet; try again next scan
          if (known.size > 20_000) known.clear()
          known.set(sig, item)
        }).catch(() => void skipped.add(sig)),
      ),
    )
  }
  const items: ChainItem[] = []
  for (const sig of candidates) {
    const item = known.get(sig)
    if (item) items.push(item)
    if (items.length >= MAX_TX) break
  }
  return items.sort((a, b) => b.atMs - a.atMs)
}

export async function scanChain(): Promise<{ items: ChainItem[]; sponsor: string; fetchedAt: string }> {
  return cached('feed:chain', 30_000, async () => {
    const sponsor = (await getSponsor()).address
    const rpc = devnetRpc()
    const candidates: string[] = []
    let before: Signature | undefined
    for (let page = 0; page < MAX_PAGES; page++) {
      const sigs = await withRetry(
        () =>
          rpc
            .getSignaturesForAddress(sponsor as Address, {
              limit: PAGE,
              commitment: 'confirmed',
              ...(before ? { before } : {}),
            })
            .send(),
        'getSignaturesForAddress',
      )
      for (const s of sigs)
        if (!s.err && typeof s.memo === 'string' && s.memo.includes('chenh:v1')) candidates.push(s.signature)
      if (sigs.length < PAGE) break
      before = sigs[sigs.length - 1].signature
    }
    const items = await pickReports(candidates, async (sig) => {
      const tx = await withRetry(
        () =>
          rpc
            .getTransaction(sig as Signature, {
              encoding: 'json',
              maxSupportedTransactionVersion: 0,
              commitment: 'confirmed',
            })
            .send(),
        'getTransaction',
      )
      if (!tx) return undefined
      return parseFeedTx(tx as unknown as TxJson, sig, sponsor)
    })
    return { items, sponsor, fetchedAt: new Date().toISOString() }
  })
}

/* ---------- recompute and consensus ---------- */

/** Premium per row at the report's observed time; null when CoinGecko history does not cover it. */
export function premiumsFor(report: Report, series: SeriesPoint[] | null): Gap[] | null {
  if (!series) return null
  const p = vndPerOzAt(series, Date.parse(report.t))
  if (!p) return null
  return report.rows.map((row) => gap(row, report.u, p.vndPerOz))
}

export interface Consensus {
  kind: Kind
  area: string | null
  unit: 'luong' | 'chi'
  /**
   * Median sell price. When at least one SGT-verified device reported, only verified votes count: sign-in is free,
   * so votes from addresses without an SGT can be multiplied at will and must not move a verified consensus.
   */
  s: number
  /** Which votes `s` is the median of. */
  basis: 'verified' | 'unverified'
  /** Voters behind `s`: SGT mints when basis is 'verified', else reporter addresses. */
  devices: number
  verifiedDevices: number
  unverifiedReporters: number
}

function median(xs: number[]): number {
  const a = [...xs].sort((x, y) => x - y)
  const m = a.length >> 1
  return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2)
}

/** A shop name with the whole word TEST (any case): smoke tests and fixtures, e.g. "SMOKE TEST". */
const TEST_SHOP = /\bTEST\b/i

/** True for a report from a test shop. The feed marks it `test: true`; the consensus leaves it out. */
export function isTestReport(report: Report): boolean {
  return typeof report.shop === 'string' && TEST_SHOP.test(report.shop)
}

/**
 * Drops items listed in FEED_DENYLIST: comma-separated reporter addresses or transaction signatures, matched whole.
 * Only the feed hides them (the items and the consensus); they stay on chain and still count toward daily limits.
 */
export function visibleItems(items: ChainItem[], raw: string | undefined = env.feedDenylist()): ChainItem[] {
  const deny = new Set(
    (raw ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  )
  if (!deny.size) return items
  return items.filter((i) => !deny.has(i.signature) && !deny.has(i.report.r))
}

/**
 * Today's (UTC+7, by observed time) median sell price per (kind, area, unit).
 * Each SGT mint votes once; reporters without an SGT vote once per address. A reporter who sent any
 * SGT report today votes under that mint. The latest report of each voter counts. Test shops do not vote.
 */
export function consensus(items: ChainItem[], now = Date.now()): Consensus[] {
  const today = vnDay(now)
  const todays = items.filter((i) => vnDay(Date.parse(i.report.t)) === today && !isTestReport(i.report))
  const mintOf = new Map<string, string>()
  for (const i of todays) if (i.report.sgt && !mintOf.has(i.report.r)) mintOf.set(i.report.r, i.report.sgt)
  const groups = new Map<
    string,
    { kind: Kind; area: string | null; unit: 'luong' | 'chi'; votes: Map<string, { s: number; at: number }> }
  >()
  for (const i of todays) {
    const r = i.report
    const mint = r.sgt ?? mintOf.get(r.r)
    const voter = mint ? `sgt:${mint}` : `r:${r.r}`
    for (const row of r.rows) {
      if (row.s === undefined) continue
      const key = `${row.k}|${r.area ?? ''}|${r.u}`
      let g = groups.get(key)
      if (!g) groups.set(key, (g = { kind: row.k, area: r.area ?? null, unit: r.u, votes: new Map() }))
      const prev = g.votes.get(voter)
      if (!prev || prev.at < i.atMs) g.votes.set(voter, { s: row.s, at: i.atMs })
    }
  }
  return [...groups.values()].map((g) => {
    const votes = [...g.votes.entries()]
    const verified = votes.filter(([v]) => v.startsWith('sgt:'))
    const counted = verified.length ? verified : votes
    return {
      kind: g.kind,
      area: g.area,
      unit: g.unit,
      s: median(counted.map(([, v]) => v.s)),
      basis: verified.length ? ('verified' as const) : ('unverified' as const),
      devices: counted.length,
      verifiedDevices: verified.length,
      unverifiedReporters: votes.length - verified.length,
    }
  })
}

/* ---------- daily limits ---------- */

/** Reports per reporter per day (UTC+7). */
export const DAILY_LIMIT = 20
/**
 * Reports the sponsor pays for per day, all reporters together. Sign-in is free (any new keypair gets a session),
 * so the per-reporter limit alone does not bound what the sponsor spends.
 */
export const GLOBAL_DAILY_LIMIT = 500
const recent = new Map<string, { r: string; atMs: number }>()

/**
 * Remembers a send (or a send about to happen) so the limits hold before the next chain scan sees it.
 * Returns false when the signature was already noted (the same signed transaction sent again); the entry is kept.
 */
export function noteSent(signature: string, r: string, atMs = Date.now()): boolean {
  const created = !recent.has(signature)
  if (created) recent.set(signature, { r, atMs })
  const cutoff = Date.now() - 2 * 86_400_000
  for (const [k, v] of recent) if (v.atMs < cutoff) recent.delete(k)
  return created
}

/** Drops a reservation whose transaction never reached the chain. */
export function forgetSent(signature: string) {
  recent.delete(signature)
}

/** For tests. */
export function resetRecent() {
  recent.clear()
}

/** Reports sent today (UTC+7, by block time) by this reporter, or by everyone when `r` is null. */
export function countToday(items: ChainItem[], r: string | null, now = Date.now()): number {
  const today = vnDay(now)
  const seen = new Set<string>()
  let n = 0
  for (const i of items)
    if ((r === null || i.report.r === r) && vnDay(i.atMs) === today) {
      seen.add(i.signature)
      n++
    }
  for (const [sig, v] of recent) if ((r === null || v.r === r) && !seen.has(sig) && vnDay(v.atMs) === today) n++
  return n
}
