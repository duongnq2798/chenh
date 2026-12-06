# End-to-end tests

The Vitest suite mocks the wallet and the server, so it never proves the app can actually talk to a
wallet. These tests do: the real Chênh app, on an emulator, handing off to a real wallet app and back,
against the real Chênh server (https://chenh-api.vercel.app).

```bash
npm run e2e
```

They are not part of `npm run ci` — they need an emulator, so they run when you ask for them, and on
every push to `main` in GitHub Actions (`.github/workflows/android.yml` → `e2e/ci.sh`, API 34 x86_64
emulator, release APK, screen recording and screenshots in the `e2e` artifact).

## What runs

| Section    | Flow                                                                                                                                                                                                       | Asserted transition                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| launch     | cold start                                                                                                                                                                                                 | Today (`screen-today`) renders; the world price card (`today-price`) replaces the skeleton; the same price in US dollars per troy oz (`today-usd`); `Data provided by CoinGecko` under it                                                                                                                                                                                                                                                                                                                                                                                                                     |
| sign-in    | header **Connect with Seeker** (`account-connect`) → fakewallet Sign In With Solana                                                                                                                        | the header chip (`account-chip`) shows the address; Settings shows the same address and `No Seeker Genesis Token in this wallet`                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| scan       | Today → **Scan a board** → **Type prices** → SJC Mua vào / Bán ra typed in the slot editor → **Looks right**                                                                                               | **Looks right** goes from disabled to enabled; Result shows the premium line, the sell-back loss and the attribution                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| sign       | **Sign this board** → hold `sign-hold` 900 ms → fakewallet **Sign transaction(s)** → **Decline**                                                                                                           | `sign-declined` ("Not signed, nothing was recorded"), never `screen-sealed`; a second hold answered with _invalid payloads_ ends in `sign-failed`                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| disconnect | Settings → **Disconnect**                                                                                                                                                                                  | the address disappears from Settings and the header                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| failures   | Settings → **Connect with Seeker** → fakewallet **Decline** / **Simulate internal error**                                                                                                                  | still signed out, the error is shown (`session-error` or the Seeker Connect card), no unhandled rejection                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| health     | —                                                                                                                                                                                                          | the app process is alive and the crash log is clean                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ocr        | Today → **Scan a board** → **Choose photo** → Photo Picker → each of the 17 boards in `fixtures/boards`                                                                                                    | report only: every slot, the unit and the thousand toggle on Confirm vs `fixtures/boards/expected.json`, as `OCR-PASS` / `OCR-MISS` lines and `=== OCR: N matched, M missed ===`; not in the pass/fail count or the exit code; backs out of Confirm, never signs; runs after health, so a crash or ANR during it is its own OCR line                                                                                                                                                                                                                                                                          |
| approve    | staging APK → Settings shows the staging host, `/api/health` names the TEST sponsor → type a board, shop `test` → two Space key presses on the open sheet → hold → approve in the wallet (`btn_authorize`) | report only: the sheet survives the Space presses, the receipt (`screen-sealed`), the signature in the staging feed, and on devnet the chenh memo, no error, fee paid by the TEST sponsor, with two signers on Path A (one, the sponsor, on a Path B anchor), as `APPROVE-PASS` / `APPROVE-MISS` lines; never the production server; runs in both wallet legs                                                                                                                                                                                                                                                 |
| gwp-asan   | —                                                                                                                                                                                                          | report only: no `[persist.]libc.debug.gwp_asan.*.system_default` or `.*.<package>` property overrides the manifest; with the platform's GWP_ASAN compat change (135634846) forced on, Fake Wallet (the control, no `gwpAsanMode`) shows `[anon:GWP-ASan …]` mappings in `/proc/<pid>/maps` and Chênh shows none, because its `android:gwpAsanMode="never"` wins; read as root (`su 0`, userdebug images); both overrides reset afterwards (also on an interrupted run); with `E2E_NO_RESTART=1` the Chênh half is skipped (it needs a cold start); as `GWP-PASS` / `GWP-MISS` lines; runs in both wallet legs |

Output is one `PASS`/`FAIL` line per check under `=== section ===` headers, then
`=== N passed, M failed ===`; the exit code is non-zero when anything failed.

### The one rule: never approve a report on the production server

An approved transaction (Path A) or an approved report message (Path B) would put a test board into the
public production feed. The script classifies every fakewallet screen from the same UI dump it then taps,
and presses an approve button only on an authorize screen, a Sign In With Solana screen, or a sign-in
message inside the sign-in flow. On a sign request it presses **Decline** or **Simulate invalid
payloads**, nothing else. The prices typed on Confirm (150,000,000 / 152,000,000 ₫ per lượng) are a UI
test input; in the checks above they never reach the chain. Only the staging approval below signs them.

The one exception runs after the OCR section (only the report-only GWP-ASan check, which never taps the wallet, comes after it) and only with `E2E_APPROVE=1` and a staging APK (`E2E_STAGING_APK`, built in CI
with `EXPO_PUBLIC_API_BASE=https://chenh-api-staging.vercel.app`). The script installs it, reads
`Server: chenh-api-staging.vercel.app` in Settings, checks that the host's `/api/health` names the TEST
sponsor `F4qfk7Pw1kowxeKMBpkhfEc7BsiyHjHxNRnq64VvnLpX`, and only then approves one typed board. The shop
field is typed one lowercase letter at a time (`test`), so the server marks the report `test: true` and leaves
it out of consensus; the script refuses to approve unless the field holds the word test (any case), the same
rule the server's `TEST_SHOP` uses. Before the hold it presses Space twice on the open sheet: the sheet must
stay open (its backdrop is touch-only; in run 47518598420 adb's typed keys left touch mode, focus fell on the
backdrop and a Space closed the sheet). It waits for the receipt, finds the signature in the staging feed, and
reads the transaction on devnet: the chenh memo, no error, paid by the TEST sponsor, with two signers on Path A,
or only the sponsor if the app fell back to a signed message (Path B anchor). A transaction paid by the
production sponsor is an `APPROVE-MISS`. Both wallet legs run it, so a CI run approves up to two test boards.
These `APPROVE-PASS` / `APPROVE-MISS` lines never change the exit code. The staging server has its own sponsor,
so its feed never mixes with production's. First full pass: run
[47531887225](https://github.com/duongnq2798/chenh/actions/runs/47531887225), 6 of 6 approve lines in both legs,
each a Path A transaction with two signers paid by the TEST sponsor. The demo recording (below) approves one report
per leg through the same guard ([`lib/approve.sh`](lib/approve.sh)) and the same checks.

### GWP-ASan stays off

Run 47538455075 lost a cold start to a native crash inside Android's GWP-ASan sampler (a frame-pointer walk from
`libhermesvm.so` on a Hermes fiber stack), so the app sets `android:gwpAsanMode="never"`
([`plugins/with-gwp-asan-off.ts`](../plugins/with-gwp-asan-off.ts)). Android 14+ samples only about 1 in 128
launches, so a green run alone proves nothing. The last section forces GWP-ASan on with the platform's `GWP_ASAN`
compat change (`am compat enable 135634846 <package>`, accepted for any app on userdebug images), which the
framework consults only when the manifest leaves the attribute out, and reads `/proc/<pid>/maps` as root: Fake
Wallet, the control, must show `[anon:GWP-ASan …]` mappings and Chênh none. In CI that Chênh is the staging APK,
installed for the approve section; the release APK carries the same setting. The build job separately fails unless
both APKs' compiled manifests say `never` (`aapt2 dump xmltree`). First pass: run
[47555282739](https://github.com/duongnq2798/chenh/actions/runs/47555282739), 3 of 3 `GWP-PASS` lines in both legs
(Fake Wallet 10 and 8 mappings, Chênh 0). Release v0.3.1 is the first release with the setting.

## Demo recording (workflow_dispatch with demo=true)

Run the Android workflow by hand with **demo** ticked. It builds both APKs, skips the e2e, and films the product's
real flow on the CI emulator in two legs, `en-US` and `vi-VN` (job `demo`, [`demo-ci.sh`](demo-ci.sh) →
[`demo.sh`](demo.sh)), for the demo video and fresh README and dApp Store screenshots. It is slow on purpose:
animations on, touches shown, a clean status bar (12:00, full battery and Wi-Fi), and every important screen held
long enough to film.

What it films, in order: Today on the staging APK (the live world price, the 31-day line, `Data provided by
CoinGecko`); Settings with `Server: chenh-api-staging.vercel.app`; Connect with Seeker in Fake Wallet (CLI pin
2.3.0); a real shop board (SJC's own price page, `fixtures/boards/sjc-web-2026-12-05.png`) through Scan → Choose
photo → the Photo Picker → on-device OCR → Confirm; Result (the premium, the bars, sell-back and break-even, Show
the maths, PAXG, Gold on Solana); Sign, Fake Wallet's sign screen and the Sealed receipt; Boards on the staging
server; then the release APK: Today, Boards with the shop-website rows, and Settings with
`Server: chenh-api.vercel.app`.

It approves exactly one report per leg, and only on the staging server: the approve button is pressed only by
`w_approve_report` ([`lib/approve.sh`](lib/approve.sh), shared with the approve section above), only after the run
has read the staging host in the app's Settings and `/api/health` there has named the TEST sponsor on devnet, and
only with the shop name `test`, typed and checked as in the approve section. Right after that step the guard shuts
for the rest of the run and any wallet screen is declined. The release APK part only reads: it starts from fresh app
data (`pm clear`, so the staging session and receipt do not show there), never signs in, never opens the sign sheet
and approves nothing. Afterwards the run checks that the staging feed and devnet show the report (two signers, the
chenh memo, paid by the TEST sponsor) and that the production feed does not; a fee paid by the production sponsor or
the report in the production feed is a `DEMO-SAFETY` line and fails the job. Otherwise every finding is a
`DEMO-PASS` / `DEMO-MISS` line and the job stays green.

The outputs are in the artifact `demo-<locale>` (`e2e-out/demo/`): `rec-N.mp4` (170 s segments, 12 Mbps),
`recs.tsv` (each segment's start in the device clock, in ms), `beats.tsv` (`NAME`, device ms, note: one line per
moment worth cutting to), `shots/NN-NAME.png` (a settled screenshot per beat), `miss/` (screen and UI dump at each
miss), `demo-signature.txt`, `demo.log` and `logcat.txt`. A beat's place in a recording is its time minus that
segment's start (screenrecord takes a moment to start, so allow a fraction of a second). For `vi-VN` the log says
how the language was set: the app's per-app language, the system language, or the app's own Settings; if none took,
the leg runs in English and says so.

## Setup

An Android emulator, the app installed on it, and a wallet app to talk to.

**1. Emulator and app.** `npm run android` builds, installs and starts the dev server. Leave it
running: a dev client cannot reload its JavaScript without it. With a dev client, set
`E2E_NO_RESTART=1` so the script does not force-stop the app (a cold start would land on the dev
launcher); a release APK needs nothing.

**2. Install fakewallet.** The tests drive
[fakewallet](https://github.com/solana-mobile/mobile-wallet-adapter), a wallet built for testing. CI uses
the v2.2.1 release; the selectors are checked against that version's layouts:

```bash
gh release download v2.2.1 -R solana-mobile/mobile-wallet-adapter -p fakewallet-v1-release.apk
adb install -r -g fakewallet-v1-release.apk
```

**3. One wallet at a time.** With two wallets installed Android raises a chooser, and the detour is
slow enough that the association times out before anyone picks. Disable the others for the run:

```bash
adb shell pm disable-user --user 0 com.solflare.mobile   # adb shell pm enable ... to restore
```

**4. Internet.** Today, sign-in and signing call the Chênh server; give the emulator a network.

Environment: `ADB` or `ANDROID_HOME` (else `adb` on `PATH`), `APP` (default: the package in `app.json`),
`ANDROID_SERIAL` to pin a device, `E2E_SHOTS=<dir>` for a screenshot per step (failures also save the UI
dump there), `E2E_NO_RESTART=1` as above.

## Why fakewallet

A shipping wallet makes these tests worse in every way. It wants a passcode, its approvals are slide
gestures, it warns about unrecognised origins, and it cannot be made to fail on demand. fakewallet has
none of that, and it exposes buttons that force specific failures:

| Screen (v2.2.1)     | Buttons the script uses                                                                             |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| Sign In With Solana | `btn_sign_in`, `btn_decline`, `btn_simulate_internal_error`                                         |
| Authorize dapp      | `btn_authorize`, `btn_decline`, `btn_simulate_internal_error`                                       |
| Sign transaction(s) | `btn_decline`, `btn_simulate_invalid_payloads` — `btn_authorize` only in the staging approval above |

Both the sign-in and the authorize screen use the root id `authorize`; the script tells them apart by
their buttons. The sign screen's `text_sign_payloads` says whether a transaction or a message is asked.

Those failure paths are the point. The happy path breaks loudly; a swallowed rejection or an unhandled
promise is what actually ships. Every failure test asserts three things — the app stays signed out, it
tells the user something went wrong, and it does not leak an unhandled rejection (LogBox ids in a dev
build; the crash log in a release build).

fakewallet needs no SOL: its account is empty and the sponsor pays every fee. No report is approved on the
production server, so nothing is sent there. The staging approval is a devnet transaction paid by the TEST
sponsor, which needs devnet SOL (`/api/health` shows `sponsorLamports`); without it the approval ends in
`APPROVE-MISS`.

## How it finds things

Every element is located through `uiautomator dump` and tapped at the centre of its reported bounds. No
coordinates are hardcoded, so the tests survive a different screen size or density. React Native 0.88
exposes a `testID` as the Android resource-id (`ReactAccessibilityDelegate` sets `viewIdResourceName`), so
app elements are matched as `resource-id="<testID>"`; fakewallet's as `id/<name>"`. Off-screen nodes are
not in a dump, so the script scrolls until the element is on screen before tapping it. Long presses are
`adb shell input swipe x y x y 900`.

Dump a screen yourself to find a selector:

```bash
adb shell uiautomator dump /sdcard/ui.xml && adb shell cat /sdcard/ui.xml
```

When a dump looks empty, check the byte count before concluding the screen is unreadable. Grepping only
for `text=` misses screens that are rich in `resource-id` and have almost no text.

## Timing

Waits are generous because the CI emulator is slow and the server's first answers can take 10–20 s:
60 s for the world price and the comparison, 120 s for a sign-in (nonce, wallet, verify and the Seeker
check on mainnet), 75 s for the wallet to be asked to sign (the server builds the transaction first).

Two windows close faster than you would expect, and both look like unrelated failures:

- **The association expires while the wallet is locked.** Unlock the wallet before starting a flow,
  not after the app asks for it.
- **A transaction's blockhash expires in well under a minute.** Anything that screenshots, thinks,
  then taps will miss it.

This is why the tests are a script rather than a person clicking, and why each wallet answer is tapped
from the dump that identified the screen, without pausing in between.
