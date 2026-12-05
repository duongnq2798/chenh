/**
 * Smoke renders for Today in direction A and the header chip: every testID and English word the e2e script reads
 * stays (screen-today, today-price, today-per-luong with a comma-grouped amount in its content-desc, today-fetched,
 * attribution-coingecko with the exact words, today-scan, the price states with their retry, account-connect /
 * account-chip with the address and the honest Seeker line in the spoken label). Test inputs only, not live prices.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TodayScreen from '@/app/(tabs)/index'
import { colors } from '@/constants/theme'
import { AccountChip } from '@/features/session/account-chip'
import { ApiError } from '@/lib/api'
import { getPrefs, hideReporter, initPrefs, showHiddenReporters } from '@/utils/prefs'
import { LatestBoards } from './latest-boards'
import { WorldHistoryBoard, WorldPriceCard } from './world-price-card'

// vi.mock calls below are hoisted above these imports by vitest.
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }] }))
vi.mock('expo-web-browser', () => ({ openBrowserAsync: vi.fn() }))
const nav = vi.hoisted(() => ({ push: vi.fn() }))
vi.mock('expo-router', () => ({ useRouter: () => ({ push: nav.push, back: vi.fn() }) }))
vi.mock('@tanstack/react-query', async (orig) => ({
  ...(await orig<typeof import('@tanstack/react-query')>()),
  useQueryClient: () => ({ refetchQueries: vi.fn(async () => undefined) }),
}))
vi.mock('@/features/sign/sealed-store', () => ({ useSealedReceipts: () => [] }))

type Q = { isPending: boolean; isError: boolean; data?: unknown; error?: unknown; refetch: () => void }
const q = vi.hoisted(() => ({
  ref: { isPending: true, isError: false, refetch: () => {} } as Q,
  history: { isPending: true, isError: false, refetch: () => {} } as Q,
  feed: { isPending: false, isError: false, data: { items: [] }, refetch: () => {} } as Q,
  feedLimits: [] as number[],
}))
vi.mock('@/features/today/use-world', async (orig) => ({
  ...(await orig<typeof import('./use-world')>()),
  useGoldRef: () => q.ref,
  useGoldHistory: () => q.history,
  useFeed: (_kind: unknown, limit: number) => {
    q.feedLimits.push(limit)
    return q.feed
  },
}))

const sess = vi.hoisted(() => ({
  value: {
    session: null as null | { address: string; skr: string | null },
    seeker: 'none' as 'verified' | 'none' | 'unchecked',
    status: 'idle' as string,
    busy: false,
    signIn: vi.fn(async () => null),
  },
}))
vi.mock('@/features/session/use-session', () => ({ useSession: () => sess.value }))

// No vitest globals, so RNTL cannot register its own cleanup.
afterEach(async () => {
  await cleanup()
})

const NOW = Date.parse('2026-12-05T01:06:00Z')
const BASIS =
  "Chênh's calculation from CoinGecko's XAU rate (× 1.20565 oz per lượng); 24 h change from CoinGecko's PAXG history. Not the SJC or bank rate."
const ADDR = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'
const SOURCE = { provider: 'coingecko', fetchedAt: '2026-12-05T01:05:00.000Z' }
const REF = {
  at: '2026-12-05T01:05:00.000Z',
  vndPerOz: 98_800_000,
  usdPerOz: 3_749,
  vndPerLuong: 119_100_000,
  vndPerChi: 11_910_000,
  change24hPct: 0.0063,
  cross: [],
  source: SOURCE,
}
const HISTORY = {
  points: Array.from({ length: 31 }, (_, i) => ({
    t: new Date(Date.parse('2026-11-05T12:00:00Z') + i * 86_400_000).toISOString(),
    vndPerLuong: i === 3 ? 127_400_000 : i === 15 ? 109_600_000 : 115_000_000 + i * 100_000,
  })),
  source: SOURCE,
}

function ok(data: unknown): Q {
  return { isPending: false, isError: false, data, refetch: vi.fn() }
}

describe('Today', () => {
  beforeEach(() => {
    q.ref = ok(REF)
    q.history = ok(HISTORY)
    nav.push.mockClear()
  })

  it('hangs world gold on the board with the ids and words e2e reads', async () => {
    await render(<WorldPriceCard now={NOW} />)
    expect(screen.getByTestId('today-price')).toBeTruthy()
    expect(screen.getByText('World gold today')).toBeTruthy()
    expect(screen.getByTestId('today-per-luong').props.accessibilityLabel).toMatch(/\d{1,3}(,\d{3})+/)
    expect(screen.getByText('119.1')).toBeTruthy()
    expect(screen.getByText('11.9M ₫')).toBeTruthy()
    expect(screen.getByText('+0.63%')).toBeTruthy()
    const fetched = screen.getByTestId('today-fetched')
    expect(screen.getByText('01:05 UTC')).toBeTruthy()
    expect(fetched.props.accessibilityLabel).toMatch(/^CoinGecko rate from 01:05 UTC/)
    expect(screen.getByText(BASIS)).toBeTruthy()
    expect(screen.getByTestId('attribution-coingecko')).toBeTruthy()
    expect(screen.getByText('Data provided by CoinGecko')).toBeTruthy()
    expect(screen.getByTestId('today-sparkline').props.accessibilityLabel).toMatch(/Low 109\.6M\s₫, high 127\.4M\s₫/)
    // The axis words are drawn for the eye; TalkBack hears the one sentence above.
    expect(screen.getByText(/^5\sNov$/, { includeHiddenElements: true })).toBeTruthy()
    expect(screen.getByText(/^5\sDec$/, { includeHiddenElements: true })).toBeTruthy()
  })

  it('gives the same CoinGecko rate in US dollars per troy oz, under the price on the board', async () => {
    await render(<WorldPriceCard now={NOW} />)
    const usd = within(screen.getByTestId('today-price')).getByTestId('today-usd')
    expect(usd.props.children).toBe('US$3,749 per troy oz (31.1 g)')
    expect(usd.props.accessibilityLabel).toBe('3,749 US dollars per troy ounce (31.1 grams)')
  })

  it('leaves the US dollar line off when the rate is missing or not a positive number', async () => {
    for (const usdPerOz of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, undefined]) {
      q.ref = ok({ ...REF, usdPerOz })
      const r = await render(<WorldPriceCard now={NOW} />)
      expect(screen.getByTestId('today-per-luong')).toBeTruthy()
      expect(screen.queryByTestId('today-usd')).toBeNull()
      await r.unmount()
    }
  })

  it('moves the US dollar line with the 31-day line onto its own board on a short screen', async () => {
    await render(
      <>
        <WorldPriceCard now={NOW} chart="separate" />
        <WorldHistoryBoard now={NOW} />
      </>,
    )
    expect(screen.getAllByTestId('today-usd')).toHaveLength(1)
    expect(within(screen.getByTestId('today-history')).getByTestId('today-usd')).toBeTruthy()
    expect(within(screen.getByTestId('today-price')).queryByTestId('today-usd')).toBeNull()
  })

  it('moves the line to its own board on a short screen, with its basis and attribution', async () => {
    await render(
      <>
        <WorldPriceCard now={NOW} chart="separate" />
        <WorldHistoryBoard now={NOW} />
      </>,
    )
    expect(screen.getAllByTestId('today-sparkline')).toHaveLength(1)
    expect(screen.getByTestId('today-history')).toBeTruthy()
    expect(screen.getByTestId('attribution-coingecko')).toBeTruthy()
    expect(screen.getByTestId('today-history-attribution-coingecko')).toBeTruthy()
    expect(screen.getAllByText(BASIS)).toHaveLength(2)
  })

  it('shows the board loading, then the error with Retry, and never an old price past 24 h', async () => {
    q.ref = { isPending: true, isError: false, refetch: vi.fn() }
    const a = await render(<WorldPriceCard now={NOW} />)
    expect(screen.getByTestId('today-price-loading')).toBeTruthy()
    expect(screen.queryByTestId('today-price')).toBeNull()
    await a.unmount()

    const refetch = vi.fn()
    q.ref = { isPending: false, isError: true, error: new ApiError('timeout', 'x'), refetch }
    const b = await render(<WorldPriceCard now={NOW} />)
    expect(screen.getByTestId('today-price-error')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('today-price-error-retry'))
    expect(refetch).toHaveBeenCalled()
    await b.unmount()

    q.ref = ok(REF)
    await render(<WorldPriceCard now={NOW + 25 * 3_600_000} />)
    expect(screen.getByTestId('today-price-expired')).toBeTruthy()
    expect(screen.queryByText('119.1')).toBeNull()
  })

  it('puts "Data provided by CoinGecko" right under the board, in the same link ink as every screen', async () => {
    await render(<WorldPriceCard now={NOW} />)
    const link = screen.getByTestId('attribution-coingecko')
    expect(within(screen.getByTestId('today-price')).queryByTestId('attribution-coingecko')).toBeNull()
    expect(link).toBeTruthy()
    const style = StyleSheet.flatten(screen.getByText('Data provided by CoinGecko').props.style)
    expect(style.color).toBe(colors.light.link)
    expect(style.textDecorationLine).toBe('underline')
  })

  it('the short-screen history board also carries its attribution under the board', async () => {
    await render(<WorldHistoryBoard now={NOW} />)
    expect(screen.getByTestId('today-history-attribution-coingecko')).toBeTruthy()
    expect(within(screen.getByTestId('today-history')).queryByTestId('today-history-attribution-coingecko')).toBeNull()
  })

  it('says what Chênh does in one sentence', async () => {
    await render(<TodayScreen />)
    expect(screen.getByText('Point your phone at a gold board. See what you lose if you sell it back.')).toBeTruthy()
    expect(screen.getByTestId('today-lead')).toBeTruthy()
  })

  it('opens a small glossary of the board words', async () => {
    await render(<TodayScreen />)
    const toggle = screen.getByTestId('today-glossary')
    expect(toggle.props.accessibilityRole).toBe('button')
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false })
    expect(screen.getByText('What lượng, Mua vào and Bán ra mean')).toBeTruthy()
    expect(screen.queryByTestId('today-glossary-panel')).toBeNull()

    await fireEvent.press(toggle)
    expect(screen.getByTestId('today-glossary').props.accessibilityState).toMatchObject({ expanded: true })
    expect(screen.getByTestId('today-glossary-panel')).toBeTruthy()
    expect(screen.getByText('1 lượng = 37.5 g = 10 chỉ')).toBeTruthy()
    expect(screen.getByText('Mua vào: the price the shop pays when it buys gold from you')).toBeTruthy()
    expect(screen.getByText('Bán ra: the price you pay when the shop sells gold to you')).toBeTruthy()

    await fireEvent.press(screen.getByTestId('today-glossary'))
    expect(screen.queryByTestId('today-glossary-panel')).toBeNull()
  })

  it('keeps Scan a board on the screen and opens Scan', async () => {
    await render(<TodayScreen />)
    expect(screen.getByTestId('screen-today')).toBeTruthy()
    const scan = screen.getByTestId('today-scan')
    expect(scan.props.accessibilityLabel).toBe('Scan a board')
    expect(screen.getByText('Scan a board')).toBeTruthy()
    expect(screen.getByText('See how far a shop board sits above world gold.')).toBeTruthy()
    await fireEvent.press(scan)
    expect(nav.push).toHaveBeenCalledWith('/scan')
    expect(screen.getByTestId('today-boards-empty')).toBeTruthy()
    expect(screen.getByText('No signed boards yet. Yours can be the first.')).toBeTruthy()
    expect(screen.queryByTestId('today-sample')).toBeNull()
  })
})

describe('Today: latest boards and hidden reporters', () => {
  // Test inputs only, not real reports.
  const HIDDEN = 'D2ehZ1xVxkE3m3ZcQ5qB8x9w7Yk4mR1hTfJ6pLsUtCrs'
  const OTHER = 'Ab3dEf5hJk7mNp9qRs2tUv4wXy6zAb8cDe1fGh3jKm5n'
  const board = (i: number, r: string) => ({
    signature: String(i + 2).repeat(88),
    at: `2026-12-05T01:0${i}:00.000Z`,
    path: 'A',
    report: { v: 1, t: `2026-12-05T01:0${i}Z`, u: 'luong', rows: [{ k: 'sjc', b: 130_000_000, s: 135_000_000 }], r },
    skr: null,
    verifiedSeeker: false,
    premium: null,
  })
  const feedOf = (items: unknown[]): Q => ({
    isPending: false,
    isError: false,
    data: { items, consensus: [], fetchedAt: '2026-12-05T01:05:30.000Z' },
    refetch: vi.fn(),
  })

  beforeEach(async () => {
    q.ref = ok(REF)
    q.history = ok(HISTORY)
    q.feedLimits.length = 0
    await AsyncStorage.clear()
    await initPrefs()
  })
  afterEach(async () => {
    await showHiddenReporters()
    q.feed = { isPending: false, isError: false, data: { items: [] }, refetch: () => {} }
  })

  it('asks for 3 boards normally, and for more while reporters are hidden', async () => {
    q.feed = feedOf([board(0, OTHER)])
    const a = await render(<LatestBoards now={NOW} />)
    expect(q.feedLimits.at(-1)).toBe(3)
    await a.unmount()
    await hideReporter(HIDDEN)
    await render(<LatestBoards now={NOW} />)
    expect(q.feedLimits.at(-1)).toBeGreaterThanOrEqual(30)
  })

  it('never says "No signed boards yet" when the boards it got are all from hidden reporters', async () => {
    await hideReporter(HIDDEN)
    q.feed = feedOf([board(3, HIDDEN), board(2, HIDDEN), board(1, HIDDEN)])
    await render(<LatestBoards now={NOW} />)
    expect(screen.queryByTestId('today-boards-empty')).toBeNull()
    expect(screen.queryByText('No signed boards yet. Yours can be the first.')).toBeNull()
    expect(screen.getByTestId('today-boards-all-hidden')).toBeTruthy()
    expect(screen.getByText('Boards from reporters you hid are not shown here.')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('today-boards-all-hidden-action'))
    expect(getPrefs().hiddenReporters).toEqual([])
  })

  it('fills its 3 rows from further down the feed when the newest are hidden', async () => {
    await hideReporter(HIDDEN)
    q.feed = feedOf([
      board(5, HIDDEN),
      board(4, HIDDEN),
      board(3, HIDDEN),
      board(2, OTHER),
      board(1, OTHER),
      board(0, OTHER),
    ])
    await render(<LatestBoards now={NOW} />)
    expect(screen.getAllByTestId(/^today-board-\d$/)).toHaveLength(3)
  })
})

describe('Header chip', () => {
  beforeEach(() => {
    sess.value = { ...sess.value, session: null, seeker: 'none', status: 'idle', busy: false }
  })

  it('signed out: a compact "Connect" spoken as "Connect with Seeker"', async () => {
    await render(<AccountChip />)
    const chip = screen.getByTestId('account-connect')
    expect(screen.getByText('Connect')).toBeTruthy()
    expect(chip.props.accessibilityLabel).toBe('Connect with Seeker')
    await fireEvent.press(chip)
    expect(sess.value.signIn).toHaveBeenCalled()
  })

  it('signed in without a .skr name: a short address on the chip, the full one and the Seeker line spoken', async () => {
    sess.value = { ...sess.value, session: { address: ADDR, skr: null }, seeker: 'none' }
    await render(<AccountChip />)
    const chip = screen.getByTestId('account-chip')
    expect(chip.props.accessibilityLabel).toContain(ADDR)
    expect(chip.props.accessibilityLabel).toContain('No Seeker Genesis Token in this wallet')
    expect(screen.getByText('Gsbw…ZoP1')).toBeTruthy()
    expect(screen.queryByText('Wallet')).toBeNull()
    expect(screen.queryByTestId('account-chip-verified', { includeHiddenElements: true })).toBeNull()
    expect(screen.queryByTestId('account-connect')).toBeNull()
  })

  it('signed in with a .skr name: the name, never the address', async () => {
    sess.value = { ...sess.value, session: { address: ADDR, skr: 'lan.skr' }, seeker: 'none' }
    await render(<AccountChip />)
    expect(screen.getByText('lan.skr')).toBeTruthy()
    expect(screen.queryByText('Gsbw…ZoP1')).toBeNull()
    expect(screen.getByTestId('account-chip').props.accessibilityLabel).toContain('lan.skr')
  })

  it('a verified Seeker gets the Verified glyph beside the short address, and it is said in words', async () => {
    sess.value = { ...sess.value, session: { address: ADDR, skr: null }, seeker: 'verified' }
    await render(<AccountChip />)
    expect(screen.getByText('Gsbw…ZoP1')).toBeTruthy()
    expect(screen.getByTestId('account-chip-verified', { includeHiddenElements: true })).toBeTruthy()
    expect(screen.getByTestId('account-chip').props.accessibilityLabel).toContain('Verified Seeker')
  })
})
