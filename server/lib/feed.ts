/**
 * The feed: the sponsor's devnet history is the database. Memos are read from the Memo instruction data
 * (not from logs). Premiums are recomputed on read from CoinGecko history; nothing from CoinGecko is onchain.
 */
import { getBase58Encoder, type Address, type Signature } from '@solana/kit'
import { cached, limiter } from './cache'
import { vndPerOzAt, type SeriesPoint } from './coingecko'
import { gap, parseMemo, type Gap, type Kind, type Report } from './gold'
import { verifyPathBSignature } from './report'
import { devnetRpc, getSponsor, MEMO_PROGRAM, vnDay } from './solana'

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
    if (!parsed) continue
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
const MAX_TX = 200
const parsedTx = new Map<string, ChainItem | null>()
const rpcLimit = limiter(4)

async function withRetry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  let last: unknown
  for (let i = 0; i < tries; i++) {
    try {
      return await fn()
    } catch (e) {
      last = e
      await new Promise((r) => setTimeout(r, 500 * 2 ** i))
    }
  }
  throw last
}

export async function scanChain(): Promise<{ items: ChainItem[]; sponsor: string; fetchedAt: string }> {
  return cached('feed:chain', 30_000, async () => {
    const sponsor = (await getSponsor()).address
    const rpc = devnetRpc()
    const candidates: string[] = []
    let before: Signature | undefined
    for (let page = 0; page < MAX_PAGES; page++) {
      const sigs = await withRetry(() =>
        rpc
          .getSignaturesForAddress(sponsor as Address, {
            limit: PAGE,
            commitment: 'confirmed',
            ...(before ? { before } : {}),
          })
          .send(),
      )
      for (const s of sigs)
        if (!s.err && typeof s.memo === 'string' && s.memo.includes('chenh:v1')) candidates.push(s.signature)
      if (sigs.length < PAGE) break
      before = sigs[sigs.length - 1].signature
    }
    const wanted = candidates.slice(0, MAX_TX)
    await Promise.all(
      wanted
        .filter((sig) => !parsedTx.has(sig))
        .map((sig) =>
          rpcLimit(async () => {
            const tx = await withRetry(() =>
              rpc
                .getTransaction(sig as Signature, {
                  encoding: 'json',
                  maxSupportedTransactionVersion: 0,
                  commitment: 'confirmed',
                })
                .send(),
            )
            if (!tx) return // not visible yet; try again next scan
            if (parsedTx.size > 20_000) parsedTx.clear()
            parsedTx.set(sig, parseFeedTx(tx as unknown as TxJson, sig, sponsor))
          }).catch(() => undefined),
        ),
    )
    const items = wanted
      .map((s) => parsedTx.get(s))
      .filter((x): x is ChainItem => !!x)
      .sort((a, b) => b.atMs - a.atMs)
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
  s: number
  /** Voters: one per SGT mint, plus one per reporter without an SGT. */
  devices: number
  verifiedDevices: number
  unverifiedReporters: number
}

function median(xs: number[]): number {
  const a = [...xs].sort((x, y) => x - y)
  const m = a.length >> 1
  return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2)
}

/**
 * Today's (UTC+7, by observed time) median sell price per (kind, area, unit).
 * Each SGT mint votes once; reporters without an SGT vote once per address. A reporter who sent any
 * SGT report today votes under that mint. The latest report of each voter counts.
 */
export function consensus(items: ChainItem[], now = Date.now()): Consensus[] {
  const today = vnDay(now)
  const todays = items.filter((i) => vnDay(Date.parse(i.report.t)) === today)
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
    const voters = [...g.votes.keys()]
    return {
      kind: g.kind,
      area: g.area,
      unit: g.unit,
      s: median([...g.votes.values()].map((v) => v.s)),
      devices: voters.length,
      verifiedDevices: voters.filter((v) => v.startsWith('sgt:')).length,
      unverifiedReporters: voters.filter((v) => v.startsWith('r:')).length,
    }
  })
}

/* ---------- per-reporter daily limit ---------- */

export const DAILY_LIMIT = 20
const recent = new Map<string, { r: string; atMs: number }>()

/** Remembers a send so the limit holds before the next chain scan sees it. */
export function noteSent(signature: string, r: string, atMs = Date.now()) {
  recent.set(signature, { r, atMs })
  const cutoff = Date.now() - 2 * 86_400_000
  for (const [k, v] of recent) if (v.atMs < cutoff) recent.delete(k)
}

/** Reports sent today (UTC+7, by block time) by this reporter, from the chain plus recent sends. */
export function countToday(items: ChainItem[], r: string, now = Date.now()): number {
  const today = vnDay(now)
  const seen = new Set<string>()
  let n = 0
  for (const i of items)
    if (i.report.r === r && vnDay(i.atMs) === today) {
      seen.add(i.signature)
      n++
    }
  for (const [sig, v] of recent) if (v.r === r && !seen.has(sig) && vnDay(v.atMs) === today) n++
  return n
}
