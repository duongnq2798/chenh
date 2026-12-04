/**
 * Accessibility state that changes how the app moves and how the sign control works (DESIGN §3.3, §3.5).
 * Both hooks read once on mount and then follow the system's change events.
 */
import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'

type A11yEvent = 'reduceMotionChanged' | 'screenReaderChanged'

function useA11yFlag(read: () => Promise<boolean>, event: A11yEvent): boolean {
  const [value, setValue] = useState(false)
  useEffect(() => {
    let alive = true
    read()
      .then((v) => {
        if (alive) setValue(Boolean(v))
      })
      .catch(() => {
        // Unknown: keep the default (false).
      })
    const sub = AccessibilityInfo.addEventListener(event, (v: boolean) => setValue(Boolean(v)))
    return () => {
      alive = false
      sub?.remove?.()
    }
  }, [read, event])
  return value
}

const readReduceMotion = () => AccessibilityInfo.isReduceMotionEnabled()
const readScreenReader = () => AccessibilityInfo.isScreenReaderEnabled()

/** True when the system asks for less motion: transitions become short crossfades. */
export function useReducedMotion(): boolean {
  return useA11yFlag(readReduceMotion, 'reduceMotionChanged')
}

/** True while TalkBack (or another screen reader) is on: hold controls accept a plain activation. */
export function useScreenReader(): boolean {
  return useA11yFlag(readScreenReader, 'screenReaderChanged')
}

/** Announces a sentence to the screen reader (live-region style); does nothing when none is running. */
export function announce(message: string) {
  try {
    AccessibilityInfo.announceForAccessibility(message)
  } catch {
    // Not available (tests, web): nothing to announce to.
  }
}
