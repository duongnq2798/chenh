/**
 * Where Today hangs the 31-day line. On a tall window the line sits on the price board (as the A mockup); on a short
 * one it moves onto its own board under "Scan a board", so the action stays in the first viewport (DESIGN §9.1:
 * 360 × 640 dp). The budget: 16 top + price board with the line ~470 + 16 + plate ~86, plus status bar, header,
 * tab bar and navigation bar (~190), at font scale 1. Larger text scales the budget.
 */

/** Window height (dp, at font scale 1) from which the line fits on the board with "Scan a board" still in view. */
export const INLINE_CHART_MIN_HEIGHT = 780

export type ChartPlacement = 'inline' | 'separate'

export function chartPlacement(height: number, fontScale: number): ChartPlacement {
  const scale = Math.min(Math.max(Number.isFinite(fontScale) ? fontScale : 1, 1), 1.5)
  return height >= INLINE_CHART_MIN_HEIGHT * scale ? 'inline' : 'separate'
}
