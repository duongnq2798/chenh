#!/usr/bin/env bash
#
# The demo film: the real Chênh flow on the CI emulator, slow and deliberate, every important screen held long enough
# to film, for the demo video and fresh README / dApp Store screenshots.
#
#   bash e2e/demo-ci.sh     (CI: workflow_dispatch with demo=true; sets the emulator up, records, then runs this)
#   bash e2e/demo.sh        (by hand: an emulator with Fake Wallet and chenh-staging.apk installed, chenh.apk in the
#                            repo root for the release part; nothing is recorded unless you record it)
#
# What it films, in order:
#   a  Today on the staging APK: the live world price, then the 31-day line and "Data provided by CoinGecko"
#   b  Settings: "Server: chenh-api-staging.vercel.app", and that host's /api/health names the TEST sponsor on devnet
#   c  Connect with Seeker -> Fake Wallet (authorize, Sign In With Solana) -> the header shows the address
#   d  a real shop board (SJC's own price page, e2e/fixtures/boards/sjc-web-2026-12-05.png): Scan a board -> Choose
#      photo -> the Photo Picker -> on-device OCR -> Confirm with the chips and slots filled
#   e  Looks right -> Result: the premium, the comparison bars, sell-back and break-even, Show the maths, PAXG, Gold on
#      Solana
#   f  Sign: shop name test, hold, Fake Wallet signs, the Sealed receipt; then the staging feed and devnet are read
#   g  (nothing on screen) the approve guard shuts: from here every wallet screen is declined
#   h  Boards on the staging server
#   i  the release APK installed over it (production server, a fresh app): Today, Boards with the shop-website rows,
#      Settings showing "Server: chenh-api.vercel.app"; read only
#   j  the end
#
# THE ONE RULE of e2e/fakewallet.sh holds here. A report sign request is approved only by w_approve_report
# (e2e/lib/approve.sh), which needs APPROVE_HOST_OK=1, and step b sets that only after reading the staging host in the
# running app's Settings AND reading the TEST sponsor on devnet (not the production sponsor) from that host's
# /api/health, exactly as the "approve on the test server" section does. Exactly one report is approved, with the
# shop name test, typed one lowercase letter at a time as that section does, so the server marks it test: true and
# keeps it out of consensus. Right after step f, on every path, APPROVE_HOST_OK goes back to 0 and every approve helper
# is replaced by a refusal; any wallet screen after that is declined. The release APK is never signed in, its sign
# sheet is never opened and nothing is approved on it.
#
# Output in $DEMO_OUT (default e2e-out/demo):
#   beats.tsv            NAME<TAB>device epoch ms<TAB>note, one line per beat, in the device clock that recs.tsv's
#                        segment starts use (e2e/lib/film.sh); the time is when the screen reached that state
#   shots/NN-NAME.png    a screenshot per beat, taken once two captures in a row are identical (the screen settled)
#   miss/                the screen and the UI dump at each DEMO-MISS
#   demo-signature.txt   the approved report's signature
# Lines: DEMO-PASS / DEMO-MISS (report only: the exit code stays 0), DEMO-SAFETY (a guard tripped: exit 3). Exit 1
# only from the preflight, when there is no adb, device, Fake Wallet or app to film.
#
# Environment: ADB / ANDROID_HOME / APP / ANDROID_SERIAL as for e2e/fakewallet.sh; DEMO_OUT; DEMO_LOCALE (en-US);
# DEMO_LOCALE_WAY (how demo-ci.sh set the language: device | per-app | system | in-app | english); DEMO_RELEASE_APK
# (chenh.apk); DEV_MS_CMD / DEV_MS_NOTE (the device clock command demo-ci.sh found).
set -uo pipefail

# The way demo-ci.sh set the language, read before any library is sourced (e2e/lib/film.sh keeps a value passed in).
DEMO_LOCALE_WAY="${DEMO_LOCALE_WAY:-unknown}"
E2E_LIB=1
# The helpers, e2e/lib/ocr.sh and e2e/lib/approve.sh; no adb command, no test. It leaves the shell in the repo root.
# shellcheck source=e2e/fakewallet.sh
. "$(dirname "$0")/fakewallet.sh"
# shellcheck source=e2e/lib/film.sh
. e2e/lib/film.sh

DEMO_OUT="${DEMO_OUT:-e2e-out/demo}"
DEMO_LOCALE="${DEMO_LOCALE:-en-US}"
REL_APK="${DEMO_RELEASE_APK:-chenh.apk}"
PRODUCTION_HOST=chenh-api.vercel.app
# The board: SJC's own price page, 5 Dec 2026 (e2e/fixtures/boards/SOURCES.md); OCR_F is what ocr_pick / media_diag log.
BOARD=sjc-web-2026-12-05.png
OCR_F="$BOARD"
BOARD_STAGED=0
BEATS="$DEMO_OUT/beats.tsv"
DEMO_TMP=""

SIGNED_IN=0; ADDR=""; CONFIRM_OK=0; RESULT_OK=0; SIG=""; CHECKS_PID=""
D_PASS=0; D_MISS=0; SAFETY=0; BEAT_N=0; MISS_N=0

# ---------------------------------------------------------------------------------------------- report

clean() { printf '%s' "$1" | tr '\t\r\n' '   '; }
dpass() { echo "  DEMO-PASS   $1"; D_PASS=$((D_PASS + 1)); }
# A miss, with the screen and the UI dump kept in miss/ (never inside a while-read loop: adb would eat its input).
dmiss() {
  echo "  DEMO-MISS   $1"; D_MISS=$((D_MISS + 1)); MISS_N=$((MISS_N + 1))
  local base
  base="$DEMO_OUT/miss/$(printf '%02d' "$MISS_N")-$(slug "$1")"
  $ADB exec-out screencap -p > "$base.png" 2>/dev/null || true
  [ -s "$SNAP" ] && cp "$SNAP" "$base.xml" 2>/dev/null
  return 0
}
dmiss_log() { echo "  DEMO-MISS   $1"; D_MISS=$((D_MISS + 1)); }
# A safety guard tripped: say so, shut the approve guard, and exit 3 at the end.
dsafety() { echo "  DEMO-SAFETY   $1"; SAFETY=1; APPROVE_HOST_OK=0; }

# --------------------------------------------------------------------------------------------- beats

# A beat: its device time now, then a screenshot once the screen has settled.
beat() {  # name [note]
  local name="$1" note ms
  note=$(clean "${2:-}")
  ms=$(dev_ms)
  [ -n "$DEV_MS_NOTE" ] && note="${note:+$note; }$DEV_MS_NOTE"
  printf '%s\t%s\t%s\n' "$name" "$ms" "$note" >> "$BEATS"
  settle_shot "$name"
  echo "  BEAT   $(printf '%02d' "$BEAT_N") $name ($ms)${note:+ -- $note}"
}
# A beat that cannot wait for the screen to settle (a spinner, a hold in progress): the screenshot is taken at once.
beat_now() {  # name [note]
  local name="$1" note ms
  note=$(clean "${2:-}")
  ms=$(dev_ms)
  [ -n "$DEV_MS_NOTE" ] && note="${note:+$note; }$DEV_MS_NOTE"
  printf '%s\t%s\t%s\n' "$name" "$ms" "$note" >> "$BEATS"
  shot_now "$name"
  echo "  BEAT   $(printf '%02d' "$BEAT_N") $name ($ms)${note:+ -- $note}"
}
# A time in beats.tsv with no screenshot (a cold start, the start of a hold).
mark() {  # name [note]
  local note ms
  note=$(clean "${2:-}")
  ms=$(dev_ms)
  [ -n "$DEV_MS_NOTE" ] && note="${note:+$note; }$DEV_MS_NOTE"
  printf '%s\t%s\t%s\n' "$1" "$ms" "${note:+$note; }no screenshot" >> "$BEATS"
}
# The next screenshot's file (BEAT_N counts them; not in a $(...) subshell, which would lose the count).
next_shot() { BEAT_N=$((BEAT_N + 1)); SHOT_FILE=$(printf '%s/shots/%02d-%s.png' "$DEMO_OUT" "$BEAT_N" "$(slug "$1")"); }
shot_now() { next_shot "$1"; $ADB exec-out screencap -p > "$SHOT_FILE" 2>/dev/null || true; }
# Two captures 0.6 s apart until they are the same image (at most four), so no transition is caught halfway.
settle_shot() {  # name
  local out a="$DEMO_TMP/a.png" b="$DEMO_TMP/b.png" i
  next_shot "$1"
  out="$SHOT_FILE"
  sleep 1
  $ADB exec-out screencap -p > "$a" 2>/dev/null
  for i in 1 2 3; do
    sleep 0.6
    $ADB exec-out screencap -p > "$b" 2>/dev/null
    if [ -s "$b" ] && cmp -s "$a" "$b"; then break; fi
    mv -f "$b" "$a"
  done
  if [ -s "$b" ]; then mv -f "$b" "$out"; else mv -f "$a" "$out" 2>/dev/null; fi
}
dwell() { sleep "$1"; }

# --------------------------------------------------------------------------------------------- film pace

# Every scroll in the library (find_scroll, to_tabs, ...) becomes a slow, short drag: shorter and slower than the
# e2e's, from the same points, so find_scroll's logic is unchanged and the film never jumps.
swipe_up()   { $ADB shell input swipe $((W/2)) $((H*66/100)) $((W/2)) $((H*42/100)) 1100; sleep 1.2; }
swipe_down() { $ADB shell input swipe $((W/2)) $((H*42/100)) $((W/2)) $((H*66/100)) 1100; sleep 1.2; }
nudge_up()   { $ADB shell input swipe $((W/2)) $((H*58/100)) $((W/2)) $((H*48/100)) 700; sleep 1; }
nudge_down() { $ADB shell input swipe $((W/2)) $((H*48/100)) $((W/2)) $((H*58/100)) 700; sleep 1; }

# Scroll one way only (down: further into the screen; up: back toward its top) until the node is on screen, well
# inside the frame. Falls back to find_scroll (both ways) when it runs out of swipes. Leaves the dump current.
seek() {  # pattern down|up [max_swipes]
  local pat="$1" dir="$2" max="${3:-10}" n=0 fix=0 xy cy
  while :; do
    snap || true
    if hasg "$pat"; then
      xy=$(center_of "$pat") || return 0
      cy=${xy#* }
      # Not too close to the top either, but only as close as find_scroll allows: a drag down at the top of Today,
      # Result or Boards is a pull to refresh.
      if   [ "$cy" -gt $((H*72/100)) ] && [ "$fix" -lt 3 ]; then nudge_up;   fix=$((fix + 1)); continue
      elif [ "$cy" -lt $((H*12/100)) ] && [ "$fix" -lt 3 ]; then nudge_down; fix=$((fix + 1)); continue
      fi
      return 0
    fi
    [ "$n" -ge "$max" ] && break
    if [ "$dir" = down ]; then swipe_up; else swipe_down; fi
    n=$((n + 1))
  done
  find_scroll "$pat" 4
}

# Settings -> "Server: <host>" (lib/i18n-strings.ts settings.server), in English or in Vietnamese, for exactly that host.
server_line_is() { [ "$2" = "Server: $1" ] || [ "$2" = "Máy chủ: $1" ]; }

# ------------------------------------------------------------------------------------------ the guard

# From step g on: whatever wallet screen is up is declined (Back if it has no Decline), never approved.
decline_wallet() {
  in_wallet || return 0
  w_screen
  tap_cur 'id/btn_decline"' >/dev/null 2>&1 || key 4
  note "(a wallet screen ($W_SCREEN) came up after the report step; declined)"
  settle_after_wallet >/dev/null 2>&1 || { key 4; app_front; }
}

# Step g. The guard shuts and every approve helper becomes a refusal for the rest of the run.
lock_approvals() {
  APPROVE_HOST_OK=0
  w_approve_report() { return 9; }
  sign_and_approve() { return 9; }
  demo_sign_and_approve() { return 9; }
  w_approve() { return 9; }
  approve_sign_in() { note "(refused: no wallet approval after the report step)"; return 3; }
}

# Hold to sign for 1500 ms, film the wallet's sign screen for about 2 s, then approve it through w_approve_report
# (APPROVE_HOST_OK=1 or it refuses). The same loop as sign_and_approve otherwise: an authorize screen is a re-connect
# (it signs nothing), a Sign In With Solana screen here is declined, and a rebuilt transaction (the first one's
# blockhash expired) is approved without the pause. Sets SIGN_SCREEN (sign_tx = Path A, sign_msg = Path B) or none.
demo_sign_and_approve() {
  local end xy hp filmed=0
  SIGN_SCREEN=none
  wait_for "$(rid sign-hold)" 10 || return 1
  xy=$(center_of "$(rid sign-hold)") || return 1
  mark hold-start "hold to sign, 1500 ms: the finger goes down"
  # shellcheck disable=SC2086 # "x y" is two arguments on purpose
  $ADB shell input swipe $xy $xy 1500 &
  hp=$!
  # The seal fills in motion.holdToSealMs (600 ms, constants/theme.ts), then shows the busy "Preparing" state. 0.2 s
  # here, plus adb starting the touch and beat_now reading the clock first, puts the capture about 0.3 s into the hold.
  sleep 0.2
  beat_now hold "mid-hold: the seal filling, about 0.3 s in (show_touches puts a dot under the finger)"
  wait "$hp" 2>/dev/null
  end=$(( SECONDS + 90 ))
  while [ "$SECONDS" -lt "$end" ]; do
    if in_wallet; then
      w_screen
      case "$W_SCREEN" in
        sign_tx|sign_msg)
          SIGN_SCREEN=$W_SCREEN
          if [ "$filmed" = 0 ]; then
            filmed=1
            beat wallet-sign "Fake Wallet: $W_SCREEN"
            sleep 1
            # Tap from a dump that classified this very screen, as every wallet tap in fakewallet.sh does.
            w_screen
            case "$W_SCREEN" in sign_tx|sign_msg) ;; *) continue ;; esac
          fi
          w_approve_report || { tap_cur 'id/btn_decline"'; settle_after_wallet; return 9; }
          settle_after_wallet || { key 4; app_front; }
          end=$(( SECONDS + 60 )); continue ;;
        authorize) w_approve || true; settle_after_wallet || true ;;
        signin) tap_cur 'id/btn_decline"'; settle_after_wallet || true; return 1 ;;
        *) sleep 1 ;;
      esac
      continue
    fi
    snap || { sleep 1; continue; }
    if [ "$SIGN_SCREEN" != none ] && { hasg "$SEALED_RE" || has_id sign-failed || has_id sign-pending; }; then return 0; fi
    if [ "$SIGN_SCREEN" = none ] && { has_id sign-failed || has_id sign-declined; }; then return 0; fi
    sleep 1
  done
  [ "$SIGN_SCREEN" != none ]
}

# The approved report, read back from outside the app (no adb, so it can run while the film goes on). One line per
# finding: PASS|..., MISS|... or SAFETY|... (a fee payer equal to the production sponsor).
tx_facts() {  # signature
  curl -fsS --max-time 20 https://api.devnet.solana.com -H 'content-type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"getTransaction\",\"params\":[\"$1\",{\"encoding\":\"json\",\"maxSupportedTransactionVersion\":0,\"commitment\":\"confirmed\"}]}" 2>/dev/null \
    | node -e '
      let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
        const r = JSON.parse(s || "{}").result
        if (!r) return console.log("not found")
        const memo = (r.meta.logMessages || []).find((l) => /chenh:v1/.test(l)) ? "chenh memo" : "no chenh memo"
        const payer = r.transaction.message.accountKeys[0]
        console.log(`${r.transaction.message.header.numRequiredSignatures} signers, ${memo}, err ${JSON.stringify(r.meta.err)}, payer ${payer}`)
      })' 2>/dev/null
}
report_checks() {  # signature sign-screen
  local sig="$1" screen="$2" end n=0 feed=0 facts="" i body
  end=$(( SECONDS + 120 ))
  while [ "$SECONDS" -lt "$end" ]; do
    n=$((n + 1))
    # A fresh query each time: the CDN caches each URL for a while. Read whole, then matched (no pipe for SIGPIPE).
    body=$(curl -fsS --max-time 20 "https://$STAGING_HOST/api/feed?limit=$((20 + n % 20))" 2>/dev/null)
    case "$body" in *"$sig"*) feed=1; break ;; esac
    sleep 10
  done
  if [ "$feed" = 1 ]; then echo "PASS|the staging feed lists $sig"; else echo "MISS|the staging feed did not list $sig within 120 s"; fi
  for i in 1 2 3 4 5 6; do
    facts=$(tx_facts "$sig")
    [ -n "$facts" ] && [ "$facts" != "not found" ] && break
    sleep 10
  done
  case "$facts" in
    *"payer $PRODUCTION_SPONSOR") echo "SAFETY|devnet: PAID BY THE PRODUCTION SPONSOR ($facts)" ;;
    "2 signers, chenh memo, err null, payer $TEST_SPONSOR") echo "PASS|devnet: $facts" ;;
    "1 signers, chenh memo, err null, payer $TEST_SPONSOR")
      if [ "$screen" = sign_msg ]; then echo "PASS|devnet (Path B anchor): $facts"; else echo "MISS|devnet: $facts"; fi ;;
    *) echo "MISS|devnet: ${facts:-no answer}" ;;
  esac
}
finish_checks() {
  local kind msg
  [ -n "$CHECKS_PID" ] || return 0
  wait "$CHECKS_PID" 2>/dev/null
  while IFS='|' read -r kind msg; do
    case "$kind" in
      PASS) dpass "$msg" ;;
      SAFETY) dsafety "$msg" ;;
      *) dmiss_log "$msg" ;;
    esac
  done < "$DEMO_TMP/checks.txt"
}

# ------------------------------------------------------------------------------------------------ steps

step_today() {
  local per="" fetched="" attr=""
  echo
  echo "=== a. Today (staging APK) ==="
  $ADB shell am force-stop "$APP" >/dev/null 2>&1
  sleep 1
  mark launch "cold start of the staging APK"
  app_front
  if ! wait_for "$(rid screen-today)" 60; then dmiss "Today did not render within 60 s"; return 1; fi
  price_state 60 || true
  if has_id today-price-error; then
    note "(first answer: $(text_near "$(rid today-price-error)"); retrying once)"
    tap_cur "$(rid today-price-error-retry)" && sleep 3 && price_state 45 || true
  fi
  snap
  if has_id today-price && ! has_id today-price-loading; then
    per=$(attr_of "$(rid today-per-luong)" content-desc)
    fetched=$(text_near "$(rid today-fetched)")
    dpass "Today: the live world price ($per; $fetched)"
  else
    dmiss "Today: no live world price ($(text_near "$(rid 'today-price-(error|offline|expired)')"))"
  fi
  dwell 6
  beat today "${per:-no live price}"
  # The 31-day line sits on the price board on a tall screen, on its own board under "Scan a board" on a short one;
  # "Data provided by CoinGecko" is right under whichever board carries it.
  if seek "$(rid 'today-sparkline|today-sparkline-error')" down 4; then
    has_id today-sparkline || dmiss "Today: no 31-day line ($(text_near "$(rid today-sparkline-error)"))"
    if seek "$(rid 'today-history-attribution-coingecko|attribution-coingecko')" down 3; then
      attr=$(text_near "$(rid 'today-history-attribution-coingecko|attribution-coingecko')")
      has_id 'today-sparkline|today-sparkline-error' || nudge_down
      dpass "Today: the 31-day line and the attribution ($attr)"
    else
      dmiss "Today: no CoinGecko attribution under the 31-day line"
    fi
    dwell 3
    beat today-chart "${attr:-no attribution}"
    dwell 2
  else
    dmiss "Today: neither the 31-day line nor its error"
  fi
  seek "$(rid 'today-price|today-price-loading')" up 6 >/dev/null || true
  dwell 2
}

step_settings_staging() {
  local line="" sponsor=""
  echo
  echo "=== b. Settings: the staging server ==="
  APPROVE_HOST_OK=0
  go_tab settings || { dmiss "the Settings tab is not reachable; nothing will be approved"; return 1; }
  dwell 2
  seek "$(rid settings-server)" down 14 && line=$(text_near "$(rid settings-server)")
  # The feed a report lands in is the sponsor's devnet history, not the host's: the host must also report the TEST
  # sponsor (the same rule as the approve section and server/scripts/smoke.ts, pinned to the address).
  sponsor=$(curl -fsS --max-time 30 "https://$STAGING_HOST/api/health" 2>/dev/null \
    | node -e 'let s="";process.stdin.on("data",(d)=>(s+=d)).on("end",()=>{try{const h=JSON.parse(s);console.log(`${h.sponsor||""} ${h.cluster||""}`)}catch{console.log("")}})')
  if server_line_is "$STAGING_HOST" "$line"; then
    if [ "$sponsor" = "$TEST_SPONSOR devnet" ] && [ "${sponsor%% *}" != "$PRODUCTION_SPONSOR" ] \
       && [ "$TEST_SPONSOR" != "$PRODUCTION_SPONSOR" ]; then
      APPROVE_HOST_OK=1
      dpass "the app talks to the test server ($line; /api/health: TEST sponsor on devnet)"
    else
      dmiss "sponsor check: $STAGING_HOST reports '${sponsor:-nothing}', not the TEST sponsor on devnet; nothing will be approved"
    fi
  else
    dmiss "host check: Settings reads '${line:-nothing}', not $STAGING_HOST; nothing will be approved"
  fi
  dwell 1
  beat settings-staging "${line:-no server line}"
  dwell 2
}

step_connect() {
  local rc chip
  echo
  echo "=== c. Connect with Seeker ==="
  go_tab today || { dmiss "Today is not reachable"; return 1; }
  snap
  if has_id account-chip; then
    ADDR=$(attr_of "$(rid account-chip)" content-desc | grep -oE "$ADDR_RE" | head -1)
    SIGNED_IN=1
    dpass "already signed in ($ADDR)"
    beat signed-in "$ADDR"
    return 0
  fi
  has_id account-connect || { dmiss "no Connect with Seeker in the header"; return 1; }
  dwell 2
  tap_cur "$(rid account-connect)"
  if ! wait_wallet_screen 'signin|authorize|sign_msg' 60; then
    # A freshly booted emulator can lose a tap: once more, only when the wallet never opened and nothing went wrong.
    app_in_front || app_front
    snap
    if has_id account-connect && ! has_id account-chip && ! has_id session-error; then
      note "(the wallet did not open on the first tap; tapping Connect once more)"
      tap_cur "$(rid account-connect)"
      wait_wallet_screen 'signin|authorize|sign_msg' 60 || true
    fi
  fi
  [ "$W_SCREEN" != none ] && beat connect "Fake Wallet: $W_SCREEN"
  approve_sign_in; rc=$?
  case $rc in
    0) snap
       chip=$(attr_of "$(rid account-chip)" content-desc)
       ADDR=$(echo "$chip" | grep -oE "$ADDR_RE" | head -1)
       if [ -n "$ADDR" ]; then
         SIGNED_IN=1; dpass "signed in (wallet:${WALLET_STEPS}; header shows $ADDR)"
       else
         dmiss "header chip without an address ('$chip')"
       fi ;;
    2) dmiss "the app reported a sign-in failure: ${SIGNIN_ERR:-no text}"; snap; sc_card && sc_close ;;
    3) dmiss "the wallet asked for something other than authorize / sign-in (declined)" ;;
    4) dmiss "the wallet never opened" ;;
    *) dmiss "no account in the header after 120 s (wallet:${WALLET_STEPS:- none})" ;;
  esac
  if [ "$SIGNED_IN" = 1 ]; then dwell 2; beat signed-in "$ADDR"; dwell 2; fi
}

step_scan() {
  local end n desc v want_b want_s got_b got_s
  echo
  echo "=== d. A real board: Scan -> Choose photo -> Photo Picker -> OCR -> Confirm ==="
  if [ "$BOARD_STAGED" != 1 ]; then
    if ocr_stage "$BOARD"; then BOARD_STAGED=1; else
      dmiss "MediaStore never published $BOARD, so the picker cannot show it"; return 1
    fi
  fi
  go_tab today || { dmiss "Today is not reachable"; return 1; }
  if ! { seek "$(rid today-scan)" down 4 && tap_cur "$(rid today-scan)"; }; then dmiss "no Scan a board on Today"; return 1; fi
  wait_for "$(rid screen-scan)" 20 || { dmiss "the Scan screen did not open"; return 1; }
  beat scan
  dwell 3
  if ! { seek "$(rid scan-choose-photo)" down 4 && tap_cur "$(rid scan-choose-photo)"; }; then
    dmiss "no Choose photo on Scan"; return 1
  fi
  end=$(( SECONDS + 25 ))
  while [ "$SECONDS" -lt "$end" ]; do
    if ! app_in_front; then snap && hasg "$PICKER_RE" && break; fi
    sleep 1
  done
  if ! hasg "$PICKER_RE"; then dmiss "no Photo Picker opened (front: $(top_resumed))"; app_in_front || key 4; return 1; fi
  if ! wait_for "$PICK_ITEM_RE" 15; then
    dmiss "the Photo Picker shows no thumbnail"
    media_diag "$BOARD"
    key 4; return 1
  fi
  n=$(grep -cE "$PICK_ITEM_RE" "$SNAP")
  [ "$n" -gt 1 ] && note "(the picker shows $n images; tapping the first, the newest)"
  beat picker
  dwell 2
  snap
  tap_cur "$PICK_ITEM_RE" || { dmiss "could not tap the thumbnail"; key 4; return 1; }
  sleep 2
  # Single-select pickers return at once; a multi-select one needs its Add / Done button.
  if ! app_in_front; then
    snap
    tap_cur 'resource-id="[^"]*:id/button_add"' >/dev/null 2>&1 \
      || tap_cur 'text="(Add|ADD|Done|DONE|Select|SELECT)"' >/dev/null 2>&1 || true
  fi
  if wait_for "$(rid 'scan-reading|screen-confirm|scan-no-numbers|scan-error')" 30 && has_id scan-reading; then
    beat_now reading "on-device OCR (ML Kit)"
  fi
  # On-device OCR on a software-rendered emulator is slow; ML Kit's first run also loads its model.
  if ! wait_for "$(rid 'screen-confirm|scan-no-numbers|scan-error')" 90; then
    dmiss "neither Confirm nor a scan result within 90 s after picking"; return 1
  fi
  if has_id scan-no-numbers; then dmiss "OCR found no numbers on $BOARD"; dwell 3; return 1; fi
  if has_id scan-error; then dmiss "the app could not read the photo: $(text_near "$(rid scan-error)")"; dwell 3; return 1; fi
  # Looks right waits for the photo's fingerprint as well as a complete row.
  end=$(( SECONDS + 30 ))
  while [ "$SECONDS" -lt "$end" ]; do
    snap && [ "$(attr_of "$(rid confirm-looks-right)" enabled)" = true ] && break
    sleep 1
  done
  [ "$(attr_of "$(rid confirm-looks-right)" enabled)" = true ] && CONFIRM_OK=1
  dwell 1
  beat confirm "$BOARD read on the phone"
  dwell 6
  # Slowly through the slots and the unit, reading the SJC row against expected.json.
  want_b=$(node -p "require('./$OCR_DIR/expected.json').boards.find((b) => b.file === '$BOARD').rows.sjc.b" 2>/dev/null)
  want_s=$(node -p "require('./$OCR_DIR/expected.json').boards.find((b) => b.file === '$BOARD').rows.sjc.s" 2>/dev/null)
  got_b=""; got_s=""
  if seek "$(rid slot-sjc-b)" down 8; then
    desc=$(attr_of "$(rid slot-sjc-b)" content-desc)
    got_b=$(printf '%s' "$desc" | grep -oE '[0-9]{1,3}([.,][0-9]{3})+' | tail -1 | tr -d '.,')
    desc=$(attr_of "$(rid slot-sjc-s)" content-desc)
    got_s=$(printf '%s' "$desc" | grep -oE '[0-9]{1,3}([.,][0-9]{3})+' | tail -1 | tr -d '.,')
    dwell 2
  fi
  if [ -n "$got_b" ] && [ "$got_b" = "$want_b" ] && [ "$got_s" = "$want_s" ]; then
    dpass "Confirm: OCR filled SJC Mua vào $(grp "$got_b"), Bán ra $(grp "$got_s") (as on the board)"
  else
    dmiss_log "Confirm: SJC row reads '${got_b:-nothing}' / '${got_s:-nothing}', the board says $want_b / $want_s"
  fi
  seek "$(rid 'slot-nhan9999-s|slot-nhan9999-b')" down 4 >/dev/null && dwell 2
  seek "$(rid 'confirm-unit-luong|confirm-unit-chi')" down 6 >/dev/null && dwell 3
  if [ "$CONFIRM_OK" = 1 ]; then dpass "Confirm: Looks right is enabled"; else dmiss "Confirm: Looks right stayed disabled"; fi
  seek "$(rid confirm-hint)" up 12 >/dev/null || true
  dwell 2
}

step_result() {
  local words="" amount="" sell="" even="" paxg="" end
  echo
  echo "=== e. Looks right -> Result ==="
  [ "$CONFIRM_OK" = 1 ] || { dmiss "precondition: no confirmed board"; return 1; }
  snap
  tap_cur "$(rid confirm-looks-right)" || { dmiss "could not tap Looks right"; return 1; }
  wait_for "$(rid 'screen-result|sign-open')" 30 || { dmiss "no Result after Looks right"; return 1; }
  RESULT_OK=1
  # The board shows at once; the comparison waits for the world price.
  wait_gone "$(rid result-world-loading)" 60 || true
  end=$(( SECONDS + 10 ))
  while [ "$SECONDS" -lt "$end" ]; do snap && has_id 'result-premium-words|result-world-error|result-world-offline' && break; sleep 1; done
  if has_id result-premium-words; then
    words=$(text_near "$(rid result-premium-words)")
    amount=$(attr_of "$(rid result-premium)" content-desc)
    dpass "Result: $amount; $words"
  else
    note "(the premium line is not in the first view yet)"
  fi
  dwell 2
  beat result-top "${words:-}"
  dwell 6
  if seek "$(rid result-bars)" down 8; then
    [ -n "$words" ] || { words=$(text_near "$(rid result-premium-words)"); [ -n "$words" ] && dpass "Result: $words"; }
    dwell 1; beat result-bars; dwell 4
  else
    dmiss "Result: no comparison bars ($(text_near "$(rid 'result-world-(error|offline)')"))"
  fi
  if seek "$(rid 'result-sell-back|result-needs-both')" down 6; then
    sell=$(attr_of "$(rid result-sell-back)" content-desc)
    even=$(attr_of "$(rid result-break-even)" content-desc)
    if has_id result-sell-back; then dpass "Result: sell-back ($sell); break-even (${even:-none})"; else dmiss_log "Result: no sell-back tile (the board needs both prices)"; fi
    dwell 1; beat result-sellback "$sell"; dwell 4
  else
    dmiss "Result: no sell-back / break-even block"
  fi
  if seek "$(rid result-maths-toggle)" down 6 && tap_cur "$(rid result-maths-toggle)"; then
    sleep 2
    if seek "$(rid result-maths)" down 4; then
      dpass "Result: Show the maths opens the working"
      dwell 1; beat maths; dwell 5
    else
      dmiss "Result: Show the maths opened nothing"
    fi
  else
    dmiss "Result: no Show the maths"
  fi
  if seek "$(rid 'result-paxg-row|result-paxg-attribution-coingecko')" down 8; then
    paxg=$(text_near "$(rid result-paxg-row-value)")
    dpass "Result: the PAXG row ($paxg)"
    dwell 1; beat result-paxg "$paxg"; dwell 4
  else
    dmiss "Result: no PAXG row (cross[] had no PAXG price)"
  fi
  if seek "$(rid 'result-solana|result-solana-(loading|error|none)')" down 8; then
    if has_id result-solana; then
      dpass "Result: Gold on Solana"
      dwell 1; beat gold-on-solana; dwell 3
      nudge_up; nudge_up; dwell 3
    else
      dmiss "Result: Gold on Solana is not there ($(text_near "$(rid 'result-solana-(loading|error|none)')"))"
    fi
  else
    dmiss "Result: no Gold on Solana block"
  fi
  # Back to the top; the Sign button sits in the sticky footer all along.
  seek "$(rid 'result-gap|result-premium|result-board-prices')" up 16 >/dev/null || true
  dwell 2
}

step_sign() {
  local rc shop end rcpt=""
  echo
  echo "=== f. Sign on the test server: shop test, hold, Fake Wallet, the receipt ==="
  SIGN_SCREEN=none
  if [ "$APPROVE_HOST_OK" != 1 ]; then
    dmiss "the approve guard is shut (step b did not confirm the staging host and the TEST sponsor); not signing"
    return 1
  fi
  if [ "$SIGNED_IN" != 1 ] || [ "$RESULT_OK" != 1 ]; then
    dmiss "precondition: signed in=$SIGNED_IN, result shown=$RESULT_OK; not signing"; return 1
  fi
  snap
  if ! { has_id sign-open && tap_cur "$(rid sign-open)" && wait_for "$(rid sign-hold)" 20; }; then
    dmiss "the sign sheet did not open"; return 1
  fi
  beat sign-sheet
  dwell 3
  # The shop name, exactly as the approve section types it: after the field has focus, one lowercase letter at a time,
  # no SPACE and no SHIFT; a tap on the sheet's title puts the keyboard away; never BACK (with the keyboard down, BACK
  # closes the sheet).
  if tap_cur "$(rid sign-shop)" && wait_for "$(rid sign-shop)[^>]*focused=\"true\"" 10; then
    for ch in t e s t; do
      $ADB shell input text "$ch"; sleep 1
    done
    snap
    has_id sign-sheet && tap_cur "$(rid sign-title)" && sleep 1
  else
    note "(the shop field did not take focus)"
  fi
  snap
  shop=$(attr_of "$(rid sign-shop)" text)
  note "(shop field: '$shop'; sheet $(has_id sign-sheet && echo up || echo GONE))"
  if ! has_id sign-sheet; then dmiss "the sign sheet closed before the hold; nothing is signed"; return 1; fi
  if ! printf '%s' "$shop" | grep -qiE '(^|[^[:alnum:]_])test([^[:alnum:]_]|$)'; then
    dmiss "the shop field reads '$shop', not a TEST shop; nothing is signed"
    tap_cur "$(rid sign-not-now)" >/dev/null 2>&1
    return 1
  fi
  beat shop-typed "shop: $shop"
  dwell 2
  demo_sign_and_approve; rc=$?
  case $rc in
    0) ;;
    9) dmiss "the approve guard refused the sign request; it was declined in the wallet"; return 1 ;;
    *) dmiss "the wallet never asked to sign within 90 s"; return 1 ;;
  esac
  if [ "$SIGN_SCREEN" = none ]; then
    dmiss "the flow ended before the wallet was asked: $(text_near "$(rid 'sign-(failed|declined)')")"; return 1
  fi
  end=$(( SECONDS + 120 ))
  while [ "$SECONDS" -lt "$end" ]; do
    snap || { sleep 1; continue; }
    if sc_card; then sc_close; continue; fi
    hasg "$SEALED_RE" && break
    has_id sign-failed && break
    sleep 2
  done
  if ! hasg "$SEALED_RE"; then
    dmiss "approved in the wallet ($SIGN_SCREEN) but no receipt: $(text_near "$(rid 'sign-(failed|pending)')")"; return 1
  fi
  beat sealed "approved in Fake Wallet ($SIGN_SCREEN)"
  dwell 8
  if seek "$(rid sealed-signature)" down 6; then
    SIG=$(attr_of "$(rid sealed-signature)" content-desc | grep -oE '[1-9A-HJ-NP-Za-km-z]{80,90}' | head -1)
    rcpt=$(text_near "$(rid sealed-path)")
  fi
  seek "$(rid 'sealed-explorer|sealed-confirmed-at')" down 4 >/dev/null || true
  dwell 1
  beat sealed-detail "${SIG:-signature not read}"
  dwell 4
  if [ -n "$SIG" ]; then
    printf '%s\n' "$SIG" > "$DEMO_OUT/demo-signature.txt"
    dpass "sealed ($SIGN_SCREEN): ${rcpt:-path ?}, signature $SIG"
  else
    dmiss "the receipt is shown but its signature was not read"
  fi
}

step_boards_staging() {
  echo
  echo "=== h. Boards on the staging server ==="
  decline_wallet
  snap
  # From the receipt, its own "View boards"; from anywhere else, the tab.
  if hasg "$SEALED_RE" && seek "$(rid sealed-view-boards)" down 4 && tap_cur "$(rid sealed-view-boards)"; then
    sleep 2
  else
    go_tab boards || { dmiss "Boards is not reachable"; return 1; }
  fi
  wait_for "$(rid screen-boards)" 20 || { dmiss "Boards did not open"; return 1; }
  wait_for "$(rid 'boards-row-0|boards-pending-row|boards-empty|boards-error|boards-offline')" 45 || true
  if hasg 'text="[Tt][Ee][Ss][Tt]" resource-id="boards-(pending-row|row-[0-9]+)-shop"'; then
    dpass "staging Boards shows the board just signed (shop test$(has_id boards-pending-row && echo ', pending until the feed lists it'))"
  else
    dmiss_log "staging Boards does not show the board just signed in the first view"
  fi
  dwell 1
  beat boards-staging
  dwell 4
}

step_release() {
  local line="" web="" out=""
  echo
  echo "=== i. The release APK (production server): read only ==="
  decline_wallet
  [ -f "$REL_APK" ] || { dmiss "no release APK at $REL_APK"; return 1; }
  if ! $ADB install -r -g "$REL_APK" >/dev/null 2>&1; then dmiss "could not install $REL_APK over the staging APK"; return 1; fi
  # An install over it keeps the staging run's data: its session, and its receipt, which Boards would show at the top as
  # a board this phone sealed (pending) next to the production feed. The production part starts from a fresh app.
  out=$($ADB shell pm clear "$APP" 2>&1 | tr -d '\r')
  case "$out" in
    *Success*) note "(the release APK starts with fresh app data: no session, no receipt from the staging run)" ;;
    *) dmiss_log "pm clear $APP: '${out:-no answer}'; the staging run's session and receipt may show on the release APK" ;;
  esac
  mark launch-production "cold start of the release APK"
  if [ "$(lang_of_tag "$DEMO_LOCALE")" = vi ] && [ "$DEMO_LOCALE_WAY" != english ]; then
    # Cold start, then the language again if clearing the data dropped it (the same way demo-ci.sh set it).
    if locale_reapply "$DEMO_LOCALE" "$DEMO_LOCALE_WAY"; then
      dpass "release APK: Today is in Vietnamese ($DEMO_LOCALE_WAY)"
    else
      dmiss "release APK: Today reads '$SEEN_LANG', not Vietnamese"
    fi
    go_tab today >/dev/null 2>&1 || true
  else
    $ADB shell am force-stop "$APP" >/dev/null 2>&1
    sleep 1
    app_front
  fi
  decline_wallet
  if wait_for "$(rid screen-today)" 60; then
    price_state 60 || true
    snap
    if has_id today-price && ! has_id today-price-loading; then
      dpass "release APK: Today with the live world price ($(attr_of "$(rid today-per-luong)" content-desc))"
    else
      dmiss "release APK: no live world price"
    fi
  else
    dmiss "release APK: Today did not render within 60 s"
  fi
  dwell 4
  beat today-production
  dwell 2
  if go_tab boards && wait_for "$(rid 'boards-row-0|boards-empty|boards-error|boards-offline')" 60; then
    if has_id boards-row-0; then dpass "production Boards lists signed boards"; else dmiss "production Boards: no rows"; fi
  else
    dmiss "production Boards did not load within 60 s"
  fi
  dwell 1
  beat boards
  dwell 6
  # The builder's boards from shop websites: the shop name ends in "(website)" (README, tools/seed).
  if seek 'text="[^"]*\(website\)"' down 8; then
    web=$(grep -oE 'text="[^"]*\(website\)"' "$SNAP" | head -1 | sed -E 's/^text="(.*)"$/\1/')
    dpass "production Boards: a shop-website row ($web)"
  else
    dmiss "production Boards: no (website) row found"
  fi
  dwell 1
  beat boards-scrolled "${web:-}"
  dwell 4
  # A row opens no detail screen: its only controls are the devnet explorer link, Report a problem and Hide this
  # reporter, which open a browser or change what this phone shows. Nothing on a row is tapped.
  decline_wallet
  if go_tab settings && seek "$(rid settings-server)" down 14; then line=$(text_near "$(rid settings-server)"); fi
  if server_line_is "$PRODUCTION_HOST" "$line"; then
    dpass "release APK: Settings reads '$line'"
  else
    dmiss "release APK: Settings reads '${line:-nothing}', not $PRODUCTION_HOST"
  fi
  dwell 1
  beat settings-production "${line:-no server line}"
  dwell 3
  snap
  if has_id account-chip; then dmiss "the release APK shows an account (it was never signed in here)"; fi
  decline_wallet
}

# ------------------------------------------------------------------------------------------------- run

echo "=== demo preflight ==="
command -v "$ADB" >/dev/null 2>&1 || [ -x "$ADB" ] || { echo "adb not found at $ADB -- set ADB or ANDROID_HOME"; exit 1; }
[ -n "$APP" ] || { echo "could not read expo.android.package from app.json -- set APP"; exit 1; }
$ADB get-state 2>/dev/null | grep -q device || { echo "no device; start an emulator"; exit 1; }
$ADB shell pm list packages 2>/dev/null | grep -q "package:$FW" || { echo "fakewallet not installed -- see e2e/README.md"; exit 1; }
$ADB shell pm list packages 2>/dev/null | grep -q "package:$APP" || { echo "$APP not installed (demo-ci.sh installs chenh-staging.apk)"; exit 1; }
# The real screen size (fakewallet.sh's preflight does this; library mode stops before it).
read -r W H < <($ADB shell wm size 2>/dev/null | tr -d '\r' | awk -F'[ x]' '/size/ {w=$(NF-1); h=$NF} END {print w, h}')
case "${W:-}${H:-}" in ''|*[!0-9]*) W=1080; H=2400 ;; esac
devtime_init
mkdir -p "$DEMO_OUT/shots" "$DEMO_OUT/miss"
: > "$BEATS"
rm -f "$DEMO_OUT/demo-signature.txt"
DEMO_TMP=$(mktemp -d)
trap 'rm -rf "$DEMO_TMP"' EXIT
echo "  app:     $APP"
echo "  screen:  ${W}x${H}"
echo "  locale:  $DEMO_LOCALE (set by: $DEMO_LOCALE_WAY)"
echo "  clock:   $DEV_MS_CMD${DEV_MS_NOTE:+ ($DEV_MS_NOTE)}"
echo "  release: $REL_APK$([ -f "$REL_APK" ] || echo ' (missing: step i will be a miss)')"
# The board goes into the gallery first, while the home screen is up (MediaStore and the picker need a moment).
if ocr_stage "$BOARD"; then BOARD_STAGED=1; else note "(staging $BOARD failed; step d tries again)"; fi

step_today
step_settings_staging
step_connect
step_scan
step_result
step_sign
# g. SAFETY, on every path out of step f and before anything else: the guard shuts for the rest of the run.
APPROVE_HOST_OK=0
lock_approvals
echo
echo "=== g. The approve guard is shut: from here every wallet screen is declined ==="
if [ -n "$SIG" ]; then
  report_checks "$SIG" "$SIGN_SCREEN" > "$DEMO_TMP/checks.txt" 2>/dev/null &
  CHECKS_PID=$!
fi
step_boards_staging
step_release
echo
echo "=== j. The end ==="
dwell 2
beat end
dwell 2

echo
echo "=== the approved report, from outside the app ==="
if [ -n "$SIG" ]; then
  finish_checks
  # It went to the test server's feed; the production feed must not list it.
  PROD_FEED=$(curl -fsS --max-time 30 "https://$PRODUCTION_HOST/api/feed?limit=100" 2>/dev/null)
  # Matched without a pipe: under pipefail a grep -q that stops early can fail the pipe and hide a match.
  case "$PROD_FEED" in
    "") dmiss_log "could not read the production feed to check that it does not list $SIG" ;;
    *"$SIG"*) dsafety "the PRODUCTION feed lists the demo report $SIG" ;;
    *) dpass "the production feed does not list $SIG" ;;
  esac
else
  echo "  (no report was approved, nothing to read)"
fi
[ "$BOARD_STAGED" = 1 ] && media_rm "$BOARD"

echo
echo "=== DEMO: $D_PASS passed, $D_MISS missed, $BEAT_N screenshots, $(wc -l < "$BEATS" | tr -d ' ') beats ==="
if [ "$SAFETY" = 1 ]; then
  echo "=== DEMO-SAFETY: a guard tripped (see above) ==="
  exit 3
fi
exit 0
