/**
 * A screen on the shop-paper ground (`bg`), 16 dp gutter, content capped at 560 dp and centred (DESIGN §6),
 * an optional `display` title, optional pull-to-refresh and an optional sticky footer (the sign bar).
 */
import type { ReactNode } from 'react'
import { RefreshControl, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context'
import { layout, spacing } from '@/constants/theme'
import { Text } from './text'
import { useColors } from './theme'

export interface ScreenProps {
  title?: string
  /** One sentence under the title, interface voice. */
  subtitle?: string
  /** Scrolls by default; pass false for full-bleed screens (camera). */
  scroll?: boolean
  /** Sticky bar at the bottom (stays in view while the content scrolls). */
  footer?: ReactNode
  refreshing?: boolean
  onRefresh?: () => void
  /** Safe-area edges this screen pads itself; navigation headers and tab bars cover the rest.
   * A footer always clears the bottom inset (screens with a footer are stack screens, without a tab bar). */
  edges?: Edge[]
  contentStyle?: StyleProp<ViewStyle>
  testID?: string
  children?: ReactNode
}

export function Screen({
  title,
  subtitle,
  scroll = true,
  footer,
  refreshing,
  onRefresh,
  edges = ['left', 'right'],
  contentStyle,
  testID,
  children,
}: ScreenProps) {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const footerBottom = spacing.lg + (edges.includes('bottom') ? 0 : insets.bottom)
  const head =
    title || subtitle ? (
      <View style={styles.head}>
        {title ? <Text variant="display">{title}</Text> : null}
        {subtitle ? (
          <Text variant="body" tone="inkMuted">
            {subtitle}
          </Text>
        ) : null}
      </View>
    ) : null

  const body = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={Boolean(refreshing)}
            onRefresh={onRefresh}
            colors={[colors.ink]}
            progressBackgroundColor={colors.surface}
          />
        ) : undefined
      }
    >
      <View style={[styles.column, contentStyle]}>
        {head}
        {children}
      </View>
    </ScrollView>
  ) : (
    <View style={[styles.flex, styles.column, contentStyle]}>
      {head}
      {children}
    </View>
  )

  return (
    <SafeAreaView edges={edges} style={[styles.flex, { backgroundColor: colors.bg }]} testID={testID}>
      {body}
      {footer ? (
        <View
          style={[
            styles.footer,
            { backgroundColor: colors.surface, borderTopColor: colors.line, paddingBottom: footerBottom },
          ]}
        >
          <View style={styles.footerColumn}>{footer}</View>
        </View>
      ) : null}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: spacing.xl },
  column: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  head: { gap: spacing.xs, marginBottom: spacing.xs },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: spacing.lg,
  },
  footerColumn: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: spacing.gutter,
    gap: spacing.sm,
  },
})
