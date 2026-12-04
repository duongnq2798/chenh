import { createHash } from 'node:crypto'
import { canonicalReport, validateReport } from '@/shared/gold'
import { describe, expect, it } from 'vitest'
import { buildReportDraft, photoSha256, toHex } from './report'

// Prices below are test fixtures, not observations.
const at = new Date('2026-12-07T09:41:37.123Z')

describe('buildReportDraft', () => {
  it('orders rows, drops empty sides, rounds and validates', () => {
    const res = buildReportDraft({
      unit: 'luong',
      observedAt: at,
      rows: [
        { k: 'nhan9999', b: null, s: 132_000_000 },
        { k: 'sjc', b: 130_800_000, s: 135_300_000.4 },
        { k: '18k', b: null, s: undefined },
      ],
      shop: '  Tiệm thử nghiệm  ',
      area: 'w3gv2',
      img: 'A'.repeat(64),
    })
    expect(res.ok).toBe(true)
    if (!res.ok) return
    expect(res.report).toEqual({
      v: 1,
      t: '2026-12-07T09:41Z',
      u: 'luong',
      rows: [
        { k: 'sjc', b: 130_800_000, s: 135_300_000 },
        { k: 'nhan9999', s: 132_000_000 },
      ],
      shop: 'Tiệm thử nghiệm',
      area: 'w3gv2',
      img: 'a'.repeat(64),
    })
    expect(validateReport(res.report)).toEqual([])
    // The server adds r; the canonical bytes then follow the contract order.
    expect(canonicalReport({ ...res.report, r: 'LbGwykwhdSxYTdNwx9PUTsS2NntzpLsVCyKWdid4hQy' })).toMatch(
      /^\{"v":1,"t":"2026-12-07T09:41Z","u":"luong","rows":\[/,
    )
  })

  it('leaves optional fields out when empty', () => {
    const res = buildReportDraft({ unit: 'chi', observedAt: at, rows: [{ k: '24k', s: 13_280_000 }], shop: '   ' })
    expect(res).toEqual({
      ok: true,
      report: { v: 1, t: '2026-12-07T09:41Z', u: 'chi', rows: [{ k: '24k', s: 13_280_000 }] },
    })
  })

  it('returns validator codes', () => {
    expect(buildReportDraft({ unit: 'luong', observedAt: at, rows: [] })).toEqual({ ok: false, errors: ['rows'] })
    const perChiOnLuong = buildReportDraft({ unit: 'luong', observedAt: at, rows: [{ k: '18k', b: 9_420_000 }] })
    expect(perChiOnLuong).toEqual({ ok: false, errors: ['rows.0.b'] })
    const reversed = buildReportDraft({
      unit: 'luong',
      observedAt: at,
      rows: [{ k: 'sjc', b: 135_300_000, s: 130_800_000 }],
    })
    expect(reversed).toEqual({ ok: false, errors: ['rows.0.b>s'] })
    const dup = buildReportDraft({
      unit: 'luong',
      observedAt: at,
      rows: [
        { k: 'sjc', s: 135_300_000 },
        { k: 'sjc', s: 135_300_000 },
      ],
    })
    expect(dup).toEqual({ ok: false, errors: ['rows.sjc.duplicate'] })
    const badArea = buildReportDraft({
      unit: 'luong',
      observedAt: at,
      rows: [{ k: 'sjc', s: 135_300_000 }],
      area: 'abc',
    })
    expect(badArea).toEqual({ ok: false, errors: ['area'] })
  })
})

describe('photoSha256', () => {
  it('hashes the bytes read from the uri', async () => {
    const bytes = new TextEncoder().encode('fixture photo bytes')
    const seen: string[] = []
    const hex = await photoSha256('file:///data/photo.jpg', {
      readBytes: async (uri) => {
        seen.push(uri)
        return bytes
      },
      sha256: async (b) => {
        const d = createHash('sha256').update(b).digest()
        return d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) as ArrayBuffer
      },
    })
    expect(seen).toEqual(['file:///data/photo.jpg'])
    expect(hex).toBe(createHash('sha256').update(bytes).digest('hex'))
  })

  it('rejects a digest of the wrong length', async () => {
    await expect(
      photoSha256('file:///x', { readBytes: async () => new Uint8Array(), sha256: async () => new ArrayBuffer(16) }),
    ).rejects.toThrow()
  })

  it('hex encodes', () => {
    expect(toHex(new Uint8Array([0, 15, 255]))).toBe('000fff')
  })
})
