/**
 * The six haptic moments of DESIGN §3.4, as one call each. Skipped when Settings → Vibration is off.
 * Haptics never carry meaning on their own (emulators do not vibrate), so failures are ignored.
 */
import * as Haptics from 'expo-haptics'
import type { haptics as hapticTokens } from '@/constants/theme'
import { getPrefs } from './prefs'

export type HapticMoment = keyof typeof hapticTokens

const CALLS: Record<HapticMoment, () => Promise<void>> = {
  chipLocked: () => Haptics.selectionAsync(),
  holdStart: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  holdComplete: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  sealed: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  declined: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
  failed: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
}

export function haptic(moment: HapticMoment): void {
  if (!getPrefs().haptics) return
  try {
    CALLS[moment]().catch(() => {})
  } catch {
    // No haptics engine here.
  }
}
