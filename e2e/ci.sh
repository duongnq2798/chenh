#!/usr/bin/env bash
# CI entry for the wallet e2e: install the release APK and fakewallet, record the screen, run the
# flows, keep screenshots, recordings and logcat in e2e-out/ for the workflow artifact.
set -uo pipefail
cd "$(dirname "$0")/.."

export ADB="${ADB:-$ANDROID_HOME/platform-tools/adb}"
OUT=e2e-out
mkdir -p "$OUT"
APP=$(node -p "require('./app.json').expo.android.package")

$ADB wait-for-device
$ADB shell settings put global window_animation_scale 0
$ADB install -r -g fakewallet-v1-release.apk
$ADB install -r -g chenh.apk
# Let the freshly booted emulator finish its start-up work (Play services) before driving the UI.
sleep 45
# The launcher can come out of boot wedged (run 47484510487: "Pixel Launcher isn't responding" every 5 s). Restart it
# once before the flows; Android brings the home app back by itself.
$ADB shell am force-stop com.google.android.apps.nexuslauncher 2>/dev/null || true
sleep 5
$ADB logcat -c

# screenrecord stops at 180 s, so record in segments until told to stop.
(
  i=0
  while [ ! -f "$OUT/.stop" ]; do
    $ADB shell screenrecord --bit-rate 4000000 --time-limit 170 "/sdcard/rec-$i.mp4"
    i=$((i + 1))
  done
) &
REC=$!

$ADB shell am start -n "$APP/.MainActivity"
sleep 15
$ADB exec-out screencap -p > "$OUT/00-launch.png"

# chenh-staging.apk (test server, logs OCR reads) is swapped in after every check has run on chenh.apk: for the OCR
# section, and (E2E_APPROVE=1) for the one approved report, which goes to the test server's own feed.
# E2E_OCR=0 (the second wallet leg) skips the OCR section.
STAGING_APK=""
[ -f chenh-staging.apk ] && STAGING_APK=chenh-staging.apk
OCR_APK="$STAGING_APK"
SKIP_OCR=0
[ "${E2E_OCR:-1}" = 0 ] && SKIP_OCR=1 && OCR_APK=""
E2E_SHOTS="$OUT" E2E_OCR_APK="$OCR_APK" E2E_SKIP_OCR="$SKIP_OCR" E2E_STAGING_APK="$STAGING_APK" E2E_APPROVE="${E2E_APPROVE:-0}" bash e2e/fakewallet.sh 2>&1 | tee "$OUT/e2e.log"
STATUS=${PIPESTATUS[0]}

$ADB exec-out screencap -p > "$OUT/99-end.png"
touch "$OUT/.stop"
$ADB shell pkill -INT screenrecord || true
sleep 4
wait "$REC" 2>/dev/null || true
for f in $($ADB shell ls /sdcard/ | tr -d '\r' | grep '^rec-.*\.mp4$'); do $ADB pull "/sdcard/$f" "$OUT/$f" >/dev/null; done
$ADB logcat -d > "$OUT/logcat.txt"
grep -E "ReactNativeJS|AndroidRuntime|FATAL" "$OUT/logcat.txt" | tail -200 > "$OUT/logcat-app.txt" || true
rm -f "$OUT/.stop"
exit "$STATUS"
