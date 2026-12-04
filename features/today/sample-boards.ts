/**
 * Whether Today may offer "Try a sample board". The manifest loader lives with Scan (features/scan/samples.ts,
 * reading assets/boards/manifest.json, shipped empty): no invented boards, so the link stays hidden until real
 * photos with shop, date and photographer are added there.
 */
import { sampleBoards } from '@/features/scan/samples'

export function hasSampleBoards(): boolean {
  try {
    return sampleBoards().length > 0
  } catch {
    return false
  }
}
