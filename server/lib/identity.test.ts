/**
 * The app's identity on the web host it names (constants/app-config.ts: `uri` + `icon`): the icon wallets show on the
 * consent screen, and the Digital Asset Links file that ties the host to the signed APK (package name from app.json;
 * CI compares the fingerprint with the release certificate in certs.txt).
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = (p: string) => fileURLToPath(new URL(`../../${p}`, import.meta.url))
const server = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url))

type Statement = {
  relation: string[]
  target: { namespace: string; package_name: string; sha256_cert_fingerprints: string[] }
}

describe('identity on the web host', () => {
  it('the app asks wallets to show icon.png from its host, and the host serves a PNG there', () => {
    const config = readFileSync(root('constants/app-config.ts'), 'utf8')
    expect(config).toMatch(/uri: 'https:\/\/chenh-api\.vercel\.app'/)
    expect(config).toMatch(/icon: 'icon\.png'/)
    const png = readFileSync(server('public/icon.png'))
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    // IHDR: width and height, big-endian, right after the 8-byte signature and the 8-byte chunk header.
    expect(png.readUInt32BE(16)).toBe(png.readUInt32BE(20))
    expect(png.readUInt32BE(16)).toBeGreaterThanOrEqual(192)
  })

  it('assetlinks.json names the package from app.json and one SHA-256 certificate fingerprint', () => {
    const app = JSON.parse(readFileSync(root('app.json'), 'utf8')) as { expo: { android: { package: string } } }
    const links = JSON.parse(readFileSync(server('public/.well-known/assetlinks.json'), 'utf8')) as Statement[]
    expect(links).toHaveLength(1)
    const [s] = links
    expect(s.relation).toEqual(['delegate_permission/common.handle_all_urls'])
    expect(s.target.namespace).toBe('android_app')
    expect(s.target.package_name).toBe(app.expo.android.package)
    expect(s.target.sha256_cert_fingerprints).toHaveLength(1)
    expect(s.target.sha256_cert_fingerprints[0]).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/)
  })
})
