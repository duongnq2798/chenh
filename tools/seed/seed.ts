/**
 * Builder seeding: signs the boards of one tools/daily-gap capture onto Solana devnet through the Chênh server, with
 * the app's own sign flow (features/sign/sign-flow.ts) and one fixed builder keypair in place of the phone's wallet.
 * Disclosed in the README ("Builder-signed boards"). Dry run unless --send.
 *
 * usage (from apps/chenh):
 *   node tools/daily-gap/gap.mjs --shots                      capture the shop pages (text + screenshot)
 *   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --import ./tools/seed/register.mjs tools/seed/seed.ts \
 *     --gap <dir>/<date>.json [--only pnj,doji] [--server staging|production] [--path A|B] [--send]
 *     [--keypair <file>] [--init-keypair]
 *
 * Every draft passes tools/seed/guards.ts first (page text has each printed price, screenshot hash matches, capture
 * under 6 h old, never a fixture or synthetic image, unit printed on the page). The keypair file is never printed.
 * Results go to <dir>/<date>/seed-<server>.json.
 */
import { createHash, generateKeyPairSync } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import {
  createKeyPairFromBytes,
  getAddressFromPublicKey,
  getTransactionDecoder,
  getTransactionEncoder,
  partiallySignTransaction,
  signBytes,
} from '@solana/kit'
import { canonicalReport, type Report } from '@/shared/gold'
import { checkDraft, draftFromGap, type GapShop } from './guards'

const SERVERS = {
  staging: 'https://chenh-api-staging.vercel.app',
  production: 'https://chenh-api.vercel.app',
} as const
const DEVNET_RPC = 'https://api.devnet.solana.com'
const DEFAULT_KEYPAIR = resolve(import.meta.dirname, '../../../../.secrets/chenh-builder-devnet.json')

interface Args {
  gap?: string
  only?: string[]
  server: keyof typeof SERVERS
  path?: 'A' | 'B'
  send: boolean
  keypair: string
  initKeypair: boolean
}

function parseArgs(argv: string[]): Args {
  const a: Args = { server: 'staging', send: false, keypair: DEFAULT_KEYPAIR, initKeypair: false }
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]
    const v = () => {
      const x = argv[++i]
      if (!x) throw new Error(`${k} needs a value`)
      return x
    }
    if (k === '--gap') a.gap = v()
    else if (k === '--only') a.only = v().split(',')
    else if (k === '--server') {
      const s = v()
      if (s !== 'staging' && s !== 'production') throw new Error('--server is staging or production')
      a.server = s
    } else if (k === '--path') {
      const p = v()
      if (p !== 'A' && p !== 'B') throw new Error('--path is A or B')
      a.path = p
    } else if (k === '--send') a.send = true
    else if (k === '--keypair') a.keypair = resolve(v())
    else if (k === '--init-keypair') a.initKeypair = true
    else throw new Error(`unknown argument ${k}`)
  }
  return a
}

/** A Solana keypair file: JSON array of 64 bytes (32-byte seed, then the public key), like solana-keygen writes. */
function newKeypairFile(path: string) {
  if (existsSync(path)) throw new Error(`${path} exists; not overwriting it`)
  const { privateKey, publicKey } = generateKeyPairSync('ed25519')
  const seed = privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(-32)
  const pub = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32)
  writeFileSync(path, JSON.stringify([...seed, ...pub]), { mode: 0o600 })
}

async function loadKeypair(path: string) {
  const raw: unknown = JSON.parse(readFileSync(path, 'utf8'))
  if (!Array.isArray(raw) || raw.length !== 64) throw new Error(`${path} is not a 64-byte keypair file`)
  const pair = await createKeyPairFromBytes(new Uint8Array(raw as number[]))
  return { pair, address: await getAddressFromPublicKey(pair.publicKey) }
}

async function devnetStatus(signature: string): Promise<'confirmed' | 'failed' | 'unknown'> {
  try {
    const res = await fetch(DEVNET_RPC, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getSignatureStatuses',
        params: [[signature], { searchTransactionHistory: true }],
      }),
      signal: AbortSignal.timeout(15_000),
    })
    const s = (await res.json())?.result?.value?.[0]
    if (!s) return 'unknown'
    if (s.err) return 'failed'
    return s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized' ? 'confirmed' : 'unknown'
  } catch {
    return 'unknown'
  }
}

function sha256(path: string) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.initKeypair) {
    newKeypairFile(args.keypair)
    console.log(`builder keypair written to ${args.keypair}`)
  }
  const { pair, address } = await loadKeypair(args.keypair)
  console.log(`builder: ${address}`)
  if (!args.gap) return

  const gapPath = resolve(args.gap)
  const gapDir = dirname(gapPath)
  const gap = JSON.parse(readFileSync(gapPath, 'utf8')) as { date: string; shops: GapShop[] }
  const now = new Date()
  const ready: { shop: GapShop; draft: NonNullable<ReturnType<typeof draftFromGap>['draft']> }[] = []
  for (const shop of gap.shops) {
    if (args.only && !args.only.includes(shop.id)) continue
    const { draft, skip } = draftFromGap(shop)
    if (!draft) {
      console.log(`  skip ${shop.id}: ${skip}`)
      continue
    }
    const shotPath = join(gapDir, shop.shot!.file)
    const evidencePath = join(gapDir, (shop as GapShop & { evidence?: string }).evidence ?? '')
    const problems = checkDraft(draft, shop, {
      now,
      evidenceText: existsSync(evidencePath) ? readFileSync(evidencePath, 'utf8') : '',
      shotSha256: existsSync(shotPath) ? sha256(shotPath) : '',
      source: shotPath,
    })
    if (problems.length) {
      console.log(`  BLOCKED ${shop.id}: ${problems.join('; ')}`)
      continue
    }
    const rows = draft.rows.map((r) => `${r.k} ${r.b ?? '-'} / ${r.s ?? '-'}`).join(', ')
    console.log(
      `  ready ${shop.id}: "${draft.shop}" ${draft.t} per ${draft.u}: ${rows}  img ${draft.img?.slice(0, 12)}…`,
    )
    ready.push({ shop, draft })
  }
  if (!args.send) {
    console.log(`dry run: ${ready.length} draft(s) would be signed on ${args.server}. Add --send to sign them.`)
    return
  }
  if (ready.length === 0) return

  // The API client reads its base when first imported.
  process.env.EXPO_PUBLIC_API_BASE = SERVERS[args.server]
  const { api } = await import('@/lib/api')
  const { runSignFlow } = await import('@/features/sign/sign-flow')
  const { toBase64, utf8 } = await import('@/features/wallet/bytes')

  // Sign in the way a wallet without SIWS does: signMessages over the issued statement.
  const nonce = await api.authNonce(address)
  const statement = utf8(nonce.payload.statement ?? '')
  const signed = await signBytes(pair.privateKey, statement)
  const session = await api.authVerify({
    token: nonce.token,
    address,
    signedMessage: toBase64(statement),
    signature: toBase64(new Uint8Array(signed)),
  })
  console.log(`signed in on ${args.server} (${session.method ?? 'session'})`)

  const capabilities =
    args.path === 'B'
      ? { features: ['solana:signMessages'], supportedTransactionVersions: [0] }
      : { features: ['solana:signTransactions'], supportedTransactionVersions: [0] }
  const wallet = {
    account: { address },
    capabilities,
    connect: async () => ({ address }),
    signTransactions: async (payloads: Uint8Array[]) =>
      Promise.all(
        payloads.map(async (bytes) => {
          const tx = getTransactionDecoder().decode(bytes)
          const signedTx = await partiallySignTransaction([pair], tx)
          return new Uint8Array(getTransactionEncoder().encode(signedTx))
        }),
      ),
    signMessages: async (payloads: Uint8Array[]) =>
      Promise.all(payloads.map(async (m) => new Uint8Array(await signBytes(pair.privateKey, m)))),
  }

  const results: unknown[] = []
  for (const { shop, draft } of ready) {
    const outcome = await runSignFlow(
      draft,
      { session: session.session, address },
      {
        api,
        wallet,
        confirm: devnetStatus,
        dispatch: (e) => {
          const type: string = e.type
          if (['wallet', 'sending', 'retry'].includes(type)) console.log(`    ${shop.id}: ${JSON.stringify(e)}`)
        },
      },
    )
    if (outcome.type === 'sealed') {
      const r = outcome.result
      console.log(`  SIGNED ${shop.id}: path ${r.path} ${r.explorer}`)
      results.push({
        shop: shop.id,
        url: shop.url,
        shot: shop.shot,
        signature: r.signature,
        explorer: r.explorer,
        path: r.path,
        report: r.report as Report,
        canonical: canonicalReport(r.report as Report),
      })
    } else {
      console.log(`  NOT SIGNED ${shop.id}: ${JSON.stringify(outcome.error)}`)
      results.push({ shop: shop.id, outcome })
    }
  }
  const out = join(gapDir, gap.date, `seed-${args.server}.json`)
  const previous = existsSync(out) ? (JSON.parse(readFileSync(out, 'utf8')) as unknown[]) : []
  writeFileSync(
    out,
    JSON.stringify(
      [...previous, { at: new Date().toISOString(), server: SERVERS[args.server], builder: address, results }],
      null,
      2,
    ) + '\n',
  )
  console.log(out)
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e)
    process.exit(1)
  },
)
