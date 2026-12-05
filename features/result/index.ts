/**
 * Result. Screens that hand a confirmed board to Result use `setDraft({ report, photoUri?, sample? })` and then
 * `router.push('/result')`; see draft-store.ts for the full note.
 */
export { BoardSlip } from './board-slip'
export { BoardPhoto, BoardThumb } from './board-thumb'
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
export { MathsPanel, MathsToggle, type MathsPanelProps } from './maths-panel'
export { PaxgRow } from './paxg-row'
export {
  PAXG_COIN_ID,
  paxgRow,
  resultFigures,
  type ResultFigures,
  type ResultTile,
  type TokenRow,
} from './result-figures'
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
