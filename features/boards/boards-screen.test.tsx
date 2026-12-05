/**
 * Smoke renders for the Boards screen (PLAN-TOP1 S6 and the UI half of S5): a board sealed on this phone that the feed
 * does not list yet shows at the top, marked pending; Report opens a prefilled GitHub issue with the signature; Hide
 * this reporter keeps their boards off this phone (utils/prefs) until "Show them again". Test inputs only.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react-native'
import * as WebBrowser from 'expo-web-browser'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BoardsScreen from '@/app/(tabs)/boards'
import type { Feed } from '@/lib/api'
import { getPrefs, initPrefs, showHiddenReporters } from '@/utils/prefs'
import type { FeedItemX, OwnReceipt } from './feed-model'

// Hoisted above the imports by vitest.
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }] }))
vi.mock('expo-web-browser', () => ({ openBrowserAsync: vi.fn(async () => undefined) }))
vi.mock('expo-router', () => ({ useRouter: () => ({ push: vi.fn() }) }))

const own = vi.hoisted(() => ({ receipts: [] as OwnReceipt[] }))
vi.mock('@/features/sign/sealed-store', () => ({ useSealedReceipts: () => own.receipts }))

type Q = {
  isPending: boolean
  isError: boolean
  isRefetching: boolean
  data?: Feed
  error?: unknown
  refetch: () => void
}
const q = vi.hoisted(() => ({
  feed: { isPending: true, isError: false, isRefetching: false, refetch: () => {} } as Q,
  limits: [] as number[],
}))
const NOW = Date.parse('2026-12-07T10:00:00Z')
vi.mock('@/features/today/use-world', async (orig) => ({
  ...(await orig<typeof import('@/features/today/use-world')>()),
  useFeed: (_kind: unknown, limit: number) => {
    q.limits.push(limit)
    return q.feed
  },
  useNow: () => NOW,
}))
const a11y = vi.hoisted(() => ({ announce: vi.fn() }))
vi.mock('@/utils/a11y', async (orig) => ({ ...(await orig<typeof import('@/utils/a11y')>()), announce: a11y.announce }))
const sessionBox = vi.hoisted(() => ({ value: null as null | { session: string; address: string; exp: number } }))
vi.mock('@/features/session/session-store', async (orig) => ({
  ...(await orig<typeof import('@/features/session/session-store')>()),
  useStoredSession: () => sessionBox.value,
}))

afterEach(async () => {
  await cleanup()
})

const ME = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'
const R1 = 'D2ehZ1xVxkE3m3ZcQ5qB8x9w7Yk4mR1hTfJ6pLsUtCrs'
const R2 = 'Ab3dEf5hJk7mNp9qRs2tUv4wXy6zAb8cDe1fGh3jKm5n'
const S_MINE = '2'.repeat(88)
const S1 = '3'.repeat(88)
const S2 = '4'.repeat(88)

function feedItem(signature: string, r: string, at: string): FeedItemX {
  return {
    signature,
    at,
    path: 'A',
    report: { v: 1, t: '2026-12-07T09:41Z', u: 'luong', rows: [{ k: 'sjc', b: 130_000_000, s: 135_000_000 }], r },
    skr: null,
    verifiedSeeker: false,
    premium: null,
  }
}

function feed(items: FeedItemX[], over: { consensus?: unknown[]; fetchedAt?: string } = {}): Q {
  return {
    isPending: false,
    isError: false,
    isRefetching: false,
    data: {
      items,
      consensus: (over.consensus ?? []) as Feed['consensus'],
      fetchedAt: over.fetchedAt ?? '2026-12-07T09:59:30.000Z',
    },
    refetch: vi.fn(),
  }
}
// Test input only: one server consensus line (median Bán ra of one unverified reporter).
const CONSENSUS = [{ kind: 'sjc', area: null, unit: 'luong', s: 135_000_000, devices: 1, basis: 'unverified' }]
/** A distinct, well-formed base58 signature per index (test inputs only). */
const sigFor = (i: number) =>
  String(i + 1)
    .replace(/0/g, 'z')
    .padStart(88, '9')

const mine: OwnReceipt = {
  signature: S_MINE,
  explorer: `https://explorer.solana.com/tx/${S_MINE}?cluster=devnet`,
  path: 'B',
  report: { v: 1, t: '2026-12-07T09:58Z', u: 'luong', rows: [{ k: 'sjc', b: 131_000_000, s: 136_000_000 }], r: ME },
  confirmedAt: NOW - 30_000,
}

const testIds = () => screen.getAllByTestId(/^boards-(pending-row|row-\d+)$/).map((n) => n.props.testID as string)

describe('Boards', () => {
  beforeEach(async () => {
    await AsyncStorage.clear()
    await initPrefs()
    own.receipts = []
    q.limits.length = 0
    a11y.announce.mockClear()
    sessionBox.value = null
    vi.mocked(WebBrowser.openBrowserAsync).mockClear()
  })

  it('puts a board sealed here that the feed does not list yet at the top, marked pending', async () => {
    own.receipts = [mine]
    q.feed = feed([feedItem(S1, R1, '2026-12-07T09:42:00.000Z')])
    await render(<BoardsScreen />)
    expect(testIds()).toEqual(['boards-pending-row', 'boards-row-0'])
    const row = screen.getByTestId('boards-pending-row')
    expect(within(row).getByText('Pending')).toBeTruthy()
    expect(within(row).getByText('136,000,000 ₫')).toBeTruthy()
    expect(within(row).getByTestId('boards-pending-row-receipt')).toBeTruthy()
  })

  it('does not repeat a board the feed already lists, and shows no empty card while one is pending', async () => {
    own.receipts = [mine]
    q.feed = feed([feedItem(S_MINE, ME, '2026-12-07T09:59:00.000Z')])
    const a = await render(<BoardsScreen />)
    expect(screen.queryByTestId('boards-pending-row')).toBeNull()
    expect(screen.getByTestId('boards-row-0-receipt')).toBeTruthy()
    await a.unmount()

    q.feed = feed([])
    await render(<BoardsScreen />)
    expect(screen.getByTestId('boards-pending-row')).toBeTruthy()
    expect(screen.queryByTestId('boards-empty')).toBeNull()
  })

  it('Report opens a prefilled GitHub issue carrying the signature', async () => {
    q.feed = feed([feedItem(S1, R1, '2026-12-07T09:42:00.000Z')])
    await render(<BoardsScreen />)
    await fireEvent.press(within(screen.getByTestId('boards-row-0')).getByTestId('board-report'))
    const url = vi.mocked(WebBrowser.openBrowserAsync).mock.calls[0][0] as string
    expect(url.startsWith('https://github.com/duongnq2798/chenh/issues/new?title=')).toBe(true)
    expect(url).toContain(S1)
    expect(url).not.toContain(R1)
  })

  it('Hide this reporter keeps their boards off this phone until "Show them again"', async () => {
    q.feed = feed([feedItem(S1, R1, '2026-12-07T09:42:00.000Z'), feedItem(S2, R2, '2026-12-07T09:41:00.000Z')])
    await render(<BoardsScreen />)
    expect(testIds()).toEqual(['boards-row-0', 'boards-row-1'])
    expect(screen.queryByTestId('boards-hidden-note')).toBeNull()

    await fireEvent.press(within(screen.getByTestId('boards-row-0')).getByTestId('board-hide'))
    expect(getPrefs().hiddenReporters).toEqual([R1])
    expect(testIds()).toEqual(['boards-row-0'])
    expect(screen.getByTestId('boards-row-0-reporter').props.accessibilityLabel).toBe(`Reporter: ${R2}`)
    expect(screen.getByTestId('boards-hidden-note')).toBeTruthy()
    expect(screen.getByText('1 reporter hidden on this phone.')).toBeTruthy()

    // TalkBack hears what happened and where the way back is: the row it had focus on is gone.
    expect(a11y.announce).toHaveBeenCalledWith(
      'Reporter hidden. Their boards no longer show on this phone. Show them again sits above the list.',
    )

    await fireEvent.press(screen.getByTestId('boards-unhide'))
    expect(getPrefs().hiddenReporters).toEqual([])
    expect(testIds()).toEqual(['boards-row-0', 'boards-row-1'])
    expect(screen.queryByTestId('boards-hidden-note')).toBeNull()
  })

  it('when every board on the page is from a hidden reporter, says so and offers to show them', async () => {
    q.feed = feed([feedItem(S1, R1, '2026-12-07T09:42:00.000Z')])
    await render(<BoardsScreen />)
    await fireEvent.press(screen.getByTestId('board-hide'))
    expect(screen.getByTestId('boards-all-hidden')).toBeTruthy()
    expect(screen.queryByTestId('boards-empty')).toBeNull()
    // One way back, not two.
    expect(screen.queryByTestId('boards-hidden-note')).toBeNull()
    expect(screen.getByText('Every board here is from a reporter you hid')).toBeTruthy()
  })

  it('with a pending board of yours on top and every feed row hidden, says "every other board"', async () => {
    own.receipts = [mine]
    q.feed = feed([feedItem(S1, R1, '2026-12-07T09:42:00.000Z')])
    await render(<BoardsScreen />)
    await fireEvent.press(screen.getByTestId('board-hide'))
    expect(screen.getByTestId('boards-pending-row')).toBeTruthy()
    expect(screen.getByText('Every other board here is from a reporter you hid')).toBeTruthy()
    expect(screen.queryByText('Every board here is from a reporter you hid')).toBeNull()
  })

  it('says the summary above still counts every reporter, when one is hidden and the summary shows', async () => {
    q.feed = feed([feedItem(S1, R1, '2026-12-07T09:42:00.000Z'), feedItem(S2, R2, '2026-12-07T09:41:00.000Z')], {
      consensus: CONSENSUS,
    })
    const a = await render(<BoardsScreen />)
    expect(screen.getByTestId('boards-consensus')).toBeTruthy()
    await fireEvent.press(within(screen.getByTestId('boards-row-0')).getByTestId('board-hide'))
    expect(
      within(screen.getByTestId('boards-hidden-note')).getByText(/The summary above still counts every reporter\./),
    ).toBeTruthy()
    await fireEvent.press(within(screen.getByTestId('boards-row-0')).getByTestId('board-hide'))
    expect(
      within(screen.getByTestId('boards-all-hidden')).getByText(/The summary above still counts every reporter\./),
    ).toBeTruthy()
    await a.unmount()

    // No summary on screen: nothing to explain.
    await showHiddenReporters()
    q.feed = feed([feedItem(S1, R1, '2026-12-07T09:42:00.000Z'), feedItem(S2, R2, '2026-12-07T09:41:00.000Z')])
    await render(<BoardsScreen />)
    await fireEvent.press(within(screen.getByTestId('boards-row-0')).getByTestId('board-hide'))
    expect(screen.queryByText(/The summary above still counts every reporter/)).toBeNull()
  })

  it('asks for a longer page while reporters are hidden, and still shows at most 30 rows', async () => {
    const many = Array.from({ length: 40 }, (_, i) =>
      feedItem(sigFor(i), R2, new Date(Date.parse('2026-12-07T09:42:00Z') - i * 60_000).toISOString()),
    )
    q.feed = feed([feedItem(S1, R1, '2026-12-07T09:43:00.000Z'), ...many])
    await render(<BoardsScreen />)
    expect(q.limits.at(-1)).toBe(30)
    await fireEvent.press(within(screen.getByTestId('boards-row-0')).getByTestId('board-hide'))
    expect(q.limits.at(-1)).toBe(100)
    expect(testIds()).toHaveLength(30)
  })

  it('offers no Hide or Report on a board from the signed-in address, even one signed on another phone', async () => {
    sessionBox.value = { session: 'session-token', address: R1, exp: NOW + 3_600_000 }
    q.feed = feed([feedItem(S1, R1, '2026-12-07T09:42:00.000Z'), feedItem(S2, R2, '2026-12-07T09:41:00.000Z')])
    await render(<BoardsScreen />)
    expect(within(screen.getByTestId('boards-row-0')).queryByTestId('board-hide')).toBeNull()
    expect(within(screen.getByTestId('boards-row-0')).queryByTestId('board-report')).toBeNull()
    expect(within(screen.getByTestId('boards-row-1')).getByTestId('board-hide')).toBeTruthy()
  })

  it('a pending row next to a feed loaded before the seal, or one that failed to refresh, does not claim more', async () => {
    own.receipts = [mine] // confirmed 09:59:30
    q.feed = feed([], { fetchedAt: '2026-12-07T09:50:00.000Z' })
    const a = await render(<BoardsScreen />)
    expect(
      within(screen.getByTestId('boards-pending-row')).getByText(
        'Sealed on this phone and confirmed on Solana devnet. Not in the feed this phone last loaded (09:50 UTC).',
      ),
    ).toBeTruthy()
    await a.unmount()

    q.feed = { ...feed([], { fetchedAt: '2026-12-07T10:00:00.000Z' }), isError: true, error: new Error('x') }
    const b = await render(<BoardsScreen />)
    expect(
      within(screen.getByTestId('boards-pending-row')).getByText(
        /Not in the feed this phone last loaded \(10:00 UTC\)\./,
      ),
    ).toBeTruthy()
    await b.unmount()

    q.feed = feed([], { fetchedAt: '2026-12-07T10:00:00.000Z' })
    await render(<BoardsScreen />)
    expect(
      within(screen.getByTestId('boards-pending-row')).getByText(
        'Sealed on this phone and confirmed on Solana devnet. Not in the public feed yet.',
      ),
    ).toBeTruthy()
  })
})
