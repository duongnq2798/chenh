import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('lib/gold.ts', () => {
  it('is a byte-identical copy of ../shared/gold.ts', () => {
    const shared = readFileSync(resolve(__dirname, '../../shared/gold.ts'))
    const local = readFileSync(resolve(__dirname, 'gold.ts'))
    expect(local.equals(shared), 'server/lib/gold.ts drifted from shared/gold.ts; copy it again').toBe(true)
  })
})
