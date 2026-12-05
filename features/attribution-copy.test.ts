/**
 * Copy rules from the CoinGecko attribution guide and the Builder Kit (KIT.md §5: computed numbers are ours, not
 * CoinGecko fields, and the UI says so), plus the My gold proof line (PLAN-TOP1 M2). Dictionary-level checks, so the
 * wording holds on every screen that prints these keys.
 */
import { describe, expect, it } from 'vitest'
import { COINGECKO_ATTRIBUTION_URL, GECKOTERMINAL_ATTRIBUTION_URL } from '@/lib/config'
import { en, vi } from '@/lib/i18n-strings'

// Every label that sits on a number Chênh derives from CoinGecko's XAU rate.
const DERIVED_KEYS = [
  'result.barWorldSub',
  'result.computedNow',
  'boards.computedFromCoinGecko',
  'myGold.computed',
  'basis.line',
] as const
// The PAXG token row's per-lượng figure: Chênh's arithmetic on CoinGecko's per-token PAXG price.
const PAXG_DERIVED_KEYS = ['result.paxgSub', 'result.paxgBasis'] as const

describe("KIT §5: derived numbers are labelled as Chênh's calculation", () => {
  it('English names Chênh as the one computing, from CoinGecko XAU', () => {
    for (const key of DERIVED_KEYS) expect(en[key], key).toContain("Chênh's calculation from CoinGecko's XAU rate")
  })

  it('Vietnamese says the same thing, with "Do" so "Chênh" reads as the app, not the word for the gap', () => {
    for (const key of DERIVED_KEYS) {
      expect(vi[key], key).toMatch(/(^|\()Do Chênh tính/)
      expect(vi[key], key).toContain('tỷ giá XAU của CoinGecko')
    }
  })

  it('the Today board line also says where the 24 h change comes from', () => {
    expect(en['basis.line']).toMatch(/24 h change from CoinGecko's PAXG history/)
    expect(vi['basis.line']).toMatch(/lịch sử giá PAXG của CoinGecko/)
  })

  it("the PAXG row's per-lượng figure is Chênh's calculation from CoinGecko's PAXG price, not a CoinGecko price", () => {
    expect(en['result.paxgLabel']).not.toMatch(/CoinGecko/)
    expect(vi['result.paxgLabel']).not.toMatch(/CoinGecko/)
    for (const key of PAXG_DERIVED_KEYS) {
      expect(en[key], key).toMatch(/Chênh's calculation/)
      expect(vi[key], key).toMatch(/Do Chênh tính/)
    }
    expect(en['result.paxgSub']).toContain("Chênh's calculation from CoinGecko's PAXG price")
    expect(vi['result.paxgSub']).toContain('giá PAXG của CoinGecko')
  })

  it('never calls a derived number plain "Computed from CoinGecko"', () => {
    for (const key of DERIVED_KEYS) {
      expect(en[key], key).not.toMatch(/^Computed (now )?from CoinGecko/)
      expect(vi[key], key).not.toMatch(/^Tính lại từ CoinGecko/)
    }
  })
})

describe('attribution line and link', () => {
  it('keeps "Data provided by CoinGecko" exact, in English in both languages', () => {
    expect(en['attr.coingecko']).toBe('Data provided by CoinGecko')
    expect(vi['attr.coingecko']).toBe('Data provided by CoinGecko')
  })

  it('links it to coingecko.com, the pairing the attribution guide gives for that wording', () => {
    expect(COINGECKO_ATTRIBUTION_URL).toBe('https://www.coingecko.com')
    expect(GECKOTERMINAL_ATTRIBUTION_URL).toBe('https://www.geckoterminal.com')
  })
})

describe('My gold proof line', () => {
  it('English: world value, not what a shop pays; a shop buys back at its own Mua vào', () => {
    expect(en['myGold.proof']).not.toMatch(/may pay less/)
    expect(en['myGold.proof']).toMatch(/not what a shop pays/)
    expect(en['myGold.proof']).toMatch(/buys back at its own Mua vào/)
    expect(en['myGold.proof']).toMatch(/^Stored on this phone only\./)
  })

  it('Vietnamese says the same, without the old "may pay less"', () => {
    expect(vi['myGold.proof']).not.toMatch(/trả thấp hơn/)
    expect(vi['myGold.proof']).toMatch(/không phải số tiền tiệm trả/)
    expect(vi['myGold.proof']).toContain('Mua vào')
    expect(vi['myGold.proof']).toMatch(/^Chỉ lưu trên điện thoại này\./)
  })
})
