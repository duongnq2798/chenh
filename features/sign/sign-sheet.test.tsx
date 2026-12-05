/**
 * The Sign sheet as Result opens it (real Result screen, SignBoardBar and SignSheet, signed in): it stays open while a
 * shop name is typed and the keyboard comes and goes, and only a touch, "Not now" or Back closes it. The backdrop is
 * touch-only: in CI (run 47518598420) adb's typed keys left touch mode, focus fell on a focusable backdrop and the
 * Space key "clicked" it, which closed the sheet. A hardware keyboard, D-pad or Switch Access could do the same.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react-native'
import { DeviceEventEmitter } from 'react-native'
import { setDimensions, setInsets } from 'vitest-native/helpers'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ResultScreen from '@/app/result'
import type { GoldRef } from '@/lib/api'
import type { ResultDraft } from '@/features/result/draft-store'
import { saveSession } from '@/features/session/session-store'

vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }] }))
vi.mock('expo-web-browser', () => ({ openBrowserAsync: vi.fn() }))
const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }))
vi.mock('expo-router', () => ({ useRouter: () => nav }))
vi.mock('expo-image', () => ({ Image: () => null }))
vi.mock('expo-haptics', () => ({
  selectionAsync: vi.fn(async () => {}),
  impactAsync: vi.fn(async () => {}),
  notificationAsync: vi.fn(async () => {}),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Success: 's', Warning: 'w', Error: 'e' },
}))

const ADDR = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'
// The wallet provider wraps the native Seeker Connect module; the sheet only needs the context value.
vi.mock('@/components/seeker-wallet-provider', () => ({
  WALLET_CHAIN: 'solana:devnet',
  useSeekerWallet: () => ({
    account: { address: 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1', label: 'fake' },
    capabilities: null,
    chain: 'solana:devnet',
    identity: { name: 'x' },
    ready: true,
    connect: vi.fn(),
    disconnect: vi.fn(),
    signIn: vi.fn(),
    signMessages: vi.fn(),
    signTransactions: vi.fn(),
    walletAvailability: vi.fn(),
  }),
}))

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

const REF: GoldRef = {
  at: '2026-12-05T01:05:00.000Z',
  vndPerOz: 98_800_000,
  usdPerOz: 3_749,
  vndPerLuong: 98_800_000 * 1.205653,
  vndPerChi: 98_800_000 * 0.1205653,
  change24hPct: 0.0063,
  cross: [],
  source: { endpoint: '/exchange_rates', fetchedAt: '2026-12-05T01:05:00.000Z' },
} as GoldRef

const ok = (data: unknown): Q => ({ isPending: false, isError: false, isRefetching: false, data, refetch: vi.fn() })

interface HostNode {
  props: Record<string, unknown>
  parent: HostNode | null
}

/** The nearest host above the sheet whose props pass the test. */
function hostAbove(testID: string, test: (props: Record<string, unknown>) => boolean): HostNode {
  let n = (screen.getByTestId(testID) as unknown as HostNode).parent
  while (n && !test(n.props)) n = n.parent
  if (!n) throw new Error(`no host above ${testID}`)
  return n
}

/** The host Modal (RCTModalHostView) that holds the sheet. */
const modalHost = () => hostAbove('sign-sheet', (p) => typeof p.onRequestClose === 'function' && 'animationType' in p)
/** The KeyboardAvoidingView around the sheet (the host with its onLayout). */
const kavHost = () => hostAbove('sign-sheet', (p) => typeof p.onLayout === 'function')

function shopValue() {
  return screen.getByTestId('sign-shop').props.value as string
}

async function openSheet() {
  await render(<ResultScreen />)
  expect(screen.getByTestId('sign-open')).toBeTruthy()
  await fireEvent.press(screen.getByTestId('sign-open'))
  expect(screen.getByTestId('sign-sheet')).toBeTruthy()
  // Signed in: the hold control, not the "sign in first" card.
  expect(screen.getByTestId('sign-hold')).toBeTruthy()
}

describe('Sign sheet', () => {
  beforeEach(async () => {
    draftBox.value = {
      id: 1,
      report: { v: 1, t: '2026-12-05T01:05Z', u: 'luong', rows: [{ k: 'sjc', b: 130_000_000, s: 135_000_000 }] },
      photoUri: null,
      sample: null,
      sealedSignature: null,
    } as unknown as ResultDraft
    q.ref = ok(REF)
    q.solana = { isPending: true, isError: false, refetch: vi.fn() }
    nav.push.mockClear()
    nav.back.mockClear()
    await saveSession({
      session: 'x.y',
      address: ADDR,
      sgt: null,
      skr: null,
      seekerCheck: 'ok',
      exp: Date.now() + 24 * 3_600_000,
    })
  })

  it('stays open while the shop name is typed and the keyboard comes and goes', async () => {
    await openSheet()
    const field = () => screen.getByTestId('sign-shop')
    await fireEvent(field(), 'focus')
    await act(async () => {
      DeviceEventEmitter.emit('keyboardDidShow', {
        endCoordinates: { screenX: 0, screenY: 915 - 300, width: 412, height: 300 },
        duration: 0,
        easing: 'keyboard',
      })
      setDimensions({ width: 412, height: 915 - 300, scale: 2.625, fontScale: 1 })
      setInsets({ top: 24, bottom: 300, left: 0, right: 0 })
    })
    for (const text of ['C', 'CI', 'CI ', 'CI T', 'CI TEST']) {
      await fireEvent.changeText(field(), text)
      expect(screen.getByTestId('sign-sheet')).toBeTruthy()
      expect(shopValue()).toBe(text)
    }
    expect(screen.getByText('CI TEST')).toBeTruthy()
    await fireEvent(field(), 'blur')
    await act(async () => {
      DeviceEventEmitter.emit('keyboardDidHide', null)
      setDimensions({ width: 412, height: 915, scale: 2.625, fontScale: 1 })
      setInsets({ top: 24, bottom: 0, left: 0, right: 0 })
    })
    expect(screen.getByTestId('sign-sheet')).toBeTruthy()
    expect(shopValue()).toBe('CI TEST')
    expect(nav.push).not.toHaveBeenCalled()
    expect(nav.back).not.toHaveBeenCalled()
  })

  it('keeps the hold control above the keyboard: padding, not height', async () => {
    await openSheet()
    const kav = kavHost()
    await act(async () => {
      ;(kav.props.onLayout as (e: unknown) => void)({
        persist() {},
        nativeEvent: { layout: { x: 0, y: 73, width: 412, height: 842 } },
      })
      DeviceEventEmitter.emit('keyboardDidShow', {
        endCoordinates: { screenX: 0, screenY: 915 - 300, width: 412, height: 300 },
      })
    })
    const flat = JSON.stringify(kavHost().props.style)
    expect(flat).toContain('"paddingBottom":300')
    expect(flat).not.toContain('"height":542')
  })

  it('the backdrop is touch-only: not focusable, so Space or Enter on a keyboard cannot close the sheet', async () => {
    await openSheet()
    await fireEvent.changeText(screen.getByTestId('sign-shop'), 'C')
    const backdrop = screen.getByTestId('sign-sheet-backdrop', { includeHiddenElements: true })
    // focusable={false} drops the key click; accessible={false} keeps it out of key focus on Android, where an
    // accessible view stays focusable; screen readers skip it.
    expect(backdrop.props.focusable).toBe(false)
    expect(backdrop.props.accessible).toBe(false)
    expect(backdrop.props.importantForAccessibility).toBe('no')
    // A touch still closes it, and "Not now" stays the keyboard and screen reader way out.
    await fireEvent.press(screen.getByTestId('sign-sheet-backdrop'))
    expect(screen.queryByTestId('sign-sheet')).toBeNull()
    await fireEvent.press(screen.getByTestId('sign-open'))
    expect(shopValue()).toBe('C')
    expect(screen.getByTestId('sign-not-now').props.focusable).not.toBe(false)
    await fireEvent.press(screen.getByTestId('sign-not-now'))
    expect(screen.queryByTestId('sign-sheet')).toBeNull()
  })

  it('Back on the dialog closes it (onRequestClose)', async () => {
    await openSheet()
    await act(async () => {
      ;(modalHost().props.onRequestClose as () => void)()
    })
    expect(screen.queryByTestId('sign-sheet')).toBeNull()
  })
})
