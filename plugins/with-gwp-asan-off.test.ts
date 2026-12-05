/**
 * The GWP-ASan opt-out plugin, on a manifest shaped like the one expo prebuild writes (MainApplication with its
 * activity), run through the real withAndroidManifest mod chain and written back to XML, plus a check that app.json
 * actually lists the plugin.
 */
import { AndroidConfig, XML, type ExportedConfig, type ExportedConfigWithProps } from 'expo/config-plugins'
import { describe, expect, it } from 'vitest'
import appJson from '@/app.json'
import withGwpAsanOff, { GWP_ASAN_ATTR, setGwpAsanModeNever } from './with-gwp-asan-off'

type AndroidManifest = AndroidConfig.Manifest.AndroidManifest

const TEMPLATE = `<manifest xmlns:android="http://schemas.android.com/apk/res/android" xmlns:tools="http://schemas.android.com/tools">
  <uses-permission android:name="android.permission.INTERNET"/>
  <application android:name=".MainApplication" android:label="@string/app_name" android:allowBackup="true">
    <activity android:name=".MainActivity" android:exported="true"/>
  </application>
</manifest>`

async function manifest(xml = TEMPLATE): Promise<AndroidManifest> {
  return (await XML.parseXMLAsync(xml)) as unknown as AndroidManifest
}

describe('with-gwp-asan-off', () => {
  it('sets android:gwpAsanMode="never" on MainApplication and leaves the other attributes alone', async () => {
    const m = setGwpAsanModeNever(await manifest())
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(m)
    expect(app.$[GWP_ASAN_ATTR]).toBe('never')
    expect(app.$['android:allowBackup']).toBe('true')
    expect(app.$['android:label']).toBe('@string/app_name')
  })

  it('overrides a value already there and is idempotent', async () => {
    const xml = TEMPLATE.replace('android:allowBackup="true"', 'android:gwpAsanMode="always"')
    const m = setGwpAsanModeNever(setGwpAsanModeNever(await manifest(xml)))
    expect(AndroidConfig.Manifest.getMainApplicationOrThrow(m).$[GWP_ASAN_ATTR]).toBe('never')
  })

  it('throws on a manifest without MainApplication rather than writing nothing', async () => {
    const xml = TEMPLATE.replace('.MainApplication', '.SomethingElse')
    await expect(manifest(xml).then(setGwpAsanModeNever)).rejects.toThrow(/MainApplication/)
  })

  it('registers an android manifest mod whose output serializes with the attribute', async () => {
    const config: ExportedConfig = withGwpAsanOff({ name: 'Chênh', slug: 'chenh' })
    const mod = config.mods?.android?.manifest
    if (!mod) throw new Error('the plugin registered no android manifest mod')
    // withMod chains to a no-op when no earlier mod exists, so this runs exactly the plugin's action.
    const input = { ...config, modResults: await manifest(), modRequest: {} }
    const out = await mod(input as unknown as ExportedConfigWithProps<AndroidManifest>)
    expect(XML.format(out.modResults)).toMatch(/<application [^>]*android:gwpAsanMode="never"/)
  })

  it('is listed in app.json plugins', () => {
    expect(appJson.expo.plugins).toContain('./plugins/with-gwp-asan-off')
  })
})
