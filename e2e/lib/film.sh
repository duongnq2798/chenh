# shellcheck shell=bash
#
# Film helpers shared by e2e/demo-ci.sh and e2e/demo.sh: the device clock in milliseconds, the device set up for
# filming (animations at normal speed, a dot under every touch, a clean status bar, no heads-up notifications), and
# the app's language for a locale leg.
#
# Sourced, never run, after e2e/fakewallet.sh in library mode (E2E_LIB=1), whose helpers it uses (ADB, APP, SNAP,
# snap, rid, attr_of, wait_for, app_front, app_in_front, go_tab, find_scroll, tap_cur, note). Sourcing it runs no adb
# command: it only sets variables and defines functions.

# ------------------------------------------------------------------------------------------- device time

# DEV_MS_CMD is a device shell command that prints the device clock as epoch milliseconds; beats.tsv and recs.tsv both
# use it, so a beat's place in a recording is its time minus the segment's start. Toybox date may not know %3N or %N:
# then it is seconds * 1000 and DEV_MS_NOTE says so. demo-ci.sh passes both to demo.sh, so they agree.
DEV_MS_CMD="${DEV_MS_CMD:-}"
DEV_MS_NOTE="${DEV_MS_NOTE:-}"
devtime_init() {
  local out
  [ -n "$DEV_MS_CMD" ] && return 0
  out=$($ADB shell 'date +%s%3N' 2>/dev/null | tr -d '\r')
  if printf '%s' "$out" | grep -qE '^[0-9]{13}$'; then DEV_MS_CMD='date +%s%3N'; DEV_MS_NOTE=""; return 0; fi
  out=$($ADB shell 'date +%s%N' 2>/dev/null | tr -d '\r')
  if printf '%s' "$out" | grep -qE '^[0-9]{19}$'; then DEV_MS_CMD='date +%s%N | cut -c1-13'; DEV_MS_NOTE=""; return 0; fi
  # shellcheck disable=SC2016 # expanded by the device's shell, not here
  DEV_MS_CMD='echo $(date +%s)000'
  DEV_MS_NOTE="device date prints no milliseconds: seconds*1000"
}
dev_ms() { $ADB shell "$DEV_MS_CMD" 2>/dev/null | tr -d '\r' | head -1; }

# --------------------------------------------------------------------------------------- the device, filmed

# Animations at their normal speed (the e2e job turns them off), a dot under every touch, and no heads-up notification
# sliding over the app while it is filmed. Global and system settings survive a framework restart.
film_settings_on() {
  $ADB shell settings put global window_animation_scale 1 >/dev/null 2>&1
  $ADB shell settings put global transition_animation_scale 1 >/dev/null 2>&1
  $ADB shell settings put global animator_duration_scale 1 >/dev/null 2>&1
  $ADB shell settings put system show_touches 1 >/dev/null 2>&1
  $ADB shell settings put global heads_up_notifications_enabled 0 >/dev/null 2>&1
}

# SystemUI demo mode: the same clean status bar in every frame (12:00, battery full and not charging, full Wi-Fi, no
# mobile signal, no notification icons). SystemUI forgets it when it restarts, so call it again after a framework
# restart.
sysui_demo() { $ADB shell am broadcast -a com.android.systemui.demo -e command "$@" >/dev/null 2>&1; }
demo_mode_on() {
  $ADB shell settings put global sysui_demo_allowed 1 >/dev/null 2>&1
  sysui_demo enter
  sysui_demo clock -e hhmm 1200
  sysui_demo battery -e level 100 -e plugged false
  sysui_demo network -e wifi show -e level 4 -e fully true
  sysui_demo network -e mobile hide
  sysui_demo notifications -e visible false
}

# ---------------------------------------------------------------------------------------------- language

# The language Today shows now, from a fresh dump: SEEN_LANG=vi | en | unknown. The words are the app's own
# (lib/i18n-strings.ts): today.scanCta "Quét bảng giá" / "Scan a board" on the plate, tab.today "Hôm nay" / "Today"
# as the Today tab's label.
SEEN_LANG=unknown
read_today_lang() {
  local tab=""
  SEEN_LANG=unknown
  snap || return 0
  tab=$(attr_of "$(rid tab-today)" content-desc)
  if grep -qF 'Quét bảng giá' "$SNAP" || [ "${tab#Hôm nay}" != "$tab" ]; then
    SEEN_LANG=vi
  elif grep -qF 'Scan a board' "$SNAP" || [ "${tab#Today}" != "$tab" ]; then
    SEEN_LANG=en
  fi
}

# Cold start to Today, then read its language.
launch_read_lang() {
  $ADB shell am force-stop "$APP" >/dev/null 2>&1
  sleep 1
  app_front
  wait_for "$(rid screen-today)" 60 || true
  sleep 3
  read_today_lang
}

# 1. Android 13+ per-app language (the app restarts to take it).
locale_per_app() {  # tag
  local out
  out=$($ADB shell cmd locale set-app-locales "$APP" --locales "$1" 2>&1 | tr -d '\r')
  note "(cmd locale set-app-locales $APP --locales $1: ${out:-no output})"
}

# 2. The system language: adb root, persist.sys.locale, restart the framework (zygote), wait until it is back, return
# adbd to the shell user, then the film settings and the status bar again (SystemUI restarted with it).
locale_system() {  # tag
  local old new end acts
  $ADB root >/dev/null 2>&1
  sleep 3
  timeout 90 $ADB wait-for-device >/dev/null 2>&1 || true
  if [ "$($ADB shell id -u 2>/dev/null | tr -d '\r')" != 0 ]; then
    note "(adb root was refused on this image)"
    return 1
  fi
  old=$($ADB shell pidof system_server 2>/dev/null | tr -d '\r')
  $ADB shell setprop persist.sys.locale "$1"
  $ADB shell setprop ctl.restart zygote
  new=""
  end=$(( SECONDS + 240 ))
  while [ "$SECONDS" -lt "$end" ]; do
    sleep 3
    new=$($ADB shell pidof system_server 2>/dev/null | tr -d '\r')
    { [ -n "$new" ] && [ "$new" != "$old" ]; } || continue
    [ "$($ADB shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = 1 ] || continue
    # Read whole, then matched: under pipefail a grep -q that stops early on a long dump can fail the pipe.
    acts=$($ADB shell dumpsys activity activities 2>/dev/null)
    case "$acts" in *topResumedActivity=*) break ;; esac
  done
  note "(framework restart: system_server ${old:-?} -> ${new:-?}, persist.sys.locale=$($ADB shell getprop persist.sys.locale 2>/dev/null | tr -d '\r'))"
  $ADB unroot >/dev/null 2>&1
  sleep 3
  timeout 90 $ADB wait-for-device >/dev/null 2>&1 || true
  $ADB shell wm dismiss-keyguard >/dev/null 2>&1
  $ADB shell input keyevent 82 >/dev/null 2>&1
  sleep 20
  film_settings_on
  demo_mode_on
  [ -n "$new" ] && [ "$new" != "$old" ]
}

# 3. The app's own Settings -> Language chip (settings-lang-vi / -en; kept in the app's storage).
locale_in_app() {  # vi | en
  app_in_front || app_front
  go_tab settings || return 1
  find_scroll "$(rid "settings-lang-$1")" 4 || return 1
  tap_cur "$(rid "settings-lang-$1")" >/dev/null || return 1
  sleep 2
  go_tab today || return 1
  sleep 2
  read_today_lang
}

lang_of_tag() { case "$1" in vi | vi-* | vi_*) echo vi ;; *) echo en ;; esac; }

# Put the app in the leg's language before filming. Sets DEMO_LOCALE_WAY to how it got there (device: nothing was
# needed; per-app; system; in-app; english: nothing worked) and prints one DEMO-PASS / DEMO-MISS line.
# Sourcing keeps a value passed in: demo.sh sources this file after demo-ci.sh handed it the way it found, and
# locale_reapply needs that way after pm clear.
DEMO_LOCALE_WAY="${DEMO_LOCALE_WAY:-none}"
locale_setup() {  # tag (en-US, vi-VN, ...)
  local tag="$1" want
  want=$(lang_of_tag "$tag")
  launch_read_lang
  if [ "$SEEN_LANG" = "$want" ]; then
    DEMO_LOCALE_WAY=device
    echo "  DEMO-PASS   locale $tag: the app already shows $want"
    return 0
  fi
  if [ "$want" = en ]; then
    DEMO_LOCALE_WAY=none
    echo "  DEMO-MISS   locale $tag: Today reads '$SEEN_LANG', not English"
    return 1
  fi
  locale_per_app "$tag"
  launch_read_lang
  if [ "$SEEN_LANG" = "$want" ]; then
    DEMO_LOCALE_WAY=per-app
    echo "  DEMO-PASS   locale $tag: per-app language (cmd locale set-app-locales); Today reads $want"
    return 0
  fi
  note "(the app ignored the per-app language: Today reads '$SEEN_LANG')"
  if locale_system "$tag"; then
    launch_read_lang
    if [ "$SEEN_LANG" = "$want" ]; then
      DEMO_LOCALE_WAY=system
      echo "  DEMO-PASS   locale $tag: system language (persist.sys.locale, framework restarted); Today reads $want"
      return 0
    fi
    note "(system language set, but Today reads '$SEEN_LANG')"
  else
    note "(the system language could not be set)"
  fi
  if locale_in_app "$want" && [ "$SEEN_LANG" = "$want" ]; then
    DEMO_LOCALE_WAY=in-app
    echo "  DEMO-PASS   locale $tag: the app's Settings -> Language; Today reads $want"
    return 0
  fi
  DEMO_LOCALE_WAY=english
  echo "  DEMO-MISS   locale $tag: neither the per-app language, the system language nor the app's own setting took (Today reads '$SEEN_LANG'); the film runs in English"
  return 1
}

# After the app's data was cleared (demo.sh, release part): the same language again, the same way.
locale_reapply() {  # tag way
  local want
  want=$(lang_of_tag "$1")
  launch_read_lang
  [ "$SEEN_LANG" = "$want" ] && return 0
  case "$2" in
    per-app) locale_per_app "$1"; launch_read_lang ;;
    in-app) locale_in_app "$want" || true ;;
  esac
  [ "$SEEN_LANG" = "$want" ]
}
