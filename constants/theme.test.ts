/**
 * The colour and type rules in docs/DESIGN.md §4-§5, checked against the token values themselves:
 * text >= 4.5:1, control edges >= 3:1 (WCAG 2.x relative luminance), and the line-height floors from DESIGN.md §4.2
 * (what they do and do not guarantee for stacked marks is written next to the Spectral check).
 */
import { describe, expect, it } from 'vitest'
import { colors, fontFamily, fontFiles, typography, type ColorTokens, type ThemeName } from './theme'

function channel(v: number): number {
  const c = v / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const m = /^#([0-9a-f]{6})$/i.exec(hex)
  if (!m) throw new Error(`not an opaque #RRGGBB colour: ${hex}`)
  const n = parseInt(m[1], 16)
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

type Key = keyof ColorTokens
const themes: ThemeName[] = ['light', 'dark']

describe('contrast', () => {
  it('computes the WCAG ratio', () => {
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 5)
    expect(contrast('#777777', '#777777')).toBe(1)
  })

  const textOnGround: Key[] = ['ink', 'inkMuted', 'seal', 'gold', 'ok', 'warn', 'danger', 'link']
  const grounds: Key[] = ['bg', 'surface', 'surfaceSunken']

  for (const name of themes) {
    describe(name, () => {
      const c = colors[name]
      const ratio = (a: Key, b: Key) => contrast(c[a], c[b])

      it('text tones reach 4.5:1 on every ground', () => {
        for (const fg of textOnGround)
          for (const bg of grounds) expect(ratio(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
      })

      it('label pairs reach 4.5:1', () => {
        const pairs: [Key, Key][] = [
          ['onGoldLeaf', 'goldLeaf'],
          ['onSeal', 'seal'],
          ['onSeal', 'sealDeep'],
          ['onInk', 'ink'],
          ['ink', 'sealTint'],
          ['seal', 'sealTint'],
          ['inkMuted', 'sealTint'],
          ['ink', 'goldTint'],
          ['gold', 'goldTint'],
          ['inkMuted', 'goldTint'],
          ['onLacquer', 'lacquer'],
          ['onLacquerMuted', 'lacquer'],
          ['goldOnLacquer', 'lacquer'],
          ['ok', 'okTint'],
          ['warn', 'warnTint'],
          ['danger', 'dangerTint'],
          ['inkMuted', 'okTint'],
          ['inkMuted', 'warnTint'],
          ['inkMuted', 'dangerTint'],
          ['onChip', 'chipScrim'],
        ]
        for (const [fg, bg] of pairs) expect(ratio(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5)
      })

      it('control edges and focus reach 3:1', () => {
        for (const bg of grounds) {
          expect(ratio('lineStrong', bg), `lineStrong on ${bg}`).toBeGreaterThanOrEqual(3)
          expect(ratio('focus', bg), `focus on ${bg}`).toBeGreaterThanOrEqual(3)
        }
        expect(ratio('seal', 'bg'), 'seal fill on bg').toBeGreaterThanOrEqual(3)
        expect(ratio('seal', 'surface'), 'seal fill on surface').toBeGreaterThanOrEqual(3)
        expect(ratio('lineOnLacquer', 'lacquer'), 'gilt frame on lacquer').toBeGreaterThanOrEqual(3)
        expect(ratio('gold', 'surface'), 'selected tab outline').toBeGreaterThanOrEqual(3)
        // The gold-leaf button is found by its `gold` edge in light, by its fill in dark.
        expect(Math.max(ratio('gold', 'bg'), ratio('goldLeaf', 'bg')), 'gold-leaf button edge').toBeGreaterThanOrEqual(
          3,
        )
        // Result comparison bars: the gap segment and the reference tick must stand out from what they lie on.
        // Board above world gold: both lie on the gold-leaf fill. Board below: both lie on the empty track.
        expect(ratio('gapOnLeaf', 'goldLeaf'), 'bar gap on the gold-leaf fill').toBeGreaterThanOrEqual(3)
        expect(ratio('onGoldLeaf', 'goldLeaf'), 'bar tick on the gold-leaf fill').toBeGreaterThanOrEqual(3)
        expect(ratio('gold', 'surfaceSunken'), 'bar gap on the track').toBeGreaterThanOrEqual(3)
        expect(ratio('ink', 'surfaceSunken'), 'bar tick on the track').toBeGreaterThanOrEqual(3)
        // The board is found by its fill in light and by its gilt frame in dark.
        expect(Math.max(ratio('lacquer', 'bg'), ratio('lineOnLacquer', 'bg')), 'board edge').toBeGreaterThanOrEqual(3)
      })
    })
  }

  it('the lacquer board is an object: the same board in both themes, apart from its own black', () => {
    for (const k of ['onLacquer', 'onLacquerMuted', 'goldOnLacquer', 'lineOnLacquer'] as Key[]) {
      expect(colors.dark[k], k).toBe(colors.light[k])
    }
  })

  it('light and dark define the same tokens', () => {
    expect(Object.keys(colors.dark).sort()).toEqual(Object.keys(colors.light).sort())
  })
})

describe('type scale', () => {
  const steps = Object.entries(typography)

  it('every family has a font file', () => {
    for (const [, t] of steps) expect(fontFiles[t.fontFamily], t.fontFamily).toBeDefined()
    for (const family of Object.values(fontFamily))
      expect(fontFiles[family], family).toMatch(/^assets\/fonts\/.+\.ttf$/)
  })

  it('Be Vietnam Pro steps keep line height >= 1.45x (stacked marks)', () => {
    for (const [name, t] of steps) {
      if (!t.fontFamily.startsWith('BeVietnamPro')) continue
      expect(t.lineHeight / t.fontSize, name).toBeGreaterThanOrEqual(1.45)
    }
  })

  // Spectral SemiBold, measured with fontTools: typo ascent 1.059 em, descent 0.463 em; tallest lowercase stacked mark
  // 0.901 em, tallest stacked capital 1.051 em. React Native shares the leading equally above and below, so the line
  // box reaches 1.059 - (1.522 - ratio) / 2 em above the baseline: 1.40x keeps lowercase marks inside (needs 1.21x)
  // but not stacked capitals (needs 1.51x; see the TypeStyle note in theme.ts and DESIGN.md §4.2).
  it('Spectral steps that can carry letters keep line height >= 1.40x (lowercase stacked marks inside the box)', () => {
    for (const [name, t] of steps) {
      if (t.fontFamily !== fontFamily.product) continue
      const digitsOnly = 'digitsOnly' in t && t.digitsOnly === true
      if (digitsOnly) expect(t.lineHeight / t.fontSize, name).toBeGreaterThanOrEqual(1.05)
      else expect(t.lineHeight / t.fontSize, name).toBeGreaterThanOrEqual(1.4)
    }
  })

  it('Spectral figures are proportional (no "$3 , 749" from tabular commas)', () => {
    for (const [name, t] of steps) {
      if (t.fontFamily !== fontFamily.product) continue
      expect('figures' in t ? t.figures : undefined, name).toBe('proportional')
    }
  })
})
