import { describe, expect, it } from 'vitest'
import { cleanAddress, lookupSeeker, toLookupResult } from './seeker-lookup'

describe('seeker lookup', () => {
  it('validates a Solana address on the phone', () => {
    expect(cleanAddress(' GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1 ')).toBe(
      'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1',
    )
    expect(cleanAddress('0OIl')).toBeNull()
    expect(cleanAddress('11111111111111111111111111111111111111111111')).toBeNull()
    expect(cleanAddress('')).toBeNull()
  })
  it('turns the server answer into the honest result', () => {
    expect(toLookupResult({ sgt: { mint: 'M' }, skr: 'a.skr' })).toEqual({ kind: 'holds', mint: 'M', skr: 'a.skr' })
    expect(toLookupResult({ sgt: null, skr: null })).toEqual({ kind: 'none', skr: null })
  })
  it('asks the server for the cleaned address', async () => {
    const asked: string[] = []
    const res = await lookupSeeker('A', undefined, async (address) => {
      asked.push(address)
      return { sgt: null, skr: null }
    })
    expect(asked).toEqual(['A'])
    expect(res).toEqual({ kind: 'none', skr: null })
  })
})
