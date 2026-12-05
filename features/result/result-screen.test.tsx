/**
 * Smoke renders for the Result screen: the PAXG token row (PLAN-TOP1 M6) comes only from /api/gold/ref cross[] and is
 * labelled as a token price with the CoinGecko attribution beside it; with no PAXG in cross[] the row is absent; the
 * derived-number labels name Chênh's calculation (KIT §5). Test inputs only, not live prices.
 */
import { cleanup, render, screen, within } from '@testing-library/react-native'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ResultScreen from '@/app/result'
import type { CrossPrice, GoldRef } from '@/lib/api'
import type { ResultDraft } from './draft-store'

// Hoisted above the imports by vitest.
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }] }))
vi.mock('expo-web-browser', () => ({ openBrowserAsync: vi.fn() }))
vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }))
vi.mock('expo-image', () => ({ Image: () => null }))
// The sign bar talks to the wallet; Result's own content is what is under test here.
vi.mock('@/features/sign/sign-board-bar', () => ({ SignBoardBar: () => null }))

const draftBox = vi.hoisted(() => ({ value: null as ResultDraft | null }))
vi.mock('@/features/result/draft-store', () => ({
  useDraft: () => draftBox.value,
  markDraftSealed: vi.fn(),
}))

type Q = { isPending: boolean; isError: boolean; isRefetching?: boolean; data?: unknown; refetch: () => void }
const q = vi.hoisted(() => ({
  ref: { isPending: true, isError: false, refetch: () => {} } as Q,
  solana: { isPending: true, isError: false, refetch: () => {} } as Q,
}))
const NOW = Date.parse('2026-12-05T01:06:00Z')
vi.mock('@/features/today/use-world', async (orig) => ({
  ...(await orig<typeof import('@/features/today/use-world')>()),
  useGoldRef: () => q.ref,
  useGoldSolana: () => q.solana,
  useNow: () => NOW,
}))

afterEach(async () => {
  await cleanup()
})

const PAXG: CrossPrice = {
  id: 'pax-gold',
  symbol: 'PAXG',
  vnd: 98_000_000,
  usd: 3_720,
  xau: 0.992,
  lastUpdatedAt: '2026-12-05T01:04:00.000Z',
}
const XAUT: CrossPrice = { id: 'tether-gold', symbol: 'XAUT', vnd: 99_000_000, usd: 3_700, xau: 1.001 }

function ref(cross: CrossPrice[]): GoldRef {
  return {
    at: '2026-12-05T01:05:00.000Z',
    vndPerOz: 98_800_000,
    usdPerOz: 3_749,
    vndPerLuong: 98_800_000 * 1.205653,
    vndPerChi: 98_800_000 * 0.1205653,
    change24hPct: 0.0063,
    cross,
    source: { endpoint: '/exchange_rates', fetchedAt: '2026-12-05T01:05:00.000Z' },
  }
}

const ok = (data: unknown): Q => ({ isPending: false, isError: false, isRefetching: false, data, refetch: vi.fn() })

describe('Result', () => {
  beforeEach(() => {
    draftBox.value = {
      id: 1,
      report: { v: 1, t: '2026-12-05T01:05Z', u: 'luong', rows: [{ k: 'sjc', b: 130_000_000, s: 135_000_000 }] },
      photoUri: null,
      sample: null,
      sealedSignature: null,
    } as unknown as ResultDraft
    q.solana = { isPending: true, isError: false, refetch: vi.fn() }
  })

  it('adds the PAXG token row from cross[], labelled as a token price, with the CoinGecko attribution', async () => {
    q.ref = ok(ref([XAUT, PAXG]))
    await render(<ResultScreen />)
    const row = screen.getByTestId('result-paxg-row')
    expect(within(row).getByText('PAXG token')).toBeTruthy()
    expect(within(row).getByTestId('result-paxg-row-sub').props.children).toBe(
      "(Chênh's calculation from CoinGecko's PAXG price)",
    )
    expect(within(row).getByText('118.2M ₫')).toBeTruthy()
    expect(within(row).getByText('per lượng (37.5 g)')).toBeTruthy()
    expect(within(row).getByText('Token price, not world gold: 0.80% below it')).toBeTruthy()
    expect(within(row).getByTestId('result-paxg-row-basis').props.children).toMatch(/PAXG last updated 01:04 UTC/)
    expect(within(row).getByTestId('result-paxg-attribution-coingecko')).toBeTruthy()
    // Information only: no way to buy anything from here.
    expect(within(row).queryByText(/buy/i)).toBeNull()
  })

  it('has no PAXG row when cross[] has no PAXG price', async () => {
    q.ref = ok(ref([XAUT]))
    await render(<ResultScreen />)
    expect(screen.getByTestId('result-gap')).toBeTruthy()
    expect(screen.queryByTestId('result-paxg-row')).toBeNull()
  })

  it("labels the world value as Chênh's calculation from CoinGecko's XAU rate", async () => {
    q.ref = ok(ref([]))
    await render(<ResultScreen />)
    expect(screen.getByTestId('result-basis').props.children).toMatch(/^Chênh's calculation from CoinGecko's XAU rate/)
    expect(screen.getByTestId('result-compare-world').props.accessibilityLabel).toMatch(
      /^World gold \(Chênh's calculation from CoinGecko's XAU rate\)/,
    )
    expect(screen.getByTestId('result-attribution-coingecko')).toBeTruthy()
  })
})
