/**
 * Local-only setup. Writes server/.env.local from local secret files without printing any value.
 * - creates a TEST sponsor keypair in ../../.secrets/chenh-sponsor-devnet-test.{json,address} if missing
 * - copies COINGECKO_API_KEY from apps/exit-plan/.env.local
 * - generates a random HMAC_SECRET
 * Run: npx tsx scripts/setup-local-env.ts
 */
import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createKeyPairSignerFromBytes, generateKeyPairSigner } from '@solana/kit'

const root = resolve(import.meta.dirname, '../../../..')
const secrets = resolve(root, '.secrets')
const testJson = resolve(secrets, 'chenh-sponsor-devnet-test.json')
const testAddr = resolve(secrets, 'chenh-sponsor-devnet-test.address')
const envOut = resolve(import.meta.dirname, '../.env.local')

async function main() {
  if (!existsSync(testJson)) {
    const signer = await generateKeyPairSigner(true)
    const priv = new Uint8Array(await crypto.subtle.exportKey('pkcs8', signer.keyPair.privateKey)).slice(-32)
    const pub = new Uint8Array(await crypto.subtle.exportKey('raw', signer.keyPair.publicKey))
    const bytes = [...priv, ...pub]
    const check = await createKeyPairSignerFromBytes(new Uint8Array(bytes))
    if (check.address !== signer.address) throw new Error('keypair round trip failed')
    writeFileSync(testJson, JSON.stringify(bytes))
    writeFileSync(testAddr, signer.address)
    console.log('created test sponsor', signer.address)
  } else console.log('test sponsor exists', readFileSync(testAddr, 'utf8').trim())

  const exitEnv = readFileSync(resolve(root, 'apps/exit-plan/.env.local'), 'utf8')
  const cgLine = exitEnv.split(/\r?\n/).find((l) => l.startsWith('COINGECKO_API_KEY='))
  if (!cgLine) throw new Error('COINGECKO_API_KEY not found in exit-plan/.env.local')
  const sponsorSecret = JSON.stringify(JSON.parse(readFileSync(testJson, 'utf8')))
  const lines = [
    '# Local only, gitignored. Written by scripts/setup-local-env.ts. Uses the TEST sponsor, never the production one.',
    cgLine.trim(),
    `SPONSOR_SECRET_KEY=${sponsorSecret}`,
    `HMAC_SECRET=${randomBytes(32).toString('hex')}`,
    'SOLANA_RPC_DEVNET=https://api.devnet.solana.com',
    'SOLANA_RPC_MAINNET=https://api.mainnet-beta.solana.com',
    '',
  ]
  writeFileSync(envOut, lines.join('\n'))
  console.log('wrote .env.local; COINGECKO_API_KEY length', cgLine.split('=')[1].trim().length)
}

main().catch((e) => {
  console.error('setup failed:', e instanceof Error ? e.message : 'unknown')
  process.exit(1)
})
