/**
 * The four tabs: Today, Boards, My gold, Settings. The account (or "Connect with Seeker") sits in the header.
 * Tabs carry words, not icons (no icon font in the bundle; DESIGN §12 item 3): the selected tab is marked by a
 * sunken background, the heavier label and its selected state for TalkBack, never by colour alone.
 */
import { Tabs } from 'expo-router/js-tabs'
import { useTheme } from '@/components/ui'
import { fontFamily, typography } from '@/constants/theme'
import { useT } from '@/lib/i18n'
import { AccountChip } from '@/features/session/account-chip'

const APP_NAME = 'Chênh'

export default function TabsLayout() {
  const { t } = useT()
  const { colors } = useTheme()

  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTintColor: colors.ink,
        headerTitleStyle: { fontFamily: fontFamily.product, fontSize: 24, color: colors.ink },
        // The app's name on the left (a brand word, not translated), the account on the right (DESIGN §9.1).
        // Each tab shows its own `display` title in the screen body.
        headerTitle: APP_NAME,
        headerRight: () => <AccountChip />,
        sceneStyle: { backgroundColor: colors.bg },
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.line, minHeight: 56 },
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.inkMuted,
        tabBarActiveBackgroundColor: colors.surfaceSunken,
        tabBarIcon: () => null,
        tabBarIconStyle: { display: 'none' },
        tabBarLabelPosition: 'below-icon',
        tabBarLabelStyle: {
          fontFamily: typography.caption.fontFamily,
          fontSize: 13,
          lineHeight: 19,
        },
        tabBarItemStyle: { justifyContent: 'center', minHeight: 48 },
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
