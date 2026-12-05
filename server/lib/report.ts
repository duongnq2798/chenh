/**
 * Path A (reporter co-signs a sponsor-paid memo transaction) and Path B (sponsor anchors a signed message).
 * Pure parts take their inputs explicitly so tests run without a network.
 */
import { getAddMemoInstruction } from '@solana-program/memo'
import {
  address,
  appendTransactionMessageInstruction,
  compileTransaction,
  createNoopSigner,
  createTransactionMessage,
  getBase58Decoder,
  getBase58Encoder,
  getBase64EncodedWireTransaction,
  getCompiledTransactionMessageDecoder,
  getSignatureFromTransaction,
  getTransactionDecoder,
  partiallySignTransaction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Base64EncodedWireTransaction,
  type Blockhash,
  type KeyPairSigner,
  type Signature,
} from '@solana/kit'
import { verifyMessageSignature } from '@solana/wallet-standard-util'
import { ApiError } from './api'
import {
  canonicalReport,
  MEMO_MAX_BYTES,
  memoForPathA,
  memoForPathB,
  parseMemo,
  utf8Length,
  validateReport,
  type Report,
} from './gold'
import { MEMO_PROGRAM } from './solana'
import { checkMessageMac, messageMac } from './tokens'

/** @solana-program/memo 0.16 defaults to Memo4c2p...; the contract pins SPL Memo v2 (MemoSq4g...). */
const MEMO_CONFIG = { programAddress: address(MEMO_PROGRAM) }

export interface Lifetime {
  blockhash: Blockhash
  lastValidBlockHeight: bigint
}

const MAX_FUTURE_MS = 10 * 60_000
const MAX_AGE_MS = 7 * 24 * 3_600_000

/**
 * Server-only rules on top of shared validateReport (shared/gold.ts must stay byte-identical, so these live here):
 * - `t` must be a real calendar minute (Date.parse rolls 2026-02-31 over to 3 March instead of failing);
 * - `shop` must not carry control characters or bidi/invisible formatting characters, which would let a report
 *   render as a different shop name in the feed.
 * Returns short problem codes; empty means fine.
 */
// eslint-disable-next-line no-control-regex
const UNSAFE_TEXT =
  /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff\ufff9-\ufffb]/u

export function serverReportProblems(report: { t?: unknown; shop?: unknown }): string[] {
  const out: string[] = []
  if (typeof report.t === 'string') {
    const ms = Date.parse(report.t)
    if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 16) + 'Z' !== report.t) out.push('t')
  }
  if (typeof report.shop === 'string' && (UNSAFE_TEXT.test(report.shop) || report.shop !== report.shop.trim()))
    out.push('shop')
  return out
}

/** Validates the report body sent by the app (r and sgt must be absent; the server fills them). */
export function checkInputReport(input: unknown, now = Date.now()): Omit<Report, 'r' | 'sgt'> {
  if (typeof input !== 'object' || input === null || Array.isArray(input))
    throw new ApiError(400, 'bad-report', 'report must be an object')
  const o = input as Record<string, unknown>
  if (Object.hasOwn(o, 'r') || Object.hasOwn(o, 'sgt'))
    throw new ApiError(400, 'bad-report', 'report must not contain r or sgt; the server sets them')
  const errors = [...validateReport(o), ...serverReportProblems(o)]
  if (errors.length) throw new ApiError(400, 'bad-report', `Invalid report: ${errors.join(', ')}`)
  checkTime((o as { t: string }).t, now)
  return o as unknown as Omit<Report, 'r' | 'sgt'>
}

export function checkTime(t: string, now = Date.now()) {
  const ms = Date.parse(t)
  if (ms > now + MAX_FUTURE_MS) throw new ApiError(400, 'bad-report', 'Observed time is in the future')
  if (ms < now - MAX_AGE_MS) throw new ApiError(400, 'bad-report', 'Observed time is more than 7 days ago')
}

/** Rebuilds the report with keys in canonical order. */
export function assembleReport(base: Omit<Report, 'r' | 'sgt'>, r: string, sgt?: string): Report {
  return JSON.parse(canonicalReport({ ...base, r, ...(sgt ? { sgt } : {}) } as Report)) as Report
}

function checkMemoSize(memo: string) {
  if (utf8Length(memo) > MEMO_MAX_BYTES)
    throw new ApiError(400, 'too-long', `Report is ${utf8Length(memo)} bytes; the limit is ${MEMO_MAX_BYTES}`)
}

/* ---------- Path A ---------- */

/** Unsigned v0 transaction: fee payer = sponsor; one memo with signer accounts [reporter, sponsor]. */
export function buildPathA(report: Report, sponsor: string, lifetime: Lifetime, secret?: string) {
  const memo = memoForPathA(report)
  checkMemoSize(memo)
  const ix = getAddMemoInstruction(
    { memo, signers: [createNoopSigner(address(report.r)), createNoopSigner(address(sponsor))] },
    MEMO_CONFIG,
  )
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayer(address(sponsor), m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(lifetime, m),
    (m) => appendTransactionMessageInstruction(ix, m),
  )
  const tx = compileTransaction(message)
  return {
    tx: getBase64EncodedWireTransaction(tx) as string,
    mac: messageMac(new Uint8Array(tx.messageBytes), secret),
    report,
  }
}

const MAX_TX_BYTES = 1232

/** Checks a reporter-signed Path A transaction and adds the sponsor signature. Does not send. */
export async function checkAndCosignPathA(
  input: { tx: unknown; mac: unknown; sessionAddress: string },
  sponsor: KeyPairSigner,
  secret?: string,
): Promise<{ wire: Base64EncodedWireTransaction; signature: Signature; report: Report; blockhash: string }> {
  if (typeof input.tx !== 'string' || input.tx.length > 2000) throw new ApiError(400, 'bad-tx', 'tx must be base64')
  const bytes = new Uint8Array(Buffer.from(input.tx, 'base64'))
  if (bytes.length === 0 || bytes.length > MAX_TX_BYTES) throw new ApiError(400, 'bad-tx', 'tx has a bad size')
  let tx
  try {
    tx = getTransactionDecoder().decode(bytes)
  } catch {
    throw new ApiError(400, 'bad-tx', 'tx does not decode')
  }
  const messageBytes = new Uint8Array(tx.messageBytes)
  if (!checkMessageMac(messageBytes, input.mac, secret))
    throw new ApiError(400, 'tampered', 'Transaction message differs from the one this server built')

  // The MAC proves we built it; read the reporter back from it anyway.
  const msg = getCompiledTransactionMessageDecoder().decode(messageBytes)
  if (msg.version !== 0) throw new ApiError(400, 'bad-tx', 'Expected a v0 transaction')
  if (msg.staticAccounts[0] !== sponsor.address) throw new ApiError(400, 'bad-tx', 'Fee payer is not the sponsor')
  if (msg.instructions.length !== 1) throw new ApiError(400, 'bad-tx', 'Expected one instruction')
  const ix = msg.instructions[0]
  if (msg.staticAccounts[ix.programAddressIndex] !== MEMO_PROGRAM) throw new ApiError(400, 'bad-tx', 'Not a memo')
  const parsed = parseMemo(new TextDecoder().decode(ix.data ?? new Uint8Array()))
  if (!parsed || parsed.path !== 'A') throw new ApiError(400, 'bad-tx', 'Memo is not a Chênh Path A report')
  const r = parsed.report.r
  if (r !== input.sessionAddress) throw new ApiError(403, 'not-your-report', 'Report belongs to another address')

  const sig = tx.signatures[r as keyof typeof tx.signatures] as Uint8Array | null | undefined
  if (!sig || sig.length !== 64 || sig.every((b) => b === 0))
    throw new ApiError(400, 'unsigned', 'The reporter has not signed the transaction')
  const publicKey = new Uint8Array(getBase58Encoder().encode(r))
  if (
    !verifyMessageSignature({
      message: messageBytes,
      signedMessage: messageBytes,
      signature: new Uint8Array(sig),
      publicKey,
    })
  )
    throw new ApiError(400, 'bad-signature', 'Reporter signature is not valid for this transaction')

  const signed = await partiallySignTransaction([sponsor.keyPair], tx)
  for (const [, s] of Object.entries(signed.signatures))
    if (!s) throw new ApiError(400, 'unsigned', 'A required signature is missing')
  return {
    wire: getBase64EncodedWireTransaction(signed),
    signature: getSignatureFromTransaction(signed),
    report: parsed.report,
    /** The message's lifetime blockhash, so the send can tell when it can no longer land. */
    blockhash: msg.lifetimeToken,
  }
}

/* ---------- Path B ---------- */

/** Verifies the base58 ed25519 signature of utf8(canonicalReport(report)) by report.r. */
export function verifyPathBSignature(report: Report, signatureB58: unknown): boolean {
  if (typeof signatureB58 !== 'string' || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signatureB58)) return false
  let sig: Uint8Array
  try {
    sig = new Uint8Array(getBase58Encoder().encode(signatureB58))
  } catch {
    return false
  }
  if (sig.length !== 64) return false
  const publicKey = new Uint8Array(getBase58Encoder().encode(report.r))
  if (publicKey.length !== 32) return false
  const message = new TextEncoder().encode(canonicalReport(report))
  try {
    return verifyMessageSignature({ message, signedMessage: message, signature: sig, publicKey })
  } catch {
    return false
  }
}

/** Validates a Path B request body (signature checked separately, SGT checked by the route). */
export function checkPathBReport(input: unknown, sessionAddress: string, now = Date.now()): Report {
  if (typeof input !== 'object' || input === null || Array.isArray(input))
    throw new ApiError(400, 'bad-report', 'report must be an object')
  const errors = [
    ...validateReport(input, { requireReporter: true }),
    ...serverReportProblems(input as Record<string, unknown>),
  ]
  if (errors.length) throw new ApiError(400, 'bad-report', `Invalid report: ${errors.join(', ')}`)
  const report = input as Report
  if (report.r !== sessionAddress) throw new ApiError(403, 'not-your-report', 'report.r must be the signed-in address')
  checkTime(report.t, now)
  return report
}

/** Sponsor-only memo transaction for Path B, fully signed. */
export async function buildPathB(report: Report, signatureB58: string, sponsor: KeyPairSigner, lifetime: Lifetime) {
  const memo = memoForPathB(report, signatureB58)
  checkMemoSize(memo)
  const ix = getAddMemoInstruction({ memo, signers: [sponsor] }, MEMO_CONFIG)
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(sponsor, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(lifetime, m),
    (m) => appendTransactionMessageInstruction(ix, m),
  )
  const signed = await signTransactionMessageWithSigners(message)
  return { wire: getBase64EncodedWireTransaction(signed), signature: getSignatureFromTransaction(signed) }
}

export const base58 = { encode: (b: Uint8Array) => getBase58Decoder().decode(b) }
