/**
 * One-off: moves 0.3 devnet SOL from the production sponsor to the TEST sponsor with a plain System transfer
 * (no memo, so nothing appears in the public feed). Prints only addresses, balances and the signature.
 * Run: npx tsx scripts/fund-test-sponsor.ts
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  address,
  AccountRole,
  appendTransactionMessageInstruction,
  createKeyPairSignerFromBytes,
  createSolanaRpc,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  lamports,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Instruction,
} from '@solana/kit'

const secrets = resolve(import.meta.dirname, '../../../../.secrets')
const AMOUNT = 300_000_000n

async function main() {
  const rpc = createSolanaRpc('https://api.devnet.solana.com')
  const prod = await createKeyPairSignerFromBytes(
    new Uint8Array(JSON.parse(readFileSync(resolve(secrets, 'chenh-sponsor-devnet.json'), 'utf8'))),
  )
  const test = address(readFileSync(resolve(secrets, 'chenh-sponsor-devnet-test.address'), 'utf8').trim())
  const before = await rpc.getBalance(test).send()
  console.log('prod', prod.address, 'test', test, 'test balance', before.value)
  if (before.value >= AMOUNT) return console.log('already funded, nothing sent')

  const data = new Uint8Array(12)
  const view = new DataView(data.buffer)
  view.setUint32(0, 2, true) // System Transfer
  view.setBigUint64(4, AMOUNT, true)
  const ix: Instruction = {
    programAddress: address('11111111111111111111111111111111'),
    accounts: [
      { address: prod.address, role: AccountRole.WRITABLE_SIGNER, signer: prod } as never,
      { address: test, role: AccountRole.WRITABLE },
    ],
    data,
  }
  const { value: blockhash } = await rpc.getLatestBlockhash({ commitment: 'confirmed' }).send()
  const msg = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(prod, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstruction(ix, m),
  )
  const tx = await signTransactionMessageWithSigners(msg)
  const sig = getSignatureFromTransaction(tx)
  await rpc
    .sendTransaction(getBase64EncodedWireTransaction(tx), { encoding: 'base64', preflightCommitment: 'confirmed' })
    .send()
  for (let i = 0; i < 30; i++) {
    const st = await rpc.getSignatureStatuses([sig]).send()
    const s = st.value[0]
    if (s?.err) throw new Error('transfer failed onchain')
    if (s && (s.confirmationStatus === 'confirmed' || s.confirmationStatus === 'finalized')) break
    await new Promise((r) => setTimeout(r, 1000))
  }
  const after = await rpc.getBalance(test).send()
  console.log('signature', sig, `https://explorer.solana.com/tx/${sig}?cluster=devnet`)
  console.log('test balance', after.value, 'lamports', lamports(after.value))
}

main().catch((e) => {
  console.error('fund failed:', e instanceof Error ? e.message : 'unknown')
  process.exit(1)
})
