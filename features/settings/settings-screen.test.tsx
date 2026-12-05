/**
 * Smoke render for the direction-A Settings screen and the Seeker Genesis Token lookup card: every testID the
 * screen had stays, links out are links, and the theme and language choices read their selected state.
 * The wallet block (features/session) is stubbed: it has its own tests and e2e coverage.
 */
import { render, screen } from '@testing-library/react-native'
import { describe, expect, it, vi } from 'vitest'
import SettingsScreen from './settings-screen'

// Hoisted above the imports by vitest.
vi.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'en', languageTag: 'en-US' }] }))
vi.mock('expo-web-browser', () => ({ openBrowserAsync: vi.fn() }))
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.1.0' } } }))
vi.mock('@/features/session', () => ({ SessionCard: () => null }))

describe('Settings (direction A)', () => {
  it('keeps every testID and the about links', async () => {
    await render(<SettingsScreen />)
    const ids = [
      'screen-settings',
      'settings-lang-auto',
      'settings-lang-vi',
      'settings-lang-en',
      'settings-theme-light',
      'settings-theme-dark',
      'settings-theme-system',
      'settings-vibration',
      'settings-single-tap',
      'seeker-check',
      'seeker-check-input',
      'seeker-check-submit',
      'settings-privacy',
      'settings-terms',
      'settings-source',
      'settings-version',
      'settings-network',
    ]
    for (const id of ids) expect(screen.getByTestId(id)).toBeTruthy()
    for (const id of ['settings-privacy', 'settings-terms', 'settings-source']) {
      expect(screen.getByTestId(id).props.accessibilityRole).toBe('link')
    }
    expect(screen.getByText('Version 0.1.0')).toBeTruthy()
    expect(screen.getByText('Privacy')).toBeTruthy()
  })

  it('names the server this build talks to (e2e checks it before approving anything)', async () => {
    await render(<SettingsScreen />)
    expect(screen.getByTestId('settings-server').props.children).toBe('Server: chenh-api.vercel.app')
  })

  it('marks exactly one theme and one language as selected', async () => {
    await render(<SettingsScreen />)
    const selected = (prefix: string, values: string[]) =>
      values.filter((v) => screen.getByTestId(`${prefix}-${v}`).props.accessibilityState?.selected)
    expect(selected('settings-theme', ['light', 'dark', 'system'])).toHaveLength(1)
    expect(selected('settings-lang', ['auto', 'vi', 'en'])).toHaveLength(1)
  })
})
