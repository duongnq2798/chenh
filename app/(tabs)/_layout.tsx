/**
 * The four tabs: Today, Boards, My gold, Settings (DESIGN §9.1).
 * - Header (every tab): the wordmark (seal mark + "Chênh") on the left, the compact account chip on the right
 *   ("Connect" / the .skr name or "Wallet"), on the paper ground, 56 dp under the status bar.
 * - Tab bar: `surface` with a hairline on top, 64 dp + the system inset. Each tab is an icon over its word; the selected
 *   tab sits in a 60 × 32 `goldTint` pill with a 1 dp `gold` outline, its icon filled with gold leaf and its word in
 *   ink SemiBold; the others are `inkMuted` outlines in Medium. Selection is never colour alone (pill, fill, weight)
 *   and TalkBack hears "selected". Each button keeps its testID (`tab-today`, …) for the e2e script.
 */
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs'
import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { TabIcon, Text, useColors, Wordmark, type TabIconName } from '@/components/ui'
import { fontFamily, layout, radii, spacing } from '@/constants/theme'
import { useT } from '@/lib/i18n'
import { AccountChip } from '@/features/session/account-chip'

const ICONS: Record<string, TabIconName> = {
  index: 'today',
  boards: 'boards',
  'my-gold': 'myGold',
  settings: 'settings',
}

function AppHeader() {
  const colors = useColors()
  const insets = useSafeAreaInsets()
  return (
    <View
      style={{
        backgroundColor: colors.bg,
        paddingTop: insets.top,
        paddingLeft: spacing.gutter + insets.left,
        paddingRight: spacing.gutter + insets.right,
      }}
    >
      <View style={styles.headerRow}>
        <Wordmark testID="header-wordmark" style={styles.wordmark} />
        <AccountChip />
      </View>
    </View>
  )
}

function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const colors = useColors()
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key]
        const focused = index === state.index
        const label = typeof options.title === 'string' ? options.title : route.name
        const onPress = () => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
          if (!focused && !event.defaultPrevented) navigateToTab(route.key)
        }
        const onLongPress = () => emitter.emit({ type: 'tabLongPress', target: route.key })
        return (
          <Pressable
            key={route.key}
            testID={options.tabBarButtonTestID}
            onPress={onPress}
            onLongPress={onLongPress}
            accessibilityRole="tab"
            accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
            accessibilityState={{ selected: focused }}
            android_ripple={{ color: colors.goldTint, borderless: true, radius: 40 }}
            style={styles.tab}
          >
            <View
              style={[
                styles.pill,
                focused
                  ? { backgroundColor: colors.goldTint, borderColor: colors.gold }
                  : { backgroundColor: 'transparent', borderColor: 'transparent' },
              ]}
            >
              <TabIcon name={ICONS[route.name] ?? 'today'} focused={focused} />
            </View>
            <Text
              variant="caption"
              tone={focused ? 'ink' : 'inkMuted'}
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={focused ? styles.labelOn : null}
            >
              {label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export default function TabsLayout() {
  const { t } = useT()
  const colors = useColors()

  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        header: () => <AppHeader />,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: t('tab.today'), tabBarButtonTestID: 'tab-today', tabBarAccessibilityLabel: t('tab.today') }}
      />
      <Tabs.Screen
        name="boards"
        options={{
          title: t('tab.boards'),
          tabBarButtonTestID: 'tab-boards',
          tabBarAccessibilityLabel: t('tab.boards'),
        }}
      />
      <Tabs.Screen
        name="my-gold"
        options={{
          title: t('tab.myGold'),
          tabBarButtonTestID: 'tab-my-gold',
          tabBarAccessibilityLabel: t('tab.myGold'),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('tab.settings'),
          tabBarButtonTestID: 'tab-settings',
          tabBarAccessibilityLabel: t('tab.settings'),
        }}
      />
    </Tabs>
  )
}

const styles = StyleSheet.create({
  headerRow: {
    minHeight: layout.headerHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  wordmark: { flexShrink: 1 },
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    flex: 1,
    minHeight: layout.tabBarHeight,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
    paddingVertical: spacing.xs + 2,
  },
  pill: {
    width: layout.tabPillWidth,
    height: layout.tabPillHeight,
    borderRadius: radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelOn: { fontFamily: fontFamily.uiSemiBold },
})
