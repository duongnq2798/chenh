/**
 * Accessibility state that changes how the app moves and how the sign control works (DESIGN §3.3, §3.5).
 * Both hooks read once on mount and then follow the system's change events. The last value read is kept for the next
 * component that mounts, so a sheet opened later starts with the real value instead of false. Starting false and then
 * flipping changed the sign sheet's Modal animationType after it opened, and React Native rebuilds the dialog for that.
 */
import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'

type A11yEvent = 'reduceMotionChanged' | 'screenReaderChanged'

const lastKnown: Record<A11yEvent, boolean> = { reduceMotionChanged: false, screenReaderChanged: false }

function useA11yFlag(read: () => Promise<boolean>, event: A11yEvent): boolean {
  const [value, setValue] = useState(() => lastKnown[event])
  useEffect(() => {
    let alive = true
    const set = (v: boolean) => {
      lastKnown[event] = Boolean(v)
      if (alive) setValue(Boolean(v))
    }
    read()
      .then(set)
      .catch(() => {
        // Unknown: keep the last known value (false at first).
      })
    const sub = AccessibilityInfo.addEventListener(event, (v: boolean) => set(v))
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
