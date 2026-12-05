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

describe('server host', () => {
  async function config(base: string | undefined) {
    vi.resetModules()
    vi.stubEnv('EXPO_PUBLIC_API_BASE', base as string)
    return import('./config')
  }

  it('is the production host by default and the staging host in the staging build', async () => {
    expect((await config(undefined)).API_HOST).toBe('chenh-api.vercel.app')
    expect((await config('https://chenh-api-staging.vercel.app/')).API_HOST).toBe('chenh-api-staging.vercel.app')
    expect((await config('http://192.168.1.5:3000/api')).API_HOST).toBe('192.168.1.5:3000')
  })
})
