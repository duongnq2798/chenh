/**
 * The seeding guards. Prices below are from the daily-gap capture of 5 Dec 2026 (marketing/chenh/daily, PNJ and DOJI
 * pages at 10:44 UTC); the evidence text is a cut-down copy of what the page printed.
 */
import { describe, expect, it } from 'vitest'
import { checkDraft, draftFromGap, type GapShop } from './guards'

const pnj: GapShop = {
  id: 'pnj',
  name: 'PNJ',
  url: 'https://giavang.pnj.com.vn/',
  fetchedAt: '2026-12-05T10:44:10.912Z',
  unit: { board: 'luong', money: 1000, source: 'page' },
  shot: { file: '2026-12-05/pnj.jpg', sha256: 'cae7120ff4fac725ffa8e83a572790ea8fdab675a2cd65d80653985fdd223853' },
  rows: {
    sjc: { label: 'SJC', buyRaw: '134.000', sellRaw: '138.000', buy: 134_000_000, sell: 138_000_000 },
    ring: { label: 'Nhẫn Trơn PNJ 999.9', buyRaw: '129.000', sellRaw: '135.000', buy: 129_000_000, sell: 135_000_000 },
  },
}
const pnjText = '(Đơn vị: ngàn đồng/lượng)\nTPHCM\tPNJ\t129.000\t135.000\nSJC\t134.000\t138.000\nNhẫn Trơn PNJ 999.9'
const now = new Date('2026-12-05T10:50:00Z')

describe('draftFromGap', () => {
  it('turns a captured page into a report draft in the unit the page prints, labelled as the website', () => {
    const { draft, skip } = draftFromGap(pnj)
    expect(skip).toBeUndefined()
    expect(draft).toEqual({
      v: 1,
      t: '2026-12-05T10:44Z',
      u: 'luong',
      rows: [
        { k: 'sjc', b: 134_000_000, s: 138_000_000 },
        { k: 'nhan9999', b: 129_000_000, s: 135_000_000 },
      ],
      shop: 'PNJ (website)',
      img: pnj.shot!.sha256,
    })
  })

  it('keeps a ring row only when its label says 9999 / 999.9', () => {
    const ngoctham: GapShop = {
      ...pnj,
      id: 'ngoctham',
      name: 'Ngọc Thẩm',
      unit: { board: 'chi', money: 1, source: 'page' },
      rows: {
        sjc: {
          label: 'Vàng Miếng SJC (Loại 10 chỉ)',
          buyRaw: '13.300.000',
          sellRaw: '13.700.000',
          buy: 13_300_000,
          sell: 13_700_000,
        },
        ring: {
          label: 'Nhẫn Trơn 24K',
          buyRaw: '12.200.000',
          sellRaw: '12.550.000',
          buy: 12_200_000,
          sell: 12_550_000,
        },
      },
    }
    expect(draftFromGap(ngoctham).draft?.rows).toEqual([{ k: 'sjc', b: 13_300_000, s: 13_700_000 }])
  })

  it('keeps one side when the page leaves the other empty', () => {
    const btmh: GapShop = {
      ...pnj,
      rows: { sjc: pnj.rows!.sjc, ring: { label: 'Nhẫn ép vỉ 9999', buyRaw: '13.220', buy: 13_220_000 } },
      unit: { board: 'chi', money: 1000, source: 'page' },
    }
    btmh.rows!.sjc = { label: 'SJC', buyRaw: '13.400', sellRaw: '13.800', buy: 13_400_000, sell: 13_800_000 }
    expect(draftFromGap(btmh).draft?.rows).toEqual([
      { k: 'sjc', b: 13_400_000, s: 13_800_000 },
      { k: 'nhan9999', b: 13_220_000 },
    ])
  })

  it('skips a page without a screenshot, with an inferred unit, with an error, or with nothing read', () => {
    expect(draftFromGap({ ...pnj, shot: undefined }).skip).toMatch(/screenshot/)
    expect(draftFromGap({ ...pnj, unit: { board: 'chi', money: 1000, source: 'inferred' } }).skip).toMatch(/unit/)
    expect(draftFromGap({ ...pnj, error: 'bot check', rows: null }).skip).toMatch(/bot check/)
    expect(draftFromGap({ ...pnj, rows: { sjc: { label: 'SJC', missing: 'no row' } } }).skip).toMatch(/no price/)
  })
})

describe('checkDraft', () => {
  const { draft } = draftFromGap(pnj)
  const ok = {
    now,
    evidenceText: pnjText,
    shotSha256: pnj.shot!.sha256,
    source: 'marketing/chenh/daily/2026-12-05/pnj.jpg',
  }

  it('passes a fresh draft whose every printed price is in the page text and whose screenshot hash matches', () => {
    expect(checkDraft(draft!, pnj, ok)).toEqual([])
  })

  it('refuses a price the page text does not show', () => {
    const changed = { ...pnj, rows: { ...pnj.rows!, sjc: { ...pnj.rows!.sjc!, sellRaw: '139.000' } } }
    expect(checkDraft(draft!, changed, ok)).toContainEqual(expect.stringMatching(/139\.000/))
  })

  it('refuses a screenshot that is not the one hashed into the report', () => {
    expect(checkDraft(draft!, pnj, { ...ok, shotSha256: 'f'.repeat(64) })).toContainEqual(expect.stringMatching(/hash/))
  })

  it('refuses a stale or future capture', () => {
    expect(checkDraft(draft!, pnj, { ...ok, now: new Date('2026-12-05T18:00:00Z') })).toContainEqual(
      expect.stringMatching(/old/),
    )
    expect(checkDraft(draft!, pnj, { ...ok, now: new Date('2026-12-05T10:30:00Z') })).toContainEqual(
      expect.stringMatching(/future/),
    )
  })

  it('refuses e2e fixtures and synthetic images, whatever the draft says', () => {
    expect(
      checkDraft(draft!, pnj, { ...ok, source: 'e2e/fixtures/boards/pnj-web-2026-12-05-0900.png' }),
    ).toContainEqual(expect.stringMatching(/fixture/))
    expect(checkDraft(draft!, pnj, { ...ok, source: 'x/sjc-web-synth-tilt.jpg' })).toContainEqual(
      expect.stringMatching(/synthetic/),
    )
  })

  it('refuses a shop label that does not say it came from the website', () => {
    expect(checkDraft({ ...draft!, shop: 'PNJ' }, pnj, ok)).toContainEqual(expect.stringMatching(/website/))
  })
})
