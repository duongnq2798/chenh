/**
 * Settings (DESIGN §9.9): language, theme, vibration, single-tap signing, the wallet (address in full, .skr, Seeker
 * status, Disconnect), a Seeker Genesis Token lookup for any address, privacy and terms, source code, version and
 * the network. Daily notifications, buy day, location and "Rate on dApp Store" are not in this build.
 */
import Constants from 'expo-constants'
import type { ReactNode } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import { Card, Chip, ExternalLink, Screen, Text, useColors } from '@/components/ui'
import { spacing } from '@/constants/theme'
import { useT, type I18nKey, type LangSetting } from '@/lib/i18n'
import { SessionCard } from '@/features/session'
import { SeekerCheckCard } from '@/features/settings/seeker-check-card'
import { PRIVACY_URL, SOURCE_URL, TERMS_URL } from '@/features/settings/links'
import { setPref, usePrefs, type ThemeSetting } from '@/utils/prefs'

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
  const version = Constants.expoConfig?.version ?? null

  return (
    <Screen title={t('settings.title')} testID="screen-settings">
      <Group title={t('settings.language')}>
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
      </Group>

      <Group title={t('settings.theme')}>
        <View style={styles.chips}>
          {THEME_OPTIONS.map((o) => (
            <Chip
              key={o.value}
              label={t(o.key)}
              selected={prefs.theme === o.value}
              onPress={() => void setPref('theme', o.value)}
              testID={`settings-theme-${o.value}`}
            />
          ))}
        </View>
      </Group>

      <Card>
        <ToggleRow
          label={t('settings.vibration')}
          value={prefs.haptics}
          onChange={(v) => void setPref('haptics', v)}
          testID="settings-vibration"
        />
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
        <ExternalLink label={t('settings.privacy')} url={PRIVACY_URL} testID="settings-privacy" />
        <ExternalLink label={t('settings.terms')} url={TERMS_URL} testID="settings-terms" />
        <ExternalLink label={t('settings.source')} url={SOURCE_URL} testID="settings-source" />
        {version ? (
          <Text variant="ledger" tone="inkMuted" testID="settings-version">
            {t('settings.version', { version })}
          </Text>
        ) : null}
        <Text variant="small" tone="inkMuted" testID="settings-network">
          {t('session.network')}
        </Text>
      </Group>
    </Screen>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Text variant="heading">{title}</Text>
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
        trackColor={{ true: colors.ink, false: colors.lineStrong }}
        thumbColor={colors.surface}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  grow: { flex: 1, gap: spacing.xxs },
})
