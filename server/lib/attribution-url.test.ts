/**
 * "Data provided by CoinGecko" links to https://www.coingecko.com everywhere: the app (lib/config.ts), the server's
 * JSON `attribution.url` values and its pages. The CoinGecko attribution guide pairs that text with that link.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const APP = join(__dirname, '..', 'app')
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(name) ? [p] : []
  })
}
const sources = files(APP).map((p) => ({ p, text: readFileSync(p, 'utf8') }))

describe('CoinGecko attribution link', () => {
  it('no route or page links to the old /en/api address', () => {
    expect(sources.filter((s) => s.text.includes('coingecko.com/en/api')).map((s) => s.p)).toEqual([])
  })

  it('every "Data provided by CoinGecko" on the server links to https://www.coingecko.com', () => {
    const withText = sources.filter((s) => s.text.includes('Data provided by CoinGecko'))
    expect(withText.length).toBeGreaterThanOrEqual(7)
    for (const s of withText) expect(s.text, s.p).toContain('https://www.coingecko.com')
  })
})
