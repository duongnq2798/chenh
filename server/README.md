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
- `/api/auth/nonce`: the payload's `domain` is the request host only if it is `chenh-api.vercel.app`, `localhost` /
  `127.0.0.1`, or listed in the env `SIWS_EXTRA_HOSTS` (comma-separated, e.g. a preview deployment); otherwise 400
  `bad-host`. The `uri` is always `https://` except on localhost. The payload's `statement` contains the domain and the nonce. Wallets without SIWS can sign exactly `utf8(payload.statement)`
  with `signMessages` and post it to `/api/auth/verify` as `signedMessage` (the bytes that were signed). With SIWS, post the
  wallet's `signedMessage` as is. A `message || signature` blob (as some `signMessages` return) is also accepted.
- `/api/auth/verify` also returns `seekerCheck: "ok" | "unavailable"` (mainnet did not answer; `sgt` is then null, not "no Seeker") and `method`.
- `/api/report/build` also returns `seekerCheck`. The server sets `sgt` only when the mainnet check found one.
- Reports with an observed time more than 10 minutes in the future or more than 7 days old, an impossible calendar date
  (e.g. 31 February), or a `shop` with control, bidi or invisible formatting characters (or leading/trailing spaces) are rejected.
- Limits: 20 reports per reporter and 500 in total per UTC+7 day (the sponsor's daily budget; 429 `daily-limit` /
  `global-daily-limit`), counted from the chain plus sends this instance made; a send is counted before it is sent.
  The per-IP token buckets live in function memory, so they are per instance (best effort).
- CoinGecko: values live only in function memory, at most 20 h, and expired entries are deleted. `/api/gold/history`
  for any `days` 2..90 slices one cached 90-day series (2 upstream calls per 10 min), and a failed path is not
  called again for 15 s.
- `/api/feed` items also carry `premiums` (one per row) and `explorer`; `premium` is the row for `kind`, else the first row.
  `consensus` entries also carry `unit`, `basis`, `verifiedDevices` (one per SGT mint) and `unverifiedReporters` (one per address
  without an SGT). When any SGT-verified device reported, `s` is the median of verified votes only and `devices` = `verifiedDevices`
  (`basis: "verified"`); otherwise `s` and `devices` come from unverified reporters (`basis: "unverified"`). Sign-in is free,
  so unverified votes can be multiplied and never move a verified consensus. Show "verified devices" only for `basis: "verified"`.
  Consensus uses the observed time `t`; the daily report limit uses block time; both on the UTC+7 calendar day.
- `/api/gold/ref` also returns `basis`, `sources` and `attribution`; `/api/gold/history` points are fine gold per lượng.
- `/api/gold/solana` shows PAXG and XAUt0 only if `/rwas/gold?tokens=true` lists those exact Solana mints.
- Memo program: SPL Memo v2 `MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`, passed explicitly, because
  `@solana-program/memo` 0.15/0.16 defaults to a different program (`Memo4c2p...`).
- Errors: `{ "error": { "code", "message" } }`. 429 carries `retry-after`.
