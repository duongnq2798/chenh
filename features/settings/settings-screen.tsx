/**
 * Settings (DESIGN §9.9), direction A: language, theme, vibration, single-tap signing, the wallet (address in full,
 * .skr, Seeker status, Disconnect), a Seeker Genesis Token lookup for any address, privacy and terms, source code,
 * version and the network. Daily notifications, buy day, location and "Rate on dApp Store" are not in this build.
 *
 * Each group is a heading on the paper ground over one `surface` card. Choices are chips (the selected one in gold
 * leaf: `goldTint` fill, `gold` edge, SemiBold); theme chips carry a swatch of the paper they switch to. Links out
 * are ballpoint-blue rows with the external icon. The page ends on a small colophon (the mark, version, network)
 * instead of empty paper. Two voices per card at most: the interface voice, plus the ledger voice for the version.
 *
 * Route: app/(tabs)/settings.tsx renders this screen (`export { default } from '@/features/settings/settings-screen'`).
 */
import Constants from 'expo-constants'
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Switch, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { Card, Chip, ExternalIcon, hiddenFromA11y, Mark, Screen, Text, useColors } from '@/components/ui'
import { colors as palette, spacing } from '@/constants/theme'
import { API_HOST } from '@/lib/config'
import { useT, type I18nKey, type LangSetting } from '@/lib/i18n'
import { SessionCard } from '@/features/session'
import { openLink } from '@/utils/open-link'
import { setPref, usePrefs, type ThemeSetting } from '@/utils/prefs'
import { PRIVACY_URL, SOURCE_URL, TERMS_URL } from './links'
import { SeekerCheckCard } from './seeker-check-card'

const LANG_OPTIONS: { value: LangSetting; key: I18nKey }[] = [
  { value: 'auto', key: 'settings.languageAuto' },
  { value: 'vi', key: 'settings.langVi' },
  { value: 'en', key: 'settings.langEn' },
]

const THEME_OPTIONS: { value: ThemeSetting; key: I18nKey }[] = [
  { value: 'light', key: 'settings.themeLight' },
  { value: 'dark', key: 'settings.themeDark' },
  { value: 'system', key: 'settings.themeSystem' },
]

export default function SettingsScreen() {
  const { t, setting, setLang } = useT()
  const prefs = usePrefs()
  const colors = useColors()
  const version = Constants.expoConfig?.version ?? null

  return (
    <Screen title={t('settings.title')} testID="screen-settings">
      <Group title={t('settings.language')}>
        <Card>
          <View style={styles.chips}>
            {LANG_OPTIONS.map((o) => (
              <Chip
                key={o.value}
                label={t(o.key)}
                selected={setting === o.value}
                onPress={() => void setLang(o.value)}
                testID={`settings-lang-${o.value}`}
              />
            ))}
          </View>
        </Card>
      </Group>

      <Group title={t('settings.theme')}>
        <Card>
          <View style={styles.chips}>
            {THEME_OPTIONS.map((o) => (
              <Chip
                key={o.value}
                label={t(o.key)}
                selected={prefs.theme === o.value}
                icon={<ThemeSwatch theme={o.value} />}
                onPress={() => void setPref('theme', o.value)}
                testID={`settings-theme-${o.value}`}
              />
            ))}
          </View>
        </Card>
      </Group>

      <Card style={styles.toggles}>
        <ToggleRow
          label={t('settings.vibration')}
          value={prefs.haptics}
          onChange={(v) => void setPref('haptics', v)}
          testID="settings-vibration"
        />
        <View style={[styles.hairline, { backgroundColor: colors.line }]} />
        <ToggleRow
          label={t('settings.singleTap')}
          hint={t('settings.singleTapHint')}
          value={prefs.singleTapSign}
          onChange={(v) => void setPref('singleTapSign', v)}
          testID="settings-single-tap"
        />
      </Card>

      <Group title={t('settings.wallet')}>
        <SessionCard />
      </Group>

      <SeekerCheckCard />

      <Group title={t('settings.about')}>
        <Card style={styles.links}>
          <LinkRow label={t('settings.privacy')} url={PRIVACY_URL} testID="settings-privacy" />
          <View style={[styles.hairline, { backgroundColor: colors.line }]} />
          <LinkRow label={t('settings.terms')} url={TERMS_URL} testID="settings-terms" />
          <View style={[styles.hairline, { backgroundColor: colors.line }]} />
          <LinkRow label={t('settings.source')} url={SOURCE_URL} testID="settings-source" />
        </Card>
      </Group>

      <View style={styles.colophon}>
        <Mark size={32} />
        <View style={styles.colophonWords}>
          {version ? (
            <Text variant="ledger" tone="inkMuted" testID="settings-version">
              {t('settings.version', { version })}
            </Text>
          ) : null}
          <Text variant="small" tone="inkMuted" testID="settings-network">
            {t('session.network')}
          </Text>
          <Text variant="small" tone="inkMuted" testID="settings-server">
            {t('settings.server', { host: API_HOST })}
          </Text>
        </View>
      </View>
    </Screen>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Text variant="heading" accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  )
}

function ToggleRow({
  label,
  hint,
  value,
  onChange,
  testID,
}: {
  label: string
  hint?: string
  value: boolean
  onChange: (v: boolean) => void
  testID: string
}) {
  const colors = useColors()
  return (
    <View style={styles.toggle}>
      <View style={styles.grow}>
        <Text variant="body">{label}</Text>
        {hint ? (
          <Text variant="small" tone="inkMuted">
            {hint}
          </Text>
        ) : null}
      </View>
      <Switch
        testID={testID}
        value={value}
        onValueChange={onChange}
        accessibilityLabel={label}
        accessibilityHint={hint}
        trackColor={{ true: colors.gold, false: colors.lineStrong }}
        thumbColor={value ? colors.goldLeaf : colors.surface}
      />
    </View>
  )
}

/** A link out as a row: ballpoint-blue words and the external icon, 52 dp, opens the in-app browser. */
function LinkRow({ label, url, testID }: { label: string; url: string; testID: string }) {
  const { t } = useT()
  const colors = useColors()
  return (
    <Pressable
      testID={testID}
      onPress={() => void openLink(url)}
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint={t('ui.opensBrowser')}
      android_ripple={{ color: colors.line }}
      style={({ pressed }) => [styles.linkRow, { opacity: pressed ? 0.7 : 1 }]}
    >
      <Text variant="body" tone="link" style={styles.grow}>
        {label}
      </Text>
      <ExternalIcon size={20} color={colors.link} />
    </Pressable>
  )
}

/**
 * The paper each theme switches to, as a 18 dp disc: light paper, dark paper, or half of each for "follow the
 * phone". Drawn from the theme tokens of both palettes, so it shows the real colours whichever theme is on.
 * Decorative: the chip's words carry the meaning.
 */
function ThemeSwatch({ theme }: { theme: ThemeSetting }) {
  const colors = useColors()
  const light = palette.light.bg
  const dark = palette.dark.bg
  const r = 8
  return (
    <Svg {...hiddenFromA11y} width={18} height={18} viewBox="0 0 18 18">
      {theme === 'system' ? (
        <>
          <Path d={`M9 1a${r} ${r} 0 0 0 0 16z`} fill={light} />
          <Path d={`M9 1a${r} ${r} 0 0 1 0 16z`} fill={dark} />
        </>
      ) : (
        <Circle cx={9} cy={9} r={r} fill={theme === 'dark' ? dark : light} />
      )}
      <Circle cx={9} cy={9} r={r} fill="none" stroke={colors.lineStrong} strokeWidth={1} />
    </Svg>
  )
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  toggles: { gap: spacing.xs, paddingVertical: spacing.sm },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 },
  links: { gap: 0, paddingVertical: spacing.xs },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 },
  hairline: { height: StyleSheet.hairlineWidth },
  grow: { flex: 1 },
  colophon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
    paddingVertical: spacing.md,
  },
  colophonWords: { flex: 1, gap: spacing.xxs },
})
