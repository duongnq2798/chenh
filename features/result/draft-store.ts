/**
 * The board on its way to Result: a tiny in-memory store, so Confirm hands over the confirmed rows without
 * squeezing them through route params.
 *
 * For screens-b (Confirm, Scan "Type prices"):
 *
 *   import { buildReportDraft } from '@/lib/report'
 *   import { setDraft } from '@/features/result/draft-store'
 *
 *   const built = buildReportDraft({ unit, rows, observedAt, img })   // rows in full VND, already ×1000 if needed
 *   if (built.ok) {
 *     const saved = setDraft({ report: built.report, photoUri })     // photoUri: local file, optional
 *     if (saved.ok) router.push('/result')
 *   }
 *
 * - `report` is exactly what will be signed (minus `r`/`sgt`, which the server fills); it is checked again here
 *   with the shared validator, and refused when invalid.
 * - `photoUri` is shown as a thumbnail on Result; the photo never leaves the phone.
 * - `sample` marks a board from a sample photo (assets/boards): Result labels it and signing is off.
 * - Each setDraft is a new board (`id` changes); a board sealed from Result is marked with its signature, so going
 *   back to Result shows "Recorded on Solana devnet" instead of offering to sign the same board twice.
 * Memory only: a killed app starts again from Today.
 */
import { useSyncExternalStore } from 'react'
import { validateReport } from '@/shared/gold'
import type { ReportDraft } from '@/lib/api'

export interface SampleInfo {
  id: string
  shop: string
  /** "2026-12-07" */
  date: string
  takenBy: string
}

export interface ResultDraftInput {
  report: ReportDraft
  photoUri?: string | null
  sample?: SampleInfo | null
}

export interface ResultDraft {
  /** Changes on every setDraft. */
  id: number
  report: ReportDraft
  photoUri: string | null
  sample: SampleInfo | null
  /** The confirmed devnet signature once this board was sealed from Result. */
  sealedSignature: string | null
}

let current: ResultDraft | null = null
let nextId = 1
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** Hands a confirmed board to Result. Refused (and nothing changes) when the report is not valid. */
export function setDraft(input: ResultDraftInput): { ok: true; id: number } | { ok: false; errors: string[] } {
  const errors = validateReport(input.report)
  if (errors.length) return { ok: false, errors }
  const id = nextId++
  current = {
    id,
    report: input.report,
    photoUri: typeof input.photoUri === 'string' && input.photoUri ? input.photoUri : null,
    sample: input.sample ?? null,
    sealedSignature: null,
  }
  emit()
  return { ok: true, id }
}

export function getDraft(): ResultDraft | null {
  return current
}

export function clearDraft(): void {
  if (!current) return
  current = null
  emit()
}

/** Called by Result after a confirmed devnet signature (never before). Ignored when the board changed meanwhile. */
export function markDraftSealed(id: number, signature: string): void {
  if (!current || current.id !== id) return
  current = { ...current, sealedSignature: signature }
  emit()
}

const read = () => current

/** The board Result shows, or null when none was handed over. */
export function useDraft(): ResultDraft | null {
  return useSyncExternalStore(subscribe, read, read)
}
