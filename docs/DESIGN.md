# Chênh: design system and screen specs (v2, direction A "Tiệm vàng")

The look, the words and every screen state of the Android app. Tokens live in `constants/theme.ts`; this file says why.
Data shapes come from `docs/CONTRACT.md` and the maths from `shared/gold.ts`. Product plan: `research/seeker/BRIEF.md` §1-5.
When this file and the contract disagree, the contract wins; fix this file.

Status words used below: **UNCONFIRMED** = not yet seen on a device or not yet in the contract.

v2 (5 Dec 2026): the owner chose direction A "Tiệm vàng" (gold shop) for the whole app, with the Result layout taken
from direction C "Hiện đại" (comparison bars and two tiles) in A's materials. Colour, type, components and the Today and
Result sketches below are rewritten for it; the brief, the signing phases, the states and the copy rules are unchanged.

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
| Sealed (devnet signature confirmed)           | The stamp lands on the photo: filled `seal` disc, `onSeal` text "CHÊNH", confirm time, "devnet"; tilted −6°.                                              | "Board recorded on Solana devnet"                 | `sealed`       |
| Declined in wallet                            | The solid outline goes back to the dashed one. Neutral card with `danger` glyph.                                                                          | "Not signed. Nothing was recorded."               | `declined`     |
| Failed (wallet error, server reject, timeout) | Same as declined, with the reason in the machine voice and a code.                                                                                        | "Not recorded. {reason}"                          | `failed`       |
| Recorded by someone else (Boards)             | Small filled seal glyph beside the board prices: these numbers are on chain.                                                                              | "Signed {time}"                                   | none           |
| Computed on read (premium in Boards, My gold) | No seal. Value in ink, with the label "computed now from CoinGecko" and the attribution.                                                                  | "+14,5% vs world gold then"                       | none           |

**Predicted vs recorded** is always said in words, never only by the dashed or solid outline:
"Not recorded yet" (dashed) / "Recorded on Solana devnet" (solid) / "Computed from CoinGecko" (no seal).

### 2.2 Where the metaphor appears

Direction A tells it as three objects in a gold shop:

1. **The lacquer price board** (Today). World gold hangs on a dark lacquer board with a gilt inner frame and gilded
   digits, like the board behind a shop counter. It is an object, not a surface: the same board in light and dark.
2. **The paper slip** (Result, Sealed). Your board prints onto a slip of shop paper with torn zigzag edges, dotted leaders
   between each label and its amount, and a dashed perforation between "what the board says" and "what it means".
   The empty seal seat (two dashed rings, "Not recorded yet") waits on the slip.
3. **The red seal** (Sealed). Signing presses the round seal "CHÊNH · DEVNET" onto the slip, dated with the moment
   this phone saw the devnet confirmation (never the observed "Seen" time, which has its own line).

**Gold leaf is the material you touch**: the primary action ("Scan a board", "See it in Boards"), the selected tab, a
locked chip. **Lacquer red** only for signing and the stamp. **Money in ink.**

Where it appears: the app mark (a seal holding two gold bars at different heights, `tools/brand/mark.svg`), the Today
board, the Confirm chips and slots, the Result slip and seat, the sign control, the Sealed stamp, each Boards row (seal
glyph), the widget. It is not drawn in Settings or My gold rows.

**Metaphor test: 4/4.** Each data state has its own visual (2.1). It is generated from real data (chips are OCR boxes;
the stamp carries the real time the confirmation was seen). It appears in the hero, the state display, the main action and the done state.
It kills features: no "likes" on boards, no streaks, no confetti, no "share as image" before a seal exists.

---

## 3. The signature interaction: "Sign this board"

One action gets a ritual because it is the one that writes to a public chain under the user's address.

### 3.1 Where it lives

- Result screen: a sticky bottom bar with the button **Sign this board** (press). It opens the Sign sheet.
- Sign sheet: the hold control **Hold to sign this board** at the bottom of the sheet. Both are inside the first viewport
  at 360 × 640 dp (assert in e2e with a screenshot at that size).
- Full content width, height `layout.signHeight` (64 dp), `radii.control`, `seal` fill with the shared 1 dp inner frame
  (`sealFrame`, inset 3 dp), elevation 2, `onSeal` label in the `button` style, the seal glyph (a 26 dp double ring) on
  the left of the label. While holding, `sealDeep` grows from the left over the face.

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
  safety step, not decoration). The seal glyph's inner arc still closes in place over the same 600 ms: `sealDeep` over
  `seal` is only 1.43:1 (light) / 1.35:1 (dark), so the arc is the progress cue that says when to let go.
- The stamp does not drop or rotate in: it crossfades in over `motion.duration.reduced` (120 ms) at its final tilt.
- Screen and sheet transitions become 120 ms crossfades. Nothing slides. Colour and words still change, nothing is removed.

### 3.6 Motion when allowed

- Fill: `transform: [{ scaleX }]` with `transformOrigin: 'left'`, linear over 600 ms (it is a timer, so linear is honest).
- Stamp: starts at scale 1.25, opacity 0, tilt 0; lands at scale 1, opacity 1, tilt −6° over `motion.duration.stamp`
  (520 ms) with `motion.easing.stamp`, then the receipt below fades in (`base`, 240 ms). Only `transform` and `opacity`.
- Chip lock: chip scales 1 → 0.96 → 1 over `quick` (160 ms) while its fill crossfades to `goldTint`.

---

## 4. Type voices and fonts

Three families, one voice each. **At most two voices in one card** (a number in Spectral, its words in Be Vietnam Pro;
the slip adds the ledger only for the board's own prices).

| Voice               | Who speaks                                                                                               | Font                                          | Rule                                                                                                                                     |
| ------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Product             | Chênh: the wordmark, screen titles, the world price, the one big number, secondary figures               | Spectral SemiBold                             | An engraved shop serif. Has ₫ and every Vietnamese letter. Figures are lining **proportional** (never tabular: that spread "$3 , 749").  |
| Interface (+ human) | Body, labels, buttons, forms, hints. Italic: only what the user typed or witnessed (shop name, "I saw…") | Be Vietnam Pro Regular/Medium/SemiBold/Italic | Drawn by a Vietnamese studio for Vietnamese. No tabular figures: never align prices in it. Italic never on words the user did not write. |
| Ledger              | The machine and the outside world: board prices on the slip, addresses, signatures, times, formulas      | IBM Plex Mono Regular/Medium                  | Monospaced by design. All untrusted text (other reporters' shop names) goes through one `UntrustedText` component in this voice.         |

### 4.1 Files (assets/fonts)

From the official google/fonts repository, branch `main`. Licence: SIL OFL 1.1 for all; the licence files are in
`assets/fonts/licenses/`.

| File                            | Bytes   | Source URL                                                                                      |
| ------------------------------- | ------- | ----------------------------------------------------------------------------------------------- |
| `Spectral-SemiBold.ttf`         | 60,908  | https://raw.githubusercontent.com/google/fonts/main/ofl/spectral/Spectral-SemiBold.ttf (subset) |
| `BeVietnamPro-Regular.ttf`      | 132,948 | https://raw.githubusercontent.com/google/fonts/main/ofl/bevietnampro/BeVietnamPro-Regular.ttf   |
| `BeVietnamPro-Medium.ttf`       | 135,980 | https://raw.githubusercontent.com/google/fonts/main/ofl/bevietnampro/BeVietnamPro-Medium.ttf    |
| `BeVietnamPro-SemiBold.ttf`     | 136,736 | https://raw.githubusercontent.com/google/fonts/main/ofl/bevietnampro/BeVietnamPro-SemiBold.ttf  |
| `BeVietnamPro-Italic.ttf`       | 137,244 | https://raw.githubusercontent.com/google/fonts/main/ofl/bevietnampro/BeVietnamPro-Italic.ttf    |
| `IBMPlexMono-Regular.ttf`       | 135,580 | https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexmono/IBMPlexMono-Regular.ttf     |
| `IBMPlexMono-Medium.ttf`        | 136,704 | https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexmono/IBMPlexMono-Medium.ttf      |
| `licenses/Spectral-OFL.txt`     | 4,392   | https://raw.githubusercontent.com/google/fonts/main/ofl/spectral/OFL.txt                        |
| `licenses/BeVietnamPro-OFL.txt` | 4,397   | https://raw.githubusercontent.com/google/fonts/main/ofl/bevietnampro/OFL.txt                    |
| `licenses/IBMPlexMono-OFL.txt`  | 4,456   | https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexmono/OFL.txt                     |

Embedded TTF total: **876,100 bytes** (was 924,620 with Barlow). Spectral is subset with fontTools 4.69 (`pyftsubset`,
unhinted) from the 273,068-byte original to Basic Latin, Latin-1, Latin Extended-A/B, spacing modifiers, combining marks
U+0300–U+0323, Latin Extended Additional (all of U+1E00–U+1EFF), General Punctuation, ₫ U+20AB, € U+20AC, ™, arrows
U+2190–U+2193, − U+2212 and ≈ U+2248; layout features kept: `kern liga tnum pnum ccmp mark mkmk locl case` (Spectral's
default figures are already lining, so `lnum` has nothing left to do). Only SemiBold ships; Spectral Medium is not used.

`BarlowCondensed-SemiBold.ttf` is no longer embedded in the app (removed from the `expo-font` list and `fontFiles`). The
file and its licence stay in `assets/fonts` only because `tools/brand/render.mjs` still sets the dApp Store banner
wordmark in it; move that banner to Spectral and the file can go.

**Checks run (fontTools, from a scratch venv, not in package.json):** every distinct character of `lib/i18n-strings.ts`
(both languages, NFC, 149 characters) is mapped by the Spectral subset, Be Vietnam Pro and IBM Plex Mono: 0 missing in
each. All three map U+00A0, ₫ and U+2212. Copy should still never use U+202F or U+2009 (use U+00A0).

### 4.2 Stacked diacritics and line height

Measured ink from the tallest stacked capital (Ẳ, Ấ, Ổ) to the lowest descender, in em: Be Vietnam Pro 1.413–1.455,
Spectral SemiBold 1.29 (Ổ top 1051, ỵ bottom −241 per 1000; font box 1.52), IBM Plex Mono 1.287–1.309. Hence, and checked
by `constants/theme.test.ts`:

- Be Vietnam Pro: line height ≥ **1.45 ×** size (`body` 15/22, `small` 13/19, `heading` 17/25, `button` 16/24).
- Spectral with letters: ≥ **1.40 ×** (`display` 30/42, `wordmark` 26/37, `title` and `figure` 22/31). `monument` 80/88
  and `boardPrice` 64/72 hold digits, sign, point and comma only (`digitsOnly` in the token), so they can be tight.
- Where the ink sits matters as well as its height. React Native shares the leading equally above and below the font
  box (Spectral ascent 1.059 + descent 0.463 = 1.522 em), so at 1.40 × the line box reaches 0.998 em above the
  baseline. Lowercase stacked marks (up to 0.901 em) fit; stacked capitals (Ể, Ẳ, Ổ up to 1.051 em) reach about
  0.05 em (1.2 dp at 22 dp, 1.6 dp at 30 dp) above the first line's box and would need 1.51 × to sit inside it. No
  current Spectral string starts with one; do not start a Spectral title or figure with a stacked capital until the
  device check below shows it is not clipped.
- Plex Mono: ≥ 1.4 × (`ledgerLarge` 16/23, `ledger` 13/19, `ledgerSmall` 12/18).
- Android: keep `includeFontPadding` at its default (true) on any text that can hold Vietnamese capitals; it pads to the
  font's real bounds so Ẳ is not clipped on the first line. UNCONFIRMED on device: screenshot the string
  "ẶỖỮ Ẳ ặỗữ Đồng Ấn" in every style at font scale 1.0 and 1.3 before calling the type done.
- All strings are NFC-normalised before display and before hashing or signing (Vietnamese keyboards can emit NFD).

### 4.3 Loading on Android

Android ignores `fontWeight` for custom fonts loaded per file, so each weight is its own family; the family name equals
the file name (`fontFamily` in `constants/theme.ts`). Two ways, either works:

- Build time (in use, no flash): the `expo-font` config plugin in `app.json` with the seven files listed in
  `fontFiles`.
- Run time: `useFonts({ 'BeVietnamPro-Regular': require('@/assets/fonts/BeVietnamPro-Regular.ttf'), … })` while the
  splash screen stays up.

---

## 5. Colour

**Material.** A gold shop: shop paper for the ground, a cream slip, a dark lacquer board with gilt, gold leaf on what you
touch, the red ink of a Vietnamese seal (son đỏ) for signing, and ballpoint blue for links (the ink Vietnamese receipts
are filled in with). Light is the default (the audience buys physical gold at a counter in daylight; trust and legibility
first). Dark is offered in Settings and passes the same contrast checks.

### 5.1 Tokens

| Token                  | Light                | Dark                 | Use                                                                                |
| ---------------------- | -------------------- | -------------------- | ---------------------------------------------------------------------------------- |
| `bg`                   | `#F4ECDD`            | `#15100C`            | screen ground: shop paper                                                          |
| `surface`              | `#FFFAF0`            | `#201812`            | the slip, cards, sheets, tab bar, the header chip                                  |
| `surfaceSunken`        | `#EADFCB`            | `#2B2119`            | maths panel, tags, inputs, slot wells, bar tracks                                  |
| `ink`                  | `#1F1813`            | `#F3E9D8`            | text, all money values                                                             |
| `inkMuted`             | `#5C4F43`            | `#C4B49E`            | secondary text                                                                     |
| `onInk`                | `#FFFAF0`            | `#1F1813`            | label on an `ink` fill (rare)                                                      |
| `line`                 | `#DED1BB`            | `#3A2E24`            | decorative hairlines only (slip outline, tab bar top)                              |
| `lineStrong`           | `#8A7763`            | `#8F7D68`            | control borders, the dashed seal seat, dotted leaders, perforation, empty outlines |
| `focus`                | `#2346A0`            | `#9DB8F0`            | 2 dp focus ring                                                                    |
| `seal`                 | `#A31F1A`            | `#EE8475`            | the sign control, the stamp, "recorded" glyphs, the mark. Nothing else.            |
| `sealDeep`             | `#7A1410`            | `#F6A99D`            | the hold fill growing over `seal`                                                  |
| `onSeal`               | `#FFF7EC`            | `#2A0805`            | label and stamp lettering on `seal`                                                |
| `sealTint`             | `#F7E2D9`            | `#3A1814`            | band at the top of the sealed receipt                                              |
| `sealFrame`            | `#FFF7EC` at 38%     | `#2A0805` at 35%     | decorative inner frame on the seal button                                          |
| `gold`                 | `#7A5712`            | `#E3BE6A`            | the gold edge of gold-leaf controls, selected-tab outline, gold text, gap on track |
| `goldLeaf`             | `#D6AB4E`            | `#D1A447`            | fill of the primary action, board bars, a selected tab icon                        |
| `onGoldLeaf`           | `#1F1813`            | `#1F1813`            | label on `goldLeaf`                                                                |
| `goldFrame`            | `#7A5712` at 45%     | `#7A5712` at 45%     | decorative inner frame on gold-leaf controls                                       |
| `gapOnLeaf`            | `#6B4A10`            | `#6B4A10`            | bar gap segment over a gold-leaf bar (3.75 / 3.49 on `goldLeaf`)                   |
| `goldTint`             | `#F2E2BA`            | `#33270F`            | selected tab pill, selected chip, locked chip fill, gold badge, token disc         |
| `lacquer`              | `#261A14`            | `#0D0806`            | the world-price board                                                              |
| `onLacquer`            | `#F6EBD6`            | `#F6EBD6`            | text on the board                                                                  |
| `onLacquerMuted`       | `#CDBDA3`            | `#CDBDA3`            | labels, basis line, chart axis on the board                                        |
| `goldOnLacquer`        | `#E4BC62`            | `#E4BC62`            | the gilded world price, the 31-day line, the attribution underline on the board    |
| `lineOnLacquer`        | `#8F6F3A`            | `#8F6F3A`            | the board's gilt inner frame and dashed rules                                      |
| `shadow`               | `#261A14`            | `#000000`            | `shadowColor` for elevation (warm in light)                                        |
| `ok`, `okTint`         | `#1D6B3F`, `#E2F0E2` | `#79CF9B`, `#13301F` | fresh data, confirmed                                                              |
| `warn`, `warnTint`     | `#7A5200`, `#F8EBD2` | `#F1B457`, `#33240B` | stale data, offline, check this value                                              |
| `danger`, `dangerTint` | `#8A1F66`, `#F6E4EE` | `#E59BEF`, `#391630` | failed, declined, rejected value (plum, never red)                                 |
| `link`                 | `#2346A0`            | `#9DB8F0`            | links out (explorer, CoinGecko, GeckoTerminal)                                     |
| `chipScrim`, `onChip`  | `#121716`, `#FFFFFF` | `#000000`, `#FFFFFF` | number chips over the photo                                                        |
| `photoBg`              | `#0B0E0D`            | `#000000`            | camera and photo letterbox                                                         |

### 5.2 Rules

- **Money is ink.** Premiums, losses and gains are never coloured red or green. The sign (+ / −), the word ("above world
  gold", "lose if you sell back") and the position carry the meaning. Red would collide with the seal, and in Vietnam red
  also reads as luck, so it is not a safe "bad" colour. On the lacquer board the world price is gilded (`goldOnLacquer`):
  it is the board's own lettering, not a judgement.
- **The seal colour is reserved** for signing and recorded states. Errors use `danger`, a plum, so a failed sign never
  looks like a seal.
- **Gold leaf is the material you touch.** `goldLeaf` (with its `gold` edge) only on the primary action, the selected
  tab (a `goldTint` pill with a `gold` outline behind a gold-filled icon), a selected or locked chip, and the board's bars
  on Result. Light `gold` and `warn` are almost the same hue, so they stay apart by shape: gold is always a filled leaf
  control, an outline or a locked chip; `warn` is only a banner with a clock or no-signal glyph and a sentence.
- **The gold-leaf fill is 1.8:1 on paper**, so its 1 dp `gold` edge (5.6:1) is required, never decoration. The inner
  frames (`goldFrame`, `sealFrame`) are decorative and below 3:1 on purpose; the outer edge or fill carries the 3:1.
- **Colour is never the only signal.** Every state pairs a glyph and a word; dashed vs solid outlines are always named in
  text ("Not recorded yet"); the selected tab also changes shape (pill) and weight (SemiBold).
- Verified Seeker has no hue of its own: `ink` text on `surfaceSunken`, a rosette-and-check glyph, and the words.

### 5.3 Contrast (WCAG 2.x relative luminance; asserted by `constants/theme.test.ts`)

Text on surfaces (minimum 4.5:1):

| Text token | Light: bg / surface / sunken | Dark: bg / surface / sunken |
| ---------- | ---------------------------- | --------------------------- |
| `ink`      | 14.93 / 16.84 / 13.28        | 15.71 / 14.54 / 13.08       |
| `inkMuted` | 6.74 / 7.60 / 6.00           | 9.33 / 8.64 / 7.77          |
| `seal`     | 6.46 / 7.29 / 5.75           | 7.37 / 6.82 / 6.14          |
| `gold`     | 5.59 / 6.31 / 4.97           | 10.65 / 9.86 / 8.87         |
| `ok`       | 5.54 / 6.25 / 4.93           | 10.09 / 9.34 / 8.40         |
| `warn`     | 5.90 / 6.65 / 5.25           | 10.26 / 9.50 / 8.55         |
| `danger`   | 7.25 / 8.18 / 6.45           | 9.24 / 8.55 / 7.69          |
| `link`     | 7.29 / 8.22 / 6.48           | 9.49 / 8.78 / 7.91          |

Pairs (minimum 4.5:1):

| Pair                                         | Light               | Dark                |
| -------------------------------------------- | ------------------- | ------------------- |
| `onGoldLeaf` on `goldLeaf` (primary button)  | 8.17                | 7.60                |
| `onSeal` on `seal` (sign control, stamp)     | 7.14                | 7.22                |
| `onSeal` on `sealDeep` (label while holding) | 10.22               | 9.76                |
| `ink` / `seal` on `sealTint` (receipt band)  | 14.05 / 6.08        | 13.22 / 6.20        |
| `ink` / `gold` / `inkMuted` on `goldTint`    | 13.65 / 5.11 / 6.16 | 12.14 / 8.23 / 7.21 |
| `onLacquer` on `lacquer`                     | 14.33               | 16.85               |
| `onLacquerMuted` on `lacquer`                | 9.19                | 10.81               |
| `goldOnLacquer` on `lacquer` (world price)   | 9.41                | 11.07               |
| `ok` / `warn` / `danger` on their tints      | 5.51 / 5.87 / 6.99  | 7.63 / 8.16 / 7.71  |
| `inkMuted` on ok / warn / danger tints       | 6.70 / 6.71 / 6.50  | 7.05 / 7.42 / 7.79  |

Controls and borders (minimum 3:1): `lineStrong` 3.65 / 4.12 / 3.25 (light bg / surface / sunken) and 4.77 / 4.41 / 3.97
(dark); `focus` ≥ 6.48 everywhere; `seal` fill 6.46 on bg; the gold-leaf button's `gold` edge 5.59 on bg (dark: the fill
itself, 8.20); selected-tab outline `gold` on `surface` 6.31 / 9.86; `lineOnLacquer` on `lacquer` 3.63 / 4.27. Board
edge: `lacquer` on bg 14.42 in light; in dark 1.05, so the gilt frame (4.05 on bg) draws it. Result bars: above world gold the
gap segment `gapOnLeaf` on `goldLeaf` 3.75 / 3.49 and the tick `onGoldLeaf` 8.17 / 7.60; below it, on the empty track,
`gold` on `surfaceSunken` 4.97 / 8.87 and the tick `ink` 13.28 / 13.08. Decorative `line` on
`surface`: 1.45 light, 1.33 dark (meant to be low; never a control border).

---

## 6. Space, shape, scale

- **Widths.** Design at 360 dp (smallest), check at 393 and 412 dp. Seeker: about 393-412 dp wide (UNCONFIRMED). Side
  gutter `spacing.gutter` 16 dp. Content capped at `layout.maxContentWidth` 560 dp and centred on tablets.
- **Spacing** (dp, 4 dp grid): 2, 4, 8, 12, 16, 24, 32, 48. Inside a card 16; between cards 12; between sections 24;
  above the sticky sign bar 16.
- **Touch targets** ≥ 48 × 48 dp, chips included (a 36 dp chip gets an invisible 6 dp hit slop each side).
- **Radii** (`radii`): `slip` 0 (the slip is torn paper: zigzag top and bottom drawn in SVG, 10 dp teeth, 4 dp deep),
  `paper` 4 (skeleton blocks), `card` 8 (cards, tiles, empty outlines), `board` 6 outer / `boardInner` 3 (the gilt
  frame), `control` 10 (buttons, inputs, slots, maths panel, notices), `pill` (chips, tags, the tab pill). The seal and
  the token disc are circles.
- **Gilded frames:** the lacquer board, the gold-leaf button and the seal button each carry a 1 dp inner frame inset
  3–5 dp (a nested View with a border). One shared motif, no gradients.
- **Elevation** (`elevation`, Android; `shadowColor` = `colors.shadow`): board 3, gold-leaf and seal buttons 2 (0 while
  pressed), tiles 1, sheets 8. The slip has none (Android shadows follow the rectangle, not the torn edge; its `line`
  outline separates it); plain cards have a hairline instead. No blur anywhere.
- **Dashed and dotted lines** are drawn with react-native-svg (`Rule`): Android renders a single-side dashed border solid.
- **Type scale** (dp, `typography` in `constants/theme.ts`):

| Step          | Font                    | Size / line | Use                                                                          |
| ------------- | ----------------------- | ----------- | ---------------------------------------------------------------------------- |
| `monument`    | Spectral SemiBold       | 80 / 88     | the one number on Result (digits only), −2 tracking, max scale 1.2           |
| `boardPrice`  | Spectral SemiBold       | 64 / 72     | the world price on the lacquer board (digits only), `goldOnLacquer`          |
| `display`     | Spectral SemiBold       | 30 / 42     | screen titles when larger than `title`, max scale 1.4                        |
| `wordmark`    | Spectral SemiBold       | 26 / 37     | "Chênh" beside the mark in the header                                        |
| `title`       | Spectral SemiBold       | 22 / 31     | app-bar titles, the board heading, "Gold on Solana", the receipt band        |
| `figure`      | Spectral SemiBold       | 22 / 31     | secondary numbers: per chỉ, 24 h change, tile values, "$3,749"               |
| `heading`     | Be Vietnam Pro SemiBold | 17 / 25     | section headings ("Latest signed boards")                                    |
| `lead`        | Be Vietnam Pro Regular  | 16 / 24     | the sentence under the big number                                            |
| `body`        | Be Vietnam Pro Regular  | 15 / 22     | body                                                                         |
| `bodyStrong`  | Be Vietnam Pro Medium   | 15 / 22     | row labels                                                                   |
| `label`       | Be Vietnam Pro Medium   | 14 / 21     | chip labels, bar labels                                                      |
| `small`       | Be Vietnam Pro Regular  | 13 / 19     | hints, basis line, attribution                                               |
| `caption`     | Be Vietnam Pro Medium   | 12 / 18     | tags, tab labels                                                             |
| `button`      | Be Vietnam Pro SemiBold | 16 / 24     | buttons                                                                      |
| `human`       | Be Vietnam Pro Italic   | 15 / 22     | the user's own words                                                         |
| `ledgerLarge` | IBM Plex Mono Medium    | 16 / 23     | Mua vào / Bán ra on the slip after a dotted leader, prices in slots and rows |
| `ledger`      | IBM Plex Mono Regular   | 13 / 19     | signatures, addresses, times, formulas, bar values (in Medium)               |
| `ledgerSmall` | IBM Plex Mono Regular   | 12 / 18     | chart axis, timestamps, grouped addresses in Boards rows                     |

- **Font scaling.** Body text follows the system font size with no cap. `monument` and `display` are capped
  (`maxFontSizeMultiplier`) so a 2× setting cannot push the sign control out of view; their sentences below are not capped.
  Check every screen at font scale 1.3 and 2.0.
- **No all-caps labels** (they also break Vietnamese tone marks visually). Marks are the exception: the stamp's "CHÊNH"
  and "DEVNET", and the EXAMPLE flag.
- **Icons:** one custom set in react-native-svg (`components/ui/icons.tsx`), 24 dp grid, 1.5 dp stroke, round caps and
  joins, `inkMuted` idle and `ink` selected (a selected tab icon also fills its main shape with gold leaf). Tab icons:
  Today = the sun over a counter line; Boards = a price board on an easel; My gold = stacked ingots with a glint;
  Settings = two sliders. Also wallet, viewfinder, back, close, chevrons, external link, info, flask, maths, lock, coin.
  All decorative and hidden from screen readers.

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
- **Figures.** Columns of prices use `ledgerLarge` (monospace) and align right. Every Spectral step sets
  `fontVariant: ['lining-nums', 'proportional-nums']` (`figures: 'proportional'` in the token): tabular figures give the
  comma and point a digit's width, which is what spread "$3,749" into "$3 , 749". These numbers do not tick, so nothing
  jitters. UNCONFIRMED: that RN 0.88 on Android passes `pnum` to the font; check "$3,749" and "111" on a device.
  Be Vietnam Pro has no `tnum`, so it never sets a number that must line up.
- **The big number in pieces:** `+17,1` in `monument`, then `triệu ₫ / lượng` in `title` (both Spectral, which has ₫)
  on the same baseline, wrapping below on 360 dp if needed. `Money` does this for `monument` and `boardPrice`; `figure`
  and `title` amounts are one Spectral run ("11,9 triệu ₫").
- Screen readers get words: "plus 17.1 million đồng per lượng above world gold" (`accessibilityLabel` from the same helper).

---

## 8. Components (one each, used everywhere)

The kit lives in `components/ui` (import from `@/components/ui`); each file starts with its contract.

- **Button:** `primary` = gold leaf (`goldLeaf` fill, 1 dp `gold` edge, `goldFrame` inner frame, elevation 2, 56 dp);
  `seal` = lacquer red, signing only (same frame motif); `secondary` = `surface` with a `lineStrong` border; `ghost` = no
  fill, ink label; `text` = ink label with a 2 dp gold-leaf underline. One primary per screen.
- **Chip:** 36 dp visible inside a 48 dp hit area, `pill`. Idle `surface` + `lineStrong`; selected `goldTint` + `gold`
  edge + SemiBold. Takes an icon and a longer spoken label: the header **Connect** chip is a Chip with the wallet icon,
  visible "Connect", spoken "Connect with Seeker".
- **NumberChip:** states loose / selected / locked / out-of-range / disabled (offline OCR off). `pill`, 36 dp high,
  ≥ 56 dp wide, ledger digits; locked = `goldTint` fill, `gold` border, lock icon. Accessible name "135.300 on the board,
  not assigned" / "assigned to SJC, Bán ra".
- **Slot:** a cell of the row × side grid. Empty (dashed `lineStrong`), target (solid `lineStrong`), filled (ledger
  value), error (`danger` border + inline text below, tied by `accessibilityLabelledBy`).
- **LacquerBoard** (+ `BoardRule`): the Today board, §2.2. Text on it uses `onLacquer`, `onLacquerMuted`, `goldOnLacquer`.
- **PaperSlip** (+ `Perforation`, `Leader`): the slip with torn SVG edges, the dashed perforation across its full width,
  and the receipt line "label ……… amount" (label in `body`, amount in `ledgerLarge`, read as one element).
- **SealMark:** `dashed` (the seat: two dashed rings, optional "Not recorded yet" inside at 92 dp), `outline` (wallet),
  `ring` (sent), `stamped` (recorded, renders SealStamp), `glyph` (16 dp, Boards). react-native-svg.
- **SealStamp:** the 136 dp round seal: "CHÊNH" on the top arc (Spectral), "DEVNET" on the bottom arc (Plex Mono), the
  UTC date and time this phone saw the confirmation (`confirmedAt`, Spectral) and "UTC" in the centre, lozenges at 3 and 9 o'clock, seeded ink grain (same report,
  same stamp), tilted −6°. Optional press-in animation (§3.6); reduced motion crossfades.
- **ComparisonBars:** Result's comparison block, §9.4. One bar per real value on one scale from zero; reference (world
  gold) bars in `lineStrong`, board bars in gold leaf with a `gold` edge, the gap as a `gold` segment with an ink tick at
  world gold, every value printed beside its bar, the gap sentence under the bars.
- **StatTile:** a raised tile with a muted label, a `figure` value and a caption (Result's "Sell back now" and
  "Break-even"), read as one element.
- **Mark / Wordmark:** the seal-with-two-bars mark from `tools/brand/mark.svg`, and the mark + "Chênh" in `wordmark`.
- **TabIcon** and the icon set: §6.
- **SignControl:** §3.
- **Attribution:** one component with two sources, exact strings "Data provided by CoinGecko" (link
  https://www.coingecko.com) and "On-chain data provided by GeckoTerminal" (link https://www.geckoterminal.com),
  `small` Medium, underlined, an external-link icon after the words, opened with `expo-web-browser`. One look on every
  screen, the same as every other link out: `link` blue, on paper or a card. It never sits on the lacquer board (blue
  ink does not read there): on Today it hangs just under the board. Never shortened, never translated (the brand line
  stays English in VI too, as the attribution guide gives it).
- **Address / Signature:** full value, never shortened; ledger voice; groups of 4 with U+00A0 between groups, wrapped on a
  fixed grid (addresses 6 groups per line, signatures 6 per line); one `accessibilityLabel` with the plain value;
  long-press copies the whole value and shows "Copied".
- **UntrustedText:** other people's shop names: strips control and bidi characters, NFC, max 40 characters, plain text
  only, ledger voice.
- **Banner:** `warn` (stale, offline) or `danger` (error) with glyph, one sentence, one action. Never dismissible while
  true. Never a disclaimer.
- **EmptyCard:** dashed `lineStrong` outline on the paper, the dashed seal seat, a title, one sentence, one action; one
  sentence alone renders as a compact row (seat, then the words).
- **Skeleton:** blocks shaped like the real content, `surfaceSunken`, no shimmer under reduced motion, hidden from
  screen readers (the screen announces "Loading" once).
- **Badge:** `pill` tag, 26 dp, `caption`. "Verified Seeker": rosette-and-check glyph, `ink` on `surfaceSunken`, shown
  only when the server says so (`verifiedSeeker` / `sgt`), never inferred on the phone. The `gold` tone is for the
  "+27.6%" beside the big number.

---

## 9. Screens

Every screen has a title (`title` in the app bar, or `display`), a single primary action, and the states listed. "Offline" means no network;
"stale" means the world price is older than 10 minutes. CoinGecko-derived values older than 24 hours are never shown
(API Terms §6.1): the screen shows "Needs a fresh world price" instead.

### 9.1 Today

```
┌ (mark) Chênh                          [⊡ Connect] ┐  wordmark + 36 dp chip
│ ┌ lacquer board, gilt frame ───────────────────┐ │
│ │ World gold today                   01:05 UTC │ │  title, ledger
│ │ 119.1  M ₫ per lượng                         │ │  boardPrice (goldOnLacquer)
│ │ US$3,749 per troy oz (31.1 g)                │ │  small (onLacquerMuted); moves with the line
│ │ Per chỉ 11.9M ₫   │  Change in 24 h +0.63%   │ │  figure
│ │ ┄┄ 31-day line, high / low / today dots ┄┄   │ │
│ │ Chênh's calculation from CoinGecko's XAU     │ │
│ │ rate (× 1.20565 oz per lượng); 24 h change … │ │
│ └──────────────────────────────────────────────┘ │
│ Data provided by CoinGecko ↗                     │  Attribution, on the paper under the board
│ [ ⊡  Scan a board                          › ]   │  raised gold-leaf plate, first viewport
│      See how far a shop board sits above…        │  one-line lead inside the plate (hint)
│ Try a sample board    (text button)              │
│ Latest signed boards                             │
│ ┆ ◌ No signed boards yet. Yours can be the first.┆ │
├ [☀ Today] Boards  My gold  Settings ─────────────┤  tab bar: icons, gold pill
```

(The numbers in the sketch only show layout; every shipped number comes from the endpoint.)

- **Scan a board** sits inside the first viewport at 360 × 640 dp; keep the board compact (8 dp rules) so it stays
  above the fold. Below 860 dp of window height (× font scale, capped at 1.5; `features/today/placement.ts`) the
  31-day line leaves the price board for its own board under the plate, with its own basis line and attribution.
- Under the price, the same CoinGecko rate in whole US dollars per troy oz (`usdPerOz` from `/api/gold/ref`, the
  `/exchange_rates` call that gives the VND rate): the international quote, for readers outside Vietnam. It is a
  reference, never a shop price; it rides with the 31-day line (on the price board when tall, on the line's own board
  when short), and is left out when the server sends no positive number.
- Header: the wordmark on the left; on the right a compact outline Chip (wallet icon + "Connect", spoken "Connect with
  Seeker"). When connected it shows the `.skr` name, or a short address (first 4 … last 4) with the Verified glyph when
  the server confirmed a Seeker Genesis Token; the full address and the Seeker line are in its spoken label. It opens
  Settings → Wallet, where the full grouped address is.
- Tab bar: `surface`, top hairline `line`, 64 dp + system inset. Selected = `goldTint` pill 60 × 32 with a 1 dp `gold`
  outline behind the icon (filled with gold leaf), label `ink` SemiBold; the others `inkMuted` Medium.
- States: **loading** skeleton of the price block; **error** "Could not get the world price ({code}). Try again" with
  Retry, the Scan button still works; **offline** last price under 24 h with a `warn` banner "Offline. World price from
  09:41, 23 min ago", older than 24 h: "Connect to the internet to compare with world gold"; **stale** `warn` line with
  the age and pull-to-refresh; **empty boards** "No signed boards yet. Yours can be the first." + Scan; **not connected**
  the Connect chip stays in the header, scanning works without a wallet.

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

Direction C's layout in A's materials (paper ground, Spectral numbers, gold-leaf bars, lacquer red only on the sign bar):

```
┌ ←  SJC bar, per lượng (37.5 g)                      ┐  title
│ ┌ card ──────────────────────────────────────────┐ │
│ │ ◌ Not recorded yet               [Test input]  │ │  seat glyph + words
│ │ +32.9  M ₫                                     │ │  monument + title tail
│ │ per lượng above world gold  [+27.6%]           │ │  lead + gold Badge
│ │ World gold (CoinGecko)              119.1M ₫   │ │  ComparisonBars:
│ │ ████████████████████░░░░░                      │ │   reference bar
│ │ Mua vào shop buys             150,000,000 ₫    │ │
│ │ █████████████████████████░                     │ │   board bar
│ │ Bán ra shop sells             152,000,000 ₫    │ │
│ │ ████████████████████|▓▓▓▓▓                     │ │   gap from world gold
│ │                      +32.9M above world gold   │ │
│ └────────────────────────────────────────────────┘ │
│ [ Sell back now  −2M ₫ ]  [ Break-even  +1.33% ]  │  two StatTiles
│ [ ⊞ Show the maths                           ▾ ]  │
│ World gold: CoinGecko XAU rate × 1.20565 oz per   │  basis line
│ lượng; not the SJC or bank rate. Computed now.    │
│ Data provided by CoinGecko ↗                      │
│ Gold on Solana                                    │
│ [ ◎ PAXG  PAX Gold             $3,749  0.99% … ]  │
│ On-chain data provided by GeckoTerminal ↗         │
├───────────────────────────────────────────────────┤
│ [ (seal)   Sign this board                      ] │  sticky, seal button
└───────────────────────────────────────────────────┘
```

(The numbers in the sketch only show layout; every shipped number comes from the board, the endpoint or `shared/gold.ts`.)

- The bars use only values already on the screen (world gold per unit, Mua vào, Bán ra) on one scale from zero; the gap
  note repeats the premium sentence's number. A missing price draws no bar.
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
┌ ×  Signed board                                     ┐
│ Board recorded on Solana devnet  (sealTint band)    │
│              [red stamp, 136 dp, −6°, overlapping   │
│               the band and the slip edge]           │
│ You signed: SJC bar, per lượng                      │
│   Mua vào ………………… 130.800.000 ₫   (Leader rows)     │
│   Bán ra …………………… 135.300.000 ₫                    │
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

- The receipt is a PaperSlip (torn bottom edge) with the signature block below a Perforation; "See it in Boards" is
  the gold-leaf primary and "Scan another board" a text button. The space under them holds the next actions, not
  emptiness.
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
  135.300.000 ₫"; then "+14,5% above world gold then" with "Chênh's calculation from CoinGecko's XAU rate at that
  time"; reporter as `.skr` or the full grouped address with the Verified Seeker badge if true; the shop name via
  UntrustedText; time "09:41 UTC, 2 h ago"; an explorer link. "Data provided by CoinGecko" once under the list header,
  since every premium here is CoinGecko-derived.
- **Own boards not in the feed yet** sit at the top with a "Pending" badge: "Sealed on this phone and confirmed on
  Solana devnet. Not in the public feed yet." Next to a feed fetched before the seal, or one that failed to refresh:
  "… Not in the feed this phone last loaded (09:50 UTC)."
- **Other people's rows:** "Report a problem" (a link out, with the external-link icon, to a prefilled GitHub issue
  carrying the signature) and "Hide this reporter" (this phone only; announced to TalkBack, since the row disappears).
  Never on your own rows (a receipt here, or the signed-in address). While reporters are hidden the list asks the server
  for 100 boards and shows the newest 30 left; a note says how many are hidden, offers "Show them again", and adds "The
  summary above still counts every reporter." when consensus lines show. If every row is hidden, one card says so
  ("Every other board here…" when your pending board sits above). Today follows the same rule and never says "No signed
  boards yet" when it only hid them.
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
- Proof line: "Stored on this phone only. These are world values, not what a shop pays: a shop buys back at its own
  Mua vào price."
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
2. Stacked diacritics with `includeFontPadding`, Spectral at 1.40 ×, and `pnum` via `fontVariant` on Android:
   unverified on a device (§4.2, §7). Also check that react-native-svg `Text` picks up the embedded Spectral and Plex
   Mono families for the stamp lettering.
3. Icons and glyphs: decided. react-native-svg 15.16.0 (`npx expo install`, SDK 58) draws the icon set, the seal and
   stamp, torn edges, rules and the 31-day line. Tests mock it with the vitest-native `svg` preset.
4. The dApp Store banner (`tools/brand/render.mjs`) still sets the wordmark in Barlow Condensed (§4.1).
5. Whether sample boards may be signed on devnet for the judge path (§9.2).
6. Attribution spelling: BRIEF §2 and §4.2 write "Coingecko"; this file and `docs/CONTRACT.md` use "CoinGecko" as given
   in the task. One spelling must ship everywhere.
7. Seeker screen width in dp (§6).
8. Sealed "Recorded" times are `receipt.confirmedAt`, the moment this phone saw the confirmation, and the slip says so
   in words; there is still no server or block time (ties to item 1).
9. Not yet rendered on a device: the tab pill, the header chip, the Scan plate elevation, the Result bars and tiles at
   360 dp in VI, the Sealed stamp overlap, and the whole dark theme.

**Rulings** (decision, why, cost if wrong)

- Light by default: the audience buys physical gold and trust matters most. Cost: dark-mode users switch once.
- Spectral SemiBold as the product voice (replaced Barlow Condensed in v2): an engraved shop serif with ₫ and full
  Vietnamese, so a number and its unit speak in one voice. Cost: serif digits are wider than condensed ones, so the big
  number's unit wraps below it on 360 dp more often.
- Gold leaf on what you touch (v2): the primary action, the selected tab and locked chips share one material. Cost: the
  leaf fill alone is 1.8:1 on paper, so every leaf control needs its 1 dp `gold` edge.
- Money in ink, never red or green: red belongs to the seal and reads as luck in Vietnam. Cost: a glance shows less;
  words and signs carry it.
- Errors in plum, not red: a failed sign must never look like a seal. Cost: less conventional; the glyph and the word
  carry the meaning.
- Hold 600 ms to sign: it writes to a public chain under the user's address. Cost: 0.6 s per report; a single-tap option
  exists for motor needs.
- Full addresses and signatures, grouped, never shortened: short forms invite look-alike addresses, and the optional tip
  pays the reporter's address. Cost: taller Boards rows.
- No "Board #N": the contract has no stable number. Cost: a little less ceremony on the stamp.
