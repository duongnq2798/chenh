/**
 * Result. Screens that hand a confirmed board to Result use `setDraft({ report, photoUri?, sample? })` and then
 * `router.push('/result')`; see draft-store.ts for the full note.
 */
export { BoardThumb } from './board-thumb'
export {
  clearDraft,
  getDraft,
  markDraftSealed,
  setDraft,
  useDraft,
  type ResultDraft,
  type ResultDraftInput,
  type SampleInfo,
} from './draft-store'
export { GoldOnSolana } from './gold-on-solana'
export { MathsPanel, type MathsPanelProps } from './maths-panel'
export {
  authorityState,
  formatUsd,
  formatUsdCompact,
  gaps,
  headline,
  ozFactorText,
  pickRow,
  purityText,
  ratioText,
  reserveInLuong,
  type AuthorityState,
  type Headline,
} from './result-maths'
