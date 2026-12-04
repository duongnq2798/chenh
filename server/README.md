# chenh-api

The Chênh server: Next.js 16 (App Router, Node runtime). It implements `../docs/CONTRACT.md` and serves `/`, `/privacy` and `/terms`.
It keeps the CoinGecko key and the devnet sponsor key off the phone. It has no database: the sponsor's devnet history is the feed.

## Run

```sh
npm install
cp .env.example .env.local   # fill in; use a TEST sponsor locally, never the production one
npm run dev                  # or: npx next build && npx next start -p 3399
npm test                     # vitest, no network
npm run typecheck
SMOKE_BASE=http://localhost:3399 npm run smoke   # live devnet smoke; refuses the production sponsor
```

`scripts/setup-local-env.ts` writes `.env.local` from the local secret files without printing values.
`scripts/fund-test-sponsor.ts` moved 0.3 devnet SOL to the test sponsor with a plain transfer (no memo).

## Notes beyond the contract table (additive fields only)

- **Pct fields are fractions** (0.145 = 14.5%), as in `shared/gold.ts`: `change24hPct`, `vsXauPct`, `premiumSellPct` and so on.
- `/api/auth/nonce`: the payload's `statement` contains the nonce. Wallets without SIWS can sign exactly `utf8(payload.statement)`
  with `signMessages` and post it to `/api/auth/verify` as `signedMessage` (the bytes that were signed). With SIWS, post the
  wallet's `signedMessage` as is. A `message || signature` blob (as some `signMessages` return) is also accepted.
- `/api/auth/verify` also returns `seekerCheck: "ok" | "unavailable"` (mainnet did not answer; `sgt` is then null, not "no Seeker") and `method`.
- `/api/report/build` also returns `seekerCheck`. The server sets `sgt` only when the mainnet check found one.
- Reports with an observed time more than 10 minutes in the future or more than 7 days old are rejected.
- `/api/feed` items also carry `premiums` (one per row) and `explorer`; `premium` is the row for `kind`, else the first row.
  `consensus` entries also carry `unit`, `verifiedDevices` (one per SGT mint) and `unverifiedReporters` (one per address without an SGT).
  Consensus uses the observed time `t`; the daily report limit uses block time; both on the UTC+7 calendar day.
- `/api/gold/ref` also returns `basis`, `sources` and `attribution`; `/api/gold/history` points are fine gold per lượng.
- `/api/gold/solana` shows PAXG and XAUt0 only if `/rwas/gold?tokens=true` lists those exact Solana mints.
- Memo program: SPL Memo v2 `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`, passed explicitly, because
  `@solana-program/memo` 0.15/0.16 defaults to a different program (`Memo4c2p...`).
- Errors: `{ "error": { "code", "message" } }`. 429 carries `retry-after`.
