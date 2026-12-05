// Daily gap: Vietnamese gold shop prices vs world gold (CoinGecko XAU through the Chênh server), for posts.
//
// usage: node tools/daily-gap/gap.mjs [--date YYYY-MM-DD] [--out DIR] [--only pnj,doji,...] [--shots]
//
// --shots also saves a JPEG of each page from the same load as its text (DIR/<date>/<shop>.jpg, with its SHA-256 in
// the JSON), the evidence tools/seed/ needs before a board is signed onto devnet.
//
// Back to back: (a) GET /api/gold/ref, (b) each shop's public price page in headless Edge (document.body.innerText),
// (c) /api/gold/ref again, only to record how far world gold moved meanwhile. Writes DIR/<date>.json, DIR/<date>.md and
// the raw evidence (page text and ref responses) in DIR/<date>/. Default DIR: <workspace>/marketing/chenh/daily, date:
// today in Vietnam (UTC+7). Nothing is posted or sent anywhere.
import { createHash } from 'node:crypto'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { openEdge } from './edge.mjs'
import { computeGap, extractShop, isBotCheck, OZ_PER_LUONG, SHOPS, tokenize, worldPerLuong9999 } from './extract.mjs'

const REF_URL = 'https://chenh-api.vercel.app/api/gold/ref'
const HERE = dirname(fileURLToPath(import.meta.url))
const ROW_NAMES = { sjc: 'SJC bar / Vàng miếng SJC', ring: 'Plain ring 9999 / Nhẫn trơn 9999' }

function parseArgs(argv) {
  const out = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--date' || a === '--out' || a === '--only') out[a.slice(2)] = argv[++i]
    else if (a === '--shots') out.shots = true
    else throw new Error(`unknown argument ${a}`)
  }
  return out
}

/** Calendar date in Vietnam (UTC+7, no daylight saving). */
function vnDate(d) {
  return new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10)
}

async function fetchRef() {
  const fetchedAt = new Date().toISOString()
  const res = await fetch(REF_URL, { signal: AbortSignal.timeout(30_000), headers: { accept: 'application/json' } })
  if (!res.ok) throw new Error(`${REF_URL} answered ${res.status}`)
  const data = await res.json()
  if (!(data.vndPerOz > 0) || !(data.vndPerLuong > 0) || typeof data.at !== 'string')
    throw new Error('ref has no vndPerOz / vndPerLuong / at')
  // The two must agree (1 lượng = 1.205653 oz); otherwise the server changed meaning and we stop.
  if (Math.abs(data.vndPerLuong / (data.vndPerOz * OZ_PER_LUONG) - 1) > 1e-6)
    throw new Error('ref vndPerLuong != vndPerOz x oz/lượng')
  return { data, fetchedAt }
}

const vnd = (n) => (n === null || n === undefined ? '–' : Math.round(n).toLocaleString('vi-VN'))
const pct = (n) =>
  n === null || n === undefined
    ? '–'
    : `${n.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
const signed = (n, s) => (n === null || n === undefined ? '–' : `${n > 0 ? '+' : ''}${s}`)
const hhmmUtc = (iso) => (iso ? `${iso.slice(11, 16)} UTC` : '–')

/** Lowest and highest value of one field across the shops that have it, with every shop at that value (ties kept). */
function extremes(rows, field) {
  const have = rows.filter((r) => typeof r.row[field] === 'number')
  if (!have.length) return null
  const vals = have.map((r) => r.row[field])
  const at = (v) => ({ value: v, shops: have.filter((r) => r.row[field] === v).map((r) => r.shop) })
  return { min: at(Math.min(...vals)), max: at(Math.max(...vals)) }
}

function summarize(shops, key) {
  const rows = shops
    .map((s) => ({ shop: s.id, row: s.rows?.[key] }))
    .filter((r) => r.row && typeof r.row.premiumVnd === 'number')
  if (!rows.length) return null
  return {
    shops: rows.map((r) => r.shop),
    sellPerLuong: extremes(rows, 'sellPerLuong'),
    premiumVnd: extremes(rows, 'premiumVnd'),
    premiumPct: extremes(rows, 'premiumPct'),
    sellBackLossVnd: extremes(rows, 'sellBackLossVnd'),
    sellBackLossPct: extremes(rows, 'sellBackLossPct'),
  }
}

function markdown(report) {
  const w = report.world
  const lines = []
  lines.push(`# Chênh: giá vàng trong nước so với thế giới / Vietnam shop gold vs world gold, ${report.date}`)
  lines.push('')
  lines.push(
    `Thế giới / World: **${vnd(w.vndPerLuong9999)} ₫/lượng** (vàng 99,99%; CoinGecko XAU qua ${w.url}, dữ liệu lúc / data at ${w.at}, lấy lúc / fetched ${w.fetchedAt}). ` +
      `Fine gold ${vnd(w.vndPerLuongFine)} ₫/lượng, ${w.usdPerOz.toFixed(2)} USD/oz, 24h ${w.change24hPct >= 0 ? '+' : ''}${w.change24hPct.toFixed(2)}%.`,
  )
  if (report.worldAfter && !report.worldAfter.error)
    lines.push(
      `World again after the shops / Thế giới lấy lại sau khi đọc các trang: ${vnd(report.worldAfter.vndPerLuong9999)} ₫/lượng at ${report.worldAfter.at} (${report.worldAfter.driftPct >= 0 ? '+' : ''}${report.worldAfter.driftPct.toFixed(3)}%).`,
    )
  lines.push('')
  lines.push(
    '| Cửa hàng / Shop | Loại / Row | Mua vào / Buy (₫/lượng) | Bán ra / Sell (₫/lượng) | Chênh vs thế giới / Premium | Lỗ khi bán lại / Sell-back loss | Giờ trên trang / Page time | Lấy lúc / Fetched |',
  )
  lines.push('| --- | --- | ---: | ---: | ---: | ---: | --- | --- |')
  for (const s of report.shops) {
    for (const key of ['sjc', 'ring']) {
      const r = s.rows?.[key]
      if (!r || (r.buyPerLuong === null && r.sellPerLuong === null)) continue
      const label = `${key === 'sjc' ? 'SJC' : 'Nhẫn / Ring'}: ${r.label}${s.unit?.source === 'inferred-range' ? ' ¹' : ''}`
      lines.push(
        `| ${s.name} | ${label} | ${vnd(r.buyPerLuong)} | ${vnd(r.sellPerLuong)} | ${signed(r.premiumVnd, vnd(r.premiumVnd))} (${signed(r.premiumPct, pct(r.premiumPct))}) | ${vnd(r.sellBackLossVnd)} (${pct(r.sellBackLossPct)}) | ${s.pageTime ?? '–'} | ${hhmmUtc(s.fetchedAt)} |`,
      )
    }
  }
  lines.push('')
  if (report.missing.length) {
    lines.push('**Thiếu / Missing** (không đoán / never guessed):')
    lines.push('')
    for (const m of report.missing) lines.push(`- ${m.name}${m.row ? `, ${ROW_NAMES[m.row]}` : ''}: ${m.reason}`)
    lines.push('')
  }
  const notes = []
  if (report.shops.some((s) => s.unit?.source === 'inferred-range'))
    notes.push(
      '¹ The page prints "ĐVT 1 = 1.000 VNĐ" but no weight unit; per chỉ is the only reading inside the app\'s price range (per lượng would be about a tenth of world gold). / Trang không ghi đơn vị khối lượng; chỉ có cách đọc "mỗi chỉ" là hợp lý.',
    )
  for (const s of report.shops) {
    if (s.pageTimeNote?.includes(';'))
      notes.push(`${s.name}, page time: ${s.pageTimeNote.split('; ').slice(1).join('; ')}`)
    for (const key of ['sjc', 'ring'])
      if (s.rows?.[key]?.note) notes.push(`${s.name}, ${s.rows[key].label}: ${s.rows[key].note}`)
  }
  if (notes.length) {
    lines.push('**Ghi chú / Notes:**')
    lines.push('')
    for (const n of notes) lines.push(`- ${n}`)
  }
  lines.push('')
  lines.push(
    'Cách tính / Method: chênh = Bán ra − thế giới (% của thế giới); lỗ khi bán lại = Bán ra − Mua vào (% của Bán ra). 1 lượng = 37,5 g = 1,205653 oz; 1 chỉ = 1/10 lượng. Thế giới tính cho vàng 99,99% như trong app Chênh. ' +
      'Premium = sell − world (% of world); sell-back loss = sell − buy (% of sell). Giờ trên trang là giờ cửa hàng ghi (giờ Việt Nam) / page time as printed by the shop.',
  )
  lines.push('')
  lines.push(
    'Chỉ mô tả giá niêm yết, không phải lời khuyên đầu tư / Describes posted prices only; not investment advice. Data provided by CoinGecko (https://www.coingecko.com/en/api).',
  )
  lines.push('')
  lines.push(`Bằng chứng / Evidence: ${report.evidenceDir}/ (page text and world responses as fetched).`)
  lines.push('')
  return lines.join('\n')
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const date = args.date ?? vnDate(new Date())
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('--date must be YYYY-MM-DD')
  const outDir = resolve(args.out ?? join(HERE, '../../../../marketing/chenh/daily'))
  const evDir = join(outDir, date)
  mkdirSync(evDir, { recursive: true })
  const only = args.only ? args.only.split(',').map((s) => s.trim()) : Object.keys(SHOPS)
  for (const id of only) if (!SHOPS[id]) throw new Error(`unknown shop ${id}`)

  // (a) world gold first
  const ref = await fetchRef()
  writeFileSync(
    join(evDir, 'world-ref-before.json'),
    JSON.stringify({ url: REF_URL, fetchedAt: ref.fetchedAt, body: ref.data }, null, 2),
  )
  const vndPerOz = ref.data.vndPerOz
  console.log(`world ${Math.round(worldPerLuong9999(vndPerOz))} VND/lượng (99.99%), data at ${ref.data.at}`)

  // (b) each shop page, one browser, one tab per page
  const shops = []
  const missing = []
  const edge = await openEdge()
  try {
    for (const id of only) {
      const cfg = SHOPS[id]
      const base = { id, name: cfg.name, url: cfg.url }
      try {
        const page = await edge.grab(cfg.url, {
          stopEarly: isBotCheck,
          ready: (text) => tokenize(text).some((t) => cfg.sjc.label.test(t)),
          screenshot: Boolean(args.shots),
        })
        let shot
        if (page.shot) {
          const file = join(evDir, `${id}.jpg`)
          writeFileSync(file, page.shot)
          shot = {
            file: relative(outDir, file).replace(/\\/g, '/'),
            sha256: createHash('sha256').update(page.shot).digest('hex'),
            takenAt: page.shotAt,
          }
        }
        const evidence = join(evDir, `${id}.txt`)
        writeFileSync(
          evidence,
          [
            `URL: ${cfg.url}`,
            `Final URL: ${page.finalUrl}`,
            `Page load started (UTC): ${page.loadedAt}`,
            `Text taken (UTC): ${page.textAt}`,
            'Captured by apps/chenh/tools/daily-gap/gap.mjs: headless Edge over CDP, desktop 1440x2000, document.body.innerText.',
            '',
            page.text,
          ].join('\n'),
        )
        const read = extractShop(id, page.text)
        const rows = {}
        for (const key of ['sjc', 'ring']) {
          const r = read.rows[key]
          rows[key] = { ...r, ...computeGap(r, vndPerOz) }
          if (!read.error && r.missing) missing.push({ shop: id, name: cfg.name, row: key, reason: r.missing })
        }
        if (read.error) missing.push({ shop: id, name: cfg.name, row: null, reason: read.error })
        shops.push({
          ...base,
          finalUrl: page.finalUrl,
          loadedAt: page.loadedAt,
          fetchedAt: page.textAt,
          pageTime: read.pageTime,
          pageTimeNote: [
            'as printed on the page (shop clock, Vietnam time unless the page says otherwise)',
            read.pageTimeNote,
          ]
            .filter(Boolean)
            .join('; '),
          unit: read.unit,
          evidence: relative(outDir, evidence).replace(/\\/g, '/'),
          ...(shot ? { shot } : {}),
          ...(read.error ? { error: read.error } : {}),
          rows,
        })
        console.log(
          `${id}: ${read.error ?? `sjc ${rows.sjc.sellPerLuong ?? '-'} ring ${rows.ring.sellPerLuong ?? '-'}`}`,
        )
      } catch (e) {
        const reason = `page could not be loaded: ${e instanceof Error ? e.message : String(e)}`
        missing.push({ shop: id, name: cfg.name, row: null, reason })
        shops.push({ ...base, error: reason, rows: null })
        console.log(`${id}: ${reason}`)
      }
    }
  } finally {
    edge.close()
  }

  // (c) world gold again, to show how much it moved while the pages loaded
  let worldAfter = null
  try {
    const ref2 = await fetchRef()
    writeFileSync(
      join(evDir, 'world-ref-after.json'),
      JSON.stringify({ url: REF_URL, fetchedAt: ref2.fetchedAt, body: ref2.data }, null, 2),
    )
    worldAfter = {
      fetchedAt: ref2.fetchedAt,
      at: ref2.data.at,
      vndPerOz: ref2.data.vndPerOz,
      vndPerLuong9999: Math.round(worldPerLuong9999(ref2.data.vndPerOz)),
      driftPct: Math.round((ref2.data.vndPerOz / vndPerOz - 1) * 100_000) / 1000,
    }
  } catch (e) {
    worldAfter = { error: e instanceof Error ? e.message : String(e) }
  }

  const report = {
    date,
    generatedAt: new Date().toISOString(),
    tool: 'apps/chenh/tools/daily-gap/gap.mjs',
    notice:
      'Describes posted shop prices against world gold. Not investment advice. Chênh moves no money. Every number has its source URL, the page time if printed, and the UTC fetch time; missing rows were not guessed.',
    method: {
      unit: 'VND per lượng (1 lượng = 37.5 g = 1.205653 troy oz; 1 chỉ = 1/10 lượng). Shop prices are normalised from the unit the page prints.',
      world:
        'CoinGecko XAU via the Chênh server: vndPerOz x (37.5 / 31.1034768 oz per lượng, about 1.205653) x 0.9999 (99.99 % fine, as shared/gold.ts worldValue for SJC bars and 9999 rings). Rounding the factor to 1.205653 moves the result by about 1 đồng.',
      premium: 'Bán ra - world, VND; % = Bán ra / world - 1.',
      sellBackLoss: 'Bán ra - Mua vào, VND; % of Bán ra = 1 - Mua vào / Bán ra.',
      breakEven:
        'Bán ra / Mua vào - 1: how far the shop buy price must rise before selling back returns what was paid.',
      rounding: 'VND to the đồng, percentages to 0.01.',
    },
    world: {
      url: REF_URL,
      fetchedAt: ref.fetchedAt,
      at: ref.data.at,
      vndPerOz,
      vndPerLuongFine: ref.data.vndPerLuong,
      vndPerLuong9999: Math.round(worldPerLuong9999(vndPerOz)),
      usdPerOz: ref.data.usdPerOz,
      change24hPct: ref.data.change24hPct,
      basis: ref.data.basis,
      sources: ref.data.sources,
      attribution: ref.data.attribution,
      evidence: `${date}/world-ref-before.json`,
    },
    worldAfter,
    summary: { sjc: summarize(shops, 'sjc'), ring: summarize(shops, 'ring') },
    shops,
    missing,
    evidenceDir: date,
  }
  const jsonPath = join(outDir, `${date}.json`)
  writeFileSync(jsonPath, JSON.stringify(report, null, 2) + '\n')
  writeFileSync(join(outDir, `${date}.md`), markdown(report))
  console.log(jsonPath)
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  },
)
