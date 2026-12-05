/**
 * Smoke render for the direction-A Scan screen on a phone without a camera: the e2e testIDs stay ("screen-scan",
 * "scan-type-prices"), the other ways in are buttons with their words, and Type prices goes to Confirm with a manual
 * capture. The camera path needs a device (e2e covers it).
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { describe, expect, it, vi } from 'vitest'
import ScanScreen from '@/app/scan'
import { clearCapture, getCapture } from './capture'

// Hoisted above the imports by vitest.
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }] }))
const browser = vi.hoisted(() => ({ openBrowserAsync: vi.fn(() => Promise.resolve()) }))
vi.mock('expo-web-browser', () => browser)
const nav = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }))
vi.mock('expo-router', () => ({ router: nav, useIsFocused: () => true }))
vi.mock('expo-camera', () => {
  const CameraView = Object.assign(() => null, { isAvailableAsync: () => Promise.resolve(false) })
  return { CameraView, useCameraPermissions: () => [null, vi.fn()] }
})
vi.mock('expo-image-picker', () => ({ launchImageLibraryAsync: vi.fn() }))
vi.mock('./ocr', () => ({ readBoardPhoto: vi.fn() }))

describe('Scan (direction A)', () => {
  it('offers the other ways in when there is no camera, and Type prices opens Confirm', async () => {
    clearCapture()
    await render(<ScanScreen />)
    await act(async () => {})
    expect(screen.getByTestId('screen-scan')).toBeTruthy()
    expect(screen.getByTestId('scan-no-camera')).toBeTruthy()
    expect(screen.queryByTestId('scan-shutter')).toBeNull()
    const type = screen.getByTestId('scan-type-prices')
    expect(type.props.accessibilityRole).toBe('button')
    expect(type.props.accessibilityLabel).toBe('Type prices')
    expect(screen.getByText('Choose photo')).toBeTruthy()
    await fireEvent.press(type)
    expect(nav.push).toHaveBeenCalledWith('/confirm')
    expect(getCapture()).toMatchObject({ source: 'manual', photo: null, parse: null })
    clearCapture()
  })

  it("shows a way in without a board: open SJC's price page, screenshot it, Choose photo", async () => {
    await render(<ScanScreen />)
    await act(async () => {})
    const card = screen.getByTestId('scan-no-board')
    expect(card).toBeTruthy()
    expect(screen.getByText('No board nearby?')).toBeTruthy()
    expect(screen.getByText(/take a screenshot of the price table, then Choose photo/)).toBeTruthy()
    const open = screen.getByTestId('scan-open-price-page')
    expect(open.props.accessibilityRole).toBe('button')
    await fireEvent.press(open)
    expect(browser.openBrowserAsync).toHaveBeenCalledWith('https://sjc.com.vn/gia-vang-online')
  })
})
