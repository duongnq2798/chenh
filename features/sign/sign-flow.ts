/**
 * One report, from a finished hold to a confirmed devnet signature (docs/CONTRACT.md "Signing paths").
 *   build:  POST /api/report/build -> { tx, mac, report } (the server sets r and, when verified, sgt)
 *   Path A: wallet signTransactions on the base64 v0 tx (the reporter's slot only; the sponsor's is added by the
 *           server) -> POST /api/report/submit { session, tx, mac }
 *   Path B: when the wallet cannot sign transactions: wallet signMessages over utf8(canonicalReport(report))
 *           -> POST /api/report/anchor { session, report, signature (base58) }
 *   Both answer { signature, explorer } only after the server saw `confirmed` on devnet (server/lib/solana.ts
 *   sendAndConfirm); the app then checks the status itself before the seal (confirm.ts).
 * Every dependency is passed in, so the whole flow is unit-tested without a wallet or a network.
 */
import { canonicalReport } from '@/shared/gold'
import { isApiError, type ApiOptions, type ReportBuild, type ReportDraft, type ReportSent } from '@/lib/api'
import type { Report } from '@/shared/gold'
import { choosePath, type CapabilitiesLike, type SignPath } from '@/features/wallet/capabilities'
import { fromBase64, signatureFromSignedMessage, toBase58, toBase64, utf8 } from '@/features/wallet/bytes'
import { classifyWalletError } from '@/features/wallet/wallet-errors'
import { errorCopy } from '@/utils/error-copy'
import type { SignError, SignEvent } from './sign-machine'

/** The server waits up to ~30 s for confirmation; give the request room for that plus the send. */
export const SEND_TIMEOUT_MS = 60_000
export const DEVNET_EXPLORER = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`

export interface SignFlowApi {
  reportBuild: (session: string, report: ReportDraft, o?: ApiOptions) => Promise<ReportBuild>
  reportSubmit: (input: { session: string; tx: string; mac: string }, o?: ApiOptions) => Promise<ReportSent>
  reportAnchor: (input: { session: string; report: Report; signature: string }, o?: ApiOptions) => Promise<ReportSent>
}

export interface SignFlowWallet {
  account?: { address: string }
  capabilities: CapabilitiesLike | null
  connect: () => Promise<{ address: string }>
  signTransactions: (payloads: Uint8Array[]) => Promise<Uint8Array[]>
  signMessages: (payloads: Uint8Array[], address?: string) => Promise<Uint8Array[]>
}

export type ConfirmStatus = 'confirmed' | 'failed' | 'unknown'

export interface SignFlowDeps {
  api: SignFlowApi
  wallet: SignFlowWallet
  /** Devnet status of a signature the server reported as confirmed. */
  confirm: (signature: string) => Promise<ConfirmStatus>
  dispatch: (event: SignEvent) => void
  now?: () => number
}

/** The terminal events. */
export type SignOutcome = Extract<SignEvent, { type: 'sealed' | 'declined' | 'failed' }>

const SIGNATURE_IN_TEXT = /\b([1-9A-HJ-NP-Za-km-z]{64,90})\b/

function failed(error: SignError): SignOutcome {
  return { type: 'failed', error }
}

function fromError(e: unknown): SignError {
  const c = errorCopy(e)
  return { kind: 'failed', key: c.key, code: c.code }
}

/** Errors after the report left the phone: a timeout or a dropped connection may still have landed. */
function sendError(e: unknown): SignError {
  if (isApiError(e)) {
    const code = String(e.code)
    if (code === 'not-confirmed') {
      const sig = SIGNATURE_IN_TEXT.exec(e.message)?.[1]
      return {
        kind: 'pending',
        key: 'sign.pending',
        code,
        ...(sig ? { signature: sig, explorer: DEVNET_EXPLORER(sig) } : {}),
      }
    }
    if (code === 'timeout' || code === 'network') return { kind: 'pending', key: 'sign.pending', code }
  }
  return fromError(e)
}

function walletOutcome(e: unknown): SignOutcome {
  const w = classifyWalletError(e)
  if (w.kind === 'declined')
    return { type: 'declined', error: { kind: 'declined', key: 'sign.declined', code: w.code } }
  return failed(fromError(e))
}

export async function runSignFlow(
  draft: ReportDraft,
  session: { session: string; address: string },
  deps: SignFlowDeps,
): Promise<SignOutcome> {
  const outcome = await run(draft, session, deps)
  deps.dispatch(outcome)
  return outcome
}

async function run(
  draft: ReportDraft,
  session: { session: string; address: string },
  deps: SignFlowDeps,
): Promise<SignOutcome> {
  const { api, wallet, dispatch } = deps
  const now = deps.now ?? Date.now

  // building
  let built: ReportBuild
  let txBytes: Uint8Array
  try {
    built = await api.reportBuild(session.session, draft)
    txBytes = fromBase64(built.tx)
  } catch (e) {
    return failed(fromError(e))
  }
  if (built.report.r !== session.address)
    return failed({ kind: 'failed', key: 'sign.walletMismatch', code: 'not-your-report' })

  let path: SignPath = choosePath(wallet.capabilities)
  dispatch({ type: 'wallet', path })

  // The wallet must hold the signed-in address (a fresh app start keeps the session but may need a connect).
  if (wallet.account?.address !== session.address) {
    try {
      const account = await wallet.connect()
      if (account.address !== session.address)
        return failed({ kind: 'failed', key: 'sign.walletMismatch', code: 'wallet-mismatch' })
    } catch (e) {
      return walletOutcome(e)
    }
  }

  let sent: ReportSent | null = null

  if (path === 'A') {
    let signedTx: string | null = null
    try {
      const [signed] = await wallet.signTransactions([txBytes])
      if (!(signed instanceof Uint8Array) || signed.length === 0) throw new Error('The wallet returned no transaction')
      signedTx = toBase64(signed)
    } catch (e) {
      if (classifyWalletError(e).kind !== 'not-supported') return walletOutcome(e)
      path = 'B'
      dispatch({ type: 'wallet', path })
    }
    if (signedTx) {
      dispatch({ type: 'sending' })
      try {
        sent = await api.reportSubmit(
          { session: session.session, tx: signedTx, mac: built.mac },
          { timeoutMs: SEND_TIMEOUT_MS },
        )
      } catch (e) {
        return failed(sendError(e))
      }
    }
  }

  if (path === 'B') {
    let signatureB58: string
    try {
      const message = utf8(canonicalReport(built.report))
      const [signed] = await wallet.signMessages([message], session.address)
      signatureB58 = toBase58(signatureFromSignedMessage(signed, message))
    } catch (e) {
      return walletOutcome(e)
    }
    dispatch({ type: 'sending' })
    try {
      sent = await api.reportAnchor(
        { session: session.session, report: built.report, signature: signatureB58 },
        { timeoutMs: SEND_TIMEOUT_MS },
      )
    } catch (e) {
      return failed(sendError(e))
    }
  }

  if (!sent) return failed({ kind: 'failed', key: 'error.unknown', code: 'no-signature' })

  dispatch({ type: 'confirming', signature: sent.signature, explorer: sent.explorer })
  let status: ConfirmStatus
  try {
    status = await deps.confirm(sent.signature)
  } catch {
    status = 'unknown'
  }
  if (status === 'failed')
    return failed({
      kind: 'failed',
      key: 'sign.sendFailed',
      code: 'tx-failed',
      signature: sent.signature,
      explorer: sent.explorer,
    })
  // 'unknown' means this phone could not reach devnet to look; the server only answers after `confirmed`.
  return {
    type: 'sealed',
    result: { signature: sent.signature, explorer: sent.explorer, path, report: built.report, confirmedAt: now() },
  }
}
