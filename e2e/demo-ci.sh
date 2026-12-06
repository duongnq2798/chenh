#!/usr/bin/env bash
# CI entry for the demo film (workflow_dispatch with demo=true; .github/workflows/android.yml, job "demo"): install Fake
# Wallet and the staging APK, set the emulator up for filming, put the app in the leg's language, record the screen
# and run e2e/demo.sh. chenh.apk (the release build) is installed later by demo.sh, for its read-only last part.
#
# Everything lands in e2e-out/demo/ for the artifact demo-<locale>:
#   rec-N.mp4            the screen, in 170 s segments at 12 Mbps (screenrecord stops at 180 s)
#   recs.tsv             rec-N.mp4<TAB>device epoch ms at that segment's start<TAB>note; the time is written by the same
#                        device shell command that starts screenrecord, just before it, in the clock beats.tsv uses
#   beats.tsv, shots/, miss/, demo-signature.txt   from e2e/demo.sh
#   demo.log             this script's output and demo.sh's
#   logcat.txt           the device log of the filmed run
#
# DEMO_LOCALE (default en-US) is the leg's language. vi-VN: first the app's own per-app language (cmd locale
# set-app-locales), then the system language (adb root, persist.sys.locale, framework restart), then the app's
# Settings -> Language; each is checked on Today. Which one worked is logged and passed to demo.sh. All of it happens
# before the recording starts.
set -uo pipefail
cd "$(dirname "$0")/.."

export ADB="${ADB:-$ANDROID_HOME/platform-tools/adb}"
OUT=e2e-out/demo
rm -rf "$OUT"
mkdir -p "$OUT/shots"
DEMO_LOCALE="${DEMO_LOCALE:-en-US}"

E2E_LIB=1
# The helpers (snap, go_tab, ...) for the language check; no adb command, no test. It leaves the shell in the repo root.
# shellcheck source=e2e/fakewallet.sh
. e2e/fakewallet.sh
# shellcheck source=e2e/lib/film.sh
. e2e/lib/film.sh

# One segment after another until told to stop. The start time is taken on the device, in the same shell command.
rec_loop() {
  local i=0
  while [ ! -f "$OUT/.stop" ]; do
    $ADB shell "$DEV_MS_CMD > /sdcard/rec-$i.start; screenrecord --bit-rate 12000000 --time-limit 170 /sdcard/rec-$i.mp4"
    i=$((i + 1))
  done
}

main() {
  local status rec f n start
  echo "=== demo setup ($DEMO_LOCALE) ==="
  $ADB wait-for-device
  devtime_init
  echo "  device clock: $DEV_MS_CMD${DEV_MS_NOTE:+ ($DEV_MS_NOTE)}"
  $ADB install -r -g fakewallet-v1-release.apk || { echo "  could not install fakewallet-v1-release.apk"; return 1; }
  $ADB install -r -g chenh-staging.apk || { echo "  could not install chenh-staging.apk"; return 1; }
  [ -f chenh.apk ] || echo "  (no chenh.apk here: demo.sh will report the release part as a miss)"
  film_settings_on
  demo_mode_on
  # Let the freshly booted emulator finish its start-up work (Play services) before driving the UI.
  sleep 45
  # The launcher can come out of boot wedged (run 47484510487); restart it once, Android brings it back by itself.
  $ADB shell am force-stop com.google.android.apps.nexuslauncher 2>/dev/null || true
  sleep 5
  read -r W H < <($ADB shell wm size 2>/dev/null | tr -d '\r' | awk -F'[ x]' '/size/ {w=$(NF-1); h=$NF} END {print w, h}')
  case "${W:-}${H:-}" in '' | *[!0-9]*) W=1080; H=2400 ;; esac

  echo
  echo "=== language: $DEMO_LOCALE ==="
  locale_setup "$DEMO_LOCALE" || true
  echo "  set by: $DEMO_LOCALE_WAY"

  # The film opens on the home screen; demo.sh cold-starts the app.
  $ADB shell am force-stop "$APP" >/dev/null 2>&1
  $ADB shell input keyevent 3 >/dev/null 2>&1
  demo_mode_on
  sleep 3
  $ADB logcat -c
  $ADB shell 'rm -f /sdcard/rec-*.mp4 /sdcard/rec-*.start'
  rm -f "$OUT/.stop"
  rec_loop &
  rec=$!
  sleep 3

  echo
  DEMO_OUT="$OUT" DEMO_LOCALE="$DEMO_LOCALE" DEMO_LOCALE_WAY="$DEMO_LOCALE_WAY" DEMO_RELEASE_APK=chenh.apk \
    DEV_MS_CMD="$DEV_MS_CMD" DEV_MS_NOTE="$DEV_MS_NOTE" bash e2e/demo.sh
  status=$?

  sleep 3
  touch "$OUT/.stop"
  $ADB shell pkill -INT screenrecord || true
  sleep 5
  wait "$rec" 2>/dev/null || true
  : > "$OUT/recs.tsv"
  for f in $($ADB shell ls /sdcard/ | tr -d '\r' | grep -E '^rec-[0-9]+\.mp4$' | sort -t- -k2 -n); do
    n=${f#rec-}; n=${n%.mp4}
    $ADB pull "/sdcard/$f" "$OUT/$f" >/dev/null
    start=$($ADB shell cat "/sdcard/rec-$n.start" 2>/dev/null | tr -d '\r')
    printf '%s\t%s\t%s\n' "$f" "$start" "${DEV_MS_NOTE:-}" >> "$OUT/recs.tsv"
  done
  echo "  recordings: $(wc -l < "$OUT/recs.tsv" | tr -d ' ') segment(s)"
  $ADB logcat -d > "$OUT/logcat.txt"
  rm -f "$OUT/.stop"
  return "$status"
}

main 2>&1 | tee "$OUT/demo.log"
exit "${PIPESTATUS[0]}"
