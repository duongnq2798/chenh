/**
 * Pure functions: the rendered text of a Vietnamese gold shop's public price page -> that shop's SJC bar row and its
 * plain 9999 ring row (Mua vào / Bán ra), in full VND per board unit and per lượng, plus the gap to world gold.
 * No network, no clock: gap.mjs fetches, this file only reads text. Tests: extract.test.ts (saved evidence pages).
 *
 * Rule: a value is reported only when the page states it unambiguously. Anything else becomes `missing` with a reason.
 */

export const GRAMS_PER_TROY_OZ = 31.1034768
export const GRAMS_PER_LUONG = 37.5
/** 1 lượng = 37.5 g = 1.205653 troy oz (same constant as shared/gold.ts). */
export const OZ_PER_LUONG = GRAMS_PER_LUONG / GRAMS_PER_TROY_OZ
export const CHI_PER_LUONG = 10
/** SJC bars and 9999 rings are compared with 99.99 % fine gold, as the app does (shared/gold.ts PURITY). */
export const PURITY_9999 = 0.9999
/** Accepted board prices in full VND per unit; copy of shared/gold.ts RANGE_VND. Outside = misread or wrong unit. */
export const RANGE_VND = {
  luong: { min: 30_000_000, max: 400_000_000 },
  chi: { min: 3_000_000, max: 40_000_000 },
}

/**
 * @typedef {'luong' | 'chi'} Unit
 * @typedef {'sjc' | 'ring'} RowKey
 * @typedef {{ board: Unit, money: number, source: 'page' | 'inferred-range', phrases: string[], note?: string }} UnitInfo
 * @typedef {{
 *   label: string | null,
 *   buyRaw: string | null,
 *   sellRaw: string | null,
 *   buy: number | null,
 *   sell: number | null,
 *   buyPerLuong: number | null,
 *   sellPerLuong: number | null,
 *   missing?: string,
 *   note?: string,
 * }} RowRead
 * @typedef {{
 *   shop: string,
 *   ok: boolean,
 *   error?: string,
 *   unit: UnitInfo | null,
 *   pageTime: string | null,
 *   pageTimeNote?: string,
 *   rows: Record<RowKey, RowRead>,
 * }} ShopRead
 */

/** Page text (innerText, or DOM text with tags replaced by "|") -> trimmed cell tokens. */
export function tokenize(text) {
  return String(text)
    .normalize('NFC')
    .replace(/[\u200b\u200c\u200d\ufeff]/g, '')
    .split(/[\n\r\t|]+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

const GROUPED = /^\d{1,3}(?:[.,]\d{3})+$/

/**
 * A price cell -> integer as printed (thousand separators "." or "," removed), or null when the cell is not a price.
 * Mixed separators ("3,794.976") are a decimal, never a shop price, so they are rejected. Plain digits (BTMC prints
 * "13320") only count when the shop config says so.
 */
export function parsePrice(token, plainDigits = false) {
  if (GROUPED.test(token)) {
    if (token.includes('.') && token.includes(',')) return null
    return Number(token.replace(/[.,]/g, ''))
  }
  if (plainDigits && /^\d{3,6}$/.test(token)) return Number(token)
  return null
}

/**
 * Reads up to two prices (Mua vào, Bán ra) that follow the label at index i. Before the first price only `between`
 * tokens may appear (purity, unit, row time, label continuation); after it only `after` tokens (change lines).
 * A `blank` token ("-", "Liên hệ") stands for a side the page leaves empty.
 */
export function readRow(tokens, i, { between = [], after = [], blank = [], plainDigits = false } = {}) {
  const raws = []
  const vals = []
  let skipped = 0
  for (let j = i + 1; j < tokens.length && vals.length < 2; j++) {
    const t = tokens[j]
    const v = parsePrice(t, plainDigits)
    if (v !== null) {
      raws.push(t)
      vals.push(v)
    } else if (blank.some((r) => r.test(t))) {
      raws.push(null)
      vals.push(null)
    } else if (vals.length === 0 && skipped < 4 && between.some((r) => r.test(t))) {
      skipped++
    } else if (vals.length > 0 && after.some((r) => r.test(t))) {
      // a change line between Mua vào and Bán ra
    } else {
      break
    }
  }
  return { buyRaw: raws[0] ?? null, sellRaw: raws[1] ?? null, buy: vals[0] ?? null, sell: vals[1] ?? null }
}

function findIndex(tokens, re, from = 0, to = tokens.length) {
  for (let i = from; i < to; i++) if (re.test(tokens[i])) return i
  return -1
}

/** "(Đơn vị: ngàn đồng/lượng)" -> { money: 1000, board: 'luong' }. Null parts when the phrase does not say. */
export function readUnitPhrase(phrase) {
  const p = String(phrase).normalize('NFC').toLowerCase()
  const thousand = /ngàn|nghìn|x\s*1[.,]?000\s*đ|1\s*=\s*1[.,]000/u.test(p)
  const chi = /chỉ/u.test(p)
  const luong = /lượng/u.test(p)
  return { money: thousand ? 1000 : 1, board: chi && !luong ? 'chi' : luong && !chi ? 'luong' : null }
}

/** Board unit from the size of the numbers alone: the one unit where every value lands in RANGE_VND, else null. */
export function inferBoardUnit(values, money) {
  const fits = /** @type {Unit[]} */ (['luong', 'chi']).filter((u) =>
    values.every((v) => v * money >= RANGE_VND[u].min && v * money <= RANGE_VND[u].max),
  )
  return values.length > 0 && fits.length === 1 ? fits[0] : null
}

const PURITY_CELL = /^\d{2,3}(?:\.\d{1,2})?$/
const KARAT_CELL = /^\(\d{2}k\)$/iu

/**
 * Per-shop page layout. `scope` cuts the gold price table out of the page (start/end tokens, both inclusive);
 * `unit` finds the unit line(s) inside it; `pageTime` captures the page's own update stamp, as printed.
 */
export const SHOPS = {
  pnj: {
    name: 'PNJ',
    url: 'https://giavang.pnj.com.vn/',
    scope: { start: /^bảng giá vàng$/iu, end: /^lịch sử giá vàng/iu },
    unit: { phrase: /^\(?đơn vị:\s*(?:ngàn|nghìn) đồng\s*\/\s*(?:lượng|chỉ)\)?$/iu },
    pageTime: /giá vàng ngày:\s*(\d{2}\/\d{2}\/\d{4}\s+\d{1,2}:\d{2}(?::\d{2})?)/iu,
    sjc: { label: /^SJC$/u, from: 'first "SJC" row (TPHCM; the other regions repeat it)' },
    ring: { label: /^Nhẫn Trơn PNJ 999\.9$/iu },
  },
  doji: {
    name: 'DOJI',
    url: 'https://giavang.doji.vn/',
    scope: { start: /^BẢNG GIÁ VÀNG DOJI$/iu, end: /^đơn vị:/iu },
    unit: { phrase: /^đơn vị:\s*nghìn vnd\s*\/\s*(?:chỉ|lượng)$/iu },
    pageTime: /cập nhật\s+(\d{1,2}:\d{2}\s+ngày\s+\d{2}\/\d{2}\/\d{4})/iu,
    // SOURCES.md (doji-web-2026-12-05-0902): two loads a minute apart showed 16:01 and 16:02 with identical prices.
    pageTimeNote: 'this stamp follows the page load time, not the time prices last changed',
    sjc: { label: /^VÀNG MIẾNG SJC$/iu },
    ring: { label: /^NHẪN TRÒN 9999\b/iu },
  },
  phuquy: {
    name: 'Phú Quý',
    url: 'https://phuquygroup.vn/',
    scope: { start: /giá vàng cập nhật lần cuối/iu, end: /đơn giá trên đã bao gồm thuế/iu },
    unit: { phrase: /^\(vnđ\s*\/\s*(?:chỉ|lượng)\)$/iu },
    pageTime: /cập nhật lần cuối lúc\s+(\d{1,2}:\d{2}\s+\d{2}\/\d{2}\/\d{4})/iu,
    sjc: { label: /^Vàng miếng SJC$/iu },
    ring: { label: /^Nhẫn tròn Phú Quý 999\.9$/iu },
  },
  btmh: {
    name: 'Bảo Tín Mạnh Hải',
    url: 'https://baotinmanhhai.vn/bang-gia-vang',
    scope: { start: /^giá vàng hôm nay$/iu, end: /đơn vị tính \(đvt\):/iu },
    unit: { money: /^đơn giá \(nghìn vnđ\)$/iu, weight: /đơn vị tính \(đvt\):\s*(?:chỉ|lượng)/iu },
    pageTime: /cập nhật lúc\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})/iu,
    between: [PURITY_CELL],
    sjc: { label: /^Vàng miếng SJC\b/iu },
    ring: { label: /nhẫn tròn/iu },
  },
  mihong: {
    name: 'Mi Hồng',
    url: 'https://mihong.vn/gia-vang-trong-nuoc',
    scope: { start: /^giá vàng hiện tại$/iu, end: /^biểu đồ vàng trong nước/iu },
    unit: { phrase: /^vnd\s*\/\s*(?:chỉ|lượng)$/iu },
    pageTime: /(\d{2}\/\d{2}\/\d{4}\s+\d{1,2}:\d{2})/u,
    between: [/^vnd\s*\/\s*(?:chỉ|lượng)$/iu, /^\d{2}\/\d{2}\/\d{4}\s+\d{1,2}:\d{2}$/u],
    after: [/^[▲▼]/u, /^0, \(0%\)$/u],
    blank: [/^-$/u],
    sjc: { label: /^SJC$/u },
    ring: { label: /nhẫn/iu, absent: 'the page has no ring (nhẫn) row; its "999" row is 99.9 %, not a 9999 ring' },
  },
  ngoctham: {
    name: 'Ngọc Thẩm',
    url: 'https://ngoctham.com/bang-gia-vang/',
    scope: { start: /^đơn vị tính\b/iu, end: /^hỗ trợ khách hàng$/iu },
    unit: { phrase: /^đơn vị tính\s+vnd\s*\/\s*(?:chỉ|lượng)$/iu },
    pageTime: /cập nhật ngày\s+(\d{2}\/\d{2}\/\d{4}\s+\d{1,2}:\d{2}(?:\s*[AP]M)?)/iu,
    sjc: { label: /^Vàng Miếng SJC\b/iu },
    ring: {
      label: /^Nhẫn Trơn 24K$/iu,
      note: 'the label says 24K and states no purity (no 9999); compared with 99.99 % world gold like the other rings',
    },
  },
  sjc: {
    name: 'SJC',
    url: 'https://sjc.com.vn/gia-vang-online',
    scope: { start: /cập nhật lúc/iu, end: /^nữ trang 99,99%$/iu },
    unit: { phrase: /^đơn vị tính:\s*vnđ\s*\/\s*(?:lượng|chỉ)$/iu },
    pageTime: /cập nhật lúc:\s*(\d{1,2}:\d{2}\s+\d{2}\/\d{2}\/\d{4})/iu,
    sjc: { label: /^VÀNG SJC 1L, 10L, 1KG$/iu, from: 'first SJC row (the 5 chỉ and small-bar rows are later)' },
    ring: { label: /^VÀNG NHẪN SJC 99,99%/iu, from: 'first ring row (1, 2, 5 chỉ)' },
  },
  btmc: {
    name: 'Bảo Tín Minh Châu',
    url: 'https://btmc.vn/',
    scope: { start: /^BẢNG GIÁ VÀNG BTMC$/iu, end: /cập nhật lúc .*đvt/iu },
    // "ĐVT 1 = 1.000 VNĐ": thousand đồng; the table prints no weight unit, so it is inferred from the size of the numbers.
    unit: { money: /đvt\s*1\s*=\s*1\.000\s*vnđ/iu, inferWeight: true },
    pageTime: /cập nhật lúc\s+(\d{2}\/\d{2}\/\d{4}\s+\d{1,2}:\d{2})/iu,
    plainDigits: true,
    between: [/^(?:bảo tín )?minh châu$/iu, PURITY_CELL, KARAT_CELL],
    blank: [/^liên hệ$/iu],
    sjc: { label: /^VÀNG MIẾNG SJC$/iu },
    ring: { label: /^NHẪN TRÒN TRƠN\b/iu },
  },
}

/** True when the text is a bot-check interstitial instead of the price page. We never try to get past one. */
export function isBotCheck(text) {
  return /performing security verification|verify you are human|checking your browser|just a moment\.\.\./iu.test(
    String(text),
  )
}

function emptyRow(missing) {
  return {
    label: null,
    buyRaw: null,
    sellRaw: null,
    buy: null,
    sell: null,
    buyPerLuong: null,
    sellPerLuong: null,
    missing,
  }
}

/**
 * Reads one shop's page text.
 * @param {keyof typeof SHOPS} shopId
 * @param {string} text
 * @returns {ShopRead}
 */
export function extractShop(shopId, text) {
  const cfg = SHOPS[shopId]
  if (!cfg) throw new Error(`unknown shop ${shopId}`)
  /** @param {string} error @returns {ShopRead} */
  const fail = (error) => ({
    shop: shopId,
    ok: false,
    error,
    unit: null,
    pageTime: null,
    rows: { sjc: emptyRow(error), ring: emptyRow(error) },
  })
  if (isBotCheck(text)) return fail('the site showed a bot-check page instead of prices (not bypassed)')

  const all = tokenize(text)
  const start = findIndex(all, cfg.scope.start)
  if (start < 0) return fail('price table not found (its heading is missing)')
  const endAt = findIndex(all, cfg.scope.end, start + 1)
  const end = endAt < 0 ? all.length : endAt + 1
  const tokens = all.slice(start, end)
  const scopeText = tokens.join('\n')

  const timeMatch = cfg.pageTime.exec(scopeText)
  const pageTime = timeMatch ? timeMatch[1].replace(/\s+/g, ' ') : null

  const opts = { between: cfg.between, after: cfg.after, blank: cfg.blank, plainDigits: cfg.plainDigits }
  /** @type {Record<RowKey, ReturnType<typeof readRow> & { label: string | null, missing?: string }>} */
  const raw = /** @type {any} */ ({})
  for (const key of /** @type {RowKey[]} */ (['sjc', 'ring'])) {
    const def = cfg[key]
    const i = findIndex(tokens, def.label)
    if (i < 0) {
      raw[key] = {
        label: null,
        buyRaw: null,
        sellRaw: null,
        buy: null,
        sell: null,
        missing: def.absent ?? 'row not found on the page',
      }
      continue
    }
    raw[key] = { label: tokens[i], ...readRow(tokens, i, opts) }
  }

  // Unit: from the page's own unit line(s); BTMC's weight unit alone is inferred from the numbers.
  /** @type {UnitInfo | null} */
  let unit = null
  if (cfg.unit.phrase) {
    const t = tokens.find((x) => cfg.unit.phrase.test(x))
    if (!t) return fail('unit line not found')
    const u = readUnitPhrase(t)
    if (!u.board) return fail(`unit line does not say chỉ or lượng: "${t}"`)
    unit = { board: u.board, money: u.money, source: 'page', phrases: [t] }
  } else {
    const moneyTok = tokens.find((x) => cfg.unit.money.test(x))
    if (!moneyTok) return fail('unit line (money) not found')
    const money = readUnitPhrase(moneyTok).money
    if (cfg.unit.weight) {
      const weightTok = tokens.find((x) => cfg.unit.weight.test(x))
      if (!weightTok) return fail('unit line (weight) not found')
      const board = readUnitPhrase(weightTok.replace(/^.*đơn vị tính/iu, '')).board
      if (!board) return fail(`unit line does not say chỉ or lượng: "${weightTok}"`)
      unit = { board, money, source: 'page', phrases: [moneyTok, weightTok] }
    } else {
      const values = [raw.sjc, raw.ring].flatMap((r) => [r.buy, r.sell]).filter((v) => typeof v === 'number')
      const board = inferBoardUnit(values, money)
      if (!board) return fail('the page prints no weight unit and the numbers do not settle it')
      unit = {
        board,
        money,
        source: 'inferred-range',
        phrases: [moneyTok],
        note: `no weight unit printed; per ${board === 'chi' ? 'chỉ' : 'lượng'} is the only reading inside the app's price range (shared/gold.ts RANGE_VND)`,
      }
    }
  }

  const perLuong = unit.board === 'chi' ? CHI_PER_LUONG : 1
  const range = RANGE_VND[unit.board]
  /** @type {Record<RowKey, RowRead>} */
  const rows = /** @type {any} */ ({})
  for (const key of /** @type {RowKey[]} */ (['sjc', 'ring'])) {
    const r = raw[key]
    if (r.missing) {
      rows[key] = emptyRow(r.missing)
      continue
    }
    const buy = r.buy === null ? null : r.buy * unit.money
    const sell = r.sell === null ? null : r.sell * unit.money
    const out = {
      label: r.label,
      buyRaw: r.buyRaw,
      sellRaw: r.sellRaw,
      buy,
      sell,
      buyPerLuong: buy === null ? null : buy * perLuong,
      sellPerLuong: sell === null ? null : sell * perLuong,
    }
    const outOfRange = [buy, sell].filter((v) => v !== null && (v < range.min || v > range.max))
    if (buy === null && sell === null) rows[key] = { ...emptyRow('the row prints no price'), label: r.label }
    else if (outOfRange.length)
      rows[key] = { ...emptyRow(`price ${outOfRange[0]} is outside the range for one ${unit.board}`), label: r.label }
    else if (buy !== null && sell !== null && buy > sell)
      rows[key] = { ...emptyRow('Mua vào is above Bán ra'), label: r.label }
    else if (sell === null) rows[key] = { ...out, missing: 'Bán ra is blank on the page (Mua vào only)' }
    else if (buy === null) rows[key] = { ...out, missing: 'Mua vào is blank on the page (Bán ra only)' }
    else rows[key] = out
    if (cfg[key].note && rows[key].label) rows[key].note = cfg[key].note
  }
  const ok = Object.values(rows).some((r) => r.sell !== null || r.buy !== null)
  return { shop: shopId, ok, unit, pageTime, ...(cfg.pageTimeNote ? { pageTimeNote: cfg.pageTimeNote } : {}), rows }
}

/** World value of one lượng of 99.99 % gold, VND, from VND per troy oz (shared/gold.ts worldValue for sjc/nhan9999). */
export function worldPerLuong9999(vndPerOz) {
  return vndPerOz * OZ_PER_LUONG * PURITY_9999
}

const round2 = (x) => Math.round(x * 100) / 100

/**
 * The gap for one row, per lượng. Same formulas as shared/gold.ts gap(): premium = Bán ra - world (% of world),
 * sell-back loss = Bán ra - Mua vào (% of Bán ra), break-even = Bán ra / Mua vào - 1. Null where a side is missing.
 * VND rounded to the đồng, percentages to 0.01.
 */
export function computeGap(row, vndPerOz) {
  const world = worldPerLuong9999(vndPerOz)
  const s = row.sellPerLuong
  const b = row.buyPerLuong
  return {
    worldPerLuong: Math.round(world),
    premiumVnd: s === null ? null : Math.round(s - world),
    premiumPct: s === null ? null : round2((s / world - 1) * 100),
    buyVsWorldVnd: b === null ? null : Math.round(b - world),
    buyVsWorldPct: b === null ? null : round2((b / world - 1) * 100),
    sellBackLossVnd: s === null || b === null ? null : s - b,
    sellBackLossPct: s === null || b === null ? null : round2((1 - b / s) * 100),
    breakEvenPct: s === null || b === null ? null : round2((s / b - 1) * 100),
  }
}
