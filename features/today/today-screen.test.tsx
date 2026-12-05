/**
 * Smoke renders for Today in direction A and the header chip: every testID and English word the e2e script reads
 * stays (screen-today, today-price, today-per-luong with a comma-grouped amount in its content-desc, today-fetched,
 * attribution-coingecko with the exact words, today-scan, the price states with their retry, account-connect /
 * account-chip with the address and the honest Seeker line in the spoken label). Test inputs only, not live prices.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react-native'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TodayScreen from '@/app/(tabs)/index'
import { AccountChip } from '@/features/session/account-chip'
import { ApiError } from '@/lib/api'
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
}))
vi.mock('@/features/today/use-world', async (orig) => ({
  ...(await orig<typeof import('./use-world')>()),
  useGoldRef: () => q.ref,
  useGoldHistory: () => q.history,
  useFeed: () => q.feed,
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
    expect(screen.getByText('CoinGecko XAU rate × 1.20565 oz per lượng; not the SJC or bank rate')).toBeTruthy()
    expect(screen.getByTestId('attribution-coingecko')).toBeTruthy()
    expect(screen.getByText('Data provided by CoinGecko')).toBeTruthy()
    expect(screen.getByTestId('today-sparkline').props.accessibilityLabel).toMatch(/Low 109\.6M\s₫, high 127\.4M\s₫/)
    // The axis words are drawn for the eye; TalkBack hears the one sentence above.
    expect(screen.getByText(/^5\sNov$/, { includeHiddenElements: true })).toBeTruthy()
    expect(screen.getByText(/^5\sDec$/, { includeHiddenElements: true })).toBeTruthy()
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
    expect(screen.getAllByText('CoinGecko XAU rate × 1.20565 oz per lượng; not the SJC or bank rate')).toHaveLength(2)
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

  it('signed in: the full address and the honest Seeker line in the spoken label, no shortened address', async () => {
    sess.value = { ...sess.value, session: { address: ADDR, skr: null }, seeker: 'none' }
    await render(<AccountChip />)
    const chip = screen.getByTestId('account-chip')
    expect(chip.props.accessibilityLabel).toContain(ADDR)
    expect(chip.props.accessibilityLabel).toContain('No Seeker Genesis Token in this wallet')
    expect(screen.getByText('Wallet')).toBeTruthy()
    expect(screen.queryByTestId('account-connect')).toBeNull()
  })
})
