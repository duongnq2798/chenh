/**
 * Chênh design tokens. Plain typed objects, no imports, so any screen or test can read them.
 * The reasons behind every value are in docs/DESIGN.md; change both together.
 * Contrast ratios in DESIGN.md §4 were computed from this file.
 */

export type ThemeName = 'light' | 'dark'

export interface ColorTokens {
  /** Screen background: the glass counter. */
  bg: string
  /** Cards, sheets, the receipt. */
  surface: string
  /** Sunken wells: slot grid, inputs, the maths panel. */
  surfaceSunken: string
  /** Body text and the primary button fill. */
  ink: string
  /** Secondary text. Still >= 4.5:1 on every surface. */
  inkMuted: string
  /** Text and icons on an `ink` fill. */
  onInk: string
  /** Decorative hairlines only (deliberately low contrast). */
  line: string
  /** Control borders, dashed empty slots, unlocked chips (>= 3:1). */
  lineStrong: string
  /** Focus ring (>= 3:1 on every surface). */
  focus: string
  /** The seal: only for signing and recorded states. */
  seal: string
  onSeal: string
  sealTint: string
  /** Gold is a material, not a state hue: only the locked chip (with its lock glyph) uses it. */
  gold: string
  goldTint: string
  /** Recorded, confirmed, fresh. */
  ok: string
  okTint: string
  /** Stale data, offline, check this value. */
  warn: string
  warnTint: string
  /** Failed, declined, rejected value. */
  danger: string
  dangerTint: string
  /** Links out (explorer, CoinGecko, GeckoTerminal). */
  link: string
  /** Opaque fill behind number chips laid over the board photo, and its text. */
  chipScrim: string
  onChip: string
  /** Camera and photo letterbox. */
  photoBg: string
}

const light: ColorTokens = {
  bg: '#F1F4F2',
  surface: '#FFFFFF',
  surfaceSunken: '#E6EBE8',
  ink: '#121716',
  inkMuted: '#4A5452',
  onInk: '#FFFFFF',
  line: '#D3DAD7',
  lineStrong: '#76827F',
  focus: '#1B4F8F',
  seal: '#A8231A',
  onSeal: '#FFFFFF',
  sealTint: '#F9E8E5',
  gold: '#735600',
  goldTint: '#F6EDCF',
  ok: '#17663D',
  okTint: '#E1F1E7',
  warn: '#7A5200',
  warnTint: '#FAEED8',
  danger: '#8C1C6A',
  dangerTint: '#F8E6F1',
  link: '#1B4F8F',
  chipScrim: '#121716',
  onChip: '#FFFFFF',
  photoBg: '#0B0E0D',
}

const dark: ColorTokens = {
  bg: '#0C100F',
  surface: '#151B19',
  surfaceSunken: '#1D2523',
  ink: '#EBF0EE',
  inkMuted: '#A7B2AF',
  onInk: '#121716',
  line: '#2A3331',
  lineStrong: '#6F7C79',
  focus: '#8DB7F2',
  seal: '#F08A7E',
  onSeal: '#2A0905',
  sealTint: '#3A1714',
  gold: '#E2C36A',
  goldTint: '#2F2810',
  ok: '#73CC97',
  okTint: '#12301F',
  warn: '#F1B457',
  warnTint: '#33240B',
  danger: '#E39AF0',
  dangerTint: '#3A1630',
  link: '#8DB7F2',
  chipScrim: '#000000',
  onChip: '#FFFFFF',
  photoBg: '#000000',
}

/** Light is the default theme: the audience buys physical gold and trust comes first. */
export const colors: Record<ThemeName, ColorTokens> = { light, dark }
export const defaultTheme: ThemeName = 'light'

/** Spacing in dp, on a 4 dp grid. */
export const spacing = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
  /** Side gutter on phones (360-412 dp wide). */
  gutter: 16,
  /** Smallest touch target, Android guideline. */
  touch: 48,
} as const

/** Three radii plus the circle of the seal. */
export const radii = {
  /** Receipt, cards, sheets: nearly square, like paper. */
  paper: 4,
  /** Buttons, inputs, slot wells. */
  control: 10,
  /** Number chips and badges. */
  pill: 999,
} as const

/** Font family names equal the file names in assets/fonts (Android loads each weight as its own family). */
export const fontFamily = {
  /** Product voice: headlines and the one big number. Has tnum; no ₫ glyph. */
  product: 'BarlowCondensed-SemiBold',
  /** Interface voice: body, buttons, forms. No tnum: never align prices in it. */
  ui: 'BeVietnamPro-Regular',
  uiMedium: 'BeVietnamPro-Medium',
  uiSemiBold: 'BeVietnamPro-SemiBold',
  /** Human voice: what a person typed or witnessed. */
  human: 'BeVietnamPro-Italic',
  /** Machine voice: addresses, signatures, prices in lists, times. Tabular by design. */
  ledger: 'IBMPlexMono-Regular',
  ledgerMedium: 'IBMPlexMono-Medium',
} as const

export type FontFamilyName = (typeof fontFamily)[keyof typeof fontFamily]

/** Files to load with expo-font, keyed by family name. Paths are relative to the repo root. */
export const fontFiles: Record<FontFamilyName, string> = {
  'BarlowCondensed-SemiBold': 'assets/fonts/BarlowCondensed-SemiBold.ttf',
  'BeVietnamPro-Regular': 'assets/fonts/BeVietnamPro-Regular.ttf',
  'BeVietnamPro-Medium': 'assets/fonts/BeVietnamPro-Medium.ttf',
  'BeVietnamPro-SemiBold': 'assets/fonts/BeVietnamPro-SemiBold.ttf',
  'BeVietnamPro-Italic': 'assets/fonts/BeVietnamPro-Italic.ttf',
  'IBMPlexMono-Regular': 'assets/fonts/IBMPlexMono-Regular.ttf',
  'IBMPlexMono-Medium': 'assets/fonts/IBMPlexMono-Medium.ttf',
}

export interface TypeStyle {
  fontFamily: FontFamilyName
  /** dp (scaled by the system font size; see maxFontSizeMultiplier). */
  fontSize: number
  /** dp. Be Vietnam Pro needs >= 1.45x for stacked marks (ặ ỗ ữ Ẳ); see DESIGN.md §3. */
  lineHeight: number
  letterSpacing: number
  /** Cap on Android font scaling for this step; undefined = no cap. */
  maxFontSizeMultiplier?: number
  /** Set fontVariant: ['tabular-nums'] where the font supports it. */
  tabular?: boolean
}

export const typography = {
  /** The one big number on Result ("+17,1"). Digits, sign and comma only. */
  monument: {
    fontFamily: 'BarlowCondensed-SemiBold',
    fontSize: 76,
    lineHeight: 80,
    letterSpacing: -0.5,
    maxFontSizeMultiplier: 1.2,
    tabular: true,
  },
  /** Screen titles. */
  display: {
    fontFamily: 'BarlowCondensed-SemiBold',
    fontSize: 34,
    lineHeight: 45,
    letterSpacing: 0,
    maxFontSizeMultiplier: 1.4,
  },
  /** Card titles, the world price on Today. */
  title: { fontFamily: 'BarlowCondensed-SemiBold', fontSize: 26, lineHeight: 34, letterSpacing: 0, tabular: true },
  /** Section headings inside a screen. */
  heading: { fontFamily: 'BeVietnamPro-SemiBold', fontSize: 18, lineHeight: 27, letterSpacing: 0 },
  lead: { fontFamily: 'BeVietnamPro-Regular', fontSize: 17, lineHeight: 26, letterSpacing: 0 },
  body: { fontFamily: 'BeVietnamPro-Regular', fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  bodyStrong: { fontFamily: 'BeVietnamPro-Medium', fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  small: { fontFamily: 'BeVietnamPro-Regular', fontSize: 13, lineHeight: 19, letterSpacing: 0.1 },
  caption: { fontFamily: 'BeVietnamPro-Medium', fontSize: 12, lineHeight: 18, letterSpacing: 0.2 },
  button: { fontFamily: 'BeVietnamPro-SemiBold', fontSize: 16, lineHeight: 24, letterSpacing: 0.1 },
  /** What a person typed or saw: shop name, the witness line. */
  human: { fontFamily: 'BeVietnamPro-Italic', fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  /** Prices in rows and slots. */
  ledgerLarge: { fontFamily: 'IBMPlexMono-Medium', fontSize: 18, lineHeight: 24, letterSpacing: 0 },
  /** Signatures, addresses, times, formulas. */
  ledger: { fontFamily: 'IBMPlexMono-Regular', fontSize: 14, lineHeight: 20, letterSpacing: 0 },
  ledgerSmall: { fontFamily: 'IBMPlexMono-Regular', fontSize: 12, lineHeight: 18, letterSpacing: 0 },
} as const satisfies Record<string, TypeStyle>

export type TypeStep = keyof typeof typography

/** Motion in ms. Under reduced motion every transition becomes `reduced` as an opacity crossfade. */
export const motion = {
  duration: {
    instant: 90,
    quick: 160,
    base: 240,
    slow: 420,
    /** The stamp landing on the photo. */
    stamp: 520,
    reduced: 120,
  },
  /** How long "Sign this board" must be held. */
  holdToSealMs: 600,
  /** Early release: the ring unwinds over this time. */
  holdReleaseMs: 200,
  /** Cubic-bezier control points (x1, y1, x2, y2) for Reanimated Easing.bezier. */
  easing: {
    out: [0.16, 1, 0.3, 1],
    inOut: [0.37, 0, 0.63, 1],
    /** The press of the stamp: fast in, a short settle. */
    stamp: [0.2, 0.9, 0.25, 1.1],
  },
  spring: { stiffness: 380, damping: 32, mass: 1 },
  /** The sealed stamp's resting tilt, degrees. 0 under reduced motion too (no change of meaning). */
  sealTiltDeg: -6,
} as const

/** expo-haptics calls per moment, as names so this file needs no import. All are skipped when haptics are off. */
export const haptics = {
  chipLocked: 'selectionAsync',
  holdStart: 'impactAsync:Light',
  holdComplete: 'impactAsync:Medium',
  sealed: 'notificationAsync:Success',
  declined: 'notificationAsync:Warning',
  failed: 'notificationAsync:Error',
} as const

/** Layout facts in dp. */
export const layout = {
  /** Narrowest phone we design for. */
  minWidth: 360,
  /** Content column cap on wide screens and tablets. */
  maxContentWidth: 560,
  /** Height of the "Sign this board" control. */
  signHeight: 64,
  /** Diameter of the seal stamped on the photo. */
  sealSize: 112,
  /** Height of a feed row before wrapping. */
  feedRowMin: 72,
  /** Number chip on the photo: height and min width. */
  chipHeight: 36,
  chipMinWidth: 56,
} as const

export const theme = {
  colors,
  defaultTheme,
  spacing,
  radii,
  fontFamily,
  fontFiles,
  typography,
  motion,
  haptics,
  layout,
}
export type Theme = typeof theme
