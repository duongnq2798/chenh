# Chênh: design system and screen specs (v1)

The look, the words and every screen state of the Android app. Tokens live in `constants/theme.ts`; this file says why.
Data shapes come from `docs/CONTRACT.md` and the maths from `shared/gold.ts`. Product plan: `research/seeker/BRIEF.md` §1-5.
When this file and the contract disagree, the contract wins; fix this file.

Status words used below: **UNCONFIRMED** = not yet seen on a device or not yet in the contract.

---

## 1. Brief

- **Primary user.** Chị Lan, 38, HCMC, buys 1-2 chỉ of nhẫn 9999 or an SJC bar most months. She stands at a shop counter,
  phone in one hand, the seller waiting. She already has a wallet. She is cautious: she is spending tens of millions of đồng.
- **Second reader.** The next buyer in the same area who did not scan anything and only reads Boards. They live with the
  result of someone else's report, so the Boards row and the consensus line get the most care after the result card.
- **60-second answers** (the first screens answer in this order):
  1. What it does: "Point your phone at a gold board. See how far it sits above world gold, and what you lose if you sell back."
  2. Why trust it: "World price from CoinGecko's XAU rate, with the formula one tap away. Boards are signed by the person who saw them."
  3. How to start: one button, **Scan a board** (plus "Try a sample board" for a phone with no board in front of it).
- **Checkpoints.** 10 s: Today shows world gold per lượng with its source. 60 s: a sample board reaches the Result card.
  5 min: the judge has signed a board in the Fake Wallet and sees it sealed and in Boards.
- **Never cut.** The result number with its basis; attribution lines; honest signing phases; the Sealed receipt; every
  empty, offline and error state; VI/EN.
- **Cut order** (first to go): My gold valuation by signed buy-back → 30-day line on Today → Gold on Solana pool-depth line
  → stamp animation (keep the static seal) → widget.

---

## 2. The metaphor: lock and seal

A Vietnamese gold board is a wall of loose digits. Chênh does two physical things to it: the digits **lock** into a
ledger slot, then the person **seals** the board, like a shop stamping its red seal (con dấu) on a receipt.
Everything that is not locking or sealing stays quiet.

### 2.1 Data state → visual state

| Data state                                    | Visual state                                                                                                                                              | Words (EN)                                        | Haptic         |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | -------------- |
| Scanning (camera live, OCR running)           | Viewfinder corners in `lineStrong`; no chips yet. Under reduced motion the corners stay still.                                                            | "Hold the board inside the frame"                 | none           |
| Chips found, unassigned                       | Loose chips over the photo: `chipScrim` fill, white ledger digits, dashed `onChip` border. Slots empty, dashed.                                           | "Tap a number, then tap where it belongs"         | none           |
| Chip selected                                 | Chip lifts: 2 dp `focus` ring, slot grid shows valid targets with a solid `lineStrong` border.                                                            | "Now tap its row"                                 | none           |
| Locked (chip assigned to a row/side)          | Chip turns solid: `goldTint` fill, `gold` border, lock glyph, ink digits, slot code ("SJC, Bán ra"). The slot fills with the same number in ledger voice. | slot shows the number                             | `chipLocked`   |
| Value out of range                            | Chip and slot get a `danger` border and "!" glyph; inline hint under the slot.                                                                            | "13.530.000 ₫ per lượng is too low. Per chỉ?"     | none           |
| Ready, not signed (predicted)                 | Result card. On the photo thumbnail a **dashed** seal outline in `lineStrong`, empty inside.                                                              | "Not recorded yet"                                | none           |
| Holding "Sign this board"                     | The button face fills left to right in a darker seal tone; the seal glyph on the face closes.                                                             | "Keep holding"                                    | `holdStart`    |
| Signing in wallet                             | Seal outline turns **solid** `seal` but stays empty; the rest of the screen is inert.                                                                     | "Approve in your wallet"                          | `holdComplete` |
| Sent, waiting for the network                 | Solid outline plus an inner ring; no fill yet.                                                                                                            | "Sent to Solana devnet. Waiting for confirmation" | none           |
| Sealed (devnet signature confirmed)           | The stamp lands on the photo: filled `seal` disc, `onSeal` text "CHÊNH", observed time, "devnet"; tilted −6°.                                             | "Board recorded on Solana devnet"                 | `sealed`       |
| Declined in wallet                            | The solid outline goes back to the dashed one. Neutral card with `danger` glyph.                                                                          | "Not signed. Nothing was recorded."               | `declined`     |
| Failed (wallet error, server reject, timeout) | Same as declined, with the reason in the machine voice and a code.                                                                                        | "Not recorded. {reason}"                          | `failed`       |
| Recorded by someone else (Boards)             | Small filled seal glyph beside the board prices: these numbers are on chain.                                                                              | "Signed {time}"                                   | none           |
| Computed on read (premium in Boards, My gold) | No seal. Value in ink, with the label "computed now from CoinGecko" and the attribution.                                                                  | "+14,5% vs world gold then"                       | none           |

**Predicted vs recorded** is always said in words, never only by the dashed or solid outline:
"Not recorded yet" (dashed) / "Recorded on Solana devnet" (solid) / "Computed from CoinGecko" (no seal).

### 2.2 Where the metaphor appears

App icon (a seal over a digit, later), the Today button face, the Confirm chips and slots, the Result thumbnail, the sign
control, the Sealed screen, each Boards row, the widget. It is not drawn in Settings or My gold rows.

**Metaphor test: 4/4.** Each data state has its own visual (2.1). It is generated from real data (chips are OCR boxes;
the stamp carries the real observed time). It appears in the hero, the state display, the main action and the done state.
It kills features: no "likes" on boards, no streaks, no confetti, no "share as image" before a seal exists.

---

## 3. The signature interaction: "Sign this board"

One action gets a ritual because it is the one that writes to a public chain under the user's address.

### 3.1 Where it lives

- Result screen: a sticky bottom bar with the button **Sign this board** (press). It opens the Sign sheet.
- Sign sheet: the hold control **Hold to sign this board** at the bottom of the sheet. Both are inside the first viewport
  at 360 × 640 dp (assert in e2e with a screenshot at that size).
- Full content width, height `layout.signHeight` (64 dp), `radii.control`, `seal` fill, `onSeal` label in the `button`
  style, the seal glyph (a 24 dp double ring) on the left of the label.

### 3.2 Phases follow the real state, never ahead

| Phase        | Starts when                                                                         | Control shows                                            | Screen reader announcement (live region) |
| ------------ | ----------------------------------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------- |
| `idle`       | Sheet open, inputs valid, online, session valid                                     | "Hold to sign this board"                                | none                                     |
| `holding`    | Finger down                                                                         | Fill grows over `motion.holdToSealMs` (600 ms)           | none                                     |
| `building`   | Hold complete; `/api/report/build` (Path A) or canonical bytes ready (Path B)       | "Preparing", disabled                                    | "Preparing the report"                   |
| `wallet`     | The wallet sheet is open (`signTransactions` or `signMessages`)                     | "Approve in your wallet", disabled                       | "Approve in your wallet"                 |
| `sending`    | Wallet returned a signature; `/api/report/submit` or `/api/report/anchor` in flight | "Sending to Solana devnet", disabled                     | "Sending"                                |
| `confirming` | Server returned `{ signature, explorer }`                                           | "Waiting for confirmation", disabled                     | "Waiting for confirmation"               |
| `sealed`     | The devnet signature status is `confirmed` or `finalized`                           | Sheet closes; Sealed screen                              | focus moves to "Board recorded…"         |
| `declined`   | Wallet returned a user decline                                                      | back to `idle`, card "Not signed. Nothing was recorded." | "Not signed. Nothing was recorded."      |
| `failed`     | Any other error or a 60 s timeout in `wallet`/`sending`/`confirming`                | back to `idle`, error card with code and Retry           | the error title                          |

- **"Sealed" only after confirmation.** The contract's submit/anchor responses return a signature, not a status. The app
  must poll `getSignatureStatuses` on devnet (or the server must confirm before responding) until `confirmed`.
  UNCONFIRMED: which side does it; this needs a line in `docs/CONTRACT.md`.
- **Timeout after `sending`** is not "failed": the transaction may still land. Copy: "No answer from the network yet.
  This report may still be recorded. Check Boards in a minute." with the signature and explorer link if we have one.
- Path B gets the same seal with the label "Signed message, anchored by Chênh".

### 3.3 Hold mechanics

- `Pressable` `onPressIn` starts a 600 ms timer; the timer decides, not the animation. `onPressOut` before 600 ms cancels:
  the fill unwinds over `motion.holdReleaseMs` and the hint "Keep holding to sign" shows for 2 s. No shake.
- A plain short tap shows the same hint. It never signs.
- **TalkBack and Switch Access:** when `AccessibilityInfo.isScreenReaderEnabled()` is true, a double-tap (`onPress`)
  signs at once. Set `accessibilityRole="button"`, `accessibilityHint="Signs this board with your wallet"`, and an
  `accessibilityActions` entry `activate`.
- **Settings → "Sign with a single tap"** (off by default) turns the hold into a press for motor needs.
- One sign at a time: the control is disabled from `building` to the end; a second report needs a new hold.

### 3.4 Haptics (expo-haptics)

| Moment                | Call                                                          | Token          |
| --------------------- | ------------------------------------------------------------- | -------------- |
| Chip locked into slot | `Haptics.selectionAsync()`                                    | `chipLocked`   |
| Hold starts           | `Haptics.impactAsync(ImpactFeedbackStyle.Light)`              | `holdStart`    |
| Hold complete         | `Haptics.impactAsync(ImpactFeedbackStyle.Medium)`             | `holdComplete` |
| Sealed                | `Haptics.notificationAsync(NotificationFeedbackType.Success)` | `sealed`       |
| Declined              | `Haptics.notificationAsync(NotificationFeedbackType.Warning)` | `declined`     |
| Failed                | `Haptics.notificationAsync(NotificationFeedbackType.Error)`   | `failed`       |

Settings → "Vibration" (on by default) turns all of them off. No sound anywhere. Emulators do not vibrate, so haptics
are UNCONFIRMED until tried on a phone.

### 3.5 Reduced motion

Read `AccessibilityInfo.isReduceMotionEnabled()` at start and listen to `reduceMotionChanged`. When on:

- The hold fill changes **opacity** 0 → 1 over 600 ms instead of growing (`scaleX`); the hold itself is kept (it is a
  safety step, not decoration).
- The stamp does not drop or rotate in: it crossfades in over `motion.duration.reduced` (120 ms) at its final tilt.
- Screen and sheet transitions become 120 ms crossfades. Nothing slides. Colour and words still change, nothing is removed.

### 3.6 Motion when allowed

- Fill: `transform: [{ scaleX }]` with `transformOrigin: 'left'`, linear over 600 ms (it is a timer, so linear is honest).
- Stamp: starts at scale 1.25, opacity 0, tilt 0; lands at scale 1, opacity 1, tilt −6° over `motion.duration.stamp`
  (520 ms) with `motion.easing.stamp`, then the receipt below fades in (`base`, 240 ms). Only `transform` and `opacity`.
- Chip lock: chip scales 1 → 0.96 → 1 over `quick` (160 ms) while its fill crossfades to `goldTint`.

---

## 4. Type voices and fonts

| Voice     | Who speaks                                                                                                           | Font                                   | Rule                                                                                                                          |
| --------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Product   | Chênh: screen titles and the one big number                                                                          | Barlow Condensed SemiBold              | Condensed like the board's own digits. A few words per screen. Never set ₫ in it (no glyph).                                  |
| Interface | Body, buttons, forms, hints                                                                                          | Be Vietnam Pro Regular/Medium/SemiBold | Drawn by a Vietnamese studio for Vietnamese. No tabular figures: never align prices in it.                                    |
| Human     | What the user typed or witnessed: their shop name, "I saw this board at 09:41"                                       | Be Vietnam Pro Italic                  | Only on the user's own words, on the Sign sheet and the Sealed receipt.                                                       |
| Ledger    | The machine and the outside world: prices in rows, addresses, signatures, times, formulas, other people's shop names | IBM Plex Mono Regular/Medium           | Tabular by design. All untrusted text (other reporters' shop names) goes through one `UntrustedText` component in this voice. |

### 4.1 Files (assets/fonts)

All from the official google/fonts repository, branch `main`, downloaded 5 Dec 2026. Licence: SIL OFL 1.1 for all three;
the licence files are in `assets/fonts/licenses/`.

| File                               | Bytes   | Source URL                                                                                           |
| ---------------------------------- | ------- | ---------------------------------------------------------------------------------------------------- |
| `BarlowCondensed-SemiBold.ttf`     | 109,428 | https://raw.githubusercontent.com/google/fonts/main/ofl/barlowcondensed/BarlowCondensed-SemiBold.ttf |
| `BeVietnamPro-Regular.ttf`         | 132,948 | https://raw.githubusercontent.com/google/fonts/main/ofl/bevietnampro/BeVietnamPro-Regular.ttf        |
| `BeVietnamPro-Medium.ttf`          | 135,980 | https://raw.githubusercontent.com/google/fonts/main/ofl/bevietnampro/BeVietnamPro-Medium.ttf         |
| `BeVietnamPro-SemiBold.ttf`        | 136,736 | https://raw.githubusercontent.com/google/fonts/main/ofl/bevietnampro/BeVietnamPro-SemiBold.ttf       |
| `BeVietnamPro-Italic.ttf`          | 137,244 | https://raw.githubusercontent.com/google/fonts/main/ofl/bevietnampro/BeVietnamPro-Italic.ttf         |
| `IBMPlexMono-Regular.ttf`          | 135,580 | https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexmono/IBMPlexMono-Regular.ttf          |
| `IBMPlexMono-Medium.ttf`           | 136,704 | https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexmono/IBMPlexMono-Medium.ttf           |
| `licenses/BarlowCondensed-OFL.txt` | 4,377   | https://raw.githubusercontent.com/google/fonts/main/ofl/barlowcondensed/OFL.txt                      |
| `licenses/BeVietnamPro-OFL.txt`    | 4,397   | https://raw.githubusercontent.com/google/fonts/main/ofl/bevietnampro/OFL.txt                         |
| `licenses/IBMPlexMono-OFL.txt`     | 4,456   | https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexmono/OFL.txt                          |

Total TTF: **924,620 bytes** (under the 1 MB budget). Dropped to stay under it: `BarlowCondensed-Medium.ttf` (103,360).

**Checks run (fontkit 2.0.4, from a scratch folder, not in package.json):** every file starts with the TrueType tag
`0x00010000`; every file maps all 90 code points U+1EA0–U+1EF9 and the 44 other Vietnamese letters (ă â đ ê ô ơ ư and
the tone-marked vowels, both cases). Also found:

| Font             | Missing glyphs we might reach for | Digits                                                 |
| ---------------- | --------------------------------- | ------------------------------------------------------ |
| Barlow Condensed | ₫ (U+20AB), U+202F, U+2009        | proportional; `tnum` feature present and equalises 0-9 |
| Be Vietnam Pro   | U+202F, U+2009                    | proportional; **no `tnum`**                            |
| IBM Plex Mono    | U+202F, U+2009                    | all equal (monospace)                                  |

So: never use U+202F or U+2009 (use U+00A0); set ₫ in Be Vietnam Pro or Plex Mono only; the minus sign U+2212 exists in all three.

### 4.2 Stacked diacritics and line height

Measured ink from the tallest stacked capital (Ẳ, Ấ) to the lowest descender, in em:
Be Vietnam Pro 1.413–1.455, Barlow Condensed 1.295, IBM Plex Mono 1.287–1.309. Hence:

- Be Vietnam Pro: line height ≥ **1.46 ×** size (`body` 15/22, `small` 13/19, `heading` 18/27, `button` 16/24).
- Barlow Condensed with Vietnamese letters: ≥ **1.3 ×** (`display` 34/45, `title` 26/34). The monument holds digits only.
- Plex Mono: ≥ 1.3 × (`ledger` 14/20).
- Android: keep `includeFontPadding` at its default (true) on any text that can hold Vietnamese capitals; it pads to the
  font's real bounds so Ẳ is not clipped on the first line. UNCONFIRMED on device: screenshot the string
  "ẶỖỮ Ẳ ặỗữ Đồng Ấn" in every style at font scale 1.0 and 1.3 before calling the type done.
- All strings are NFC-normalised before display and before hashing or signing (Vietnamese keyboards can emit NFD).

### 4.3 Loading on Android

Android ignores `fontWeight` for custom fonts loaded per file, so each weight is its own family; the family name equals
the file name (`fontFamily` in `constants/theme.ts`). Two ways, either works:

- Build time (preferred, no flash): the `expo-font` config plugin in `app.json` with the seven files listed in
  `fontFiles`. Changing `app.json` is the lead's call (not in this part).
- Run time: `useFonts({ 'BeVietnamPro-Regular': require('@/assets/fonts/BeVietnamPro-Regular.ttf'), … })` while the
  splash screen stays up.

---

## 5. Colour

**Material.** The glass counter of a gold shop: a cool, faintly green-grey white, not cream. The seal is son đỏ, the red
ink of a Vietnamese stamp. Gold appears only where a digit has locked. Light is the default (the audience buys physical
gold; trust and legibility first). Dark is offered in Settings.

### 5.1 Tokens

| Token                  | Light                | Dark                 | Use                                                            |
| ---------------------- | -------------------- | -------------------- | -------------------------------------------------------------- |
| `bg`                   | `#F1F4F2`            | `#0C100F`            | screen background                                              |
| `surface`              | `#FFFFFF`            | `#151B19`            | cards, sheets, the receipt                                     |
| `surfaceSunken`        | `#E6EBE8`            | `#1D2523`            | slot grid, inputs, maths panel, badge fill                     |
| `ink`                  | `#121716`            | `#EBF0EE`            | text, all money values, primary button fill                    |
| `inkMuted`             | `#4A5452`            | `#A7B2AF`            | secondary text                                                 |
| `onInk`                | `#FFFFFF`            | `#121716`            | label on an `ink` fill                                         |
| `line`                 | `#D3DAD7`            | `#2A3331`            | decorative hairlines only                                      |
| `lineStrong`           | `#76827F`            | `#6F7C79`            | control borders, dashed empty slots, the unsigned seal outline |
| `focus`                | `#1B4F8F`            | `#8DB7F2`            | 2 dp focus ring                                                |
| `seal`                 | `#A8231A`            | `#F08A7E`            | the sign control, the seal, "recorded" glyphs. Nothing else.   |
| `onSeal`               | `#FFFFFF`            | `#2A0905`            | label on `seal`                                                |
| `sealTint`             | `#F9E8E5`            | `#3A1714`            | Sealed receipt header                                          |
| `gold`                 | `#735600`            | `#E2C36A`            | locked chip border and lock glyph                              |
| `goldTint`             | `#F6EDCF`            | `#2F2810`            | locked chip fill                                               |
| `ok`, `okTint`         | `#17663D`, `#E1F1E7` | `#73CC97`, `#12301F` | fresh data, confirmed                                          |
| `warn`, `warnTint`     | `#7A5200`, `#FAEED8` | `#F1B457`, `#33240B` | stale data, offline, check this value                          |
| `danger`, `dangerTint` | `#8C1C6A`, `#F8E6F1` | `#E39AF0`, `#3A1630` | failed, declined, rejected value                               |
| `link`                 | `#1B4F8F`            | `#8DB7F2`            | links out (explorer, CoinGecko, GeckoTerminal)                 |
| `chipScrim`, `onChip`  | `#121716`, `#FFFFFF` | `#000000`, `#FFFFFF` | number chips over the photo                                    |
| `photoBg`              | `#0B0E0D`            | `#000000`            | camera and photo letterbox                                     |

### 5.2 Rules

- **Money is ink.** Premiums, losses and gains are never coloured red or green. The sign (+ / −), the word ("above world
  gold", "lose if you sell back") and the position carry the meaning. Red would collide with the seal, and in Vietnam red
  also reads as luck, so it is not a safe "bad" colour.
- **The seal colour is reserved** for signing and recorded states. Errors use `danger`, a plum, so a failed sign never
  looks like a seal.
- **Gold is a material, not a state.** Light `gold` and `warn` are almost the same hue (OKLab distance 0.016), so they are
  kept apart by shape: gold only ever appears as a locked chip (solid border, lock glyph, inside the photo or slot grid);
  `warn` only as a banner with a clock or no-signal glyph and a sentence.
- **Colour is never the only signal.** Every state pairs a glyph and a word; dashed vs solid outlines are always named in
  text ("Not recorded yet").
- Verified Seeker has no hue of its own: `ink` text on `surfaceSunken`, a rosette-and-check glyph, and the words.

### 5.3 Contrast (computed from `constants/theme.ts`, WCAG 2.x relative luminance)

Text on surfaces (minimum 4.5:1):

| Text token | Light: bg / surface / sunken | Dark: bg / surface / sunken |
| ---------- | ---------------------------- | --------------------------- |
| `ink`      | 16.35 / 18.11 / 15.01        | 16.62 / 15.16 / 13.59       |
| `inkMuted` | 7.07 / 7.83 / 6.49           | 8.78 / 8.01 / 7.18          |
| `seal`     | 6.49 / 7.19 / 5.96           | 7.88 / 7.19 / 6.44          |
| `gold`     | 6.20 / 6.86 / 5.69           | 11.17 / 10.18 / 9.13        |
| `ok`       | 6.31 / 6.99 / 5.80           | 9.86 / 8.99 / 8.06          |
| `warn`     | 6.25 / 6.92 / 5.74           | 10.40 / 9.48 / 8.50         |
| `danger`   | 7.62 / 8.44 / 7.00           | 9.25 / 8.44 / 7.57          |
| `link`     | 7.40 / 8.20 / 6.80           | 9.29 / 8.47 / 7.60          |

Pairs (minimum 4.5:1):

| Pair                              | Light        | Dark         |
| --------------------------------- | ------------ | ------------ |
| `onInk` on `ink` (primary button) | 18.11        | 15.72        |
| `onSeal` on `seal` (sign control) | 7.19         | 7.58         |
| `ink` / `seal` on `sealTint`      | 15.26 / 6.06 | 13.89 / 6.58 |
| `ink` / `gold` on `goldTint`      | 15.46 / 5.86 | 12.73 / 8.55 |
| `ok` on `okTint`                  | 5.97         | 7.36         |
| `warn` on `warnTint`              | 6.03         | 8.16         |
| `danger` on `dangerTint`          | 7.06         | 7.59         |
| `inkMuted` on every tint          | ≥ 6.56       | ≥ 6.56       |
| `onChip` on `chipScrim`           | 18.11        | 21.00        |

Controls and focus (minimum 3:1): `lineStrong` 3.60 / 3.98 / 3.30 (light bg / surface / sunken) and 4.41 / 4.02 / 3.61
(dark); `focus` ≥ 6.80 everywhere. Decorative `line` on `surface`: 1.42 light, 1.34 dark (meant to be low; never a
control border). State hues are at least 0.125 apart in OKLab in both themes, except gold (see 5.2).

To keep this true, the lead should add a unit test that reads `colors` from `constants/theme.ts` and asserts these
minimums (the check used here was a throwaway Node script; it is not in the repo).

---

## 6. Space, shape, scale

- **Widths.** Design at 360 dp (smallest), check at 393 and 412 dp. Seeker: about 393-412 dp wide (UNCONFIRMED). Side
  gutter `spacing.gutter` 16 dp. Content capped at `layout.maxContentWidth` 560 dp and centred on tablets.
- **Spacing** (dp, 4 dp grid): 2, 4, 8, 12, 16, 24, 32, 48. Inside a card 16; between cards 12; between sections 24;
  above the sticky sign bar 16.
- **Touch targets** ≥ 48 × 48 dp, chips included (a 36 dp chip gets an invisible 6 dp hit slop each side).
- **Radii:** `paper` 4 (cards, sheets, receipt: paper is nearly square), `control` 10 (buttons, inputs, slots),
  `pill` (chips, badges). The seal is a circle. No other radii.
- **Elevation:** none on cards (hairline `line` border instead). Sheets get Android elevation 8. No blur.
- **Type scale** (dp, `typography` in `constants/theme.ts`):

| Step          | Font                      | Size / line | Use                                                            |
| ------------- | ------------------------- | ----------- | -------------------------------------------------------------- |
| `monument`    | Barlow Condensed SemiBold | 76 / 80     | the one number on Result (digits only), tabular, max scale 1.2 |
| `display`     | Barlow Condensed SemiBold | 34 / 45     | screen titles, max scale 1.4                                   |
| `title`       | Barlow Condensed SemiBold | 26 / 34     | world price on Today, card titles, tabular                     |
| `heading`     | Be Vietnam Pro SemiBold   | 18 / 27     | section headings                                               |
| `lead`        | Be Vietnam Pro Regular    | 17 / 26     | the sentence under the big number                              |
| `body`        | Be Vietnam Pro Regular    | 15 / 22     | body                                                           |
| `bodyStrong`  | Be Vietnam Pro Medium     | 15 / 22     | row labels                                                     |
| `small`       | Be Vietnam Pro Regular    | 13 / 19     | hints, attribution                                             |
| `caption`     | Be Vietnam Pro Medium     | 12 / 18     | badges, chip slot codes                                        |
| `button`      | Be Vietnam Pro SemiBold   | 16 / 24     | buttons                                                        |
| `human`       | Be Vietnam Pro Italic     | 15 / 22     | the user's own words                                           |
| `ledgerLarge` | IBM Plex Mono Medium      | 18 / 24     | prices in slots and rows                                       |
| `ledger`      | IBM Plex Mono Regular     | 14 / 20     | signatures, addresses, times, formulas                         |
| `ledgerSmall` | IBM Plex Mono Regular     | 12 / 18     | grouped addresses in Boards rows                               |

- **Font scaling.** Body text follows the system font size with no cap. `monument` and `display` are capped
  (`maxFontSizeMultiplier`) so a 2× setting cannot push the sign control out of view; their sentences below are not capped.
  Check every screen at font scale 1.3 and 2.0.
- **No all-caps labels** (they also break Vietnamese tone marks visually). The seal's "CHÊNH" is the one exception: it is
  a mark, not a label.

---

## 7. Numbers

All formatting lives in one helper module with unit tests; no screen formats money by hand. The helper takes the language,
not the device locale, so VI and EN screenshots are reproducible. Every number shown comes from the board the user
confirmed, from an endpoint in `docs/CONTRACT.md`, or from `shared/gold.ts`.

| What                        | VI                                    | EN                                        | Rules                                                              |
| --------------------------- | ------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------ |
| Full price                  | `135.300.000 ₫`                       | `135,300,000 ₫`                           | integer đồng, grouped by 3, U+00A0 before ₫                        |
| Compact (cards, lines)      | `135,3 triệu`                         | `135.3M`                                  | one decimal; U+00A0 before "triệu"; `nghìn` / `K` below 1 M        |
| Signed delta (the headline) | `+17,1 triệu`                         | `+17.1M`                                  | always a sign; minus is U+2212 (−), never a hyphen                 |
| Percent                     | `+14,5%`                              | `+14.5%`                                  | one decimal; no space before %                                     |
| Break-even                  | `3,44%`                               | `3.44%`                                   | two decimals (small numbers matter here)                           |
| Per unit                    | `/ lượng`, `/ chỉ`                    | `per lượng`, `per chỉ`                    | keep the words lượng and chỉ in English (glossary: 37.5 g, 3.75 g) |
| USD (Gold on Solana)        | `3.734 US$`                           | `$3,734`                                  | whole dollars above $100                                           |
| Time                        | `09:41 UTC` and `16:41 (giờ của bạn)` | `09:41 UTC` and `16:41 your time (UTC+7)` | 24-hour; both on every receipt                                     |

- **Rounding.** Half away from zero. A non-zero delta that rounds to 0.0 shows `<0,1 triệu` / `<0.1M`, never `+0,0`.
- **Tabular figures.** Columns of prices use `ledgerLarge` (monospace) and align right. Barlow numbers set
  `fontVariant: ['tabular-nums']` (`tabular: true` in the token) so the headline does not jitter while it updates.
  UNCONFIRMED: that RN 0.88 on Android passes `tnum` to the font; check with a screenshot of `111` over `000`.
  Be Vietnam Pro has no `tnum`, so it never sets a number that must line up.
- **The big number in pieces:** `+17,1` in `monument` (Barlow), then `triệu ₫ / lượng` in `heading` (Be Vietnam Pro)
  on the same baseline, wrapping below on 360 dp if needed. ₫ is never in Barlow.
- Screen readers get words: "plus 17.1 million đồng per lượng above world gold" (`accessibilityLabel` from the same helper).

---

## 8. Components (one each, used everywhere)

- **NumberChip:** states loose / selected / locked / out-of-range / disabled (offline OCR off). `pill`, 36 dp high,
  ≥ 56 dp wide, ledger digits. Accessible name "135.300 on the board, not assigned" / "assigned to SJC, Bán ra".
- **Slot:** a cell of the row × side grid. Empty (dashed `lineStrong`), target (solid `lineStrong`), filled (ledger
  value), error (`danger` border + inline text below, tied by `accessibilityLabelledBy`).
- **SealMark:** `dashed` (not recorded), `outline` (wallet), `ring` (sent), `stamped` (recorded), `glyph` (16 dp, Boards).
  Built from Views (border circles); react-native-svg is not a dependency (see §12).
- **SignControl:** §3.
- **Attribution:** one component with two variants, exact strings "Data provided by CoinGecko" (link
  https://www.coingecko.com/en/api) and "On-chain data provided by GeckoTerminal" (link https://www.geckoterminal.com),
  `small`, `link` colour, opened with `expo-web-browser`. Never shortened, never translated (the brand line stays English
  in VI too, as the attribution guide gives it).
- **Address / Signature:** full value, never shortened; ledger voice; groups of 4 with U+00A0 between groups, wrapped on a
  fixed grid (addresses 6 groups per line, signatures 6 per line); one `accessibilityLabel` with the plain value;
  long-press copies the whole value and shows "Copied".
- **UntrustedText:** other people's shop names: strips control and bidi characters, NFC, max 40 characters, plain text
  only, ledger voice.
- **Banner:** `warn` (stale, offline) or `danger` (error) with glyph, one sentence, one action. Never dismissible while
  true. Never a disclaimer.
- **EmptyCard:** dashed `lineStrong` border, the dashed SealMark, a title, one sentence, one action.
- **Skeleton:** blocks shaped like the real content, `surfaceSunken`, no shimmer under reduced motion, hidden from
  screen readers (the screen announces "Loading" once).
- **Badge "Verified Seeker":** rosette-and-check glyph, `caption`, `ink` on `surfaceSunken`, `pill`. Shown only when the
  server says so (`verifiedSeeker` / `sgt`); never inferred on the phone.

---

## 9. Screens

Every screen has a title in `display`, a single primary action, and the states listed. "Offline" means no network;
"stale" means the world price is older than 10 minutes. CoinGecko-derived values older than 24 hours are never shown
(API Terms §6.1): the screen shows "Needs a fresh world price" instead.

### 9.1 Today

```
┌ Chênh                         [Connect with Seeker] ┐
│ World gold today                                    │
│ 118,2 triệu ₫ / lượng        (title, tabular)       │
│ 11,82 triệu ₫ / chỉ                                 │
│ +0,4% in 24 h                                       │
│ CoinGecko XAU rate × 1.20565 oz per lượng.          │
│ Not the SJC or bank rate.                           │
│ Data provided by CoinGecko                          │
│ ── 30-day line (from /api/gold/history) ──          │
│ Latest signed boards (3 rows, §9.7 compact)         │
│ [        Scan a board        ]  (ink fill)          │
│ Try a sample board                                  │
└─────────────────────────────────────────────────────┘
```

- Header: when connected, the `.skr` name or the full grouped address (tap opens Settings → Wallet).
- States: **loading** skeleton of the price block; **error** "Could not get the world price ({code}). Try again" with
  Retry, the Scan button still works; **offline** last price under 24 h with a `warn` banner "Offline. World price from
  09:41, 23 min ago", older than 24 h: "Connect to the internet to compare with world gold"; **stale** `warn` line with
  the age and pull-to-refresh; **empty boards** "No signed boards yet. Yours can be the first." + Scan; **not connected**
  the Connect button is secondary, scanning works without a wallet.

### 9.2 Scan

Full-bleed camera (`photoBg`), viewfinder corners, shutter button 72 dp centred bottom, and a row of three text buttons:
**Choose photo**, **Try a sample board**, **Type prices**.

- **Permission not asked:** a card "Chênh reads the board on this phone. The photo never leaves it." + "Allow camera".
- **Denied:** "Camera is off for Chênh" + "Open settings", and the three other ways stay.
- **No camera (emulator):** the three other ways, with "Try a sample board" first.
- **Sample boards:** each tile says shop, date and "photo by the builder". Sample results are labelled "Sample board" on
  Result and cannot be signed as if seen today: signing a sample is off, with the reason "Samples show how it works. Sign a
  board you saw yourself." (UNCONFIRMED: the lead may allow signing samples on devnet for the judge path; if so, the
  report must carry the real observed time of the photo and the sheet must say "Sample board".)
- **Reading:** "Reading the numbers" (on-device, no network). **OCR found nothing:** "No numbers found. Try again closer,
  or type the prices."

### 9.3 Confirm

```
┌ Check the numbers                                   ┐
│ ┌ photo, chips on the digits ───────────────────┐   │
│ │  [130.800] [135.300]  [ 129.500 ] [132.500]   │   │
│ └───────────────────────────────────────────────┘   │
│ Tap a number, then tap where it belongs.            │
│              Mua vào          Bán ra                │
│ SJC bar     [130.800.000]    [135.300.000]          │
│ Nhẫn 9999   [ - - - - - ]    [ - - - - - ]          │
│ 24K / 18K   (collapsed: "Add 24K or 18K")           │
│ Unit  ( per lượng | per chỉ )   [x] Board shows ×1000 ₫ │
│ [          Looks right          ]                   │
└─────────────────────────────────────────────────────┘
```

- Columns follow the board's own order, **Mua vào** then **Bán ra**, with a helper line under the header:
  "Shop buys (you get)" / "Shop sells (you pay)".
- Auto-assignment pre-fills slots as locked chips with a small "guessed" caption; tapping a filled slot clears it.
- Range checks from `RANGE_VND` and `b ≤ s` run on every change; the hint offers the fix ("Switch to per chỉ").
- **Looks right** is enabled when at least one row has a value and nothing is in error; disabled with the reason shown
  under it ("Fix the SJC row first").
- States: **OCR still running** chips appear as found; **no chips** the grid stays editable (tap a slot to type);
  **photo failed to load** "Could not open this photo" + Choose another; **offline** works fully (no network needed).

### 9.4 Result

```
┌ SJC bar, per lượng          [SJC | Nhẫn 9999]       ┐
│ [thumb, dashed seal]  Not recorded yet              │
│ +17,1                                               │
│ triệu ₫ / lượng above world gold (+14,5%)           │
│ Sell back now: lose 4,5 triệu (3,3%)                │
│ Break-even: the buy-back price must rise 3,44%      │
│ Show the maths                               ▾      │
│ Data provided by CoinGecko                          │
│ ─ Gold on Solana ─                                  │
│ PAXG     $3,734   0.66% below XAU   reserve $121.6K │
│ XAUt0    …                                          │
│ Mint authority: none. Freeze authority: set.        │
│ On-chain data provided by GeckoTerminal             │
├─────────────────────────────────────────────────────┤
│ [ (seal)    Sign this board                 ]       │  sticky
└─────────────────────────────────────────────────────┘
```

- The one number is `premiumSell` of the selected row. If the board gave only Mua vào, the number is `premiumBuy` with
  the label "Shop buy-back vs world gold"; the loss and break-even lines then say "Needs both prices".
- **Show the maths** (sunken panel, ledger voice): `world = vndPerOz × 1.205653 × purity`, the CoinGecko numbers used,
  `source.endpoint` and `source.fetchedAt` in UTC and local time, then `135.300.000 − 118.190.000 = 17.110.000`.
- **Gold on Solana** lines come from `/api/gold/solana`: price, % vs XAU, reserve, and the depth line as a plain ratio
  "Reserve is 27 × one lượng" (computed, labelled). Mint and freeze authority say what they mean in one clause
  ("set: the issuer can freeze holders").
- States: **world price loading** the board prices show at once, the number area is a skeleton; **world price error or
  older than 24 h** "Could not compare: no fresh world price" + Retry, the board can still be signed (the report holds
  only the board); **Solana lines error** that block alone shows "Gold on Solana is unavailable ({code})"; **offline**
  `warn` banner, sign control disabled with "Signing needs the internet"; **not connected** the button reads
  **Connect to sign** and runs sign-in first; **sample board** the label and the rule from §9.2; **after decline** the
  card from §3.2 sits above the sticky bar.

### 9.5 Sign sheet

Bottom sheet, `surface`, `paper` radius on top corners.

- Title "Sign this board". Sentence: "Your wallet signs what you saw. Chênh pays the network fee on Solana devnet."
- **Shop name** (optional, 40 characters, human voice while typing, keeps the last value).
- **Area** toggle (off by default): "Share area w3gv2 (a cell about 5 km across)". Asks for location only when turned on.
- **What will be recorded** (ledger voice): the rows, unit, observed time UTC, the reporter address in full, and the
  photo fingerprint (`img`, SHA-256) in full and grouped behind "Show fingerprint". Line: "The photo stays on this phone; only its fingerprint is recorded."
- **Seeker line**: "Verified Seeker: one device, one vote" or "No Seeker Genesis Token in this wallet" (honest, not hidden).
- The hold control (§3). Close by swipe or "Not now".
- States: **session expired** "Sign in again to sign" + Connect; **build failed** error card with code; **wallet has no
  `signTransactions`** nothing to show, Path B runs and the receipt says so; **rate limit** "You have signed 20 boards
  today. Try again tomorrow."; **offline** control disabled with the reason.

### 9.6 Sealed

```
┌ [photo with the red stamp, −6°]                     ┐
│ Board recorded on Solana devnet          (sealTint) │
│ You signed: SJC bar, per lượng                      │
│   Mua vào 130.800.000 ₫   Bán ra 135.300.000 ₫      │
│   Seen 09:41 UTC, 16:41 your time                   │
│ PNJ Q3  (human voice)                               │
│ Signature                                           │
│   5xQk 9Hn2 … in full, groups of 4, 4 lines         │
│ Recorded 09:42:13 UTC, 16:42:13 your time           │
│ Signed transaction  |  Signed message, anchored     │
│ View on Solana Explorer (devnet)                    │
│ [ See it in Boards ]   Scan another board           │
└─────────────────────────────────────────────────────┘
```

- Focus moves to the heading on arrival. Copy signature by long-press.
- "Recorded" time is the chain's `blockTime`; UNCONFIRMED in the contract (it returns only `signature` and `explorer`).
  Until it exists, show only "Seen" time and "Confirmed on devnet".
- No "Board #N" until the contract gives a stable number.
- This screen is reachable again from Boards (own reports) and keeps the same layout.

### 9.7 Boards

- Top: filters as chips, kind (All, SJC bar, Nhẫn 9999, 24K, 18K) and area (All areas, My area when opted in).
- **Consensus line** (from `consensus`): "3 verified devices saw SJC bar sell at 135.300.000 ₫ in area w3gv2 today."
  Devices are counted once per SGT mint (server side). With none: no line at all.
- **Row** (min 72 dp): left the seal glyph; first line kind and unit; ledger line "Mua vào 130.800.000 ₫ Bán ra
  135.300.000 ₫"; then "+14,5% above world gold then (computed from CoinGecko)"; reporter as `.skr` or the full grouped
  address with the Verified Seeker badge if true; the shop name via UntrustedText; time "09:41 UTC, 2 h ago"; an
  explorer link. "Data provided by CoinGecko" once under the list header, since every premium here is CoinGecko-derived.
- Proof line at the top of the list: "Signed reports on Solana devnet. What a signature proves" (opens a short limits
  page: a signature proves who reported and when, not that the board was true).
- States: **loading** 4 skeleton rows; **empty** "No boards signed yet. Yours can be the first." + Scan a board;
  **empty with filter** "No SJC boards in this area today" + Clear filters; **error** "Could not load boards ({code})" +
  Retry; **offline** the last list with "Offline. Boards from 09:41."; **premium older than 24 h** the row keeps the board
  prices and says "Needs a fresh world price"; **stale** (`fetchedAt` over 2 min) a pull-to-refresh hint.

### 9.8 My gold (Tủ vàng)

- List of purchases (weight, kind, price paid, date) the user typed; "Add a purchase" opens a form.
- Each row: "World value today" (computed from CoinGecko) and "Best signed buy-back nearby" (recorded, with its age and
  reporter); difference vs price paid with a sign and words, in ink.
- Proof line: "Stored on this phone only. A shop may pay less than these values."
- States: **empty** "Nothing logged yet. Add what you bought to see what it is worth today." + Add; **no signed buy-back
  nearby** "No signed buy-back in your area yet"; **world price unavailable** values hidden with the reason; **storage
  error** "Could not read your list on this phone" + Retry.

### 9.9 Settings

Groups: Language (Tiếng Việt / English; default from device locale, English when not Vietnamese), Theme (Light default,
Dark, Follow system), Vibration, Sign with a single tap, Daily notification time, My usual buy day, Location (off),
Wallet (address in full, `.skr`, Seeker status, Disconnect), Check any address for a Seeker Genesis Token (input with
inline validation "Not a Solana address"; results "Holds a Seeker Genesis Token" with the mint, or "No Seeker Genesis
Token"), Privacy, Terms, Rate on dApp Store (only on a Seeker), version and "Network: Solana devnet".

- States: **Seeker check loading / failed** ("Could not check right now ({code})"); **not connected** wallet group shows
  Connect with Seeker; **notifications denied** "Notifications are off for Chênh" + Open settings.

### 9.10 Widget (summary)

World per lượng, latest signed SJC and nhẫn boards with premium %, the age of each, "Source: CoinGecko". Tap opens Scan.
Stale beyond 24 h: "Open Chênh to refresh". Uses the same tokens; detailed spec later.

---

## 10. Copy

### 10.1 Rules

- Sentence case everywhere. Active verbs. Buttons say what happens: "Sign this board", "Scan a board", "Looks right".
  The action keeps its name: Sign this board → "Approve in your wallet" → "Board recorded on Solana devnet".
- No "done", "sent", "recorded" or "sealed" before the receipt exists (§3.2).
- Plain words first; signatures, hashes and formulas sit behind "Show the maths" or on the receipt.
- Errors say what happened and what to do, with a code. They do not apologise.
- No disclaimer banners. Limits go on one linked page and on the screen where they matter.
- No middle-dot meta strings and no "→" in link text; separate facts by layout.
- Every number in copy is a parameter; no example figure from this file ever ships.
- Vietnamese: NFC; one spelling per word (we use "hòa vốn", "nghìn"); bind these with U+00A0 in headings, buttons and
  short labels: vàng miếng, nhẫn trơn, giá vàng, thế giới, bán lại, hòa vốn, tiệm vàng, Mua vào, Bán ra, Solana devnet,
  triệu ₫, number + unit.
- Every key exists in both languages; test the Vietnamese at 360 dp (it runs about 20-30% longer).

### 10.2 Vocabulary

| Concept                   | Vietnamese             | English                   | Why                                                        |
| ------------------------- | ---------------------- | ------------------------- | ---------------------------------------------------------- |
| price board               | bảng giá vàng          | gold board                | what the user sees on the wall                             |
| shop buys at (field `b`)  | Mua vào                | Shop buys (you get)       | VI keeps the board's word; EN says whose side              |
| shop sells at (field `s`) | Bán ra                 | Shop sells (you pay)      | same                                                       |
| 37.5 g                    | lượng                  | lượng (37.5 g)            | no English word; "tael" is unfamiliar to most judges       |
| 3.75 g                    | chỉ                    | chỉ (3.75 g)              | same                                                       |
| SJC bar                   | vàng miếng SJC         | SJC bar                   |                                                            |
| plain ring 99.99%         | nhẫn trơn 9999         | Nhẫn 9999 (plain ring)    | the board's own label                                      |
| 24K / 18K                 | vàng 24K / vàng 18K    | 24K / 18K gold            |                                                            |
| world gold price          | giá vàng thế giới      | world gold price          | always with its basis (CoinGecko XAU)                      |
| premium (`premiumSell`)   | cao hơn giá thế giới   | above world gold          | "chênh" is the app's name; the sentence says the direction |
| sell-back loss            | lỗ nếu bán lại ngay    | lose if you sell back now | concrete, not "spread"                                     |
| break-even                | hòa vốn                | break-even                |                                                            |
| sign                      | ký                     | sign                      |                                                            |
| sealed / recorded         | đã đóng dấu lên Solana | recorded on Solana devnet | "đóng dấu" is the stamp of the metaphor                    |
| not recorded yet          | chưa ghi lên Solana    | not recorded yet          | the predicted state                                        |
| declined                  | đã từ chối ký          | not signed                | says the outcome, not blame                                |
| wallet                    | ví                     | wallet                    |                                                            |
| report (a signed board)   | bảng đã ký             | signed board              | "báo cáo" sounds bureaucratic                              |
| shop                      | tiệm vàng              | shop                      | southern usage, the audience is HCMC                       |
| area                      | khu vực                | area                      | with the geohash and its size                              |
| Verified Seeker           | Seeker đã xác minh     | Verified Seeker           | brand word kept                                            |
| my gold                   | Tủ vàng                | My gold                   | "tủ vàng" is the family gold cabinet                       |
| million / thousand        | triệu / nghìn          | M / K                     | "nghìn" in UI; the parser also accepts "ngàn"              |
| computed now              | tính lại từ CoinGecko  | computed from CoinGecko   | marks derived numbers                                      |

---

## 11. Review before calling a screen done

Screenshots on a release build at 360 and 412 dp, light and dark, VI and EN, font scale 1.0 and 1.3, for every state in
§9; read every word; TalkBack pass on Result → Sign sheet → Sealed; reduced motion on; airplane mode pass.

---

## 12. Open items and rulings

**UNCONFIRMED / needs a decision**

1. Who waits for devnet confirmation before "Sealed" (app polling or server), and whether the server returns `blockTime`
   (§3.2, §9.6). Needs a contract line.
2. Stacked diacritics with `includeFontPadding` and `tnum` via `fontVariant` on Android: unverified on a device (§4.2, §7).
3. Icons and glyphs: no icon library or react-native-svg in `package.json`. The SealMark and chips can be Views; the lock,
   clock, rosette and no-signal glyphs need either react-native-svg or a small icon font. Lead's call.
4. Font loading via the `expo-font` config plugin needs an `app.json` change (§4.3).
5. Whether sample boards may be signed on devnet for the judge path (§9.2).
6. Attribution spelling: BRIEF §2 and §4.2 write "Coingecko"; this file and `docs/CONTRACT.md` use "CoinGecko" as given
   in the task. One spelling must ship everywhere.
7. Seeker screen width in dp (§6).

**Rulings** (decision, why, cost if wrong)

- Light by default: the audience buys physical gold and trust matters most. Cost: dark-mode users switch once.
- Barlow Condensed as the product voice: it looks like the board's own digits. Cost: no ₫ glyph, so the unit is set in
  another font beside it.
- Money in ink, never red or green: red belongs to the seal and reads as luck in Vietnam. Cost: a glance shows less;
  words and signs carry it.
- Errors in plum, not red: a failed sign must never look like a seal. Cost: less conventional; the glyph and the word
  carry the meaning.
- Hold 600 ms to sign: it writes to a public chain under the user's address. Cost: 0.6 s per report; a single-tap option
  exists for motor needs.
- Full addresses and signatures, grouped, never shortened: short forms invite look-alike addresses, and the optional tip
  pays the reporter's address. Cost: taller Boards rows.
- No "Board #N": the contract has no stable number. Cost: a little less ceremony on the stamp.
