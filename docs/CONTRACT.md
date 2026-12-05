# Chênh: app ⇄ server contract (v1)

The single source of truth for the shapes shared by the Android app (repo root) and the server (`server/`, Next.js on Vercel).
Change this file first, then both sides.

## Units and words

- A Vietnamese gold board lists, per gold type, two prices in VND:
  - **Mua vào** = the price the shop BUYS at = what you get if you sell back. Field `b`.
  - **Bán ra** = the price the shop SELLS at = what you pay to buy. Field `s`.
- Board units: `luong` (1 lượng = 37.5 g) or `chi` (1 chỉ = 3.75 g = 1/10 lượng). Many boards quote in thousand VND
  ("x1000đ"); the app converts to full VND before anything leaves the phone.
- 1 troy oz = 31.1034768 g, so 1 lượng = 37.5 / 31.1034768 = 1.205653 oz.
- Gold kinds (`k`): `sjc` (SJC bar, 99.99%), `nhan9999` (plain ring, 99.99%), `24k` (99.99%), `18k` (75%).
  Purity is used only to compare with world gold: world value of 1 lượng of kind k = vndPerOz × 1.205653 × purity(k).

## Shared maths (`shared/gold.ts`, copied byte-identical to `server/lib/gold.ts`, a test checks the copy)

For one row with world value W (VND per board unit, purity applied):

- `premiumSell` = s − W, `premiumSellPct` = s / W − 1 (what you pay above world gold)
- `sellBackLoss` = s − b, `sellBackLossPct` = 1 − b / s (lose this if you sell back right away)
- `breakEvenPct` = s / b − 1 (how much the buy-back price must rise before a resale breaks even)
- `premiumBuy` = b − W (how far the shop's buy-back sits from world gold)

## World reference (CoinGecko)

- Primary: `/exchange_rates` → VND per troy oz of gold = `rates.vnd.value / rates.xau.value` (both BTC-based).
- Cross-check: `/simple/price?ids=pax-gold,tether-gold&vs_currencies=vnd,usd,xau`.
- History (feed recompute and the 30-day chart): `/coins/pax-gold/market_chart/range` in `vnd` and in `xau`;
  VND per oz at time t = vnd(t) / xau(t).
- No CoinGecko value is ever written onchain or kept longer than 24 h (CoinGecko API Terms 6.1/6.2).
- UI attribution: "Data provided by CoinGecko" linked to https://www.coingecko.com under every block with a
  CoinGecko-derived number (the server's `attribution.url` values use the same link); "On-chain data provided by
  GeckoTerminal" (https://www.geckoterminal.com) under onchain token lines.

## Report (what a person signs)

Canonical JSON, keys in this order, no spaces, integers only:

```json
{
  "v": 1,
  "t": "2026-12-07T09:41Z",
  "u": "luong",
  "rows": [{ "k": "sjc", "b": 130800000, "s": 135300000 }],
  "shop": "PNJ Q3",
  "area": "w3gv2",
  "img": "<sha256 hex>",
  "r": "<reporter base58>",
  "sgt": "<mint base58>"
}
```

- `t`: observed time, UTC, minute precision. `u`: `luong` | `chi`. `rows`: 1 to 4, each with `k` and at least one of `b`, `s`.
- `shop` (optional, ≤ 40 chars), `area` (optional geohash, 5 chars), `img` (optional, SHA-256 of the photo; the photo
  never leaves the phone).
- `r`: the reporter's address. `sgt`: set ONLY by the server after it verified the reporter holds a Seeker Genesis Token.
- Range checks (both sides): per lượng 30M to 400M VND; per chỉ 3M to 40M; `b` ≤ `s`; anything else is rejected.
- Memo data: `chenh:v1:` + canonical JSON (Path A) or `chenh:v1b:` + canonical JSON + `:` + base58 ed25519 signature
  of the canonical bytes by `r` (Path B). Max 600 bytes.

## Signing paths

- **Path A** (wallet supports `solana:signTransactions`): the server builds a devnet v0 transaction:
  fee payer = sponsor, one SPL Memo instruction with the memo data and signer accounts [reporter, sponsor].
  The wallet signs its slot; the server checks the message bytes are exactly the ones it issued (HMAC), checks the
  reporter's signature, adds the sponsor's and sends it.
- **Path B** (always available): the wallet signs the canonical bytes with `signMessages`; the server verifies the
  ed25519 signature and sends a sponsor-only memo with the report and the signature.
- The feed lists `getSignaturesForAddress(sponsor)` on devnet and parses memos with the `chenh:v1` prefix.

## Endpoints (JSON; errors are `{ "error": { "code", "message" } }` with a 4xx/5xx status)

| Method | Path                           | Body / query                                            | Returns                                                                                                                                                                                                                                          |
| ------ | ------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/api/gold/ref`                |                                                         | `{ at, vndPerOz, usdPerOz, vndPerLuong, vndPerChi, change24hPct, cross: [{ id, symbol, vnd, usd, xau }], source: { endpoint, fetchedAt } }`                                                                                                      |
| GET    | `/api/gold/history?days=30`    | days 1..90                                              | `{ points: [{ t, vndPerLuong }], source }`                                                                                                                                                                                                       |
| GET    | `/api/gold/solana`             |                                                         | `{ tokens: [{ symbol, name, mint, priceUsd, vsXauPct, reserveUsd, volume24hUsd, mintAuthority, freezeAuthority, gtScore }], source }`                                                                                                            |
| POST   | `/api/auth/nonce`              | `{ address? }`                                          | `{ payload: SeekerSignInPayload, token }` (token = HMAC, 5 min)                                                                                                                                                                                  |
| POST   | `/api/auth/verify`             | `{ token, address, signedMessage, signature }` (base64) | `{ session, address, sgt: { mint } \| null, skr: string \| null }`                                                                                                                                                                               |
| POST   | `/api/report/build`            | `{ session, report }` (report without `r`/`sgt`)        | `{ tx, mac, report }` (tx = base64 unsigned v0 transaction; report = canonical, with `r`/`sgt`)                                                                                                                                                  |
| POST   | `/api/report/submit`           | `{ session, tx, mac }` (tx signed by the reporter)      | `{ signature, explorer }`                                                                                                                                                                                                                        |
| POST   | `/api/report/anchor`           | `{ session, report, signature }` (Path B)               | `{ signature, explorer }`                                                                                                                                                                                                                        |
| GET    | `/api/feed?kind=&area=&limit=` |                                                         | `{ items: [{ signature, at, path: "A"\|"B", report, skr, verifiedSeeker, premium: { kind, unit, worldValue, premiumSell, premiumSellPct, sellBackLoss, sellBackLossPct, breakEvenPct } }], consensus: [{ kind, area, s, devices }], fetchedAt }` |
| GET    | `/api/seeker/[address]`        |                                                         | `{ sgt: { mint } \| null, skr: string \| null }`                                                                                                                                                                                                 |
| GET    | `/api/health`                  |                                                         | `{ ok, sponsor, sponsorLamports, cluster }`                                                                                                                                                                                                      |

- `session` = HMAC token over `{ address, exp }` (24 h). Report endpoints require it and that `report.r` equals it.
- Limits: per-IP token bucket (best effort), at most 20 reports per reporter per day (counted from the chain).
- Network: devnet for every write; mainnet only for read-only SGT and .skr lookups.

## As built (additions to v1, 5 Dec 2026)

- All `*Pct` fields are fractions (0.145 = 14.5%).
- Memo program: `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`, passed explicitly (`@solana-program/memo` defaults to another id).
- Sign-in fallback for wallets without SIWS: sign `utf8(payload.statement)` with `signMessages` and post those bytes as
  `signedMessage`. The statement names the domain and contains the nonce.
- SIWS domain: only `chenh-api.vercel.app`, localhost, and hosts listed in the server env `SIWS_EXTRA_HOSTS`; others get
  `400 bad-host`.
- verify/build also return `seekerCheck: 'ok' | 'unavailable'` (mainnet down: sgt is null, the report is not blocked).
- Feed items also carry `premiums[]` (one per row) and `explorer`; `at` is null when devnet gives no block time.
  Consensus entries carry `unit`, `basis: 'verified' | 'unverified'`, `verifiedDevices`, `unverifiedReporters`; when at
  least one verified Seeker reported, `s` and `devices` count verified devices only. `area` may be null.
- Limits: 20 reports per reporter and 500 sponsor-paid reports in total per UTC+7 day (`429 daily-limit`,
  `429 global-daily-limit`). Reports observed more than 10 min ahead or more than 7 days ago are rejected.
- CoinGecko values are kept at most 20 h in server memory; history uses two cached upstream ranges (1 day, 90 days).

## Send outcomes (submit and anchor, 5 Dec 2026)

- `502 send-failed`: devnet answered the send with a definite refusal (a JSON-RPC error such as a preflight failure or
  BlockhashNotFound, or HTTP 429). Nothing was forwarded; nothing is or will be on chain.
- `502 expired`: the send may have been forwarded, but the status stayed empty and devnet then said the transaction's
  blockhash is no longer valid, so it can never land.
- `504 not-confirmed`: the answer to the send was lost (a timeout, a dropped connection, a gateway 5xx, JSON-RPC
  -32603) or confirmation did not come in time. It may still land; the message names the signature.
- `503 devnet-unavailable` from submit/anchor: nothing was sent (too little of the route's time budget was left).
- The app rebuilds and asks the wallet once more only on `send-failed` and `expired`; never on `not-confirmed`. A bare
  502/504 with no JSON body (the host cut the route off) is treated like `not-confirmed`.
- Daily limits at submit: the instance that built the message counts its chain snapshot (read by the build, at most
  150 s old) plus its own sends since; any other instance reads the chain first. Each route's send ends inside its
  60 s `maxDuration`.
