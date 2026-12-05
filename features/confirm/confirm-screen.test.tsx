/**
 * Smoke renders for the direction-A Confirm screen and its parts. They pin what e2e/fakewallet.sh relies on: the
 * screen and grid testIDs, the slot editor's testIDs, the grouped amount in each slot's spoken label (content-desc),
 * "Looks right" turning enabled once the SJC row is typed, and the English words.
 * SYNTHETIC: the prices are made-up test inputs inside the range check, not a real board.
 */
import { fireEvent, render, screen } from '@testing-library/react-native'
import { describe, expect, it, vi } from 'vitest'
import ConfirmScreen from '@/app/confirm'
import { clearCapture, setCapture } from '@/features/scan/capture'
import { NumberChip } from './number-chip'

// Hoisted above the imports by vitest.
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }] }))
vi.mock('expo-web-browser', () => ({ openBrowserAsync: vi.fn() }))
const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }))
vi.mock('expo-router', () => ({ router: nav, useRouter: () => nav }))
vi.mock('@/features/scan/ocr', () => ({ readBoardPhoto: vi.fn() }))
vi.mock('expo-image', () => ({ Image: () => null }))
vi.mock('expo-haptics', () => ({ selectionAsync: vi.fn(), impactAsync: vi.fn(), notificationAsync: vi.fn() }))

function startManual() {
  setCapture({ source: 'manual', photo: null, sample: null, observedAt: new Date().toISOString(), parse: null })
}

async function typeSlot(slot: string, digits: string) {
  await fireEvent.press(screen.getByTestId(slot))
  expect(screen.getByTestId('slot-editor')).toBeTruthy()
  await fireEvent.changeText(screen.getByTestId('slot-editor-input'), digits)
  await fireEvent.press(screen.getByTestId('slot-editor-save'))
}

describe('Confirm (direction A)', () => {
  it('keeps the e2e testIDs and words, and types the SJC row through the slot editor', async () => {
    startManual()
    await render(<ConfirmScreen />)
    expect(screen.getByTestId('screen-confirm')).toBeTruthy()
    expect(screen.getByTestId('slot-grid')).toBeTruthy()
    expect(screen.getByText('Looks right')).toBeTruthy()
    expect(screen.getByTestId('confirm-looks-right').props.accessibilityState).toMatchObject({ disabled: true })
    expect(screen.getByTestId('slot-sjc-b').props.accessibilityLabel).toMatch(/empty/)

    // The editor opens with every testID the e2e script drives, and previews the grouped amount.
    await fireEvent.press(screen.getByTestId('slot-sjc-b'))
    for (const id of ['slot-editor', 'slot-editor-input', 'slot-editor-save', 'slot-editor-cancel']) {
      expect(screen.getByTestId(id)).toBeTruthy()
    }
    // Touch-only backdrop: after Enter blurs the field, a keyboard can neither focus nor "click" it closed, and a
    // screen reader skips it (Cancel and Back are the way out).
    const backdrop = screen.getByTestId('slot-editor-backdrop', { includeHiddenElements: true })
    expect(backdrop.props.focusable).toBe(false)
    expect(backdrop.props.accessible).toBe(false)
    expect(backdrop.props.importantForAccessibility).toBe('no')
    await fireEvent.changeText(screen.getByTestId('slot-editor-input'), '150000000')
    expect(String(screen.getByTestId('slot-editor-preview').props.children)).toContain('150,000,000')
    expect(screen.queryByTestId('slot-editor-issue')).toBeNull()
    expect(screen.queryByTestId('slot-editor-invalid')).toBeNull()
    await fireEvent.press(screen.getByTestId('slot-editor-cancel'))
    expect(screen.queryByTestId('slot-editor')).toBeNull()

    await typeSlot('slot-sjc-b', '150000000')
    await typeSlot('slot-sjc-s', '152000000')
    expect(screen.getByTestId('slot-sjc-b').props.accessibilityLabel).toContain('150,000,000')
    expect(screen.getByTestId('slot-sjc-s').props.accessibilityLabel).toContain('152,000,000')
    expect(screen.getByTestId('confirm-looks-right').props.accessibilityState).toMatchObject({ disabled: false })
    clearCapture()
  })

  it('reopens the editor from the slot’s current number', async () => {
    startManual()
    await render(<ConfirmScreen />)
    await typeSlot('slot-sjc-b', '150000000')
    await fireEvent.press(screen.getByTestId('slot-sjc-b'))
    expect(screen.getByTestId('slot-editor-input').props.value).toBe('150000000')
    expect(screen.getByTestId('slot-editor-clear')).toBeTruthy()
    clearCapture()
  })

  it('flags an out-of-range typed price in the editor', async () => {
    startManual()
    await render(<ConfirmScreen />)
    await fireEvent.press(screen.getByTestId('slot-sjc-b'))
    await fireEvent.changeText(screen.getByTestId('slot-editor-input'), '1500')
    expect(screen.getByTestId('slot-editor-issue')).toBeTruthy()
    clearCapture()
  })

  it('shows the empty state when there is nothing to check', async () => {
    clearCapture()
    await render(<ConfirmScreen />)
    expect(screen.getByTestId('confirm-no-capture')).toBeTruthy()
  })
})

describe('NumberChip (direction A)', () => {
  it('reads its state aloud and keeps its digits as text in every look', async () => {
    for (const look of ['loose', 'selected', 'locked'] as const) {
      const { unmount } = await render(
        <NumberChip
          digits="150.000"
          look={look}
          outOfRange={false}
          code={look === 'locked' ? 'SJC bar, Mua vào' : undefined}
          accessibilityLabel={`150.000 ${look}`}
          onPress={() => {}}
          testID="chip-1"
        />,
      )
      const chip = screen.getByTestId('chip-1')
      expect(chip.props.accessibilityLabel).toBe(`150.000 ${look}`)
      expect(chip.props.accessibilityState).toMatchObject({ selected: look === 'selected' })
      expect(screen.getByText('150.000')).toBeTruthy()
      if (look === 'locked') expect(screen.getByText('SJC bar, Mua vào')).toBeTruthy()
      await unmount()
    }
  })
})
