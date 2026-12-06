# shellcheck shell=bash
#
# OCR picker helpers: put one fixture board in the gallery (ocr_stage), pick it through Today -> Scan -> Choose photo
# -> the Photo Picker (ocr_pick), read Confirm (ocr_read_confirm) and report it against expected.json (ocr_report).
#
# Sourced, never run. It needs e2e/fakewallet.sh's basics (ADB, SNAP, snap, hasg, rid, has_id, tap_cur, go_tab,
# find_scroll, note, ...), and sourcing it runs no adb command: it only sets variables and defines functions.
# e2e/fakewallet.sh sources it where its "OCR on real boards" section starts, so a normal run defines all of this at
# the same point and in the same order as when it lived inline; with E2E_LIB=1 (e2e/demo.sh) fakewallet.sh sources it
# before it returns. ocr_pick reads $OCR_F (the board being read) when it logs a picker failure: set it first.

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
