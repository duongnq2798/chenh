/**
 * The Result slip and the maths row: the board's own prices on leaders, the honest "Not recorded yet" seat
 * (or "Recorded on Solana devnet" once sealed from Result), the sample label, and the 48 dp maths toggle.
 */
import { fireEvent, render, screen } from '@testing-library/react-native'
import { describe, expect, it, vi } from 'vitest'

import { NBSP } from '@/lib/format'
import type { Row } from '@/shared/gold'
import { BoardSlip } from './board-slip'
import type { ResultDraft } from './draft-store'
import { MathsToggle } from './maths-panel'

// Hoisted above the imports by vitest.
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }] }))
vi.mock('expo-web-browser', () => ({ openBrowserAsync: vi.fn() }))
vi.mock('expo-image', () => ({ Image: () => null }))

// Test inputs only: arbitrary numbers inside the contract's ranges, not real prices.
const row: Row = { k: 'sjc', b: 100_000_000, s: 110_000_000 }
const draft: ResultDraft = {
  id: 1,
  report: { v: 1, t: '2026-12-07T09:41Z', u: 'luong', rows: [row] },
  photoUri: null,
  sample: null,
  sealedSignature: null,
}

describe('BoardSlip', () => {
  it('prints Mua vào / Bán ra on leaders and the empty seat before signing', async () => {
    await render(<BoardSlip draft={draft} row={row} />)
    expect(screen.getByTestId('result-board')).toBeTruthy()
    // Spoken as words, like every other amount in the app; the printed value stays "100,000,000 ₫".
    expect(screen.getByTestId('result-board-b').props.accessibilityLabel).toBe('Shop buys (Mua vào): 100,000,000 đồng')
    expect(screen.getByTestId('result-board-s').props.accessibilityLabel).toBe('Shop sells (Bán ra): 110,000,000 đồng')
    expect(screen.getByText(`100,000,000${NBSP}₫`)).toBeTruthy()
    expect(screen.getByTestId('result-thumb-state').props.accessibilityLabel).toBe('Not recorded yet')
    expect(screen.getByText('Not recorded yet')).toBeTruthy()
    expect(screen.getByTestId('result-seen')).toBeTruthy()
    expect(screen.queryByTestId('result-sample')).toBeNull()
  })

  it('says "Recorded on Solana devnet" only once this board was sealed', async () => {
    await render(<BoardSlip draft={{ ...draft, sealedSignature: 'sig' }} row={row} />)
    expect(screen.getByText('Recorded on Solana devnet')).toBeTruthy()
    expect(screen.queryByText('Not recorded yet')).toBeNull()
  })

  it('labels a sample board', async () => {
    await render(
      <BoardSlip
        draft={{ ...draft, sample: { id: 's1', shop: 'Shop A', date: '2026-12-07', takenBy: 'tester' } }}
        row={row}
      />,
    )
    expect(screen.getByTestId('result-sample')).toBeTruthy()
    expect(screen.getByText('Sample board')).toBeTruthy()
  })
})

describe('MathsToggle', () => {
  it('reads Show / Hide the maths with its expanded state', async () => {
    const onPress = vi.fn()
    const { rerender } = await render(<MathsToggle open={false} onPress={onPress} testID="result-maths-toggle" />)
    const toggle = screen.getByTestId('result-maths-toggle')
    expect(toggle.props.accessibilityLabel).toBe('Show the maths')
    fireEvent.press(toggle)
    expect(onPress).toHaveBeenCalled()
    await rerender(<MathsToggle open onPress={onPress} testID="result-maths-toggle" />)
    expect(screen.getByTestId('result-maths-toggle').props.accessibilityLabel).toBe('Hide the maths')
  })
})
