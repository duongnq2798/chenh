/**
 * Chênh design tokens, direction A "Tiệm vàng" (gold shop). Plain typed objects, no imports, so any screen or test
 * can read them. The reasons behind every value are in docs/DESIGN.md; change both together.
 * constants/theme.test.ts checks every contrast pair and line-height rule against these values.
 *
 * The story: world gold hangs on a dark lacquer price board (Today); your board prints onto a paper slip (Result);
 * signing presses the red seal onto the slip (Sealed). Gold leaf is the material you touch (the primary action,
 * the selected tab, a locked chip); lacquer red belongs only to signing and the stamp; money is ink.
 */

export type ThemeName = 'light' | 'dark'

export interface ColorTokens {
  /** Screen ground: shop paper. */
  bg: string
  /** The slip, cards, sheets, the tab bar, the header chip. */
  surface: string
  /** Sunken wells: maths panel, tags, inputs, slot wells, bar tracks. */
  surfaceSunken: string
  /** Body text and every money value. */
  ink: string
  /** Secondary text. Still >= 4.5:1 on every surface. */
  inkMuted: string
  /** Text and icons on an `ink` fill (rare in this direction). */
  onInk: string
  /** Decorative hairlines only (deliberately low contrast). */
  line: string
  /** Control borders, dashed empty seal seat, dotted leaders, perforation (>= 3:1). */
  lineStrong: string
  /** Focus ring (>= 3:1 on every surface). */
  focus: string
  /** Lacquer red: the sign control, the stamp, recorded glyphs. Nothing else. */
  seal: string
  /** The hold-to-sign fill growing over `seal`. */
  sealDeep: string
  onSeal: string
  /** Band at the top of the sealed receipt. */
  sealTint: string
  /** Decorative 1 dp inner frame on the seal button (below 3:1 on purpose; the fill carries the edge). */
  sealFrame: string
  /** Gold edge of gold-leaf controls, the selected-tab outline, gold text, locked chip border. */
  gold: string
  /** Gold leaf: fill of the primary action ("Scan a board", "See it in Boards"). Always with a `gold` edge. */
  goldLeaf: string
  /** Label on `goldLeaf`. */
  onGoldLeaf: string
  /** Decorative 1 dp inner frame on gold-leaf controls (below 3:1 on purpose). */
  goldFrame: string
  /** The comparison-bar gap segment where it lies over a gold-leaf bar (>= 3:1 on `goldLeaf` in both themes). */
  gapOnLeaf: string
  /** Selected tab pill, token disc, locked chip fill, gold badge. */
  goldTint: string
  /** The world-price board. An object, not a surface: the same lacquer in both themes (darker in dark). */
  lacquer: string
  onLacquer: string
  onLacquerMuted: string
  /** The gilded world price and the 31-day line on the board. */
  goldOnLacquer: string
  /** The board's inner gilt frame and its dashed rules. */
  lineOnLacquer: string
  /** Warm shadow colour for elevation (Android 9+ honours shadowColor). */
  shadow: string
  /** Recorded, confirmed, fresh. */
  ok: string
  okTint: string
  /** Stale data, offline, check this value. */
  warn: string
  warnTint: string
  /** Failed, declined, rejected value (plum, never red). */
  danger: string
  dangerTint: string
  /** Links out (explorer, CoinGecko, GeckoTerminal): ballpoint blue. */
  link: string
  /** Opaque fill behind number chips laid over the board photo, and its text. */
  chipScrim: string
  onChip: string
  /** Camera and photo letterbox. */
  photoBg: string
}

const light: ColorTokens = {
  bg: '#F4ECDD',
  surface: '#FFFAF0',
  surfaceSunken: '#EADFCB',
  ink: '#1F1813',
  inkMuted: '#5C4F43',
  onInk: '#FFFAF0',
  line: '#DED1BB',
  lineStrong: '#8A7763',
  focus: '#2346A0',
  seal: '#A31F1A',
  sealDeep: '#7A1410',
  onSeal: '#FFF7EC',
  sealTint: '#F7E2D9',
  sealFrame: 'rgba(255, 247, 236, 0.38)',
  gold: '#7A5712',
  goldLeaf: '#D6AB4E',
  onGoldLeaf: '#1F1813',
  goldFrame: 'rgba(122, 87, 18, 0.45)',
  gapOnLeaf: '#6B4A10',
  goldTint: '#F2E2BA',
  lacquer: '#261A14',
  onLacquer: '#F6EBD6',
  onLacquerMuted: '#CDBDA3',
  goldOnLacquer: '#E4BC62',
  lineOnLacquer: '#8F6F3A',
  shadow: '#261A14',
  ok: '#1D6B3F',
  okTint: '#E2F0E2',
  warn: '#7A5200',
  warnTint: '#F8EBD2',
  danger: '#8A1F66',
  dangerTint: '#F6E4EE',
  link: '#2346A0',
  chipScrim: '#121716',
  onChip: '#FFFFFF',
  photoBg: '#0B0E0D',
}

const dark: ColorTokens = {
  bg: '#15100C',
  surface: '#201812',
  surfaceSunken: '#2B2119',
  ink: '#F3E9D8',
  inkMuted: '#C4B49E',
  onInk: '#1F1813',
  line: '#3A2E24',
  lineStrong: '#8F7D68',
  focus: '#9DB8F0',
  seal: '#EE8475',
  sealDeep: '#F6A99D',
  onSeal: '#2A0805',
  sealTint: '#3A1814',
  sealFrame: 'rgba(42, 8, 5, 0.35)',
  gold: '#E3BE6A',
  goldLeaf: '#D1A447',
  onGoldLeaf: '#1F1813',
  goldFrame: 'rgba(122, 87, 18, 0.45)',
  gapOnLeaf: '#6B4A10',
  goldTint: '#33270F',
  lacquer: '#0D0806',
  onLacquer: '#F6EBD6',
  onLacquerMuted: '#CDBDA3',
  goldOnLacquer: '#E4BC62',
  lineOnLacquer: '#8F6F3A',
  shadow: '#000000',
  ok: '#79CF9B',
  okTint: '#13301F',
  warn: '#F1B457',
  warnTint: '#33240B',
  danger: '#E59BEF',
  dangerTint: '#391630',
  link: '#9DB8F0',
  chipScrim: '#000000',
  onChip: '#FFFFFF',
  photoBg: '#000000',
}

/** Light is the default theme: the audience buys physical gold at a counter in daylight; trust comes first. */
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

/** Radii. The slip has none (it is torn paper); the board, controls and pills round; the seal is a circle. */
export const radii = {
  /** The paper slip: square corners, torn edges drawn in SVG. */
  slip: 0,
  /** Skeletons and small paper blocks. */
  paper: 4,
  /** Cards, tiles, the dashed empty state. */
  card: 8,
  /** The lacquer board: outer frame, and the gilt frame inset inside it. */
  board: 6,
  boardInner: 3,
  /** Buttons, inputs, slot wells, the maths panel, notices. */
  control: 10,
  /** Tags, chips, badges, the tab pill. */
  pill: 999,
} as const

/** Android elevation per object (no blur anywhere; shadowColor is `colors.shadow`). */
export const elevation = {
  flat: 0,
  /** Gold-leaf and seal buttons: raised, like a pressed metal plate. */
  button: 2,
  /** Cards that float on the paper ground (tiles). */
  card: 1,
  /** The lacquer board hanging on the wall. */
  board: 3,
  /** Bottom sheets. */
  sheet: 8,
} as const

/** Font family names equal the file names in assets/fonts (Android loads each weight as its own family). */
export const fontFamily = {
  /** Product voice: wordmark, titles, the world price, the one big number. Has ₫ and Vietnamese. */
  product: 'Spectral-SemiBold',
  /** Interface voice: body, buttons, forms. No tnum: never align prices in it. */
  ui: 'BeVietnamPro-Regular',
  uiMedium: 'BeVietnamPro-Medium',
  uiSemiBold: 'BeVietnamPro-SemiBold',
  /** Human voice: only the user's own words (shop name, the witness line). */
  human: 'BeVietnamPro-Italic',
  /** Ledger voice: board prices on the slip, addresses, signatures, times, formulas. Monospaced by design. */
  ledger: 'IBMPlexMono-Regular',
  ledgerMedium: 'IBMPlexMono-Medium',
} as const

export type FontFamilyName = (typeof fontFamily)[keyof typeof fontFamily]

/** Files embedded by the expo-font config plugin (app.json), keyed by family name. Paths are relative to the repo root. */
export const fontFiles: Record<FontFamilyName, string> = {
  'Spectral-SemiBold': 'assets/fonts/Spectral-SemiBold.ttf',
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
  /**
   * dp. Be Vietnam Pro >= 1.45x, Spectral >= 1.40x (DESIGN.md §4.2). React Native trims or pads the font box
   * (Spectral ascent 1.059 + descent 0.463 em) equally above and below, so at 1.40x the line box reaches 0.998 em above
   * the baseline: lowercase stacked marks (ặ ỗ ữ, up to 0.901 em) fit; stacked capitals (Ẳ Ể Ổ, up to 1.051 em) reach
   * about 0.05 em above the first line's box (1.2 dp at 22 dp) and need 1.51x to fit inside it. Whether Android clips
   * that ink is unverified on a device (§4.2), so no Spectral title or figure should start with a stacked capital.
   */
  lineHeight: number
  letterSpacing: number
  /** Cap on Android font scaling for this step; undefined = no cap. */
  maxFontSizeMultiplier?: number
  /**
   * Figure style, as fontVariant. Spectral steps are always 'proportional' (lining + proportional): tabular commas
   * and points are what spread "$3,749" into "$3 , 749". Plex Mono is tabular by design and needs no flag.
   */
  figures?: 'proportional' | 'tabular'
  /** Digits, sign, point and comma only: no letters, so no stacked marks to fit; the line can be tight. */
  digitsOnly?: boolean
}

export const typography = {
  /** The one big number on Result ("+32,9"). Digits, sign and decimal only. */
  monument: {
    fontFamily: 'Spectral-SemiBold',
    fontSize: 80,
    lineHeight: 88,
    letterSpacing: -2,
    maxFontSizeMultiplier: 1.2,
    figures: 'proportional',
    digitsOnly: true,
  },
  /** The world price on the lacquer board ("119.1"), in `goldOnLacquer`. Digits only. */
  boardPrice: {
    fontFamily: 'Spectral-SemiBold',
    fontSize: 64,
    lineHeight: 72,
    letterSpacing: -1,
    maxFontSizeMultiplier: 1.2,
    figures: 'proportional',
    digitsOnly: true,
  },
  /** Screen titles when larger than `title`. */
  display: {
    fontFamily: 'Spectral-SemiBold',
    fontSize: 30,
    lineHeight: 42,
    letterSpacing: -0.3,
    maxFontSizeMultiplier: 1.4,
    figures: 'proportional',
  },
  /** "Chênh" beside the mark in the header. */
  wordmark: {
    fontFamily: 'Spectral-SemiBold',
    fontSize: 26,
    lineHeight: 37,
    letterSpacing: -0.2,
    maxFontSizeMultiplier: 1.3,
    figures: 'proportional',
  },
  /** App-bar titles, the board heading, card titles ("Gold on Solana"), the receipt band. */
  title: {
    fontFamily: 'Spectral-SemiBold',
    fontSize: 22,
    lineHeight: 31,
    letterSpacing: -0.1,
    figures: 'proportional',
  },
  /** Secondary numbers: per chỉ, 24 h change, tile values, "$3,749". Proportional, so commas sit tight. */
  figure: {
    fontFamily: 'Spectral-SemiBold',
    fontSize: 22,
    lineHeight: 31,
    letterSpacing: 0,
    figures: 'proportional',
  },
  /** Section headings inside a screen ("Latest signed boards"). */
  heading: { fontFamily: 'BeVietnamPro-SemiBold', fontSize: 17, lineHeight: 25, letterSpacing: 0 },
  lead: { fontFamily: 'BeVietnamPro-Regular', fontSize: 16, lineHeight: 24, letterSpacing: 0 },
  body: { fontFamily: 'BeVietnamPro-Regular', fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  bodyStrong: { fontFamily: 'BeVietnamPro-Medium', fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  /** Labels with weight: tab labels when selected, bar labels, chip labels. */
  label: { fontFamily: 'BeVietnamPro-Medium', fontSize: 14, lineHeight: 21, letterSpacing: 0 },
  small: { fontFamily: 'BeVietnamPro-Regular', fontSize: 13, lineHeight: 19, letterSpacing: 0.1 },
  caption: { fontFamily: 'BeVietnamPro-Medium', fontSize: 12, lineHeight: 18, letterSpacing: 0.2 },
  button: { fontFamily: 'BeVietnamPro-SemiBold', fontSize: 16, lineHeight: 24, letterSpacing: 0.1 },
  /** The user's own words only: shop name, the witness line. */
  human: { fontFamily: 'BeVietnamPro-Italic', fontSize: 15, lineHeight: 22, letterSpacing: 0 },
  /** Mua vào / Bán ra amounts on the slip, prices in rows and slots, right-aligned after a dotted leader. */
  ledgerLarge: { fontFamily: 'IBMPlexMono-Medium', fontSize: 16, lineHeight: 23, letterSpacing: 0 },
  /** Signatures, addresses, times, formulas. */
  ledger: { fontFamily: 'IBMPlexMono-Regular', fontSize: 13, lineHeight: 19, letterSpacing: 0 },
  /** Chart axis, timestamps. */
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
  /** App bar (wordmark + Connect chip). */
  headerHeight: 56,
  /** The compact header chip ("Connect"): visible height; hitSlop brings it to 48. */
  chipHeight: 36,
  /** Primary (gold leaf) button height. */
  primaryHeight: 56,
  /** Height of the "Hold to sign this board" control. */
  signHeight: 64,
  /** Tab bar row (plus the system inset) and the selected pill behind the icon. */
  tabBarHeight: 64,
  tabPillWidth: 60,
  tabPillHeight: 32,
  /** Diameter of the stamp pressed on the sealed receipt. */
  sealSize: 136,
  /** Diameter of the dashed seat where the stamp will land (not recorded yet). */
  sealSeat: 92,
  /** Height of a feed row before wrapping. */
  feedRowMin: 72,
  /** Number chip on the photo: min width (height is `chipHeight`). */
  chipMinWidth: 56,
  /** Torn slip edge: tooth width and depth. */
  slipToothWidth: 10,
  slipToothDepth: 4,
} as const

export const theme = {
  colors,
  defaultTheme,
  spacing,
  radii,
  elevation,
  fontFamily,
  fontFiles,
  typography,
  motion,
  haptics,
  layout,
}
export type Theme = typeof theme
