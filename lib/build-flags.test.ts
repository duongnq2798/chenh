import { afterEach, describe, expect, it, vi } from 'vitest'

async function flags(env: Record<string, string | undefined>) {
  vi.resetModules()
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v as string)
  return import('./build-flags')
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('build flags', () => {
  it('leaves the OCR dump off unless the build sets EXPO_PUBLIC_OCR_DUMP=1 exactly', async () => {
    expect((await flags({ EXPO_PUBLIC_OCR_DUMP: undefined })).OCR_DUMP).toBe(false)
    expect((await flags({ EXPO_PUBLIC_OCR_DUMP: 'true' })).OCR_DUMP).toBe(false)
    expect((await flags({ EXPO_PUBLIC_OCR_DUMP: '0' })).OCR_DUMP).toBe(false)
    expect((await flags({ EXPO_PUBLIC_OCR_DUMP: '1' })).OCR_DUMP).toBe(true)
  })
})
