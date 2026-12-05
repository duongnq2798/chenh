/**
 * Where Today hangs the 31-day line. On a tall window the line sits on the price board (as the A mockup); on a short
 * one it moves onto its own board under "Scan a board", so the action stays in the first viewport (DESIGN §9.1:
 * 360 × 640 dp). The budget, measured on docs/screenshots/1-today.png (411 dp wide, 2.625 px per dp) and corrected for
 * the copy since: 121 to the board's top; the board ~421 + the 4-line basis line 38 + the US dollar line 27 (8 gap +
 * one 19 dp line, short enough for one line in both languages at 360 dp) + the attribution under it 40; 12; the plate
 * 89; the tab bar and navigation bar 89. About 838 dp in English at 411 dp; Vietnamese at 360 dp wraps the title
 * (+19), about 857. Larger text scales the budget. The US dollar line moves with the line, so the short layout's
 * board is no taller than before.
 */

/** Window height (dp, at font scale 1) from which the line fits on the board with "Scan a board" still in view. */
export const INLINE_CHART_MIN_HEIGHT = 860

export type ChartPlacement = 'inline' | 'separate'

export function chartPlacement(height: number, fontScale: number): ChartPlacement {
  const scale = Math.min(Math.max(Number.isFinite(fontScale) ? fontScale : 1, 1), 1.5)
  return height >= INLINE_CHART_MIN_HEIGHT * scale ? 'inline' : 'separate'
}
