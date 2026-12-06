# Chênh

**Point your phone at a Vietnamese gold shop's price board. See how far it sits above world gold, what you lose if you sell back, and sign what you saw onto Solana.**

An Android app for Seeker and any Android phone, built for the Long Tail hackathon track "Seeker Mobile Apps with CoinGecko Data".

| What                                    | Where                                                                                                                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| APK                                     | [`chenh-v0.3.1.apk`](https://github.com/duongnq2798/chenh/releases/tag/v0.3.1) (latest release; `.sha256` and `certs.txt` alongside)                                           |
| Server (CoinGecko proxy, sponsor, feed) | https://chenh-api.vercel.app ([health](https://chenh-api.vercel.app/api/health), [privacy](https://chenh-api.vercel.app/privacy), [terms](https://chenh-api.vercel.app/terms)) |
| Network                                 | Solana **devnet** for every write; mainnet read-only (Seeker Genesis Token, .skr)                                                                                              |
| Demo video                              | see [Demo video](#demo-video)                                                                                                                                                  |

## What it is, and why

In Vietnam people buy physical gold (SJC bars, plain 9999 rings) at a shop counter, and they pay a premium over the world gold price that is often large and changes by shop and by day. The only place that premium is written down is the LED board behind the counter: two prices per gold type, _Mua vào_ (the shop buys, what you get if you sell back) and _Bán ra_ (the shop sells, what you pay). No API publishes that board. Chênh ("gap") reads it with the phone camera, compares each row with CoinGecko's XAU rate converted to VND per lượng or chỉ, and shows the premium, the sell-back loss and the break-even in one screen. Then the person can sign what they saw onto Solana, so the next buyer sees real, signed shop prices instead of rumours, and Seeker owners count as one verified device each.

**No money moves through Chênh.** Crypto is not a legal means of payment in Vietnam, and the people this is for pay for gold in đồng at the counter. Chênh never touches that purchase: there is no token, no swap, no payment and no transfer in the app, and the user needs no SOL. The only thing written to Solana is a small signed memo ("this shop, at this time, showed these two prices") on devnet, with the fee paid by Chênh's sponsor. Solana is the public notebook nobody can edit afterwards; CoinGecko supplies the world price to compare against.

### Why Vietnam first, and what about the US

Chênh starts where the gap is wide, local and written down only on shop boards. On 5 Dec 2026, SJC's own price page sold SJC bars at 138,000,000 ₫ per lượng ([the page as sent at 04:46 UTC](e2e/fixtures/boards/sjc-web-2026-12-05.png)); 23 minutes earlier Chênh's Today screen showed world gold at 119.1 million ₫ per lượng ([screenshot, 04:23 UTC](docs/screenshots/1-today.png)). That is about 16 % more, close to 19 million ₫ on a single lượng (37.5 g).

The US has no such gap to find. Gold there is priced off the international quote in US dollars and sold online with the dealer's premium posted next to it, so there is no board behind a counter to read and nothing to sign that a buyer could not already look up. Chênh uses that quote as the reference instead: under the VND price, the Today board gives the same CoinGecko rate in US dollars per troy oz.

Next would be places where gold is also sold off a shop board at a local price. Candidates, not measured yet (so no numbers here): Thailand (shops post the Gold Traders Association price in baht per baht-weight, 15.244 g of 96.5 % gold), India (rupees per 10 g of 24K and 22K) and Turkey (lira per gram). What carries over: the gap formulas ([The maths](#the-maths)), the hold-to-sign flow and the design of a signed memo on Solana with a feed rebuilt from the chain. The world quote is ready too: the `/exchange_rates` call Chênh already makes lists THB, INR and TRY next to VND, USD and XAU. What each country still needs: its units, gold kinds and purities (96.5 % for Thailand, 22K for India), range checks, a v2 report with a currency field (v1 assumes đồng, and the feed accepts only v1), a world price history in its currency for the feed's premiums, its board words for the OCR parser, a set of real boards for CI like [`e2e/fixtures/boards`](e2e/fixtures/boards), and its language. That is work for after Long Tail; until 15 Dec it goes into the Vietnamese path.

## Judge quick start

You need an Android device or emulator, `adb`, and Node.js (for `npx`). **You need zero SOL**: the Chênh sponsor pays every devnet fee.

1. **Install the app.** Download `chenh-<version>.apk` from the latest release on https://github.com/duongnq2798/chenh/releases (each release also carries a `.sha256` file and `certs.txt`, the signing certificate), then:

   ```sh
   adb install chenh-<version>.apk
   ```

2. **Install the Fake Wallet** (Solana Mobile's test wallet):

   ```sh
   npx solana-mobile@latest device install fakewallet
   ```

3. **Keep only one Mobile Wallet Adapter wallet enabled.** With two, Android shows a chooser and the wallet association can time out. Disable the others for the test, for example `adb shell pm disable-user --user 0 com.solflare.mobile` (`pm enable` restores it).

### The 60-second path

| Step | You do                                                                                                                                                                                                                                                                                                                       | What happens                                                                                                                                                                                                                                                               |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | Open Chênh.                                                                                                                                                                                                                                                                                                                  | **Today** shows world gold per lượng and per chỉ, the same rate in US dollars per troy oz, its 24 h change and a line of the last 31 days, with "Data provided by CoinGecko" under it. The UI follows the phone's language (English or Vietnamese).                        |
| 2    | Tap **Connect** in the header (screen readers hear "Connect with Seeker"), then approve **Sign In With Solana** in the Fake Wallet.                                                                                                                                                                                          | One approval connects and signs in (SIWS with a server-issued nonce). The header shows your address (or your `.skr` name), and Settings says honestly "No Seeker Genesis Token in this wallet" on an emulator.                                                             |
| 3    | Tap **Scan a board**. Use **Take photo** or **Choose photo** if you have a board in front of you. No board nearby: tap **Open sjc.com.vn** on the Scan screen, take a screenshot of the price table, come back and tap **Choose photo**. On an emulator, **Type prices** is quickest.                                        | Photos are read on the phone (ML Kit OCR). Numbers become chips you assign to rows; every number is confirmed by you.                                                                                                                                                      |
| 4    | Pick the unit, fill for example SJC bar _Mua vào_ and _Bán ra_, tap **Looks right**.                                                                                                                                                                                                                                         | Range checks flag values that are 10× off (a per-chỉ price typed as per-lượng) or a buy price above the sell price.                                                                                                                                                        |
| 5    | Read the result.                                                                                                                                                                                                                                                                                                             | The premium over world gold (VND and %), the sell-back loss, the break-even, **Show the maths** (formula, rate, CoinGecko endpoint and time) and **Gold on Solana** (PAXG and XAUt0 on Solana vs XAU, reserve, mint and freeze authority, with GeckoTerminal attribution). |
| 6    | Tap **Sign this board**. The sheet lists exactly what will be recorded. **Hold** the sign button (or turn on "Sign with a single tap" in Settings). Approve the **Sign transaction(s)** request in the Fake Wallet within a minute or so (if the transaction runs out of time, Chênh builds a fresh one and asks once more). | The server built a devnet transaction; your wallet signs its slot, the server checks it, adds the sponsor's signature and sends it.                                                                                                                                        |
| 7    | Watch the receipt.                                                                                                                                                                                                                                                                                                           | **Board recorded on Solana devnet**, the signature and **View on Solana Explorer**. Your board shows at the top of **Boards** at once, marked pending, until the feed lists it with its premium recomputed from CoinGecko.                                                 |

Declining in the wallet shows "Not signed, nothing was recorded. Try again." and nothing is sent.

> Every approved report is public on devnet and appears in the Boards feed for everyone. If you test with made-up prices, please put `TEST` in the optional shop name.

There is also a "Try a sample board" button for bundled real board photos. It appears only when photos with shop, date and photographer are bundled (`assets/boards/manifest.json`); the app never ships invented boards.

## Screenshots

**Today** is from the signed release build **v0.2.0** on the CI emulator, 5 Dec 2026, 04:23 UTC ([run 47476625362](https://github.com/duongnq2798/chenh/actions/runs/47476625362)); it is the screenshot the paragraph at the top quotes. **The rest** are from the demo run that films the video, v0.3.1 on the CI emulator (API 34, Fake Wallet), 6 Dec 2026, 06:07 to 06:18 UTC ([run 47614591316](https://github.com/duongnq2798/chenh/actions/runs/47614591316)). The board is SJC's own price page from 5 Dec 2026 ([`sjc-web-2026-12-05.png`](e2e/fixtures/boards/sjc-web-2026-12-05.png)), picked in the Android Photo Picker and read on the phone; world gold is live from CoinGecko at recording time. Confirm, Result, Sign and Sealed are on the **staging build** (test server, TEST sponsor, shop name "test", kept out of public numbers). Boards and Settings are on the **release build** reading the production feed, which that run only reads.

|                                                                        Today                                                                        |                                                               Confirm                                                                |                                                                    Result                                                                    |                                                         Sign                                                          |
| :-------------------------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------------: | :------------------------------------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/1-today.png" width="200" alt="Today: world gold on the lacquer board, 119.1M đồng per lượng, 31-day line, Scan a board"> | <img src="docs/screenshots/2-confirm.png" width="200" alt="Check the numbers: SJC's price page read on the phone, SJC bar 134,000,000 and 138,000,000 đồng"> | <img src="docs/screenshots/3-result.png" width="200" alt="Result: SJC bar per lượng, +18.9M đồng above world gold (+15.9%), Sign this board"> | <img src="docs/screenshots/4-sign.png" width="200" alt="Sign: what will be recorded, Hold to sign this board"> |

|                                                                Show the maths                                                                |                                                       Sealed                                                       |                                                                Boards                                                                 |                                                         Settings                                                         |
| :------------------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------: | :-----------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------: |
| <img src="docs/screenshots/5-result-detail.png" width="200" alt="Show the maths: world value per lượng, premium and sell-back formulas, CoinGecko source and time"> | <img src="docs/screenshots/7-sealed.png" width="200" alt="Sealed receipt: Board recorded on Solana devnet, the seal, the signed rows, the signature"> | <img src="docs/screenshots/8-boards.png" width="200" alt="Boards, production feed: one reporter (no Seeker check) per line, SJC bar per chỉ"> | <img src="docs/screenshots/6-settings.png" width="200" alt="Settings: Connect with Seeker, check any address for a Seeker Genesis Token, Version 0.3.1, production server"> |

More in [`docs/screenshots/`](docs/screenshots/).

## Demo video

**[Watch on YouTube](https://youtu.be/eLk-jznUgl8)** (2:55, English voice-over).

Every phone shot is from the CI demo run ([run 47614591316](https://github.com/duongnq2798/chenh/actions/runs/47614591316)) on the Android emulator with Solana Mobile's Fake Wallet. Sign-in and signing ran on the staging server with the TEST sponsor and shop name "test", kept out of public numbers. Boards shows the production feed, which that run only reads. The voice is ElevenLabs.

## How CoinGecko API is used

CoinGecko is the reference every number on a board is measured against. The app never talks to CoinGecko: the Chênh server calls the Pro API (`https://pro-api.coingecko.com/api/v3`, key in the `x-cg-pro-api-key` header, server env only), so **no API key ships in the APK** and none is committed.

| Endpoint                                                                                                                                                    | Why                                                                                                                                                                                                                                                                                          | Server TTL |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `/exchange_rates`                                                                                                                                           | **The world reference.** VND per troy ounce of gold = `rates.vnd.value / rates.xau.value` (both per BTC; XAU is CoinGecko's gold commodity rate). Also USD per ounce, shown on Today under the VND price.                                                                                    | 60 s       |
| `/simple/price?ids=pax-gold,tether-gold,tether-gold-tokens,usd-coin,seeker&vs_currencies=vnd,usd,xau&include_24hr_change=true&include_last_updated_at=true` | Gold-token cross-check returned by `/api/gold/ref` (`cross`). The app does not display it yet.                                                                                                                                                                                               | 30 s       |
| `/coins/pax-gold/market_chart/range` with `vs_currency=vnd` and with `vs_currency=xau`                                                                      | **History.** VND per ounce at time t = vnd(t) / xau(t) (PAXG's own price cancels out). Gives the 24 h change, the 30-day chart on Today, and the world price at each report's observed time for the feed. Only two spans are fetched (1 day and 90 days), whatever `days` a client asks for. | 10 min     |
| `/rwas/gold?tokens=true`                                                                                                                                    | Which gold tokens CoinGecko lists with a Solana mint. PAXG and XAUt0 are shown only if this lists exactly their Solana mints.                                                                                                                                                                | 12 h       |
| `/onchain/simple/networks/solana/token_price/{mints}?include_total_reserve_in_usd=true&include_24hr_vol=true&include_24hr_price_change=true`                | **Gold on Solana**: price, total reserve and 24 h volume of PAXG and XAUt0 on Solana; price vs XAU.                                                                                                                                                                                          | 60 s       |
| `/onchain/networks/solana/tokens/{mint}/info`                                                                                                               | Mint authority, freeze authority, GT score.                                                                                                                                                                                                                                                  | 1 h        |
| `/key`                                                                                                                                                      | Budget guard: when fewer than 20,000 monthly calls remain, every TTL doubles.                                                                                                                                                                                                                | 1 h        |

How the cache works (`server/lib/coingecko.ts`, `server/lib/cache.ts`): values live only in serverless function memory, identical in-flight requests are coalesced, expired entries are deleted, and no entry lives longer than 20 h whatever TTL is asked for. A path that failed is not called again for 15 s. Responses carry `Cache-Control: s-maxage=<TTL>, stale-while-revalidate=<2×TTL>`, so the CDN absorbs repeats.

**No CoinGecko number goes onchain, and none is kept longer than 24 h** (CoinGecko API Terms 6.1 and 6.2). A signed report holds only what the person saw: the board rows, unit, time, optional shop name and the photo's fingerprint. The premium in the feed is **recomputed on every read** from the cached history at the report's observed time. On the phone, a CoinGecko-derived value older than 10 minutes is shown with its age, and one 24 hours old or more is never shown (`features/today/freshness.ts`).

**Attribution.** "Data provided by CoinGecko", linked to https://www.coingecko.com (the attribution guide's pairing for these words; the server's JSON `attribution.url` and its pages use the same link), sits under every block that shows a CoinGecko-derived number (Today, Result, Boards, My gold). "On-chain data provided by GeckoTerminal", linked to https://www.geckoterminal.com, sits under the Gold on Solana lines. Every number Chênh computes is labelled as Chênh's calculation, with its basis, for example on Today: "Chênh's calculation from CoinGecko's XAU rate (× 1.20565 oz per lượng); 24 h change from CoinGecko's PAXG history. Not the SJC or bank rate."

## How Solana Mobile and Solana are used

### Wallet: Seeker Connect and Mobile Wallet Adapter

- Scaffolded from Solana Mobile's `expo-kit-minimal` template (Expo 58, React Native 0.88, `@solana/kit`).
- The wallet goes through **Seeker Connect** (`@solana-mobile/seeker-connect-react-native` 0.2, `components/seeker-wallet-provider.tsx`). On a Seeker it reaches the built-in wallet; on other Android devices it reaches an installed Mobile Wallet Adapter wallet (the e2e suite drives the Fake Wallet through it). The dapp identity is `https://chenh-api.vercel.app` and the wallet authorization is for `solana:devnet`.
- **Sign In With Solana.** `POST /api/auth/nonce` returns the whole SIWS payload (domain, statement with the nonce, `chainId: solana:devnet`, 5-minute expiry) and an HMAC token, so no database is needed. The wallet's `signIn` result is verified with `verifySignIn` (`@solana/wallet-standard-util`) and the server returns a 24 h session. A wallet without SIWS signs `utf8(statement)` with `signMessages` instead; the statement names the domain and carries the nonce.

### Signing a report: two paths

The app picks the path from the wallet's reported capabilities (`features/wallet/capabilities.ts`): Path A when it lists `solana:signTransactions` and v0 transactions; a wallet that reports nothing gets Path A tried first, and a "not supported" error falls back to Path B.

**Path A (preferred): the reporter co-signs a sponsored transaction.**

1. `POST /api/report/build`: the server fills in your address (`r`) and, if it verified one on mainnet, your Seeker Genesis Token mint (`sgt`). It builds an unsigned **v0 devnet transaction**: fee payer = sponsor, one **SPL Memo** instruction (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) whose data is `chenh:v1:` + the canonical report and whose signer accounts are **[reporter, sponsor]**. It returns the transaction plus an HMAC of its message bytes.
2. The wallet signs its slot with `signTransactions` (it does not send).
3. `POST /api/report/submit`: the server checks the message bytes are exactly the ones it built (HMAC), re-checks fee payer, single instruction, Memo program and report, verifies the reporter's signature, adds the sponsor's and sends it.
4. On the explorer the transaction has two signers, and the Memo program logs `Signed by <reporter>` and `Signed by <sponsor>`. Observed fee on devnet: 10,000 lamports (two signatures).

**Path B (always available): a signed message, anchored by the sponsor.** The wallet signs `utf8(canonicalReport(report))` with `signMessages` (mandatory in MWA). `POST /api/report/anchor` verifies the ed25519 signature (and, if the report names an SGT, that the reporter holds it) and sends a sponsor-only memo: `chenh:v1b:` + canonical report + `:` + the base58 signature. Anyone can re-verify it (below). The receipt says "Signed message, anchored by Chênh". Observed fee: 5,000 lamports.

Either way the server answers only after devnet reports `confirmed`, and the app checks the status itself before showing the sealed receipt.

### The feed is the chain

There is no database. `GET /api/feed` pages `getSignaturesForAddress(sponsor)` on devnet (up to 3 pages of 1,000), keeps candidates whose memo contains `chenh:v1`, reads each with `getTransaction`, and accepts a report only if the sponsor is the fee payer, the memo parses as a canonical v1 report, and either (Path A) the reporter is a signer of the transaction and an account of the memo instruction, or (Path B) the embedded signature verifies. Anyone can send junk that mentions the sponsor; it is filtered out. The newest 200 valid reports are kept, cached 30 s, and each premium is recomputed from CoinGecko at read time.

Production sponsor (devnet): [`LbGwykwhdSxYTdNwx9PUTsS2NntzpLsVCyKWdid4hQy`](https://explorer.solana.com/address/LbGwykwhdSxYTdNwx9PUTsS2NntzpLsVCyKWdid4hQy?cluster=devnet). Its history is the public feed.

### Seeker: Genesis Token and .skr

- **Seeker Genesis Token, one device one vote.** After sign-in and again when a report is built, the server checks the address on **mainnet** with `getSeekerGenesisTokens` (`@solana-mobile/skr-genesis-token`). Entitlement is never decided on the phone. A verified report carries the SGT mint, the sponsor's signature attests the check, and the feed shows a **Verified Seeker** badge.
- **Consensus** (`server/lib/feed.ts`): for today (UTC+7, by observed time), the median sell price per gold kind, area and unit. Each SGT mint votes once; an address without an SGT votes once. When at least one verified Seeker reported, **only verified votes count**, because sign-in is free and unverified votes can be multiplied at will.
- **.skr names**: `getPrimarySkrDomain` (`@solana-mobile/skr-domain`) on mainnet, shown in the header and on feed rows instead of the address. `getProgramAccounts` is never called.
- Settings has a read-only "Check any address for a Seeker Genesis Token" lookup (`GET /api/seeker/{address}`), so a judge on an emulator can see a real pass on a known holder.

### Devnet and mainnet

|                                                                      | Network                                          |
| -------------------------------------------------------------------- | ------------------------------------------------ |
| Wallet authorization, SIWS chain, every report transaction, the feed | devnet                                           |
| Seeker Genesis Token and .skr lookups (server, read-only)            | mainnet                                          |
| Value moved                                                          | none: a report is data, the sponsor pays the fee |

## Who signed the boards in the feed

Until people sign boards at shop counters, the builder signs **one board per public shop price page per day** (until 15 Dec 2026), so the Boards feed shows real, current shop prices instead of nothing. These reports say what they are:

- signed by one fixed builder key, `6Ez3ufPTJ1UXioqUSFdBteMz4kjnzX8UnftyfnqUTV6p` (devnet), never presented as a user;
- the shop name ends in **(website)**, for example `PNJ (website)`: the prices come from the shop's own web page, not a counter;
- each report's `img` is the SHA-256 of a screenshot of that page, taken in the same page load as the saved page text, and every price in the report appears in that text as printed;
- they go through the app's own sign flow (`features/sign/sign-flow.ts`) with the key standing in for the wallet, and the sponsor pays the fee as it does for everyone.

How it works, the rules it enforces and how to run it: [`tools/seed/README.md`](tools/seed/README.md).

## Re-verify a report yourself

You do not need to trust the Chênh server or app.

**From the explorer.** Open the transaction (`https://explorer.solana.com/tx/<signature>?cluster=devnet`). Check that the fee payer is the sponsor above and read the memo.

- `chenh:v1:{...}` is Path A: the reporter address `r` in the memo must be listed as a **signer**, and the Memo program logs show `Signed by <r>`. The Solana runtime already verified that signature.
- `chenh:v1b:{...}:<signature>` is Path B: the trailing base58 string is the reporter's ed25519 signature over the JSON between the prefix and the last `:`. Check it with the script below.

**With a script.** Tested with Node.js 24 and `@solana/kit` 8.6 (`npm i @solana/kit`) against Path A and Path B transactions on devnet, and against a tampered message (it reports the mismatch):

```js
// verify-report.mjs — node verify-report.mjs <devnet transaction signature>
import {
  address,
  createSolanaRpc,
  getBase58Encoder,
  getPublicKeyFromAddress,
  getUtf8Encoder,
  signature,
  verifySignature,
} from '@solana/kit'

const SPONSOR = process.env.SPONSOR ?? 'LbGwykwhdSxYTdNwx9PUTsS2NntzpLsVCyKWdid4hQy'
const MEMO_PROGRAM = 'MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr'

// Same key order as canonicalReport() in shared/gold.ts.
function canonical(r) {
  const rows = r.rows.map(({ k, b, s }) => ({ k, ...(b !== undefined && { b }), ...(s !== undefined && { s }) }))
  const o = { v: r.v, t: r.t, u: r.u, rows }
  for (const key of ['shop', 'area', 'img']) if (r[key] !== undefined) o[key] = r[key]
  o.r = r.r
  if (r.sgt !== undefined) o.sgt = r.sgt
  return JSON.stringify(o)
}

const rpc = createSolanaRpc('https://api.devnet.solana.com')
const tx = await rpc
  .getTransaction(signature(process.argv[2]), { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 })
  .send()
if (!tx || tx.meta?.err) throw new Error('transaction not found or failed')
const keys = tx.transaction.message.accountKeys
if (keys[0].pubkey !== SPONSOR) throw new Error('fee payer is not the Chênh sponsor')
const memo = tx.transaction.message.instructions.find((ix) => ix.programId === MEMO_PROGRAM)?.parsed
if (typeof memo !== 'string') throw new Error('no SPL Memo in this transaction')

if (memo.startsWith('chenh:v1b:')) {
  // Path B: sponsor-only memo = prefix + canonical report + ':' + base58 ed25519 signature by report.r
  const cut = memo.lastIndexOf(':')
  const body = memo.slice('chenh:v1b:'.length, cut)
  const report = JSON.parse(body)
  if (canonical(report) !== body) throw new Error('report is not in canonical form')
  const ok = await verifySignature(
    await getPublicKeyFromAddress(address(report.r)),
    getBase58Encoder().encode(memo.slice(cut + 1)),
    getUtf8Encoder().encode(body),
  )
  console.log(ok ? `Path B: signed by ${report.r}` : 'Path B: SIGNATURE DOES NOT MATCH', report)
} else if (memo.startsWith('chenh:v1:')) {
  // Path A: the reporter signed the transaction itself; the runtime already checked that signature.
  const report = JSON.parse(memo.slice('chenh:v1:'.length))
  const signer = keys.some((k) => k.pubkey === report.r && k.signer)
  console.log(signer ? `Path A: signed by ${report.r} and the sponsor` : 'Path A: reporter is NOT a signer', report)
} else throw new Error('not a Chênh report')
```

The signed bytes are exactly `canonicalReport(report)` from `shared/gold.ts`: keys in the order `v, t, u, rows (k, b, s), shop, area, img, r, sgt`, absent keys left out, no spaces, integer VND. The server (`verifyPathBSignature` in `server/lib/report.ts`) and the feed check the same bytes.

**Recompute the premium.** The report holds the board prices, unit and observed time `t`. Take CoinGecko's VND-per-XAU rate at `t` and apply the formulas below; you should get the feed's numbers.

## The maths

All in `shared/gold.ts` (pure TypeScript, copied byte-identical to `server/lib/gold.ts`; a server test fails if the two drift).

**Units.** 1 troy oz = 31.1034768 g. 1 lượng = 37.5 g = 37.5 / 31.1034768 = **1.205653 oz**. 1 chỉ = 3.75 g = 1/10 lượng. Boards that quote in thousand VND are converted to full VND on the phone before anything is signed.

**Purity** (used only to compare with world gold): SJC bar, plain ring 9999 and 24K = 0.9999; 18K = 0.75.

**World value** of one board unit of kind k:

```
V  = rates.vnd.value / rates.xau.value          (VND per troy oz, CoinGecko /exchange_rates)
W  = V × ozPerUnit × purity(k)                  (ozPerUnit = 1.205653 for lượng, 0.1205653 for chỉ)
```

**Per row**, with s = _Bán ra_ (you pay) and b = _Mua vào_ (you get if you sell back):

| Quantity               | Formula              | Meaning                                                           |
| ---------------------- | -------------------- | ----------------------------------------------------------------- |
| Premium                | s − W, and s / W − 1 | what you pay above world gold                                     |
| Shop buy-back vs world | b − W, and b / W − 1 | where the shop's buy-back sits                                    |
| Sell-back loss         | s − b, and 1 − b / s | what you lose if you sell back right away                         |
| Break-even             | s / b − 1            | how much the buy-back price must rise before a resale breaks even |

**Worked example with hypothetical round numbers** (not a real shop or a real rate): CoinGecko gives 2,600,000,000 VND and 26 XAU per BTC, so V = 100,000,000 VND per oz. A board shows SJC bar per lượng: b = 137,000,000, s = 140,000,000.

- W = 100,000,000 × 1.205653 × 0.9999 = **120,553,243 VND**
- Premium = 140,000,000 − 120,553,243 = **19,446,757 VND (+16.13%)**
- Sell-back loss = 140,000,000 − 137,000,000 = **3,000,000 VND (2.14%)**
- Break-even = 140,000,000 / 137,000,000 − 1 = **+2.19%**

(These are the outputs of `gap()` in `shared/gold.ts` for those inputs.)

**Range checks**, on the phone and the server: per lượng 30,000,000 to 400,000,000 VND, per chỉ 3,000,000 to 40,000,000; b ≤ s; 1 to 4 rows, one per kind.

## Architecture

```
 PHONE  (Expo / React Native, this repo)
   camera + ML Kit OCR (on device) -> confirm rows -> gap() maths -> Seeker Connect / MWA wallet
        |  HTTPS JSON (no keys in the APK)
        v
 SERVER  chenh-api (Next.js on Vercel, server/)
   /api/gold/*     CoinGecko Pro proxy, in-memory cache (<= 20 h)  --->  CoinGecko API
   /api/auth/*     SIWS nonce + verify, HMAC session (no database)
   /api/report/*   build (Path A) / check + co-sign / anchor (Path B)  --->  Solana devnet: SPL Memo tx
   /api/feed       getSignaturesForAddress(sponsor) + recompute premiums  <---  Solana devnet
   /api/seeker/*   SGT + .skr lookups, read-only  --->  Solana mainnet
```

The shapes between app and server are in [`docs/CONTRACT.md`](docs/CONTRACT.md); the server's own notes are in [`server/README.md`](server/README.md); the design system is in [`docs/DESIGN.md`](docs/DESIGN.md).

### Security notes

**What the sponsor will sign:**

- Path A: only a transaction whose message bytes it built itself (HMAC over the bytes), v0, with the sponsor as fee payer, exactly one instruction, to the SPL Memo program, carrying a valid canonical Chênh report whose reporter is the signed-in address and has already signed. At most 1,232 bytes.
- Path B: only a memo-only transaction it builds itself, after verifying the reporter's ed25519 signature over the canonical report and, if the report names an SGT, that the reporter holds it on mainnet.

**What it will not sign:** anything else. No transfers, no other programs, no client-supplied `r` or `sgt` on Path A (the server sets both), no memo over 600 bytes, no report observed more than 10 minutes in the future or more than 7 days ago, no impossible calendar date, no shop name with control, bidi or invisible characters.

**Limits:** 20 reports per address and 500 sponsor-paid reports in total per UTC+7 day (counted from the chain; `429 daily-limit` / `global-daily-limit`). Per-IP token buckets: 20 writes then one per 5 s, 60 reads then one per second (in function memory, so per instance, best effort). Request bodies over 8,192 bytes are refused.

**Keys:** the CoinGecko key, the sponsor secret key, the HMAC secret and the RPC URLs live only in the server's environment. `/api/health` says whether they are configured, never what they are. SIWS is offered only for `chenh-api.vercel.app`, localhost and hosts in `SIWS_EXTRA_HOSTS`. A sign-in nonce can be replayed inside its 5-minute window (stateless by design).

## Build from source

### App

Requirements: Node.js (CI uses 24), JDK 17, the Android SDK with NDK `27.1.12297006`.

```sh
npm ci
npm run android          # dev build on a device or emulator (expo run:android); keep Metro running
```

Release APK, as CI builds it (R8 on):

```sh
npx expo prebuild --platform android --no-install
cd android
./gradlew :app:assembleRelease --no-daemon -PreactNativeArchitectures=arm64-v8a,x86_64
```

The app needs no secrets. Its only setting is the optional build-time `EXPO_PUBLIC_API_BASE` (default `https://chenh-api.vercel.app`) to point it at a local or preview server.

**CI** (`.github/workflows/android.yml`, `ubuntu-24.04`): every push to `main` runs `tsc`, the unit tests, `expo prebuild` and the release build, signs the APK with the release key from repository secrets (and fails if a debug certificate slips through), then installs it with the Fake Wallet on an API 34 emulator and runs the e2e suite, with a screen recording as an artifact. A `v*` tag also publishes `chenh-<tag>.apk`, its `.sha256` and `certs.txt` as a GitHub release.

### Server

```sh
cd server
npm ci
cp .env.example .env.local   # fill in; use a TEST sponsor locally, never the production one
npm run dev
```

| Variable (`server/.env.example`) | What                                                                    |
| -------------------------------- | ----------------------------------------------------------------------- |
| `COINGECKO_API_KEY`              | CoinGecko Pro API key (server only)                                     |
| `SPONSOR_SECRET_KEY`             | devnet sponsor keypair, JSON array of 64 numbers; pays every report fee |
| `HMAC_SECRET`                    | random secret, 32+ bytes hex, for nonce, session and build tokens       |
| `SOLANA_RPC_DEVNET`              | devnet RPC (default `https://api.devnet.solana.com`)                    |
| `SOLANA_RPC_MAINNET`             | mainnet RPC, read-only (default `https://api.mainnet-beta.solana.com`)  |
| `SIWS_EXTRA_HOSTS`               | optional extra SIWS domains, comma-separated                            |

`npm run typecheck`, and `SMOKE_BASE=http://localhost:3399 npm run smoke` runs a live devnet smoke test (it refuses the production sponsor).

### Tests

| Suite                                                                                                                                                                                                                                                              | Command                       | Result at the time of writing                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| App (maths, OCR parser incl. the 17 boards as ML Kit read them on the CI emulator, confirm state, report draft, sign flow and state machine, sign-in, wallet capabilities, API client, i18n, formats, theme contrast, UI kit, screens, the GWP-ASan config plugin) | `npm test`                    | 590 tests in 41 files, all passing (1 skipped: Mi Hồng's 18K row, named in the test with its reason) |
| Server (auth, CoinGecko client, feed and consensus, rate limits, Path A/B reports, security, tokens, shared maths copy)                                                                                                                                            | `cd server && npx vitest run` | 117 tests in 14 files, all passing                                                                   |

Neither suite needs a network: the wallet and the server are mocked in the app tests.

### End-to-end on an emulator

`npm run e2e` drives the real app on an emulator against the real server and the real Fake Wallet: launch with the live world price, SIWS sign-in, Type prices to Result, a sign request, disconnect, and wallet-side failures (decline, internal error, invalid payloads). It finds every element through `uiautomator dump`, with no hard-coded coordinates. **It never approves a report on the production server**: it declines the sign request, so CI never writes a test board into the public feed. One exception, reported apart from the checks: at the end of each of the two wallet legs, CI installs a staging build of the same app (test server `chenh-api-staging`, its own TEST sponsor `F4qfk7Pw1kowxeKMBpkhfEc7BsiyHjHxNRnq64VvnLpX` and so its own feed) and approves one typed board there, shop `test`, which the server marks as a test and leaves out of consensus. It does so only after reading that host in the app's Settings and the TEST sponsor in the host's `/api/health`, then finds the report in the staging feed and on devnet, and counts it as a miss if the production sponsor paid for it. In [run 47531887225](https://github.com/duongnq2798/chenh/actions/runs/47531887225) (5 Dec 2026) both legs approved: 6 of 6 approve lines each, two signers, the chenh memo, paid by the TEST sponsor (devnet `5GofLpdFSBspy7CqMG52iMpEzoYHpf5jHUCTjaRJn9ZZBhXZg89CcpFLjAmrmrz9M1EjoCMsWMktTrLW32n1S1Wh` and `5YUF9XY6SA9Bp3riAigwjELBmt4A6rm2kBcd9uYFosni3SA5iHVLhocB8WFtsEpi897TyMmTsRvH6Hro2kf54ysQ`). Setup and details: [`e2e/README.md`](e2e/README.md).

After those checks, CI also runs **OCR on 17 board images** (sources and expected values in [`e2e/fixtures/boards`](e2e/fixtures/boards)): 11 real screenshots of shops' public price pages, nine at desktop width and two at phone width through browser mobile emulation (SJC, PNJ, DOJI, Phú Quý, Bảo Tín Mạnh Hải, Bảo Tín Minh Châu, Mi Hồng, Ngọc Thẩm), and 6 synthetic variants of three of them, made by [`tools/make_variants.py`](e2e/fixtures/boards/tools) to look like a phone photo of a monitor or a tilted print with glare. Each one goes the way a user's photo goes: the Android Photo Picker, on-device ML Kit, the parser, the Confirm screen. The script reads every slot, the unit and the thousand toggle back from the screen. In run [47531887225](https://github.com/duongnq2798/chenh/actions/runs/47531887225) (5 Dec 2026) 163 of its 165 OCR lines passed: 100 prices, 17 rows that must stay empty, 17 units, 17 thousand toggles, 13 checks that no wrong price (a duplicate row, silver, a coin) lands in a slot, and one line for the app staying up. The two misses are Mi Hồng's 18K buy and sell ("nice" fields), where two price tables sit side by side and the row takes the SJC price beside it. The flow stops at Confirm and never signs. These lines are reported apart from the 19 checks and do not change the job's result. Real boards photographed at a shop counter, at an angle and under glare, are still untested; only the synthetic variants stand in for them.

## Privacy

- **The photo stays on the phone.** Chênh reads it on the device and puts only its SHA-256 fingerprint (64 hex characters) into the report. The photo is never uploaded or stored by Chênh.
- The app asks only for the camera (and photo picking). Microphone and draw-over-apps permissions are blocked in the manifest. This build does not use location.
- **My gold** (your purchase log) and your preferences are stored only on the phone.
- The server has no database. But a **signed report is public and permanent on devnet**: your address, the prices, the time, the photo fingerprint and the optional shop name. Sign only what you are happy to publish.
- Full text: https://chenh-api.vercel.app/privacy

## Limits and honest caveats

- **Devnet.** Reports are written to Solana devnet, and the feed reads devnet. Nothing of value moves.
- **OCR can misread LED and seven-segment digits.** That is why OCR only pre-fills chips: every number is confirmed (or typed) by the person, range checks flag 10× errors, and nothing is signed automatically.
- **Consensus is only as strong as the number of verified Seekers.** Sign-in is free, so votes from addresses without a Seeker Genesis Token can be multiplied; they never move a verified consensus, but with no verified Seeker reporting, the consensus line is unverified. If mainnet does not answer during the SGT check, the report still goes through, without the badge.
- **The world reference is CoinGecko's XAU rate**, not the SJC or a bank's rate. Feed premiums use the 90-day hourly history, so a report older than that shows no premium.
- **Wallet coverage.** On the release build, the CI e2e checks that the Fake Wallet is asked to sign a Path A transaction and declines it. On a staging build (test server, TEST sponsor) it then approves a typed test board in the Fake Wallet and checks the receipt, the staging feed and the devnet transaction; those lines are report only (all passed in both legs of [run 47531887225](https://github.com/duongnq2798/chenh/actions/runs/47531887225)). The approve-and-send path is also exercised by the server's smoke test against a separate test sponsor, and by the app's own sign flow through the deployed staging server (test sponsor) on both paths, with a keypair standing in for the wallet (`tools/seed`; 5 Dec 2026, Path A `3yvpv74i3GDqbvnvYKxmiH1E5e3dHA8SbZ2APrwF3xAzv4BVhgqcB5HmtDmsTpDwNYTDgD15Y7YvVo1ZtnhjwDoY`, Path B `5XKVaPKUKzYYm9VxsUqJ6bCJEZjV7aWELSybVdCd6EhdpFksWVtnYuHjq2cWBSw2FDEXJMbJtEJ3iaHmLiHGBWMn`). Whether the Seeker's own wallet offers `signTransactions` on devnet is not confirmed; if it does not, the app uses Path B.
- **GWP-ASan is off.** One CI cold start ([run 47538455075](https://github.com/duongnq2798/chenh/actions/runs/47538455075), API 34 x86_64 emulator) crashed inside Android's GWP-ASan memory sampler: on a sampled free it walks frame pointers to record a backtrace, bounded by the thread's own stack, and the free happened on the separate stack Hermes switches to for compiling code (on the main thread, where the worklets UI runtime runs), so the walk ran off that stack. Android 14+ samples about 1 in 128 launches of apps that do not opt out, so it is rare, but it is the same signature as open upstream reports ([meta/hermes#2225](https://github.com/meta/hermes/issues/2225), [software-mansion/react-native-reanimated#10960](https://github.com/software-mansion/react-native-reanimated/issues/10960)). The app now sets `android:gwpAsanMode="never"` ([`plugins/with-gwp-asan-off.ts`](plugins/with-gwp-asan-off.ts)). The cost: Android's sampled memory-bug reports for this app are gone. CI fails the build if either APK's manifest lacks the setting, and the e2e forces GWP-ASan on through the platform's compat override and checks that it stays off in the app (the staging build, which is installed at that point and carries the same setting) and on in a control app. In [run 47555282739](https://github.com/duongnq2798/chenh/actions/runs/47555282739) (5 Dec 2026) both APKs carried the setting, and with GWP-ASan forced on, Fake Wallet had 10 and 8 GWP-ASan memory mappings in the two legs and Chênh had none; 19 of 19 checks passed in both legs. [Release v0.3.1](https://github.com/duongnq2798/chenh/releases/tag/v0.3.1) (6 Dec 2026) is the first release with the setting; v0.3.0 and earlier do not have it. Whether real arm64 phones hit the crash is not proven either way.
- **Not in this build:** area sharing (the report format supports a 5-character geohash), notifications, a home-screen widget, an SKR tip. "Try a sample board" stays hidden until real board photos are bundled.
- Per-IP limits are per server instance, and a sign-in nonce can be replayed within 5 minutes.

## Built during Long Tail

The repository starts at the Solana Mobile `expo-kit-minimal` template (first commit 4 Dec 2026, 18:50 UTC). Everything beyond the template (the server, the shared maths, OCR, the screens, the two signing paths, the feed, SGT and .skr) was built during the hackathon.

## License

Apache License 2.0. See [LICENSE](LICENSE).
