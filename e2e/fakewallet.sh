#!/usr/bin/env bash
#
# L3 end-to-end tests: the real Chênh app, on a real emulator, driving a real wallet.
#
#   npm run e2e                 (local: emulator + app installed + fakewallet installed)
#   bash e2e/ci.sh              (CI: installs the release APK and fakewallet, records, then runs this)
#
# Flows, each asserted as a transition (a state that was not there before the action):
#   launch      cold start -> Today renders -> the world gold price card loads live from the Chênh server,
#               with "Data provided by CoinGecko" under it
#   sign-in     header "Connect with Seeker" -> fakewallet authorizes / signs in (SIWS) -> the header chip shows
#               the address, Settings shows the same address and "No Seeker Genesis Token in this wallet"
#   scan        Today -> Scan -> Type prices -> Confirm (SJC Mua vào + Bán ra typed in the slot editor)
#               -> Looks right -> Result shows the premium line, the sell-back loss and the attribution
#   sign        Result -> Sign this board -> hold -> fakewallet asks to sign a transaction -> DECLINED;
#               the app says "Not signed, nothing was recorded" and never shows a sealed receipt. A second
#               hold answers with fakewallet's "invalid payloads" and must end in "Not recorded".
#   disconnect  Settings -> Disconnect clears the account everywhere
#   failures    declined authorization and a wallet internal error on the sign-in request
#   ocr         REPORT ONLY: every board in e2e/fixtures/boards/expected.json through Scan -> Choose photo -> the
#               Photo Picker -> on-device OCR -> Confirm, every slot / unit / thousand toggle compared with
#               expected.json as OCR-PASS / OCR-MISS lines; never counted in PASS/FAIL or the exit code, never signed.
#               Runs after the health check, so a crash during OCR is its own OCR line, not a failed check.
#   gwp-asan    REPORT ONLY, last: forces GWP-ASan on with the GWP_ASAN compat change for Fake Wallet (the control)
#               and Chênh, reads /proc/<pid>/maps as root (su 0); the control must show GWP-ASan mappings and Chênh
#               none (its manifest says gwpAsanMode="never"); GWP-PASS / GWP-MISS lines, never in PASS/FAIL or the
#               exit code. It taps no wallet screen.
#
# THE ONE RULE: this script never approves a report sign request against the production server. An approved
# transaction (or an approved report message on Path B) there would put a test board into the public feed. Wallet
# screens are classified before every tap, and the approve button is only pressed on an authorize screen, a
# Sign-In-With-Solana screen, or (inside the sign-in flow only) a sign-in message. The one exception is the
# section "approve on the test server" (after OCR; only the gwp-asan check, which taps no wallet screen, follows it):
# it runs only with E2E_APPROVE=1 on the staging APK, and only after it has
# read "Server: chenh-api-staging.vercel.app" in the running app's Settings (w_approve_report checks that).
#
# Why fakewallet and not a shipping wallet: no passcode, no slide-to-approve, no "unknown site" prompt, and
# it can be told to fail on demand. Nothing here needs SOL.
#
# Things this script does deliberately, each of which produced confidently wrong results when it was
# written the obvious way instead:
#
#   * Foreground checks are scoped to the RESUMED activity. The wallet stays in the task stack after a flow,
#     so grepping all of `dumpsys activity activities` reports it as foreground forever, and the reset
#     routine taps buttons that are not on screen.
#   * Assertions require a TRANSITION, not a state. "the connect button is visible" passes vacuously when
#     the app was already disconnected, so a flow that never ran looks green.
#   * Unhandled-rejection detection compares LogBox ids (dev builds). The overlay is sticky, so one left by an
#     earlier flow is still on screen during the next and gets blamed on the wrong test.
#   * The UI dump is deleted before each `uiautomator dump`. A dump that fails ("could not get idle state")
#     otherwise leaves the previous screen's XML in place, and the script reads a screen that is gone.
#   * Wallet taps use the same dump that classified the wallet screen, so "decline" can never land on a
#     screen that changed in between.
#
# Selectors: React Native exposes `testID` as the Android resource-id (ReactAccessibilityDelegate sets
# viewIdResourceName), so app elements are found by resource-id="<testID>". fakewallet's own ids look like
# resource-id="com.solana.mobilewalletadapter.fakewallet:id/btn_decline" and are matched as id/btn_decline".
#
# Environment:
#   ADB / ANDROID_HOME   where adb is (falls back to adb on PATH)
#   APP                  package id (default: expo.android.package from app.json)
#   ANDROID_SERIAL       pin the device when more than one is attached
#   E2E_SHOTS            directory for step screenshots (ci.sh sets it); failures also save the UI dump there
#   E2E_NO_RESTART=1     skip the cold start (use with a dev client, which would reopen its launcher)
#   E2E_SKIP_OCR=1       skip the OCR section (CI's second wallet leg)
#   E2E_OCR_APK=path     install this build before the OCR section (CI: chenh-staging.apk, which logs each OCR
#                        read as chenh-ocr lines; the dump per board lands in $E2E_SHOTS/ocr-dump/)
set -uo pipefail

cd "$(dirname "$0")/.."

ADB="${ADB:-${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb}"
if [ ! -x "$ADB" ] && command -v adb >/dev/null 2>&1; then ADB="$(command -v adb)"; fi
# Read from app.json so a renamed project keeps working. Override with APP=... to point elsewhere.
APP="${APP:-$(node -p "require('./app.json').expo.android.package" 2>/dev/null)}"
FW=com.solana.mobilewalletadapter.fakewallet
SNAP="${TMPDIR:-/tmp}/e2e-uisnap.xml"
# Not on /sdcard: a dump there is a file MediaProvider indexes and deletes every 2-4 s (run 47489962520 logcat).
DEV_XML=/data/local/tmp/e2e-ui.xml
SHOTS="${E2E_SHOTS:-}"
SHOT_N=0
PASS=0; FAIL=0; FAILED=()
W=1080; H=2400

# Values typed into the Confirm slot editor. A UI test input inside the 30M-400M VND per lượng range check,
# buy below sell; it is never signed onto the chain (the sign test declines in the wallet).
SJC_BUY=150000000
SJC_SELL=152000000
SJC_BUY_SHOWN=150,000,000
SJC_SELL_SHOWN=152,000,000

# ---------------------------------------------------------------------------------------------- basics

# One adb round trip: drop the old dump, dump, read. One node per line.
APP_ANR=""
snap() {
  local i who
  for i in 1 2 3 4 5; do
    $ADB shell "rm -f $DEV_XML; uiautomator dump $DEV_XML >/dev/null 2>&1; cat $DEV_XML 2>/dev/null" \
      | tr -d '\r' | tr '<' '\n' > "$SNAP"
    # A system "isn't responding" dialog can cover the screen on a busy CI emulator (run 47456700564: "Pixel Launcher
    # isn't responding" over Today, and every flow failed behind it). A dialog about Chênh itself is answered Wait,
    # remembered, and fails the health check. A dialog about another app is answered "Close app": in run 47484510487
    # answering Wait kept a wedged Pixel Launcher alive, the dialog came back every 5 s for 37 min and swallowed the
    # typed prices. Closing it lets Android restart that app fresh.
    if grep -q 'resource-id="android:id/aerr_wait"' "$SNAP"; then
      who=$(grep -oE 'text="[^"]* isn.t responding"' "$SNAP" | head -1)
      case "$who" in
        *Chênh*)
          APP_ANR="${APP_ANR:-$who}"
          note "(system dialog ${who:-about an app not responding}; answered Wait)"
          tap_cur 'resource-id="android:id/aerr_wait"' || true ;;
        *)
          note "(system dialog ${who:-about an app not responding}; answered Close app)"
          tap_cur 'resource-id="android:id/aerr_close"' || tap_cur 'resource-id="android:id/aerr_wait"' || true ;;
      esac
      sleep 2; continue
    fi
    grep -q '^node ' "$SNAP" && return 0
    sleep 1
  done
  return 1
}
hasg()  { grep -qE -- "$1" "$SNAP"; }
# resource-id="(<testID or ERE alternation>)" -- grouped, so rid 'a|b' matches either id exactly.
rid()   { printf 'resource-id="(%s)"' "$1"; }
has_id() { hasg "$(rid "$1")"; }

top_resumed() { $ADB shell dumpsys activity activities 2>/dev/null | grep -oE 'topResumedActivity=[^}]*' | head -1; }
in_wallet()   { top_resumed | grep -q "$FW/"; }
app_in_front() { top_resumed | grep -q "$APP/"; }
app_front()   { $ADB shell am start -n "$APP/.MainActivity" >/dev/null 2>&1; sleep 2; }
app_alive()   { [ -n "$($ADB shell pidof "$APP" 2>/dev/null | tr -d '\r')" ]; }
key()         { $ADB shell input keyevent "$1" >/dev/null 2>&1; }

# "x y" at the centre of the first node matching the pattern in the current dump.
center_of() {
  local c
  c=$(grep -E -- "$1" "$SNAP" | head -1 \
      | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p')
  [ -n "$c" ] || return 1
  echo "$c" | awk '{print int(($1+$3)/2), int(($2+$4)/2)}'
}
# Tap what the CURRENT dump shows (no re-dump: the caller has just classified this screen).
tap_cur() {
  local xy
  xy=$(center_of "$1") || return 1
  # shellcheck disable=SC2086 # "x y" is two arguments on purpose
  $ADB shell input tap $xy
}
tap()    { snap; tap_cur "$1"; }
tap_id() { tap "$(rid "$1")"; }

# Long press with adb: a swipe that does not move.
hold() {  # pattern ms
  local xy
  snap; xy=$(center_of "$1") || return 1
  # shellcheck disable=SC2086
  $ADB shell input swipe $xy $xy "$2"
}

# An attribute of the first node matching the pattern, in the current dump.
attr_of() {  # pattern attr
  grep -E -- "$1" "$SNAP" | head -1 | grep -oE "$2=\"[^\"]*\"" | head -1 | sed -E "s/^$2=\"(.*)\"$/\\1/"
}
# The first non-empty text (else content-desc) at or just under the node matching the pattern.
text_near() {
  local t
  t=$(grep -A10 -E -- "$1" "$SNAP" | grep -oE 'text="[^"]+"' | head -1 | sed -E 's/^text="(.*)"$/\1/')
  [ -z "$t" ] && t=$(grep -A10 -E -- "$1" "$SNAP" | grep -oE 'content-desc="[^"]+"' | head -1 | sed -E 's/^content-desc="(.*)"$/\1/')
  printf '%s' "$t"
}

wait_for() {  # pattern [timeout_s]
  local end=$(( SECONDS + ${2:-20} ))
  while [ "$SECONDS" -lt "$end" ]; do
    snap && hasg "$1" && return 0
    sleep 1
  done
  return 1
}
wait_gone() {  # pattern [timeout_s]
  local end=$(( SECONDS + ${2:-20} ))
  while [ "$SECONDS" -lt "$end" ]; do
    snap && ! hasg "$1" && return 0
    sleep 1
  done
  return 1
}

swipe_up()   { $ADB shell input swipe $((W/2)) $((H*68/100)) $((W/2)) $((H*36/100)) 500; sleep 1; }
swipe_down() { $ADB shell input swipe $((W/2)) $((H*36/100)) $((W/2)) $((H*68/100)) 500; sleep 1; }
nudge_up()   { $ADB shell input swipe $((W/2)) $((H*60/100)) $((W/2)) $((H*45/100)) 400; sleep 1; }
nudge_down() { $ADB shell input swipe $((W/2)) $((H*45/100)) $((W/2)) $((H*60/100)) 400; sleep 1; }

# Scroll the screen until a node matching the pattern is on screen, away from the edges, so a tap at its
# centre lands on it (uiautomator leaves off-screen nodes out of the dump). Looks down first, then up.
# Leaves the dump current.
find_scroll() {  # pattern [max_swipes_each_way]
  local max=${2:-8} n=0 fix=0 xy cy
  while :; do
    snap || true
    if hasg "$1"; then
      xy=$(center_of "$1") || return 0
      cy=${xy#* }
      if   [ "$cy" -gt $((H*80/100)) ] && [ "$fix" -lt 3 ]; then nudge_up;   fix=$((fix+1)); continue
      elif [ "$cy" -lt $((H*12/100)) ] && [ "$fix" -lt 3 ]; then nudge_down; fix=$((fix+1)); continue
      fi
      return 0
    fi
    [ "$n" -ge $((max*2)) ] && return 1
    if [ "$n" -lt "$max" ]; then swipe_up; else swipe_down; fi
    n=$((n+1))
  done
}

slug() { printf '%s' "$1" | tr -c 'A-Za-z0-9' '-' | cut -c1-48; }
shot() {  # name
  [ -n "$SHOTS" ] || return 0
  SHOT_N=$((SHOT_N+1))
  $ADB exec-out screencap -p > "$SHOTS/$(printf '%02d' "$SHOT_N")-$(slug "$1").png" 2>/dev/null || true
}
ok()  { echo "  PASS   $1"; PASS=$((PASS+1)); }
bad() {
  echo "  FAIL   $1 -- $2"; FAIL=$((FAIL+1)); FAILED+=("$1")
  shot "FAIL-$1"
  [ -n "$SHOTS" ] && [ -s "$SNAP" ] && cp "$SNAP" "$SHOTS/$(printf '%02d' "$SHOT_N")-FAIL-$(slug "$1").xml" 2>/dev/null
  return 0
}
note() { echo "         $1"; }

# Dev builds: LogBox. The overlay is sticky, so compare ids, never presence.
rn_err()     { grep -oE 'text="[^"]*(Uncaught|Unhandled)[^"]*"' "$SNAP" | head -1; }
rn_err_id()  { grep -oE 'Uncaught \(in promise, id: [0-9]+' "$SNAP" | grep -oE '[0-9]+$' | tail -1; }
rn_err_new() { local now; now=$(rn_err_id); [ -n "$now" ] && [ "$now" != "${1:-}" ] && rn_err; }

# Seeker Connect draws its own error card over the app after a failed wallet flow. It is the failure the user
# sees, and it has to be closed before the screen underneath can be read. The card's title is the one node that
# carries the same string as both text and content-desc, which keeps the message apart from the app's own text
# in the same dump.
sc_card()  { hasg 'content-desc="Solana Mobile"' && hasg 'text="Close"'; }
sc_card_text() {
  local t
  grep -oE 'content-desc="[^"]+"' "$SNAP" | sed 's/content-desc=//' | grep -v '"Close"\|"Solana Mobile"' \
    | while read -r t; do if grep -qF -- "text=$t" "$SNAP"; then echo "text=$t"; break; fi; done
}
# The sign sheet has its own "Close" (sign-error-dismiss, a React Native text child that is not clickable);
# the card's Close is the clickable one. Fall back to the first "Close" when nothing is marked clickable.
sc_close() {
  tap_cur 'text="Close"[^>]*clickable="true"' >/dev/null 2>&1 || tap_cur 'text="Close"' >/dev/null 2>&1
  sleep 2; snap
}

# ------------------------------------------------------------------------------------------- the wallet

# Which fakewallet screen is up (v2.2.1 layouts). Sets W_SCREEN; leaves the dump current.
#   signin      fragment_sign_in      (Sign In With Solana: btn_sign_in / btn_decline)
#   authorize   fragment_authorize_dapp (btn_authorize / btn_decline / btn_authorize_x3)
#   sign_tx     fragment_sign_payload, "Sign transaction(s)"   -- NEVER approved
#   sign_msg    fragment_sign_payload, "Sign message(s)"       -- approved only for a sign-in message
#   pending     a sign_payloads screen whose request has not been drawn yet
# Note both sign-in and authorize use the root id "authorize", so the buttons tell them apart.
W_SCREEN=none
w_screen() {
  snap || { W_SCREEN=unknown; return; }
  if   hasg 'id/btn_sign_in"';    then W_SCREEN=signin
  elif hasg 'id/sign_payloads"'; then
    # fakewallet draws these titles in capitals ("SIGN TRANSACTION(S)"), so match without case.
    if   grep -qiE 'text="sign transaction\(s\)"' "$SNAP"; then W_SCREEN=sign_tx
    elif grep -qiE 'text="sign message\(s\)"' "$SNAP";     then W_SCREEN=sign_msg
    else W_SCREEN=pending; fi
  elif hasg 'id/btn_authorize"';  then W_SCREEN=authorize
  else W_SCREEN=unknown; fi
}

# Approve, guarded: refuses anything that is not an authorize or sign-in screen, unless the caller is the
# sign-in flow and the screen is a message. Uses the dump w_screen just classified.
w_approve() {  # [allow-signin-message]
  case "$W_SCREEN" in
    signin)    tap_cur 'id/btn_sign_in"' ;;
    authorize) hasg 'id/sign_payloads"' && return 9; tap_cur 'id/btn_authorize"' ;;
    sign_msg)  [ "${1:-}" = allow-signin-message ] || return 9; tap_cur 'id/btn_authorize"' ;;
    *)         return 9 ;;
  esac
}

# After answering the wallet: let it hand back on its own, then make sure the app is in front.
# Fails when the wallet is still up after 12 s.
settle_after_wallet() {
  local i
  for i in 1 2 3 4 5 6 7 8 9 10 11 12; do in_wallet || break; sleep 1; done
  in_wallet && return 1
  app_in_front || app_front
  sleep 1
  return 0
}

# Wait for the wallet to come up on one of the named screens. Sets W_SCREEN (or "none" on timeout).
wait_wallet_screen() {  # regex-of-screens timeout
  local end=$(( SECONDS + $2 ))
  W_SCREEN=none
  while [ "$SECONDS" -lt "$end" ]; do
    if in_wallet; then
      w_screen
      echo "$W_SCREEN" | grep -qE "^($1)$" && return 0
    fi
    sleep 1
  done
  W_SCREEN=none
  return 1
}

# Answer every wallet screen of a sign-in until the header shows the account. Returns
#   0 signed in (header chip shown)   1 timed out   2 the app showed an error
#   3 the wallet asked for a transaction (declined)   4 the wallet never opened
approve_sign_in() {
  local end=$(( SECONDS + 120 )) asked=0 card_since=0
  WALLET_STEPS=""; SIGNIN_ERR=""
  while [ "$SECONDS" -lt "$end" ]; do
    if in_wallet; then
      card_since=0
      w_screen
      case "$W_SCREEN" in
        signin|authorize|sign_msg)
          w_approve allow-signin-message || { note "(refused to approve on $W_SCREEN)"; return 3; }
          asked=$((asked+1)); WALLET_STEPS="$WALLET_STEPS $W_SCREEN"
          settle_after_wallet || note "(wallet still open after $W_SCREEN)"
          continue ;;
        sign_tx)
          tap_cur 'id/btn_decline"'; settle_after_wallet
          note "(the wallet was asked to sign a transaction during sign-in; declined)"
          return 3 ;;
        *) sleep 1; continue ;;
      esac
    fi
    snap || { sleep 1; continue; }
    has_id account-chip && return 0
    if has_id session-error; then SIGNIN_ERR=$(text_near "$(rid session-error)"); return 2; fi
    # Seeker Connect also shows its card while it is still opening the wallet or finishing the sign-in, so a card is
    # a failure only when it stays up 10 s with the wallet never coming to the front. (Runs 47456694678 and
    # 47461726329 failed here: the progress card was read as an error a moment before the wallet opened.)
    if sc_card; then
      [ "$card_since" -eq 0 ] && card_since=$SECONDS
      if [ $(( SECONDS - card_since )) -ge 10 ]; then SIGNIN_ERR="Seeker Connect: $(sc_card_text)"; return 2; fi
    else
      card_since=0
    fi
    [ "$asked" -eq 0 ] && [ "$SECONDS" -gt $(( end - 75 )) ] && return 4
    sleep 1
  done
  return 1
}

# --------------------------------------------------------------------------------------------- the app

# Back to the tab screens (Today / Boards / My gold / Settings), closing sheets on the way.
to_tabs() {
  local i
  for i in 1 2 3 4 5 6; do
    app_in_front || app_front
    snap || continue
    if sc_card; then sc_close; continue; fi
    if has_id sign-sheet; then
      tap_cur "$(rid sign-error-dismiss)" >/dev/null 2>&1 && { sleep 1; snap; }
      tap_cur "$(rid sign-not-now)" >/dev/null 2>&1 || key 4
      sleep 2; continue
    fi
    if has_id slot-editor; then tap_cur "$(rid slot-editor-cancel)" >/dev/null 2>&1 || key 4; sleep 2; continue; fi
    if has_id tab-today || has_id tab-settings; then return 0; fi
    key 4; sleep 2
  done
  snap; has_id tab-today || has_id tab-settings
}
go_tab() {  # today|boards|my-gold|settings
  to_tabs || return 1
  tap_cur "$(rid "tab-$1")" || return 1
  sleep 2
}

# Signed out, on the tab screens, nothing open. Answers a wallet left open with Decline (never approve).
ensure_signed_out() {
  local i
  for i in 1 2 3 4 5 6 7 8; do
    if in_wallet; then
      w_screen
      tap_cur 'id/btn_decline"' >/dev/null 2>&1 || key 4
      sleep 3; continue
    fi
    to_tabs || continue
    if has_id account-chip; then
      go_tab settings || continue
      if find_scroll "$(rid session-disconnect)"; then tap_cur "$(rid session-disconnect)"; sleep 3; fi
      continue
    fi
    has_id account-connect && return 0
    sleep 2
  done
  snap; has_id account-connect && ! has_id account-chip
}

ADDR_RE='[1-9A-HJ-NP-Za-km-z]{32,44}'
# Any of these on screen means a receipt (the sign test must never reach one).
SEALED_RE="$(rid 'screen-sealed|sealed-receipt|sealed-heading|sealed-signature')"
NO_SGT='No Seeker Genesis Token in this wallet'
UNCHECKED_SGT='Could not check for a Seeker Genesis Token right now'

# A wallet-side failure on the sign-in request (Settings -> Connect with Seeker) must leave the app signed
# out, tell the user, and not leak an unhandled rejection.
injection_test() {  # <label> <wallet-button-id>
  local label="$1" btn="$2" base e shown="" err end
  ensure_signed_out || { bad "$label" "could not reach a signed-out baseline"; return; }
  go_tab settings || { bad "$label" "Settings tab not reachable"; return; }
  find_scroll "$(rid session-connect)" || { bad "$label" "precondition: Connect with Seeker not in Settings"; return; }
  base=$(rn_err_id)
  tap_cur "$(rid session-connect)"
  if ! wait_wallet_screen 'signin|authorize|sign_msg' 60; then
    snap
    bad "$label" "the wallet never opened ($(text_near "$(rid session-error)"))"; return
  fi
  if ! tap_cur "id/$btn\""; then
    tap_cur 'id/btn_decline"' >/dev/null 2>&1; settle_after_wallet
    bad "$label" "fakewallet has no $btn on its $W_SCREEN screen"; return
  fi
  settle_after_wallet || { bad "$label" "the wallet stayed open after $btn"; key 4; return; }
  end=$(( SECONDS + 30 ))
  while [ "$SECONDS" -lt "$end" ]; do
    snap || { sleep 1; continue; }
    if sc_card; then shown=$(sc_card_text); sc_close; continue; fi
    has_id session-error && break
    has_id account-chip && break
    sleep 1
  done
  snap
  shot "$label"
  has_id account-chip     && { bad "$label" "an account was bound despite $btn"; return; }
  has_id session-address  && { bad "$label" "Settings shows an address despite $btn"; return; }
  has_id account-connect  || { bad "$label" "app left in an unknown state (no Connect with Seeker)"; return; }
  e=$(rn_err_new "$base")
  if ! has_id session-error; then find_scroll "$(rid session-error)" 2 || true; fi
  err=$(text_near "$(rid session-error)")
  [ -n "$err" ] && shown="${shown:+$shown; }$err"
  if   [ -n "$e" ];     then bad "$label" "unhandled rejection leaked: $e"
  elif [ -z "$shown" ]; then bad "$label" "the failure was swallowed, nothing shown to the user"
  else ok "$label ($shown)"; fi
}

# One hold on the sign control, then answer the wallet's sign request with a NON-approving button.
# Sets SIGN_SCREEN to what the wallet asked (sign_tx = Path A, sign_msg = Path B) or "none".
sign_and_answer() {  # <wallet-button-id: btn_decline | btn_simulate_invalid_payloads>
  local btn="$1" end
  SIGN_SCREEN=none
  case "$btn" in btn_decline|btn_simulate_*) ;; *) echo "sign_and_answer: refusing $btn" >&2; return 9 ;; esac
  # The control sits under the sheet's scroll area, always on screen; no swiping inside the sheet (a swipe
  # that starts on the backdrop could close it).
  wait_for "$(rid sign-hold)" 10 || return 1
  hold "$(rid sign-hold)" 900 || return 1
  end=$(( SECONDS + 75 ))
  while [ "$SECONDS" -lt "$end" ]; do
    if in_wallet; then
      w_screen
      case "$W_SCREEN" in
        sign_tx|sign_msg)
          SIGN_SCREEN=$W_SCREEN
          tap_cur "id/$btn\"" || tap_cur 'id/btn_decline"'
          settle_after_wallet || { key 4; app_front; }
          return 0 ;;
        authorize)
          # A re-connect before signing (the wallet forgot the dapp). Authorizing signs nothing.
          w_approve || true; settle_after_wallet || true ;;
        signin)
          tap_cur 'id/btn_decline"'; settle_after_wallet || true
          note "(unexpected Sign-In-With-Solana screen during signing; declined)"; return 0 ;;
        *) sleep 1 ;;
      esac
      continue
    fi
    snap || { sleep 1; continue; }
    # Ended before the wallet was asked (the server refused to build, the session expired...).
    if has_id sign-failed || has_id sign-declined; then return 0; fi
    sleep 1
  done
  return 1
}

# ------------------------------------------------------------------------------------------- preflight

echo "=== preflight ==="
command -v "$ADB" >/dev/null 2>&1 || [ -x "$ADB" ] || { echo "adb not found at $ADB -- set ADB or ANDROID_HOME"; exit 1; }
[ -n "$APP" ] || { echo "could not read expo.android.package from app.json -- set APP"; exit 1; }
$ADB get-state 2>/dev/null | grep -q device || { echo "no device; start an emulator (npm run android)"; exit 1; }
$ADB shell pm list packages 2>/dev/null | grep -q "package:$FW" || { echo "fakewallet not installed -- see e2e/README.md"; exit 1; }
$ADB shell pm list packages 2>/dev/null | grep -q "package:$APP" || { echo "$APP not installed -- run: npm run android"; exit 1; }
read -r W H < <($ADB shell wm size 2>/dev/null | tr -d '\r' | awk -F'[ x]' '/size/ {w=$(NF-1); h=$NF} END {print w, h}')
case "${W:-}${H:-}" in ''|*[!0-9]*) W=1080; H=2400 ;; esac
echo "  app:    $APP"
echo "  wallet: $FW"
echo "  screen: ${W}x${H}"

# --------------------------------------------------------------------------------------------- launch

echo
echo "=== launch ==="
if [ "${E2E_NO_RESTART:-0}" != 1 ]; then
  $ADB shell am force-stop "$APP" >/dev/null 2>&1
  sleep 1
fi
app_front
if wait_for "$(rid screen-today)|text=\"World gold today\"" 60; then
  ok "Today renders after a cold start"
else
  bad "Today renders after a cold start" "no Today screen in 60 s"
fi

# The world price: a card, not the loading skeleton, within ~60 s (the server can take 10-20 s cold, and the
# app retries once). One Retry tap if the first answer was an error.
PRICE_RE="$(rid today-price)|$(rid 'today-price-(error|offline|expired)')"
# The card sits right under the lead sentence, in the first viewport; scroll only as a last resort.
price_state() { wait_for "$PRICE_RE" "$1" || find_scroll "$PRICE_RE" 2; }
price_state 60 || true
if has_id today-price-error; then
  note "(first answer: $(text_near "$(rid today-price-error)"); retrying once)"
  tap_cur "$(rid today-price-error-retry)" && sleep 3 && price_state 45 || true
fi
snap
if has_id today-price && ! has_id today-price-loading; then
  find_scroll "$(rid today-per-luong)" 2 || true
  PER_LUONG=$(attr_of "$(rid today-per-luong)" content-desc)
  FETCHED=$(text_near "$(rid today-fetched)")
  if echo "$PER_LUONG" | grep -qE '[0-9]{1,3}(,[0-9]{3})+'; then
    ok "world gold price card loads live ($PER_LUONG; $FETCHED)"
  else
    bad "world gold price card loads live" "card shown but no per-lượng amount (content-desc: '$PER_LUONG')"
  fi
  # The same CoinGecko rate in US dollars per troy oz (on the price board when tall, with the line when short).
  if find_scroll "$(rid today-usd)" 4; then
    USD_LINE=$(text_near "$(rid today-usd)")
    if echo "$USD_LINE" | grep -qE '^US\$[0-9]{1,3}(,[0-9]{3})* per troy oz'; then
      ok "world price in US dollars ($USD_LINE)"
    else
      bad "world price in US dollars" "unexpected words '$USD_LINE'"
    fi
  else
    bad "world price in US dollars" "no US dollar line on Today"
  fi
elif has_id today-price-loading; then
  bad "world gold price card loads live" "still the loading skeleton"
else
  bad "world gold price card loads live" "no price card: $(text_near "$(rid 'today-price-(error|offline|expired)')")"
fi
if find_scroll "$(rid attribution-coingecko)" 4 \
   && [ "$(text_near "$(rid attribution-coingecko)")" = "Data provided by CoinGecko" ]; then
  ok "attribution: Data provided by CoinGecko"
else
  bad "attribution: Data provided by CoinGecko" "not under the world price"
fi
shot "today"

# --------------------------------------------------------------------------------------------- sign-in

echo
echo "=== sign-in ==="
SIGNED_IN=0
ADDR=""
if ! ensure_signed_out; then
  bad "connect and sign in" "could not reach a signed-out baseline"
else
  go_tab today
  snap
  if has_id account-connect && ! has_id account-chip; then
    tap_cur "$(rid account-connect)"
    approve_sign_in; rc=$?
    # A freshly booted CI emulator is busy for a while (Play services start-up); a tap can be lost. One retry,
    # only when the wallet never opened and the app shows no error, and it is reported as a retry.
    if [ "$rc" -eq 4 ]; then
      app_in_front || app_front
      snap
      if has_id account-connect && ! has_id account-chip && ! has_id session-error; then
        note "(the wallet did not open on the first tap; tapping Connect once more)"
        tap_cur "$(rid account-connect)"
        approve_sign_in; rc=$?
        [ "$rc" -eq 0 ] && WALLET_STEPS="$WALLET_STEPS (after a retried tap)"
      fi
    fi
    case $rc in
      0) snap
         CHIP=$(attr_of "$(rid account-chip)" content-desc)
         ADDR=$(echo "$CHIP" | grep -oE "$ADDR_RE" | head -1)
         if [ -n "$ADDR" ]; then
           ok "connect and sign in (wallet:${WALLET_STEPS}; header shows $ADDR)"; SIGNED_IN=1
         else
           bad "connect and sign in" "header chip shown without an address (content-desc: '$CHIP')"
         fi ;;
      2) snap; err="$SIGNIN_ERR"
         if sc_card; then sc_close; fi
         bad "connect and sign in" "the app reported a failure: ${err:-no text}" ;;
      3) bad "connect and sign in" "the wallet asked for something other than authorize/sign-in" ;;
      4) bad "connect and sign in" "the wallet never opened" ;;
      *) bad "connect and sign in" "no account in the header after 120 s (wallet:${WALLET_STEPS:- none})" ;;
    esac
  else
    bad "connect and sign in" "precondition: no Connect with Seeker in the header"
  fi
fi
shot "signed-in"

if [ "$SIGNED_IN" = 1 ]; then
  case "$CHIP" in
    *"Verified Seeker"*) bad "honest Seeker line (header)" "claims Verified Seeker for fakewallet" ;;
    *"$NO_SGT"*)         ok "honest Seeker line (header): $NO_SGT" ;;
    *"$UNCHECKED_SGT"*)  ok "honest Seeker line (header): mainnet check unavailable, shown as such" ;;
    *)                   bad "honest Seeker line (header)" "unexpected chip label '$CHIP'" ;;
  esac
  go_tab settings
  if find_scroll "$(rid session-address)"; then
    SET_ADDR=$(attr_of "$(rid session-address)" content-desc | grep -oE "$ADDR_RE" | head -1)
    if [ "$SET_ADDR" = "$ADDR" ]; then ok "Settings shows the same address in full"
    else bad "Settings shows the same address in full" "header '$ADDR' vs Settings '$SET_ADDR'"; fi
  else
    bad "Settings shows the same address in full" "no address in Settings → Wallet"
  fi
  if find_scroll "$(rid seeker-line)" 3; then
    SEEKER=$(text_near "$(rid seeker-line)")
    if [ "$SEEKER" = "$NO_SGT" ]; then ok "honest Seeker line (Settings): $SEEKER"
    else bad "honest Seeker line (Settings)" "'$SEEKER'"; fi
  else
    bad "honest Seeker line (Settings)" "no Seeker line in Settings → Wallet"
  fi
  shot "settings-signed-in"
fi

# ----------------------------------------------------------------------------- scan, confirm, result

echo
echo "=== scan, confirm, result ==="
RESULT_OK=0

# Type one slot through the editor and check the grid took it.
type_slot() {  # <slot testID> <digits> <grouped as shown>
  local slot="$1" digits="$2" shown="$3" preview desc
  find_scroll "$(rid "$slot")" 4 || { note "(slot $slot not found)"; return 1; }
  tap_cur "$(rid "$slot")"
  wait_for "$(rid slot-editor-input)" 10 || { note "(slot editor did not open for $slot)"; return 1; }
  tap_cur "$(rid slot-editor-input)" >/dev/null 2>&1
  $ADB shell input text "$digits"
  sleep 1; snap
  preview=$(text_near "$(rid slot-editor-preview)")
  case "$preview" in *"$shown"*) ;; *) note "(editor preview for $slot: '$preview')" ;; esac
  if has_id slot-editor-issue || has_id slot-editor-invalid; then
    note "(editor flags $digits: $(text_near "$(rid 'slot-editor-(issue|invalid)')"))"; return 1
  fi
  key 66   # Enter: onSubmitEditing saves
  if ! wait_gone "$(rid slot-editor)" 5; then
    # Enter did not submit: put the keyboard away (Back only closes the keyboard while it is up), then Save.
    # mInputShown is the system's view; mIsInputViewShown (the keyboard app's) can be stale, and a Back without a
    # keyboard would close the editor instead.
    snap
    if has_id slot-editor && $ADB shell dumpsys input_method 2>/dev/null | grep -qE 'mInputShown=true'; then key 4; sleep 1; fi
    tap "$(rid slot-editor-save)"
    wait_gone "$(rid slot-editor)" 5 || { note "(slot editor did not close for $slot)"; return 1; }
  fi
  find_scroll "$(rid "$slot")" 2 || return 1
  desc=$(attr_of "$(rid "$slot")" content-desc)
  case "$desc" in *"$shown"*) return 0 ;; *) note "(slot $slot reads '$desc')"; return 1 ;; esac
}

if go_tab today && find_scroll "$(rid today-scan)" && tap_cur "$(rid today-scan)" \
   && wait_for "$(rid 'screen-scan|scan-type-prices')" 20; then
  shot "scan"
  if find_scroll "$(rid scan-type-prices)" && tap_cur "$(rid scan-type-prices)" \
     && wait_for "$(rid 'screen-confirm|slot-grid')" 20; then
    snap
    BEFORE=$(attr_of "$(rid confirm-looks-right)" enabled)
    if type_slot slot-sjc-b "$SJC_BUY" "$SJC_BUY_SHOWN" && type_slot slot-sjc-s "$SJC_SELL" "$SJC_SELL_SHOWN"; then
      snap
      AFTER=$(attr_of "$(rid confirm-looks-right)" enabled)
      if [ "$BEFORE" = false ] && [ "$AFTER" = true ]; then
        ok "Confirm: typed SJC row enables Looks right (Mua vào $SJC_BUY_SHOWN, Bán ra $SJC_SELL_SHOWN)"
      else
        bad "Confirm: typed SJC row enables Looks right" "Looks right enabled before=$BEFORE after=$AFTER"
      fi
      shot "confirm"
      tap "$(rid confirm-looks-right)"
      if wait_for "$(rid 'screen-result|result-board|sign-open')" 20; then
        # The top of Result before anything scrolls (README and store screenshots come from these CI shots).
        sleep 4; shot "result-top"
        # The comparison waits for the world price; the board shows at once.
        end=$(( SECONDS + 60 ))
        while [ "$SECONDS" -lt "$end" ]; do
          find_scroll "$(rid 'result-premium-words|result-world-error|result-world-offline')" 3 && break
          sleep 2
        done
        if has_id result-premium-words; then
          WORDS=$(text_near "$(rid result-premium-words)")
          PREM=$(attr_of "$(rid result-premium)" content-desc)
          if echo "$WORDS" | grep -qE '(above|below) world gold \('; then
            ok "Result: premium line ($PREM; $WORDS)"; RESULT_OK=1
          else
            bad "Result: premium line" "unexpected words '$WORDS'"
          fi
          if find_scroll "$(rid result-sell-back)" 3; then
            ok "Result: sell-back loss ($(text_near "$(rid result-sell-back)"))"
          else
            bad "Result: sell-back loss" "no sell-back line (needs both prices)"
          fi
          if find_scroll "$(rid result-attribution-coingecko)" 3 \
             && [ "$(text_near "$(rid result-attribution-coingecko)")" = "Data provided by CoinGecko" ]; then
            ok "Result: attribution Data provided by CoinGecko"
          else
            bad "Result: attribution Data provided by CoinGecko" "not under the comparison"
          fi
        else
          bad "Result: premium line" "no comparison: $(text_near "$(rid 'result-world-(error|offline)')")"
          # The board can still be signed without a world price; the sign test still runs.
          has_id 'screen-result|sign-open' && RESULT_OK=1
        fi
        shot "result"
      else
        bad "Result opens after Looks right" "no Result screen"
      fi
    else
      bad "Confirm: typed SJC row enables Looks right" "could not type the SJC row"
    fi
  else
    bad "Scan -> Type prices opens Confirm" "no Confirm screen"
  fi
else
  bad "Today -> Scan a board" "no Scan screen"
fi

# ------------------------------------------------------------------------------------------------ sign

echo
echo "=== sign (declined in the wallet, never approved) ==="
if [ "$SIGNED_IN" != 1 ] || [ "$RESULT_OK" != 1 ]; then
  bad "sign: declined in the wallet" "precondition: signed in=$SIGNED_IN, result shown=$RESULT_OK"
else
  snap
  if has_id sign-open && tap_cur "$(rid sign-open)" && wait_for "$(rid sign-hold)" 20; then
    HOLD_LABEL=$(attr_of "$(rid sign-hold)" content-desc)
    note "(sign control reads '$HOLD_LABEL')"
    shot "sign-sheet"
    if sign_and_answer btn_decline; then
      case "$SIGN_SCREEN" in
        sign_tx)  ok "sign: the wallet was asked to sign a transaction (Path A)" ;;
        sign_msg) bad "sign: the wallet was asked to sign a transaction (Path A)" "it was asked for a message (Path B)" ;;
        *)        bad "sign: the wallet was asked to sign" "the flow ended before the wallet: $(text_near "$(rid sign-failed)")" ;;
      esac
      SC=""
      end=$(( SECONDS + 30 ))
      while [ "$SECONDS" -lt "$end" ]; do
        snap || { sleep 1; continue; }
        if sc_card; then SC=$(sc_card_text); sc_close; continue; fi
        if has_id sign-declined || hasg 'Not signed, nothing was recorded'; then break; fi
        if has_id sign-failed || hasg "$SEALED_RE"; then break; fi
        sleep 1
      done
      shot "sign-declined"
      if hasg "$SEALED_RE"; then
        bad "sign: declined shows Not signed" "a sealed receipt is on screen"
      elif has_id sign-declined || hasg 'Not signed, nothing was recorded'; then
        sleep 5
        if wait_for "$SEALED_RE" 1; then bad "sign: declined shows Not signed" "a sealed receipt appeared afterwards"
        else ok "sign: declined shows \"Not signed, nothing was recorded\" and no receipt${SC:+ (Seeker Connect: $SC)}"; fi
      else
        bad "sign: declined shows Not signed" "no declined state: $(text_near "$(rid 'sign-(failed|pending)')")"
      fi

      # Second attempt: the wallet rejects the payload. Must end in "Not recorded", never a receipt.
      tap "$(rid sign-error-dismiss)" >/dev/null 2>&1; sleep 1
      if sign_and_answer btn_simulate_invalid_payloads && [ "$SIGN_SCREEN" != none ]; then
        # Seeker Connect may lay its own error card over the app first; close it, then read the app.
        SC2=""; end=$(( SECONDS + 30 ))
        while [ "$SECONDS" -lt "$end" ]; do
          snap || { sleep 1; continue; }
          if sc_card; then SC2=$(sc_card_text); sc_close; continue; fi
          if has_id sign-failed || has_id sign-declined || hasg "$SEALED_RE"; then break; fi
          sleep 1
        done
        if { has_id sign-failed || has_id sign-declined; } && ! hasg "$SEALED_RE"; then
          ok "sign: wallet rejects the payload -> $(text_near "$(rid 'sign-(failed|declined)')")${SC2:+ (Seeker Connect: $SC2)}"
        else
          bad "sign: wallet rejects the payload" "no failure shown (or a receipt appeared)"
        fi
        shot "sign-invalid-payload"
      else
        bad "sign: wallet rejects the payload" "the wallet was not asked a second time"
      fi
    else
      bad "sign: declined in the wallet" "the wallet never asked to sign within 75 s"
    fi
    to_tabs >/dev/null 2>&1
  else
    bad "sign: declined in the wallet" "the sign sheet did not open"
  fi
fi

# ------------------------------------------------------------------------------------------ disconnect

echo
echo "=== disconnect ==="
if [ "$SIGNED_IN" = 1 ] && go_tab settings && find_scroll "$(rid session-address)"; then
  if find_scroll "$(rid session-disconnect)" && tap_cur "$(rid session-disconnect)" \
     && wait_for "$(rid session-connect)" 20; then
    settle_after_wallet >/dev/null 2>&1 || true
    snap
    if ! has_id session-address && ! has_id account-chip && has_id account-connect; then
      ok "disconnect clears the account (header and Settings)"
    else
      bad "disconnect clears the account" "an address is still shown"
    fi
  else
    bad "disconnect clears the account" "Settings never showed Connect with Seeker again"
  fi
  shot "disconnected"
else
  bad "disconnect clears the account" "precondition: not signed in"
fi

# --------------------------------------------------------------------------------- wallet-side failures

echo
echo "=== wallet-side failures ==="
injection_test "declined authorization" btn_decline
injection_test "wallet internal error"  btn_simulate_internal_error

# ---------------------------------------------------------------------------------------------- health

echo
echo "=== health ==="
if [ -n "$APP_ANR" ]; then
  bad "the app never crashed" "Android reported the app as not responding ($APP_ANR)"
elif app_alive && ! $ADB logcat -d -b crash 2>/dev/null | grep -q "$APP"; then
  ok "the app never crashed"
else
  bad "the app never crashed" "process gone or a crash in the crash log"
fi
ensure_signed_out >/dev/null 2>&1 || true

# ------------------------------------------------------------------------------- OCR on real boards
#
# REPORT ONLY: every board in e2e/fixtures/boards/expected.json (see SOURCES.md there) goes through the app's photo
# path on this emulator: Scan -> Choose photo -> the Android Photo Picker -> on-device ML Kit OCR -> Confirm. Every
# slot, the unit and the thousand toggle are read from the dump and compared with expected.json, one OCR-PASS /
# OCR-MISS line per field. These lines never touch PASS/FAIL or the exit code. The flow stops at Confirm and backs
# out: "Looks right" is never pressed, so nothing reaches Result, the wallet or the chain. It runs after the health
# check, so a crash or "isn't responding" during OCR shows up as its own OCR line and cannot turn a check red.

OCR_DIR=e2e/fixtures/boards
OCR_DEV=/sdcard/Pictures
# The same folder by its real path: MediaProvider resolves scan requests against /storage, not the /sdcard link.
OCR_DEV_REAL=/storage/emulated/0/Pictures
OCR_GOT="${TMPDIR:-/tmp}/e2e-ocr-got.txt"
OCR_PASS=0; OCR_MISS=0; OCR_SKIP=0
# The picker is the system Photo Picker on API 33+ (MediaProvider module; the newer standalone photopicker package),
# or DocumentsUI on older images.
PICKER_RE='package="com\.(google\.)?android\.(providers\.media\.module|photopicker|documentsui)"'
MEDIA_PKGS='com.google.android.providers.media.module com.android.providers.media.module'
PICK_ITEM_RE='resource-id="[^"]*:id/(icon_thumbnail|icon_thumb|thumbnail)"|content-desc="Photo taken on[^"]*"'

opass() { echo "  OCR-PASS   $1"; OCR_PASS=$((OCR_PASS+1)); }
omiss() { echo "  OCR-MISS   $1"; OCR_MISS=$((OCR_MISS+1)); }
oskip() { echo "  OCR-SKIP: $1"; OCR_SKIP=$((OCR_SKIP+1)); }
# 134000000 -> 134,000,000 (awk, so it reads the same on macOS and Linux).
grp() { awk -v n="$1" 'BEGIN { s = n ""; o = ""; while (length(s) > 3) { o = "," substr(s, length(s) - 2) o; s = substr(s, 1, length(s) - 3) } print s o }'; }

# One line per expected field of a fixture: field|kind|side|want|level (field: unit, thousand, slot, empty, forbidden).
ocr_plan() {  # file
  node -e '
    const e = require("./" + process.argv[1] + "/expected.json")
    const b = e.boards.find((x) => x.file === process.argv[2])
    if (!b) process.exit(0)
    const out = [["unit", "", "", b.unit, b.level], ["thousand", "", "", String(b.thousand), b.level]]
    for (const k of ["sjc", "nhan9999", "24k", "18k"]) {
      const r = b.rows[k]
      // A side set to null: the board prints no price there (e.g. a buy-only row); nothing to check on that side.
      if (r) {
        for (const s of ["b", "s"]) if (r[s] != null) out.push(["slot", k, s, r[s], r.level])
      } else if (b.empty[k]) out.push(["empty", k, "", "", b.empty[k]])
    }
    if (b.forbidden.length) out.push(["forbidden", "", "", b.forbidden.join(","), "must"])
    for (const l of out) console.log(l.join("|"))
  ' "$OCR_DIR" "$1"
}

# Is the file published in MediaStore (what the Photo Picker lists)? The picker reads only rows with is_pending=0.
# A file written through /sdcard by the shell user starts with is_pending=1, and the shell user still sees its own
# pending row, so a query without that filter passes at once (run 47489962520: the poll passed, no scan ran, the
# row stayed pending, the picker's generation never moved and it showed "No photos or videos").
in_media() {
  $ADB shell "content query --uri content://media/external/images/media --projection _id --where \"_display_name='$1' AND is_pending=0 AND is_trashed=0\"" 2>/dev/null | grep -q '_id='
}
media_id() {
  $ADB shell "content query --uri content://media/external/images/media --projection _id --where \"_display_name='$1'\"" 2>/dev/null | sed -n 's/.*_id=\([0-9]*\).*/\1/p' | head -1
}
media_rm() {
  $ADB shell "content delete --uri content://media/external/images/media --where \"_display_name='$1'\"" >/dev/null 2>&1
  $ADB shell rm -f "$OCR_DEV/$1" >/dev/null 2>&1
}
# The row as MediaStore holds it, for the log when staging or picking goes wrong.
media_diag() {  # file
  $ADB shell "content query --uri content://media/external/images/media --projection _id:mime_type:_size:is_pending:is_trashed:owner_package_name:generation_modified --where \"_display_name='$1'\"" 2>&1 \
    | tr -d '\r' | head -2 | sed 's/^/         (media row: /; s/$/)/'
}

# Put exactly one fixture in the gallery: push, then always ask MediaProvider to scan it (scan_file clears
# is_pending and raises the generation the picker syncs on). Fallbacks: publish the row by setting is_pending=0
# (the shell user owns it), the scan broadcast sent to the media module by package, a scan of the whole volume.
# Then wait_for_idle, which also syncs the picker's own database (MediaStore.waitForIdle; CTS does the same).
# Fails when the row never becomes published.
ocr_stage() {  # file [previous file]
  local f="$1" i id
  # Only this board in the picker: every earlier fixture (all pushed by the shell user into Pictures/) goes first, so
  # "tap the newest" cannot pick a stale one (runs 47493886228 and 47496574362 showed 2 images in the picker).
  [ -n "${2:-}" ] && media_rm "$2"
  $ADB shell "content delete --uri content://media/external/images/media --where \"owner_package_name='com.android.shell' AND relative_path='Pictures/'\"" >/dev/null 2>&1
  $ADB shell "rm -f $OCR_DEV/*.png" >/dev/null 2>&1
  media_rm "$f"
  $ADB shell mkdir -p "$OCR_DEV" >/dev/null 2>&1
  $ADB push "$OCR_DIR/$f" "$OCR_DEV/$f" >/dev/null 2>&1 || return 1
  $ADB shell content call --uri content://media --method scan_file --arg "$OCR_DEV_REAL/$f" >/dev/null 2>&1
  for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    if in_media "$f"; then
      $ADB shell content call --uri content://media --method wait_for_idle >/dev/null 2>&1
      media_diag "$f"
      return 0
    fi
    if [ "$i" = 3 ]; then
      id=$(media_id "$f")
      [ -n "$id" ] && $ADB shell content update --uri "content://media/external/images/media/$id" --bind is_pending:i:0 >/dev/null 2>&1
    fi
    if [ "$i" = 6 ]; then
      for pkg in $MEDIA_PKGS; do
        $ADB shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d "file://$OCR_DEV_REAL/$f" -p "$pkg" >/dev/null 2>&1
      done
      $ADB shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1
    fi
    sleep 1
  done
  media_diag "$f"
  return 1
}

# Today -> Scan -> Choose photo -> tap the one thumbnail -> Confirm (or the app's no-numbers / error state).
# Sets OCR_END to confirm | none | error and OCR_WHY to a reason on failure.
ocr_pick() {
  local end n
  OCR_END=""; OCR_WHY=""
  go_tab today && find_scroll "$(rid today-scan)" && tap_cur "$(rid today-scan)" \
    && wait_for "$(rid screen-scan)" 20 || { OCR_WHY="Scan screen not reached"; return 1; }
  find_scroll "$(rid scan-choose-photo)" 4 && tap_cur "$(rid scan-choose-photo)" \
    || { OCR_WHY="no Choose photo row on Scan"; return 1; }
  end=$(( SECONDS + 25 ))
  while [ "$SECONDS" -lt "$end" ]; do
    if ! app_in_front; then snap && hasg "$PICKER_RE" && break; fi
    sleep 1
  done
  hasg "$PICKER_RE" || { OCR_WHY="no photo picker opened (front: $(top_resumed))"; return 1; }
  if ! wait_for "$PICK_ITEM_RE" 15; then
    OCR_WHY="the picker shows no thumbnail ($(grep -oE "$PICKER_RE" "$SNAP" | head -1))"
    media_diag "$OCR_F"
    $ADB logcat -d -s PickerSyncController 2>/dev/null | grep -E 'Latest ID/Gen|Cached ID/Gen|RESULT=' | tail -3 \
      | tr -d '\r' | sed 's/^/         (picker sync: /; s/$/)/'
    key 4; return 1
  fi
  n=$(grep -cE "$PICK_ITEM_RE" "$SNAP")
  [ "$n" -gt 1 ] && note "(the picker shows $n images; tapping the first, the newest)"
  tap_cur "$PICK_ITEM_RE"
  sleep 2
  # Single-select pickers return at once; a multi-select one needs its Add / Done button.
  if ! app_in_front; then
    snap
    tap_cur 'resource-id="[^"]*:id/button_add"' >/dev/null 2>&1 \
      || tap_cur 'text="(Add|ADD|Done|DONE|Select|SELECT)"' >/dev/null 2>&1 || true
  fi
  # On-device OCR on a software-rendered emulator is slow; ML Kit's first run also loads its model.
  if ! wait_for "$(rid 'screen-confirm|scan-no-numbers|scan-error')" 90; then
    OCR_WHY="neither Confirm nor a scan result within 90 s after picking (front: $(top_resumed))"; return 1
  fi
  if has_id screen-confirm; then OCR_END=confirm
  elif has_id scan-no-numbers; then OCR_END=none
  else OCR_END=error; OCR_WHY="the app could not read the photo: $(text_near "$(rid scan-error)")"; fi
  return 0
}

# Reads every slot, the unit and the thousand toggle on Confirm into $OCR_GOT ("key value" lines).
ocr_read_confirm() {
  local k s desc v u
  : > "$OCR_GOT"
  # 24K / 18K rows are drawn only when the parse filled one or after "Add 24K or 18K" (local UI state only).
  find_scroll "$(rid confirm-add-more)" 3 && tap_cur "$(rid confirm-add-more)" && sleep 1
  for k in sjc nhan9999 24k 18k; do
    for s in b s; do
      if find_scroll "$(rid "slot-$k-$s")" 4; then
        desc=$(attr_of "$(rid "slot-$k-$s")" content-desc)
        v=$(printf '%s' "$desc" | grep -oE '[0-9]{1,3}([.,][0-9]{3})+' | tail -1 | tr -d '.,')
        # No number: an empty slot says so ("<slot>: empty" / "<slot>: còn trống", a hint may follow); anything else
        # is a slot the app cannot read.
        [ -z "$v" ] && case "$desc" in *": empty"*|*": còn trống"*) v=empty ;; *) v=unreadable ;; esac
        echo "slot-$k-$s $v" >> "$OCR_GOT"
      else
        echo "slot-$k-$s missing" >> "$OCR_GOT"
      fi
    done
  done
  u=unknown
  if find_scroll "$(rid 'confirm-unit-(luong|chi)')" 4; then
    [ "$(attr_of "$(rid confirm-unit-luong)" selected)" = true ] && u=luong
    [ "$(attr_of "$(rid confirm-unit-chi)" selected)" = true ] && u=chi
  fi
  echo "unit $u" >> "$OCR_GOT"
  if find_scroll "$(rid confirm-thousands)" 4; then
    echo "thousand $(attr_of "$(rid confirm-thousands)" checked)" >> "$OCR_GOT"
  else
    echo "thousand unknown" >> "$OCR_GOT"
  fi
}
got() { awk -v k="$1" '$1 == k { print $2; exit }' "$OCR_GOT"; }
side_word() { [ "$1" = b ] && echo "Mua vào" || echo "Bán ra"; }
shown() { case "$1" in ''|empty|missing|unknown) echo "${1:-nothing}" ;; *[!0-9]*) echo "$1" ;; *) grp "$1" ;; esac; }

# One OCR-PASS / OCR-MISS line per planned field of a fixture, from $OCR_GOT (or all MISS with a reason).
ocr_report() {  # file [reason-for-all-miss]
  local f="$1" why="${2:-}" field k s want level g label v
  while IFS='|' read -r field k s want level; do
    case "$field" in
      unit|thousand) label="$f $field" ;;
      slot)          label="$f $k $(side_word "$s")" ;;
      empty)         label="$f $k stays empty" ;;
      forbidden)     label="$f no forbidden value in a slot" ;;
    esac
    if [ -n "$why" ]; then omiss "$label ($level): $why"; continue; fi
    case "$field" in
      unit|thousand)
        g=$(got "$field")
        if [ "$g" = "$want" ]; then opass "$label = $want ($level)"
        else omiss "$label ($level): expected $want, got $(shown "$g")"; fi ;;
      slot)
        g=$(got "slot-$k-$s")
        if [ "$g" = "$want" ]; then opass "$label = $(grp "$want") ($level)"
        else omiss "$label ($level): expected $(grp "$want"), got $(shown "$g")"; fi ;;
      empty)
        g="$(got "slot-$k-b") $(got "slot-$k-s")"
        # Only a slot read as empty counts; a slot not found on Confirm is a miss, not proof of an empty row.
        case "$g" in
          "empty empty") opass "$label ($level)" ;;
          *) omiss "$label ($level): got $(shown "$(got "slot-$k-b")") / $(shown "$(got "slot-$k-s")")" ;;
        esac ;;
      forbidden)
        g=""
        for v in $(printf '%s' "$want" | tr ',' ' '); do
          grep -q " $v\$" "$OCR_GOT" && g="${g:+$g, }$(grp "$v")"
        done
        if [ -z "$g" ]; then opass "$label ($level)"; else omiss "$label ($level): found $g"; fi ;;
    esac
  done < <(ocr_plan "$f")
}

echo
echo "=== OCR on real boards (report only) ==="
# CI swaps in the staging build here: same app, same signing key, but it logs every OCR read (chenh-ocr lines), so a
# misread board can become an exact parser test. The checks above ran on the release APK.
OCR_DUMPS=""
if [ -n "${E2E_OCR_APK:-}" ]; then
  if [ -f "$E2E_OCR_APK" ] && $ADB install -r -g "$E2E_OCR_APK" >/dev/null 2>&1; then
    note "(OCR runs on $E2E_OCR_APK, which logs each OCR read; the release APK ran every check above)"
    [ -n "$SHOTS" ] && OCR_DUMPS="$SHOTS/ocr-dump" && mkdir -p "$OCR_DUMPS"
    app_front; to_tabs >/dev/null 2>&1
  else
    note "(could not install $E2E_OCR_APK; OCR runs on the installed build, without dumps)"
  fi
fi
# The ML Kit lines of the board just read, from logcat, into the artifact.
ocr_dump() {  # file
  [ -n "$OCR_DUMPS" ] || return 0
  if $ADB logcat -d -s ReactNativeJS:V 2>/dev/null | node e2e/ocr-dump.mjs > "$OCR_DUMPS/$1.json" 2>/dev/null; then
    note "(OCR lines saved: ocr-dump/$1.json, $(grep -c '"text"' "$OCR_DUMPS/$1.json") lines)"
  else
    rm -f "$OCR_DUMPS/$1.json"; note "(no OCR dump found in logcat for $1)"
  fi
}
# Health was reported above; from here a crash or ANR is the OCR run's own finding.
APP_ANR=""
OCR_CRASH0=$($ADB logcat -d -b crash 2>/dev/null | grep -c "$APP")
# Every board in at most 35 minutes, whatever each bounded wait does (the e2e job has 75 minutes in all; the
# checks above take about 9). A board takes about a minute.
OCR_DEADLINE=$(( SECONDS + 2100 ))
OCR_FILES=$(node -p "require('./$OCR_DIR/expected.json').boards.map((b) => b.file).join(' ')" 2>/dev/null)
if [ "${E2E_SKIP_OCR:-0}" = 1 ]; then
  oskip "the OCR section is off in this run (E2E_SKIP_OCR=1)"
elif [ -z "$OCR_FILES" ]; then
  oskip "no fixtures ($OCR_DIR/expected.json not readable)"
else
  OCR_PREV=""
  for OCR_F in $OCR_FILES; do
    if [ ! -f "$OCR_DIR/$OCR_F" ]; then oskip "$OCR_F: fixture missing in $OCR_DIR"; continue; fi
    if [ "$SECONDS" -ge "$OCR_DEADLINE" ]; then oskip "$OCR_F: the OCR section ran out of its 35 minutes"; continue; fi
    if ! ocr_stage "$OCR_F" "$OCR_PREV"; then
      oskip "$OCR_F: MediaStore never published the pushed file (is_pending stayed 1), the picker could not show it"
      OCR_PREV="$OCR_F"; continue
    fi
    OCR_PREV="$OCR_F"
    if ! ocr_pick; then
      oskip "$OCR_F: $OCR_WHY"
      shot "ocr-$OCR_F"
      app_in_front || key 4
      to_tabs >/dev/null 2>&1
      continue
    fi
    case "$OCR_END" in
      confirm)
        sleep 2
        ocr_dump "$OCR_F"
        ocr_read_confirm
        note "(read: $(tr '\n' ' ' < "$OCR_GOT"))"
        # The slot grid, for the artifact.
        find_scroll "$(rid slot-sjc-b)" 4 >/dev/null 2>&1 || true
        shot "ocr-$OCR_F"
        ocr_report "$OCR_F" ;;
      none)
        ocr_dump "$OCR_F"
        shot "ocr-$OCR_F"
        ocr_report "$OCR_F" "OCR found no numbers on the photo" ;;
      *)
        shot "ocr-$OCR_F"
        oskip "$OCR_F: $OCR_WHY" ;;
    esac
    # Back out without signing: Confirm -> Scan -> Today (to_tabs closes any sheet or editor on the way).
    to_tabs >/dev/null 2>&1
  done
  [ -n "$OCR_PREV" ] && media_rm "$OCR_PREV"
fi
if [ -n "$APP_ANR" ]; then
  omiss "app health during OCR: Android reported the app as not responding ($APP_ANR)"
elif ! app_alive || [ "$($ADB logcat -d -b crash 2>/dev/null | grep -c "$APP")" -gt "$OCR_CRASH0" ]; then
  omiss "app health during OCR: process gone or a new crash in the crash log"
else
  opass "app health during OCR: no crash, no ANR"
fi
[ "$OCR_SKIP" -gt 0 ] && note "($OCR_SKIP OCR-SKIP: those boards were not read; see the reasons above)"
echo "=== OCR: $OCR_PASS matched, $OCR_MISS missed ==="


# --------------------------------------------------------------------- approve on the test server
#
# REPORT ONLY, and only with E2E_APPROVE=1 and E2E_STAGING_APK set: the one place this script approves a report
# signature. The staging APK talks to chenh-api-staging (TEST sponsor, its own HMAC secret, its own feed), never to
# the production feed. Before the wallet's approve button is pressed, the script reads Settings -> "Server: <host>"
# from the running app and refuses anything but the staging host (w_approve_report checks APPROVE_HOST_OK). The board
# is the typed test board above (made-up prices, not a shop) with the shop name `test`, typed one lowercase letter at
# a time; the script refuses to approve unless the field holds the whole word test (any case), the same rule as the
# server's TEST_SHOP, which keeps the report out of consensus. Then: the receipt, the staging feed lists the signature, and devnet shows the transaction with two
# signers (reporter and sponsor) and the chenh memo. APPROVE-PASS / APPROVE-MISS lines never touch the exit code.

STAGING_HOST=chenh-api-staging.vercel.app
# Public addresses. The staging server must report the first; an approved report must never be paid by the second.
TEST_SPONSOR=F4qfk7Pw1kowxeKMBpkhfEc7BsiyHjHxNRnq64VvnLpX
PRODUCTION_SPONSOR=LbGwykwhdSxYTdNwx9PUTsS2NntzpLsVCyKWdid4hQy
APPROVE_HOST_OK=0
AP_PASS=0; AP_MISS=0
apass() { echo "  APPROVE-PASS   $1"; AP_PASS=$((AP_PASS+1)); }
amiss() { echo "  APPROVE-MISS   $1"; AP_MISS=$((AP_MISS+1)); }
askip() { echo "  APPROVE-SKIP: $1"; }

# Approve a report sign request: only after this run read the staging host in the app's Settings.
w_approve_report() {
  [ "$APPROVE_HOST_OK" = 1 ] || return 9
  case "$W_SCREEN" in
    sign_tx|sign_msg) tap_cur 'id/btn_authorize"' ;;
    *) return 9 ;;
  esac
}

# Hold to sign, then approve the wallet's request. Sets SIGN_SCREEN (sign_tx = Path A, sign_msg = Path B).
sign_and_approve() {
  local end
  SIGN_SCREEN=none
  wait_for "$(rid sign-hold)" 10 || return 1
  hold "$(rid sign-hold)" 900 || return 1
  end=$(( SECONDS + 90 ))
  while [ "$SECONDS" -lt "$end" ]; do
    if in_wallet; then
      w_screen
      case "$W_SCREEN" in
        sign_tx|sign_msg)
          SIGN_SCREEN=$W_SCREEN
          w_approve_report || { tap_cur 'id/btn_decline"'; settle_after_wallet; return 9; }
          settle_after_wallet || { key 4; app_front; }
          # Path A asks once; a rebuild after an expired transaction asks once more.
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

echo
echo "=== approve on the test server (report only) ==="
if [ "${E2E_APPROVE:-0}" != 1 ]; then
  askip "off in this run (E2E_APPROVE=1 turns it on)"
elif [ -z "${E2E_STAGING_APK:-}" ] || [ ! -f "$E2E_STAGING_APK" ]; then
  askip "no staging APK (E2E_STAGING_APK)"
elif ! $ADB install -r -g "$E2E_STAGING_APK" >/dev/null 2>&1; then
  amiss "could not install $E2E_STAGING_APK"
else
  app_front; to_tabs >/dev/null 2>&1
  HOST_LINE=""
  if go_tab settings && find_scroll "$(rid settings-server)" 6; then HOST_LINE=$(text_near "$(rid settings-server)"); fi
  # The feed a report lands in is the sponsor's devnet history, not the host's: the server must also report the TEST
  # sponsor (the same rule as server/scripts/smoke.ts, pinned to the address).
  SPONSOR_NOW=$(curl -fsS --max-time 30 "https://$STAGING_HOST/api/health" 2>/dev/null \
    | node -e 'let s="";process.stdin.on("data",(d)=>(s+=d)).on("end",()=>{try{const h=JSON.parse(s);console.log(`${h.sponsor||""} ${h.cluster||""}`)}catch{console.log("")}})')
  case "$HOST_LINE" in
    "Server: $STAGING_HOST")
      if [ "$SPONSOR_NOW" = "$TEST_SPONSOR devnet" ] && [ "$TEST_SPONSOR" != "$PRODUCTION_SPONSOR" ]; then
        APPROVE_HOST_OK=1; apass "the app talks to the test server ($HOST_LINE; TEST sponsor on devnet)"
      else
        amiss "sponsor check: $STAGING_HOST reports '${SPONSOR_NOW:-nothing}', not the TEST sponsor on devnet; nothing is approved"
      fi ;;
    *) amiss "host check: Settings reads '${HOST_LINE:-nothing}', not $STAGING_HOST; nothing is approved" ;;
  esac
fi

AP_SIG=""
if [ "$APPROVE_HOST_OK" = 1 ]; then
  # Sign in on the test server (its sessions are its own).
  AP_IN=0
  if ensure_signed_out && go_tab today && snap && has_id account-connect; then
    tap_cur "$(rid account-connect)"
    if approve_sign_in; then AP_IN=1; apass "sign-in on the test server"; else amiss "sign-in on the test server failed"; fi
  else
    amiss "sign-in on the test server: no Connect button"
  fi
  if [ "$AP_IN" = 1 ] && go_tab today && find_scroll "$(rid today-scan)" && tap_cur "$(rid today-scan)" \
     && wait_for "$(rid 'screen-scan|scan-type-prices')" 20 && find_scroll "$(rid scan-type-prices)" \
     && tap_cur "$(rid scan-type-prices)" && wait_for "$(rid 'screen-confirm|slot-grid')" 20 \
     && type_slot slot-sjc-b "$SJC_BUY" "$SJC_BUY_SHOWN" && type_slot slot-sjc-s "$SJC_SELL" "$SJC_SELL_SHOWN" \
     && tap "$(rid confirm-looks-right)" && wait_for "$(rid 'sign-open')" 30 && tap_cur "$(rid sign-open)" \
     && wait_for "$(rid sign-hold)" 20; then
    # The shop name says this is a test, so the server marks the report test: true and keeps it out of consensus
    # (server/lib/feed.ts TEST_SHOP). Typed one lowercase letter at a time after the field has focus: no SPACE and no
    # SHIFT. In run 47518598420, `input text "CI%sTEST"` left touch mode, the field lost focus, focus fell on the
    # sheet's backdrop and the SPACE "clicked" it, which closed the sheet; the backdrop is now touch-only. Never BACK
    # here: once the keyboard is down, BACK closes the sheet. A tap on the sheet's title puts the keyboard away.
    sfocus() { grep -oE 'resource-id="[^"]*"[^>]*focused="true"' "$SNAP" | grep -oE 'resource-id="[^"]*"' | head -1; }
    sdiag()  { note "(shop $1: sheet $(has_id sign-sheet && echo up || echo GONE), focus ${2:-$(sfocus)}, text '$(attr_of "$(rid sign-shop)" text)')"; }
    SHOP_SET=""
    if tap_cur "$(rid sign-shop)" && wait_for "$(rid sign-shop)[^>]*focused=\"true\"" 10; then
      for ch in t e s t; do
        $ADB shell input text "$ch"; sleep 1
      done
      snap; sdiag "typed"; shot "approve-typed"
      has_id sign-sheet && tap_cur "$(rid sign-title)" && sleep 1
    else
      snap; sdiag "no focus"
    fi
    # Keyboard keys must not close the sheet. Two Space presses leave touch mode, as adb's keys did in that run.
    snap
    if has_id sign-sheet; then
      key 62; sleep 1; snap; SPACE_FOCUS=$(sfocus)
      key 62; sleep 1; snap
      if has_id sign-sheet; then
        apass "keyboard Space twice on the open sign sheet: it stays open (focus: ${SPACE_FOCUS:-none})"
      else
        amiss "keyboard Space twice closed the sign sheet (focus after the first: ${SPACE_FOCUS:-none})"
        tap "$(rid sign-open)" >/dev/null 2>&1 && wait_for "$(rid sign-hold)" 20 || true
      fi
      if has_id sign-sheet && hasg "$(rid sign-shop)[^>]*focused=\"true\""; then
        tap_cur "$(rid sign-title)" >/dev/null 2>&1; sleep 1
      fi
    fi
    snap; SHOP_SET=$(attr_of "$(rid sign-shop)" text); sdiag "before the hold"
    shot "approve-sheet"
    if ! has_id sign-sheet; then
      amiss "the sign sheet closed before the hold; nothing is approved"
    elif ! printf '%s' "$SHOP_SET" | grep -qiE '(^|[^[:alnum:]_])test([^[:alnum:]_]|$)'; then
      amiss "the shop field reads '$SHOP_SET', not a TEST shop; nothing is approved"
    elif sign_and_approve; then
      end=$(( SECONDS + 120 ))
      while [ "$SECONDS" -lt "$end" ]; do
        snap || { sleep 1; continue; }
        if sc_card; then sc_close; continue; fi
        hasg "$SEALED_RE" && break
        has_id sign-failed && break
        sleep 2
      done
      shot "approve-result"
      if hasg "$SEALED_RE"; then
        find_scroll "$(rid sealed-signature)" 4 >/dev/null 2>&1 || true
        AP_SIG=$(attr_of "$(rid sealed-signature)" content-desc | grep -oE '[1-9A-HJ-NP-Za-km-z]{80,90}' | head -1)
        AP_PATH=$(text_near "$(rid sealed-path)")
        apass "approved in the wallet ($SIGN_SCREEN) -> receipt: ${AP_PATH:-path ?}, signature ${AP_SIG:-not read}"
        shot "approve-sealed"
      else
        amiss "approved in the wallet ($SIGN_SCREEN) but no receipt: $(text_near "$(rid 'sign-(failed|pending)')")"
      fi
    else
      amiss "the wallet never asked to sign within 90 s (or the approve guard refused)"
    fi
  elif [ "$AP_IN" = 1 ]; then
    amiss "could not reach the sign sheet with the typed board"
  fi
fi

if [ -n "$AP_SIG" ]; then
  # The staging feed lists it (a fresh query each time: the CDN caches each URL for a while).
  end=$(( SECONDS + 120 )); AP_FEED=0; n=0
  while [ "$SECONDS" -lt "$end" ]; do
    n=$((n + 1))
    if curl -fsS --max-time 20 "https://$STAGING_HOST/api/feed?limit=$((20 + n % 20))" 2>/dev/null | grep -q "$AP_SIG"; then
      AP_FEED=1; break
    fi
    sleep 10
  done
  if [ "$AP_FEED" = 1 ]; then apass "the staging feed lists $AP_SIG"; else amiss "the staging feed did not list $AP_SIG within 120 s"; fi
  # Devnet: two signers (reporter, sponsor) on Path A, and the chenh memo in the logs.
  TX_FACTS=$(curl -fsS --max-time 20 https://api.devnet.solana.com -H 'content-type: application/json' \
    -d "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"getTransaction\",\"params\":[\"$AP_SIG\",{\"encoding\":\"json\",\"maxSupportedTransactionVersion\":0,\"commitment\":\"confirmed\"}]}" 2>/dev/null \
    | node -e '
      let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
        const r = JSON.parse(s || "{}").result
        if (!r) return console.log("not found")
        const memo = (r.meta.logMessages || []).find((l) => /chenh:v1/.test(l)) ? "chenh memo" : "no chenh memo"
        const payer = r.transaction.message.accountKeys[0]
        console.log(`${r.transaction.message.header.numRequiredSignatures} signers, ${memo}, err ${JSON.stringify(r.meta.err)}, payer ${payer}`)
      })')
  # The fee payer is the sponsor whose feed lists the report: it must be the TEST sponsor.
  case "$TX_FACTS" in
    *"payer $PRODUCTION_SPONSOR") amiss "devnet: PAID BY THE PRODUCTION SPONSOR ($TX_FACTS)" ;;
    "2 signers, chenh memo, err null, payer $TEST_SPONSOR") apass "devnet: $TX_FACTS" ;;
    "1 signers, chenh memo, err null, payer $TEST_SPONSOR") [ "$SIGN_SCREEN" = sign_msg ] && apass "devnet (Path B anchor): $TX_FACTS" || amiss "devnet: $TX_FACTS" ;;
    *) amiss "devnet: ${TX_FACTS:-no answer}" ;;
  esac
fi
echo "=== APPROVE: $AP_PASS passed, $AP_MISS missed ==="

# -------------------------------------------------------------------------------------- GWP-ASan stays off
#
# REPORT ONLY. Run 47538455075 lost a cold start to a SIGSEGV inside GWP-ASan's backtrace on free
# (android_unsafe_frame_pointer_chase, called from libhermesvm.so on a Hermes fiber stack), so
# plugins/with-gwp-asan-off.ts sets android:gwpAsanMode="never". Android 14+ samples only about 1 in 128 launches, so a
# green run proves nothing by itself. This section forces GWP-ASan on with the platform's GWP_ASAN compat change
# (135634846; userdebug and eng images accept the override for any app), which the framework consults only when the
# manifest leaves gwpAsanMode out (Zygote.decideGwpAsanLevel), and then reads /proc/<pid>/maps as root (su 0):
#   control  fakewallet, which has no gwpAsanMode, must show [anon:GWP-ASan ...] mappings, or the check proves nothing;
#   Chênh    must show none.
# A [persist.]libc.debug.gwp_asan.<option>.system_default or .<package> property turns GWP-ASan on despite "never"
# (bionic reads the *.app_default ones only for "always" apps), so any such property is reported. Both overrides are
# reset afterwards, also from an EXIT trap if the run stops in between (am compat overrides are saved on the device and
# survive a reboot). With E2E_NO_RESTART=1 the Chênh half is skipped: it needs a cold start. GWP-PASS / GWP-MISS lines
# never touch the exit code.

GWP_ASAN_CHANGE=135634846
G_PASS=0; G_MISS=0; G_CONTROL=0
G_ON=""  # packages whose override is on and not reset yet
gpass() { echo "  GWP-PASS   $1"; G_PASS=$((G_PASS+1)); }
gmiss() { echo "  GWP-MISS   $1"; G_MISS=$((G_MISS+1)); }
gskip() { echo "  GWP-SKIP: $1"; }

gwp_compat() {  # enable|reset <package>; succeeds only on the platform's own success line
  local out
  out=$($ADB shell am compat "$1" "$GWP_ASAN_CHANGE" "$2" 2>&1 | tr -d '\r')
  note "am compat $1 $GWP_ASAN_CHANGE $2: ${out:-no output}"
  # ActivityManagerShellCommand.runCompat prints a refusal as the bare SecurityException message ("Cannot override ...").
  case "$1:$out" in
    enable:*"Enabled change $GWP_ASAN_CHANGE for $2."*) return 0 ;;
    reset:*"Reset change $GWP_ASAN_CHANGE for $2 to default value."* | reset:*"No override exists for changeId $GWP_ASAN_CHANGE."*) return 0 ;;
  esac
  return 1
}

gwp_on() {  # <package>; enables the override and remembers it for the reset
  gwp_compat enable "$1" || return 1
  G_ON="$G_ON $1"
}

gwp_off() {  # <package>; resets the override, reports a reset the platform refused
  gwp_compat reset "$1" >/dev/null ||
    gmiss "could not reset the GWP_ASAN compat change for $1 (by hand: adb shell am compat reset $GWP_ASAN_CHANGE $1)"
  G_ON=$(printf '%s\n' $G_ON | grep -vxF -- "$1" | tr '\n' ' ')
}

gwp_off_all() { local p; for p in $G_ON; do gwp_off "$p"; done; }

gwp_launch() {  # <package> [component]; prints the pid of a fresh process, or nothing
  local i pid=""
  $ADB shell am force-stop "$1" >/dev/null 2>&1
  if [ -n "${2:-}" ]; then
    $ADB shell am start -n "$2" >/dev/null 2>&1
  else
    $ADB shell monkey -p "$1" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  fi
  for i in 1 2 3 4 5 6 7 8 9 10; do
    sleep 1
    pid=$($ADB shell pidof "$1" 2>/dev/null | tr -d '\r' | awk '{ print $1 }')
    [ -n "$pid" ] && break
  done
  [ -n "$pid" ] && sleep 3
  printf '%s' "$pid"
}

gwp_maps() {  # <pid>; prints how many of its mappings GWP-ASan named, nothing if the maps are unreadable
  local maps
  maps=$($ADB shell su 0 cat "/proc/$1/maps" 2>/dev/null | tr -d '\r')
  [ -n "$maps" ] || return 0
  printf '%s\n' "$maps" | grep -c 'GWP-ASan' || true
}

echo
echo "=== GWP-ASan stays off (report only) ==="
# getprop prints "[name]: [value]"; compare the part after the option as a string (no regex escaping of the package).
G_PROPS=$($ADB shell getprop 2>/dev/null | tr -d '\r' | awk -v app="$APP" '
  match($0, /^\[(persist\.)?libc\.debug\.gwp_asan\.[a-z_]+\./) {
    rest = substr($0, RLENGTH + 1); target = substr(rest, 1, index(rest, "]") - 1)
    if (target == "system_default" || target == app) print
  }')
if [ -z "$G_PROPS" ]; then
  gpass "no libc.debug.gwp_asan.*.system_default or *.$APP property (either would turn GWP-ASan on despite the manifest)"
else
  gmiss "libc.debug.gwp_asan properties that override \"never\" for $APP are set: $(printf '%s' "$G_PROPS" | tr '\n' ' ')"
fi
# Which build is installed now: the OCR and approve sections swap in the staging APK (same manifest, same prebuild).
G_SHA=$($ADB shell "sha256sum \$(pm path $APP | head -n1 | cut -d: -f2)" 2>/dev/null | tr -d '\r' | cut -c1-64)
G_BUILD="build ${G_SHA:0:12}"
[ -f chenh.apk ] && [ "$G_SHA" = "$(sha256sum chenh.apk | cut -c1-64)" ] && G_BUILD="release APK"
[ -n "${E2E_STAGING_APK:-}" ] && [ -f "$E2E_STAGING_APK" ] && [ "$G_SHA" = "$(sha256sum "$E2E_STAGING_APK" | cut -c1-64)" ] &&
  G_BUILD="staging APK"
if [ "$($ADB shell su 0 id -u 2>/dev/null | tr -d '\r')" != 0 ]; then
  gskip "no root shell (su 0) on this device, so another app's /proc/<pid>/maps cannot be read"
else
  trap gwp_off_all EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  # Control: an app without the attribute gets GWP-ASan on every launch once the change is on.
  if gwp_on "$FW"; then
    G_PID=$(gwp_launch "$FW")
    G_N=""; [ -n "$G_PID" ] && G_N=$(gwp_maps "$G_PID")
    gwp_off "$FW"
    $ADB shell am force-stop "$FW" >/dev/null 2>&1
    if [ -z "$G_PID" ] || [ -z "$G_N" ]; then
      gmiss "control: could not read fakewallet's mappings (pid ${G_PID:-none})"
    elif [ "$G_N" -gt 0 ]; then
      gpass "control: with the GWP_ASAN compat change on, fakewallet (no gwpAsanMode) has $G_N GWP-ASan mappings"
      G_CONTROL=1
    else
      gmiss "control: fakewallet has no GWP-ASan mappings even with the change on, so the next line proves nothing"
    fi
  else
    gskip "the platform refused the GWP_ASAN compat change (a user build, or force_non_debuggable_final_build_for_compat)"
  fi
  # Chênh: the same change, and the manifest's "never" must win.
  if [ "${E2E_NO_RESTART:-0}" = 1 ]; then
    gskip "E2E_NO_RESTART=1: measuring Chênh needs a fresh process, so the app is left running"
  elif [ "$G_CONTROL" = 1 ] && gwp_on "$APP"; then
    G_PID=$(gwp_launch "$APP" "$APP/.MainActivity")
    G_N=""; [ -n "$G_PID" ] && G_N=$(gwp_maps "$G_PID")
    gwp_off "$APP"
    if [ -z "$G_PID" ]; then
      gmiss "Chênh ($G_BUILD) did not start with the change on"
    elif [ -z "$G_N" ]; then
      gmiss "could not read the mappings of Chênh ($G_BUILD, pid $G_PID)"
    elif [ "$G_N" -eq 0 ]; then
      gpass "with the same change on, Chênh ($G_BUILD) has 0 GWP-ASan mappings: android:gwpAsanMode=\"never\" wins"
    else
      gmiss "Chênh ($G_BUILD) has $G_N GWP-ASan mappings with the change on: the manifest does not turn GWP-ASan off"
    fi
  elif [ "$G_CONTROL" = 1 ]; then
    gmiss "the platform accepted the change for fakewallet but refused it for Chênh"
  fi
  gwp_off_all
  trap - EXIT INT TERM
fi
app_front >/dev/null 2>&1 || true
echo "=== GWP-ASan: $G_PASS passed, $G_MISS missed ==="

echo
echo "=== $PASS passed, $FAIL failed ==="
for n in ${FAILED+"${FAILED[@]}"}; do echo "  failed: $n"; done
[ "$FAIL" -eq 0 ]
