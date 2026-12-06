# Chênh: Solana dApp Store listing kit

Everything the Publisher Portal asks for, ready to paste. Limits are from https://docs.solanamobile.com/dapp-store/listing-page-guidelines.md
(read 5 Dec 2026): icon 512 × 512 with a background (no transparency), banner 1200 × 600, 4 to 8 screenshots or videos
(JPG, PNG, GIF or WebP up to 3 MB each, or MP4 up to 30 MB; every preview the same dimensions as the first; at least 1080 px
recommended), app name at most 25 characters, short description at most 50 characters, long description with no stated limit.

Character counts below are Unicode code points after NFC normalisation (so "ê" counts as one), counted with Python
`len(unicodedata.normalize('NFC', s))`.

## Files in this folder

| File                  | Size (px)   | Alpha                        | Source                                                                                      |
| --------------------- | ----------- | ---------------------------- | ------------------------------------------------------------------------------------------- |
| `icon-512.png`        | 512 × 512   | none (opaque RGB background) | `tools/brand/mark.svg` via `render.mjs`                                                     |
| `banner-1200x600.png` | 1200 × 600  | none (opaque RGB background) | `render.mjs` (mark + name + tagline, no prices)                                             |
| screenshots           | 1080 × 2400 | none (RGB PNG)               | `docs/screenshots/1-8`: Today from release v0.2.0; the rest from demo run 47614591316 (v0.3.1, SJC's real price page; Confirm to Sealed on the staging build) |

## App name

**Chênh** (5 characters; limit 25)

If the portal or reviewers want a descriptive name: **Chênh: Gold Board Gap** (21 characters).

## Short description

**Gold shop board vs world gold. Sign it on devnet.** (49 characters; limit 50)

Signing is optional and only on devnet, so the subtitle says so instead of implying every board is signed.

Vietnamese, if a localised field is offered: **Giá vàng tiệm so với giá vàng thế giới.** (39 characters)

## Long description

Chênh ("gap" in Vietnamese) is for people who buy physical gold in Vietnam. Point the camera at a gold shop's price
board and Chênh shows how far each price sits above world gold, what you would lose if you sold back to the shop today,
and how far the buy-back price must rise before a resale breaks even.

How it works

- The photo is read on your phone (on-device text recognition). The numbers become chips that you assign to rows and
  confirm yourself; nothing is filled in or signed automatically. You can also type the prices.
- The world reference is CoinGecko's XAU rate converted to VND per lượng or per chỉ. It is not the SJC or a bank's rate.
  Every result has "Show the maths": the formula, the rate, the endpoint and the time. Data provided by CoinGecko.
- "Gold on Solana" compares tokenised gold on Solana with the same rate, with pool reserves and the mint and freeze authorities.
  On-chain data provided by GeckoTerminal.

Sign what you saw

- If you choose, you sign the board with your wallet (Seeker Connect on a Seeker, or any Mobile Wallet Adapter wallet).
  The report is written as a memo on Solana devnet. It contains the prices you confirmed, the unit, the gold types, the
  time you saw the board, the photo's SHA-256 fingerprint (when you used a photo), an optional shop name and your
  wallet address (plus your Seeker Genesis Token mint if your wallet holds one). Chênh pays the devnet fee; nothing of
  value moves.
- Boards lists everyone's signed reports. Chênh's server reads them from the fee payer's devnet history, and each
  premium is recomputed from CoinGecko's price at the time the board was seen; no CoinGecko number is stored on chain.
  Seeker owners count as one verified device each.

Privacy

- The photo never leaves your phone; only its fingerprint goes into a report.
- Your purchase log ("My gold"), settings and language stay on the device.
- The server has no accounts, no database, no analytics and no trackers. A signed report is public on devnet and
  neither you nor Chênh can delete it, so sign only what you are happy to publish.

Honest limits: reports are on Solana devnet. A signed report records what its reporter says they saw; it is not proof
that a shop charged that price, and Chênh cannot check it against the shop. Text recognition can misread LED digits
(which is why you confirm every number). Nothing here is financial advice, and Chênh is not affiliated with any gold
shop, bank, CoinGecko or Solana Mobile.

(2,464 characters with each paragraph and bullet on one line; no stated limit)

## What's New (first release)

First release: scan or type a gold board, see the gap to world gold, sign it onto Solana devnet, and read everyone's
signed boards.

## Category

Suggestion: **Finance** (it prices a physical asset against a market rate; it does not trade). Fallback: **Tools**.
The portal's category list was not checked from here; pick the closest match there.

## Links

| Field             | URL                                         |
| ----------------- | ------------------------------------------- |
| Privacy policy    | https://chenh-api.vercel.app/privacy        |
| Terms of service  | https://chenh-api.vercel.app/terms          |
| Developer website | https://github.com/duongnq2798/chenh        |
| Support           | https://github.com/duongnq2798/chenh/issues |

The guidelines name developer website, terms and privacy links and say each must be publicly reachable; they do not name
a support field, so the issues page doubles as the support link wherever the portal offers one.

## Checklist: what remains

- [x] Icon 512 × 512, opaque (`icon-512.png`).
- [x] Banner 1200 × 600 (`banner-1200x600.png`), no prices or third-party marks.
- [x] Name, short and long description, What's New, category suggestion, links (this file).
- [ ] (Mostly done: 8 screenshots, 1080 × 2400, RGB, each under 0.5 MB, in `docs/screenshots/`. Board = SJC's real price page of 5 Dec 2026, read by OCR. Open point: Confirm, Result, Show the maths, Sign and Sealed come from the **staging build** of v0.3.1 (same code, test server; Sealed shows shop "test"), and Today is from v0.2.0. If the store needs every shot from the release build, retake those on the release APK; Sealed needs a real signed board.) 4 to 8 screenshots from the **release build**, all portrait at the same size (9:16, at least 1080 px wide
      recommended), each under 3 MB. Suggested: Today, Confirm (chips locked), Result with Show the maths, Sign sheet,
      Sealed receipt, Boards. Real data only: a real board photo or typed prices from a real board, never mock-ups.
- [ ] Optional preview video (MP4, up to 30 MB, 1080p recommended).
- [ ] Confirm the privacy, terms and developer links answer publicly just before submitting.
- [ ] Signed release APK (own keystore, not the debug key; arm64-v8a) and `npx solana-mobile@latest release check --apk` passing.
- [ ] **User's own steps:** Publisher Portal sign-up, KYC, the publisher wallet with SOL for fees (about 0.2 SOL), the
      App NFT mint (irreversible) and the submission itself, then review (3 to 4 business days).
