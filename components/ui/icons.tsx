/**
 * One icon set, drawn with react-native-svg on a 24 dp grid: 1.5 dp stroke at 24 dp, round caps and joins.
 * Every icon is decorative (the word next to it carries the meaning), so it is hidden from screen readers.
 * Default colour `inkMuted`; pass `color`. `filled` paints the main shape in `fill` (gold leaf for a selected tab).
 */
import type { ReactNode } from 'react'
import type { ColorValue, StyleProp, ViewStyle } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { useColors } from './theme'

export interface IconProps {
  /** dp; default 24. */
  size?: number
  /** Stroke colour; default `inkMuted`. */
  color?: ColorValue
  /** Stroke width in grid units (24 = icon size); default 1.5. */
  strokeWidth?: number
  /** Paint the main shape (selected tab). */
  filled?: boolean
  /** Fill colour when `filled`; default `goldLeaf`. */
  fill?: ColorValue
  style?: StyleProp<ViewStyle>
  testID?: string
}

export const hiddenFromA11y = {
  accessible: false,
  importantForAccessibility: 'no-hide-descendants',
  accessibilityElementsHidden: true,
} as const

interface DrawArgs {
  stroke: ColorValue
  fill: ColorValue
  filled: boolean
  sw: number
}

function makeIcon(name: string, draw: (a: DrawArgs) => ReactNode) {
  function Icon({ size = 24, color, strokeWidth = 1.5, filled = false, fill, style, testID }: IconProps) {
    const colors = useColors()
    const stroke = color ?? colors.inkMuted
    return (
      <Svg {...hiddenFromA11y} width={size} height={size} viewBox="0 0 24 24" style={style} testID={testID}>
        {draw({ stroke, fill: fill ?? colors.goldLeaf, filled, sw: strokeWidth })}
      </Svg>
    )
  }
  Icon.displayName = name
  return Icon
}

const line = (a: DrawArgs) =>
  ({
    stroke: a.stroke,
    strokeWidth: a.sw,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    fill: 'none',
  }) as const
const body = (a: DrawArgs) => ({ ...line(a), fill: a.filled ? a.fill : 'none' })

// ---- Tabs ---------------------------------------------------------------------------------------------------

/** Today: the sun over a counter line. */
export const TodayIcon = makeIcon('TodayIcon', (a) => (
  <>
    <Circle cx={12} cy={11} r={3.6} {...body(a)} />
    <Path
      d="M12 3.6v1.6M5.6 11H4M20 11h-1.6M7.05 6.05l1.1 1.1M16.95 6.05l-1.1 1.1M7.3 15.4l-.9.9M16.7 15.4l.9.9M3.5 19.5h17"
      {...line(a)}
    />
  </>
))

/** Boards: a price board on an easel. */
export const BoardsIcon = makeIcon('BoardsIcon', (a) => (
  <>
    <Rect x={3.75} y={4} width={16.5} height={11.5} rx={1.6} {...body(a)} />
    <Path d="M7 8h5.5M7 11.5h4M15 8h2M14.5 11.5h2.5M8.5 15.5l-1.6 5M15.5 15.5l1.6 5" {...line(a)} />
  </>
))

/** My gold: stacked ingots with a glint. */
export const MyGoldIcon = makeIcon('MyGoldIcon', (a) => (
  <>
    <Path d="M3.5 20l1.9-5.75h5.7L13 20zM11 20l1.9-5.75h5.7L20.5 20zM7.25 14.25L9.15 8.5h5.7l1.9 5.75" {...body(a)} />
    <Path d="M19 3.5V7M17.25 5.25h3.5" {...line(a)} />
  </>
))

/** Settings: two sliders. */
export const SettingsIcon = makeIcon('SettingsIcon', (a) => (
  <>
    <Path d="M4 8h8.6M17.4 8H20M4 16h2.6M11.4 16H20" {...line(a)} />
    <Circle cx={15} cy={8} r={2.4} {...body(a)} />
    <Circle cx={9} cy={16} r={2.4} {...body(a)} />
  </>
))

export type TabIconName = 'today' | 'boards' | 'myGold' | 'settings'

const TAB_ICONS = { today: TodayIcon, boards: BoardsIcon, myGold: MyGoldIcon, settings: SettingsIcon } as const

export interface TabIconProps {
  name: TabIconName
  /** Selected tab: `ink` stroke and a gold-leaf fill; otherwise `inkMuted` outline. */
  focused?: boolean
  size?: number
  /** Overrides the stroke colour (expo-router passes one; prefer leaving it to `focused`). */
  color?: ColorValue
}

/** The tab bar icon. The selected pill (goldTint + gold outline) and label weight are drawn by the tab bar. */
export function TabIcon({ name, focused = false, size = 24, color }: TabIconProps) {
  const colors = useColors()
  const Icon = TAB_ICONS[name]
  return <Icon size={size} color={color ?? (focused ? colors.ink : colors.inkMuted)} filled={focused} />
}

// ---- Actions and marks --------------------------------------------------------------------------------------

/** Wallet: the Connect chip. */
export const WalletIcon = makeIcon('WalletIcon', (a) => (
  <>
    <Path d="M17.5 7V5.5a1.5 1.5 0 0 0-1.5-1.5H6A2.5 2.5 0 0 0 3.5 6.5" {...line(a)} />
    <Rect x={3.5} y={7} width={17} height={13} rx={2} {...body(a)} />
    <Path d="M20.5 11.25h-3.75a2 2 0 0 0 0 4h3.75" {...line(a)} />
  </>
))

/** Viewfinder: "Scan a board". */
export const ScanIcon = makeIcon('ScanIcon', (a) => (
  <Path
    d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5M8 10h8M8 14h5"
    {...line(a)}
  />
))

export const BackIcon = makeIcon('BackIcon', (a) => <Path d="M19 12H5M11 6l-6 6 6 6" {...line(a)} />)

export const CloseIcon = makeIcon('CloseIcon', (a) => <Path d="M6 6l12 12M18 6L6 18" {...line(a)} />)

export const ChevronDownIcon = makeIcon('ChevronDownIcon', (a) => <Path d="M6 9l6 6 6-6" {...line(a)} />)
export const ChevronUpIcon = makeIcon('ChevronUpIcon', (a) => <Path d="M6 15l6-6 6 6" {...line(a)} />)
export const ChevronRightIcon = makeIcon('ChevronRightIcon', (a) => <Path d="M9 6l6 6-6 6" {...line(a)} />)

/** A link that leaves the app (CoinGecko, GeckoTerminal, Solana Explorer). */
export const ExternalIcon = makeIcon('ExternalIcon', (a) => (
  <Path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" {...line(a)} />
))

export const InfoIcon = makeIcon('InfoIcon', (a) => (
  <>
    <Circle cx={12} cy={12} r={9} {...body(a)} />
    <Path d="M12 11v5.5" {...line(a)} />
    <Circle cx={12} cy={7.8} r={0.6} {...line(a)} fill={a.stroke} />
  </>
))

/** A sample (builder) board or test input. */
export const FlaskIcon = makeIcon('FlaskIcon', (a) => (
  <Path
    d="M9.5 3.5h5M10.5 3.5V9l-5.3 9.2a1.6 1.6 0 0 0 1.4 2.3h10.8a1.6 1.6 0 0 0 1.4-2.3L13.5 9V3.5M7.6 15h8.8"
    {...line(a)}
  />
))

/** "Show the maths". */
export const MathIcon = makeIcon('MathIcon', (a) => (
  <>
    <Rect x={4} y={4} width={16} height={16} rx={3} {...body(a)} />
    <Path
      d="M7.5 9H11M9.25 7.25v3.5M13 9h3.5M7.8 14.2l2.9 2.9M10.7 14.2l-2.9 2.9M13 14.6h3.5M13 16.9h3.5"
      {...line(a)}
    />
  </>
))

/** The lock on a locked number chip. */
export const LockIcon = makeIcon('LockIcon', (a) => (
  <>
    <Rect x={5.5} y={10.5} width={13} height={9.5} rx={2} {...body(a)} />
    <Path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" {...line(a)} />
  </>
))

/** A token disc (Gold on Solana). */
export const CoinIcon = makeIcon('CoinIcon', (a) => (
  <>
    <Circle cx={12} cy={12} r={8.5} {...body(a)} />
    <Circle cx={12} cy={12} r={5.25} {...line(a)} />
  </>
))
