/**
 * The hold control and the status card keep what e2e/fakewallet.sh drives: `sign-hold` with the phase words as its
 * spoken label, `sign-declined` / `sign-failed` / `sign-pending` cards with the exact English words, and
 * `sign-error-dismiss` on the cards that can be closed.
 */
import { fireEvent, render, screen } from '@testing-library/react-native'
import { describe, expect, it, vi } from 'vitest'

import { HoldToSign, SignStatusCard } from './sign-control'
import type { UseSignBoard } from './use-sign-board'

// Hoisted above the imports by vitest.
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }] }))
vi.mock('expo-web-browser', () => ({ openBrowserAsync: vi.fn() }))

function fakeBoard(over: Partial<UseSignBoard> = {}): UseSignBoard {
  return {
    phase: 'idle',
    path: null,
    result: null,
    error: null,
    sent: null,
    blocker: null,
    busy: false,
    hint: false,
    pressIn: vi.fn(),
    pressOut: vi.fn(),
    activate: vi.fn(),
    reset: vi.fn(),
    ...over,
  }
}

describe('HoldToSign', () => {
  it('reads "Hold to sign this board" when idle and starts the hold on press-in', async () => {
    const board = fakeBoard()
    await render(<HoldToSign board={board} />)
    const control = screen.getByTestId('sign-hold')
    expect(control.props.accessibilityLabel).toBe('Hold to sign this board')
    expect(screen.getByText('Hold to sign this board')).toBeTruthy()
    fireEvent(control, 'pressIn')
    expect(board.pressIn).toHaveBeenCalled()
  })

  it('says "Keep holding" while holding and the phase words while busy', async () => {
    const { rerender } = await render(<HoldToSign board={fakeBoard({ phase: 'holding' })} />)
    expect(screen.getByTestId('sign-hold').props.accessibilityLabel).toBe('Keep holding')
    await rerender(<HoldToSign board={fakeBoard({ phase: 'wallet', busy: true })} />)
    const control = screen.getByTestId('sign-hold')
    expect(control.props.accessibilityLabel).toBe('Approve in your wallet')
    expect(control.props.accessibilityState).toMatchObject({ disabled: true, busy: true })
  })

  it('says why the wallet opens a second time, only while it is asked again', async () => {
    const { rerender } = await render(
      <HoldToSign board={fakeBoard({ phase: 'wallet', busy: true, retry: 'expired' })} />,
    )
    expect(screen.getByTestId('sign-retry')).toBeTruthy()
    expect(
      screen.getByText(
        'Solana devnet did not take the first transaction. Approve once more; nothing has been recorded yet.',
      ),
    ).toBeTruthy()
    await rerender(<HoldToSign board={fakeBoard({ phase: 'building', busy: true, retry: 'wallet-changed' })} />)
    expect(screen.getByText(/Approve once more to sign the board as a message/)).toBeTruthy()
    for (const phase of ['sending', 'confirming', 'failed'] as const) {
      await rerender(<HoldToSign board={fakeBoard({ phase, busy: phase !== 'failed', retry: 'expired' })} />)
      expect(screen.queryByTestId('sign-retry')).toBeNull()
    }
    await rerender(<HoldToSign board={fakeBoard({ phase: 'wallet', busy: true, retry: null })} />)
    expect(screen.queryByTestId('sign-retry')).toBeNull()
  })

  it('shows the reason when it is off', async () => {
    await render(<HoldToSign board={fakeBoard()} disabled disabledReason="Signing needs the internet" />)
    expect(screen.getByTestId('sign-disabled-reason')).toBeTruthy()
    expect(screen.getByText('Signing needs the internet')).toBeTruthy()
  })
})

describe('SignStatusCard', () => {
  it('declined: "Not signed, nothing was recorded" with a Close that resets', async () => {
    const board = fakeBoard({
      phase: 'declined',
      error: { kind: 'declined', key: 'sign.declined', code: 'declined' },
    })
    await render(<SignStatusCard board={board} />)
    expect(screen.getByTestId('sign-declined')).toBeTruthy()
    expect(screen.getByText(/^Not signed, nothing was recorded/)).toBeTruthy()
    fireEvent.press(screen.getByTestId('sign-error-dismiss'))
    expect(board.reset).toHaveBeenCalled()
  })

  it('failed: "Not recorded." with the code; pending has no Close', async () => {
    const failed = fakeBoard({
      phase: 'failed',
      error: { kind: 'failed', key: 'sign.sendFailed', code: 'send_failed' },
    })
    const { rerender } = await render(<SignStatusCard board={failed} />)
    expect(screen.getByTestId('sign-failed')).toBeTruthy()
    expect(screen.getByText(/^Not recorded\./)).toBeTruthy()
    expect(screen.getByTestId('sign-error-dismiss')).toBeTruthy()

    const pending = fakeBoard({
      phase: 'failed',
      error: { kind: 'pending', key: 'sign.pending', code: 'pending' },
    })
    await rerender(<SignStatusCard board={pending} />)
    expect(screen.getByTestId('sign-pending')).toBeTruthy()
    expect(screen.queryByTestId('sign-error-dismiss')).toBeNull()
  })

  it('shows nothing when there is no error', async () => {
    await render(<SignStatusCard board={fakeBoard()} />)
    expect(screen.queryByTestId('sign-declined')).toBeNull()
    expect(screen.queryByTestId('sign-failed')).toBeNull()
  })
})
