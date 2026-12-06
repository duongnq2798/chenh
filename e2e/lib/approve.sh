# shellcheck shell=bash
#
# The one approve path for a report sign request, and its guard.
#
# THE ONE RULE (e2e/fakewallet.sh): a report sign request is never approved against the production server. The only
# approve button pressed on a sign request is pressed by w_approve_report, which refuses (returns 9) unless the caller
# set APPROVE_HOST_OK=1, and a caller sets that only after it has read "Server: chenh-api-staging.vercel.app" in the
# running app's Settings and https://chenh-api-staging.vercel.app/api/health has named the TEST sponsor on devnet
# (fakewallet.sh "approve on the test server", e2e/demo.sh step b). Sourcing this file sets APPROVE_HOST_OK=0.
#
# Sourced, never run. It needs e2e/fakewallet.sh's basics (W_SCREEN, w_screen, w_approve, tap_cur, hold, wait_for,
# settle_after_wallet, SEALED_RE, ...), and sourcing it runs no adb command. fakewallet.sh sources it where its
# "approve on the test server" section starts, so a normal run defines all of this at the same point as when it lived
# inline; with E2E_LIB=1 (e2e/demo.sh) fakewallet.sh sources it before it returns.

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
