/**
 * Smoke renders for the UI kit: every primitive mounts with real tokens (react-native-svg is mocked by the
 * vitest-native svg preset), keeps its testIDs and words, and hides decorative drawings from screen readers.
 */
import { fireEvent, render, screen } from '@testing-library/react-native'
import * as WebBrowser from 'expo-web-browser'
import { StyleSheet } from 'react-native'
import { describe, expect, it, vi } from 'vitest'
import { colors } from '@/constants/theme'

import {
  Attribution,
  Badge,
  Button,
  Chip,
  ComparisonBars,
  LacquerBoard,
  Leader,
  Money,
  PaperSlip,
  Perforation,
  SealMark,
  SealStamp,
  StatTile,
  StateCard,
  TabIcon,
  Text,
  WalletIcon,
  Wordmark,
} from './index'

// Hoisted above the imports by vitest.
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }] }))
vi.mock('expo-web-browser', () => ({ openBrowserAsync: vi.fn() }))

describe('UI kit', () => {
  it('Button keeps its label, role and testID in every variant', async () => {
    for (const variant of ['primary', 'secondary', 'seal', 'ghost', 'text'] as const) {
      const { unmount } = await render(<Button label="Scan a board" variant={variant} testID={`b-${variant}`} />)
      const b = screen.getByTestId(`b-${variant}`)
      expect(b.props.accessibilityLabel).toBe('Scan a board')
      expect(screen.getByText('Scan a board')).toBeTruthy()
      await unmount()
    }
  })

  it('Chip shows the short word and speaks the long one', async () => {
    await render(
      <Chip
        label="Connect"
        accessibilityLabel="Connect with Seeker"
        icon={<WalletIcon size={18} />}
        onPress={() => {}}
        testID="account-connect"
      />,
    )
    expect(screen.getByText('Connect')).toBeTruthy()
    expect(screen.getByTestId('account-connect').props.accessibilityLabel).toBe('Connect with Seeker')
  })

  it('Attribution keeps the exact words as its first text', async () => {
    await render(<Attribution source="coingecko" />)
    expect(screen.getByTestId('attribution-coingecko')).toBeTruthy()
    expect(screen.getByText('Data provided by CoinGecko')).toBeTruthy()
    await render(<Attribution source="geckoterminal" testID="t-gt" />)
    expect(screen.getByText('On-chain data provided by GeckoTerminal')).toBeTruthy()
  })

  it('Attribution opens coingecko.com for CoinGecko and geckoterminal.com for on-chain lines', async () => {
    const browser = vi.mocked(WebBrowser.openBrowserAsync)
    browser.mockClear()
    await render(
      <>
        <Attribution source="coingecko" />
        <Attribution source="geckoterminal" />
      </>,
    )
    await fireEvent.press(screen.getByTestId('attribution-coingecko'))
    expect(browser).toHaveBeenLastCalledWith('https://www.coingecko.com')
    await fireEvent.press(screen.getByTestId('attribution-geckoterminal'))
    expect(browser).toHaveBeenLastCalledWith('https://www.geckoterminal.com')
  })

  it('Attribution has no on-lacquer look any more: asked for one, it still draws link ink, underlined', async () => {
    // The removed variant: tsc fails here if the prop comes back, and the render below fails if its look does.
    // @ts-expect-error `variant` is not an Attribution prop
    await render(<Attribution source="coingecko" variant="onLacquer" />)
    const style = StyleSheet.flatten(screen.getByText('Data provided by CoinGecko').props.style)
    expect(style.color).toBe(colors.light.link)
    expect(style.textDecorationLine).toBe('underline')
  })

  it('Money writes product amounts in one Spectral run or digits plus tail', async () => {
    await render(<Money amount={11_900_000} variant="figure" testID="m-fig" />)
    expect(screen.getByText('11.9M ₫')).toBeTruthy()
    await render(<Money amount={32_900_000} variant="monument" signed testID="m-mon" />)
    expect(screen.getByText('+32.9')).toBeTruthy()
    expect(screen.getByText('M ₫')).toBeTruthy()
  })

  it('ComparisonBars prints every value and reads each row as one element', async () => {
    await render(
      <ComparisonBars
        testID="bars"
        gapNote="+32.9M above world gold"
        rows={[
          {
            key: 'world',
            label: 'World gold',
            sublabel: '(CoinGecko)',
            value: 119_100_000,
            valueText: '119.1M ₫',
            kind: 'reference',
          },
          {
            key: 'sell',
            label: 'Bán ra',
            sublabel: 'shop sells',
            value: 152_000_000,
            valueText: '152,000,000 ₫',
            kind: 'board',
            gapFrom: 119_100_000,
          },
        ]}
      />,
    )
    expect(screen.getByTestId('bars-world').props.accessibilityLabel).toBe('World gold (CoinGecko): 119.1M ₫')
    expect(screen.getByText('152,000,000 ₫')).toBeTruthy()
    expect(screen.getByText('+32.9M above world gold')).toBeTruthy()
  })

  it('Leader reads label and amount together', async () => {
    await render(<Leader label="Mua vào" value="150,000,000 ₫" testID="lead" />)
    expect(screen.getByTestId('lead').props.accessibilityLabel).toBe('Mua vào: 150,000,000 ₫')
  })

  it('the story surfaces, seals, tiles and states mount', async () => {
    await render(
      <>
        <LacquerBoard testID="board">
          <Text tone="goldOnLacquer" variant="boardPrice">
            119.1
          </Text>
        </LacquerBoard>
        <PaperSlip testID="slip">
          <Text>Slip</Text>
          <Perforation />
        </PaperSlip>
        <SealMark variant="dashed" size={92} seatLabel="Not recorded yet" testID="seat" />
        <SealMark variant="stamped" time="01:05 UTC" network="devnet" testID="stamp" />
        <SealStamp time="01:05" date="05.12.2026" animate testID="stamp2" accessibilityLabel="Recorded" />
        <StatTile label="Break-even" value="+1.33%" caption="buy-back must rise" testID="tile" />
        <StateCard kind="empty" body="No signed boards yet." />
        <Badge label="+27.6%" tone="gold" />
        <TabIcon name="today" focused />
        <Wordmark testID="wordmark" />
      </>,
    )
    for (const id of ['board', 'slip', 'seat', 'stamp2', 'tile', 'state-empty', 'wordmark']) {
      expect(screen.getByTestId(id), id).toBeTruthy()
    }
    expect(screen.getByTestId('seat').props.accessibilityLabel).toBe('Not recorded yet')
    // The stamp without a label is decorative: hidden from screen readers (the screen writes the words).
    expect(screen.queryByTestId('stamp')).toBeNull()
    expect(screen.getByTestId('stamp', { includeHiddenElements: true }).props.importantForAccessibility).toBe(
      'no-hide-descendants',
    )
    expect(screen.getByTestId('tile').props.accessibilityLabel).toBe('Break-even: +1.33%. buy-back must rise')
    expect(screen.getByTestId('wordmark').props.accessibilityLabel).toBe('Chênh')
  })
})
