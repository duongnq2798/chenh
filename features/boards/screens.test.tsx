/**
 * Smoke renders for the direction-A Sealed receipt and the Boards feed row: the e2e testIDs and English words stay,
 * every amount on screen is the report's own number formatted by lib/format, and nothing claims a chain time.
 * Test inputs only, not real reports.
 */
import { render, screen } from '@testing-library/react-native'
import { StyleSheet } from 'react-native'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SealedScreen from '@/app/sealed'
import type { SealedResult } from '@/features/sign/sign-machine'
import { BoardRow } from './board-row'
import type { FeedItemX } from './feed-model'

// Hoisted above the imports by vitest.
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }] }))
vi.mock('expo-web-browser', () => ({ openBrowserAsync: vi.fn() }))
vi.mock('expo-router', () => ({
  useRouter: () => ({ push: vi.fn(), dismissTo: vi.fn(), back: vi.fn() }),
  useLocalSearchParams: () => ({}),
}))
const store = vi.hoisted(() => ({ receipt: null as SealedResult | null, loaded: true }))
vi.mock('@/features/sign/sealed-store', () => ({
  useSealed: () => store.receipt,
  isSealedLoaded: () => store.loaded,
}))

const SIG = '5'.repeat(88)
const ADDR = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'

const receipt: SealedResult = {
  signature: SIG,
  explorer: `https://explorer.solana.com/tx/${SIG}?cluster=devnet`,
  path: 'A',
  report: { v: 1, t: '2026-12-05T01:05Z', u: 'luong', rows: [{ k: 'sjc', b: 150_000_000, s: 152_000_000 }], r: ADDR },
  confirmedAt: Date.parse('2026-12-05T01:05:42Z'),
}

function item(over: Partial<FeedItemX> = {}): FeedItemX {
  return {
    signature: SIG,
    at: '2026-12-05T01:06:00.000Z',
    path: 'A',
    report: {
      v: 1,
      t: '2026-12-05T01:05Z',
      u: 'luong',
      rows: [
        { k: 'sjc', b: 150_000_000, s: 152_000_000 },
        { k: 'nhan9999', s: 149_000_000 },
      ],
      r: ADDR,
    },
    skr: null,
    verifiedSeeker: true,
    premium: null,
    ...over,
  }
}

describe('Sealed receipt', () => {
  beforeEach(() => {
    store.receipt = receipt
    store.loaded = true
  })

  it('keeps every id the e2e sealed regex looks for, and the words', async () => {
    await render(<SealedScreen />)
    for (const id of ['screen-sealed', 'sealed-receipt', 'sealed-heading', 'sealed-signature']) {
      expect(screen.getByTestId(id)).toBeTruthy()
    }
    expect(screen.getByText('Board recorded on Solana devnet')).toBeTruthy()
    expect(screen.getByText('Confirmed on Solana devnet')).toBeTruthy()
    expect(screen.getByText('See it in Boards')).toBeTruthy()
    expect(screen.getByText('Scan another board')).toBeTruthy()
    expect(screen.getByTestId('sealed-explorer')).toBeTruthy()
  })

  it('shows the signed amounts as receipt lines and the signature in full', async () => {
    await render(<SealedScreen />)
    expect(screen.getByText('150,000,000 ₫')).toBeTruthy()
    expect(screen.getByText('152,000,000 ₫')).toBeTruthy()
    expect(screen.getByTestId('sealed-signature').props.accessibilityLabel).toContain(SIG)
  })

  it('labels the only clock under Recorded as this phone seeing the confirmation', async () => {
    await render(<SealedScreen />)
    expect(screen.getByText('2026-12-05 01:05:42 UTC')).toBeTruthy()
    expect(screen.getByText('When this phone saw the confirmation, not the block time.')).toBeTruthy()
    expect(
      screen.getByText('A signature proves who reported a board and when, not that the board was true.'),
    ).toBeTruthy()
  })

  it('hides the stamp from screen readers (the heading says it)', async () => {
    await render(<SealedScreen />)
    expect(screen.getByTestId('sealed-stamp', { includeHiddenElements: true }).props.importantForAccessibility).toBe(
      'no-hide-descendants',
    )
  })

  it('says so when there is no receipt', async () => {
    store.receipt = null
    await render(<SealedScreen />)
    expect(screen.getByTestId('sealed-empty')).toBeTruthy()
    expect(screen.queryByTestId('sealed-receipt')).toBeNull()
  })
})

describe('Boards row', () => {
  it('prints each price on a receipt line and keeps its testIDs', async () => {
    await render(
      <BoardRow item={item()} filter={null} now={Date.parse('2026-12-05T02:00Z')} premiumsShowable testID="row" />,
    )
    expect(screen.getByTestId('row')).toBeTruthy()
    expect(screen.getByTestId('row-sjc')).toBeTruthy()
    expect(screen.getByTestId('row-nhan9999')).toBeTruthy()
    expect(screen.getByText('152,000,000 ₫')).toBeTruthy()
    expect(screen.getByText('149,000,000 ₫')).toBeTruthy()
    expect(screen.getByTestId('row-seeker')).toBeTruthy()
    expect(screen.getByTestId('row-reporter')).toBeTruthy()
    expect(screen.getByTestId('row-path')).toBeTruthy()
  })

  it('compact (Today) shows the lead kind only, no path line', async () => {
    await render(
      <BoardRow
        item={item()}
        filter={null}
        now={Date.parse('2026-12-05T02:00Z')}
        premiumsShowable
        compact
        testID="row"
      />,
    )
    expect(screen.getByTestId('row-sjc')).toBeTruthy()
    expect(screen.queryByTestId('row-nhan9999')).toBeNull()
    expect(screen.queryByTestId('row-path')).toBeNull()
  })

  it('offers the receipt only for boards this phone sealed', async () => {
    await render(
      <BoardRow item={item()} filter={null} now={Date.parse('2026-12-05T02:00Z')} premiumsShowable mine testID="row" />,
    )
    expect(screen.getByTestId('row-receipt')).toBeTruthy()
  })

  it("labels the premium as Chênh's calculation from CoinGecko's XAU rate at that time", async () => {
    const premium = {
      kind: 'sjc' as const,
      unit: 'luong' as const,
      worldValue: 120_000_000,
      premiumSell: 32_000_000,
      premiumSellPct: 0.2667,
      sellBackLoss: 2_000_000,
      sellBackLossPct: 0.0132,
      breakEvenPct: 0.0133,
    }
    await render(
      <BoardRow
        item={item({ premium, premiums: [premium, null] })}
        filter={null}
        now={Date.parse('2026-12-05T02:00Z')}
        premiumsShowable
        testID="row"
      />,
    )
    expect(screen.getByText("Chênh's calculation from CoinGecko's XAU rate at that time")).toBeTruthy()
  })

  it('a pending row (sealed here, not in the feed yet) says so in words and shows no premium', async () => {
    await render(
      <BoardRow
        item={item({ at: null })}
        filter={null}
        now={Date.parse('2026-12-05T02:00Z')}
        premiumsShowable
        mine
        pending
        testID="row"
      />,
    )
    expect(screen.getByTestId('row-pending')).toBeTruthy()
    expect(screen.getByText('Pending')).toBeTruthy()
    // True for both paths: on Path B Chênh's server sends the anchor, so "recorded from this phone" would not be.
    expect(
      screen.getByText('Sealed on this phone and confirmed on Solana devnet. Not in the public feed yet.'),
    ).toBeTruthy()
    expect(screen.queryByTestId('row-premium')).toBeNull()
    expect(screen.getByTestId('row-receipt')).toBeTruthy()
    expect(screen.queryByTestId('board-report')).toBeNull()
  })

  it("Report a problem and Hide this reporter sit on other people's rows only, 48 dp to touch", async () => {
    const a = await render(
      <BoardRow
        item={item()}
        filter={null}
        now={Date.parse('2026-12-05T02:00Z')}
        premiumsShowable
        moderation
        testID="row"
      />,
    )
    const report = screen.getByTestId('board-report')
    const hide = screen.getByTestId('board-hide')
    expect(screen.getByText('Report a problem')).toBeTruthy()
    expect(screen.getByText('Hide this reporter')).toBeTruthy()
    expect(report.props.accessibilityLabel).toBe('Report a problem with this board on GitHub')
    expect(report.props.accessibilityHint).toBe('Opens in the browser')
    // A link out of the app: it carries the external-link mark (DESIGN §5, §8).
    expect(screen.getByTestId('board-report-external', { includeHiddenElements: true })).toBeTruthy()
    expect(StyleSheet.flatten(report.props.style).minHeight).toBeGreaterThanOrEqual(48)
    expect(StyleSheet.flatten(hide.props.style).minHeight).toBeGreaterThanOrEqual(48)
    expect(hide.props.accessibilityRole).toBe('button')
    await a.unmount()

    // Your own address, signed on another phone (no receipt here): neither Report nor Hide.
    const own = await render(
      <BoardRow
        item={item()}
        filter={null}
        now={Date.parse('2026-12-05T02:00Z')}
        premiumsShowable
        moderation
        ownAddress={ADDR}
        testID="row"
      />,
    )
    expect(screen.queryByTestId('board-report')).toBeNull()
    expect(screen.queryByTestId('board-hide')).toBeNull()
    await own.unmount()

    const b = await render(
      <BoardRow
        item={item()}
        filter={null}
        now={Date.parse('2026-12-05T02:00Z')}
        premiumsShowable
        moderation
        mine
        testID="row"
      />,
    )
    expect(screen.queryByTestId('board-report')).toBeNull()
    expect(screen.queryByTestId('board-hide')).toBeNull()
    await b.unmount()

    await render(
      <BoardRow
        item={item()}
        filter={null}
        now={Date.parse('2026-12-05T02:00Z')}
        premiumsShowable
        moderation
        compact
        testID="row"
      />,
    )
    expect(screen.queryByTestId('board-report')).toBeNull()
  })
})
