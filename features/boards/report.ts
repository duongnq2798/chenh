/**
 * "Report" on a Boards row (PLAN-TOP1 S5): a prefilled GitHub issue on the app's public repository, carrying only the
 * transaction signature and its devnet explorer link. Nothing personal goes into the link: no reporter address, no
 * shop name, nothing about the person reporting. The template is in the app's language; the person writes the rest
 * on GitHub (which needs their own GitHub account) and nothing is sent until they submit it there.
 */
import { translate, type Lang } from '@/lib/i18n'
import { SOURCE_URL } from '@/features/settings/links'

export const REPORT_ISSUE_URL = `${SOURCE_URL}/issues/new`

const SIGNATURE = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/

/** The prefilled issue link for one signed board, or null when the value is not a transaction signature. */
export function reportIssueUrl(signature: string, lang: Lang): string | null {
  if (!SIGNATURE.test(signature)) return null
  const explorer = `https://explorer.solana.com/tx/${signature}?cluster=devnet`
  const title = translate(lang, 'boards.reportTitle', { signature })
  const body = translate(lang, 'boards.reportBody', { signature, explorer })
  return `${REPORT_ISSUE_URL}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(body)}`
}
