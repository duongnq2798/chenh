/**
 * Confirm (DESIGN §9.3): "Check the numbers". The photo with its number chips, the row × side grid, the board unit
 * and multiplier, range checks on every change, then "Looks right", which builds the report draft (with the photo's
 * SHA-256 when there is a photo) and hands it to Result. Works fully offline: nothing here needs the network.
 * Direction A: the photo is a framed print; the grid is the ledger of a paper slip (seen time on top, a perforation,
 * then Mua vào / Bán ra wells with prices in the ledger voice); locked chips are gold leaf with the lock; the unit
 * and multiplier sit in a sunken well under the slip; "Looks right" is the gold-leaf action in the sticky footer.
 */
import { router } from 'expo-router'
import { useEffect, useMemo, useReducer, useState } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import {
  Badge,
  Button,
  Card,
  CheckGlyph,
  Chip,
  ClockGlyph,
  FlaskIcon,
  InfoIcon,
  PaperSlip,
  Perforation,
  Screen,
  StateCard,
  Text,
  useColors,
} from '@/components/ui'
import { radii, spacing } from '@/constants/theme'
import { groupDigits } from '@/lib/format'
import { useT } from '@/lib/i18n'
import { buildReportDraft, photoSha256 } from '@/lib/report'
import type { Kind, Unit } from '@/shared/gold'
import { KIND_KEY } from '@/features/sign/labels'
import { useCapture, type Capture } from '@/features/scan/capture'
import {
  chipPlacements,
  chipValue,
  checkValue,
  confirmedRows,
  confirmReducer,
  emptyState,
  evaluate,
  splitKey,
  stateFromParse,
  type SlotKey,
  type SlotView,
  type Suggestion,
} from '@/features/confirm/board-state'
import { slotCode } from '@/features/confirm/copy'
import { handToResult } from '@/features/confirm/handoff'
import { PhotoBoard, type PhotoChip } from '@/features/confirm/photo-board'
import { SlotGrid } from '@/features/confirm/slot-grid'
import { SlotEditor } from '@/features/confirm/slot-editor'
import { haptic } from '@/utils/haptics'
import { dualTime } from '@/utils/time'

const EXTRA_KINDS: Kind[] = ['24k', '18k']
const MAX_REPORT_AGE_MS = 7 * 24 * 3_600_000

type HashState = { status: 'none' } | { status: 'working' } | { status: 'done'; hex: string } | { status: 'failed' }

export default function ConfirmScreen() {
  const { t } = useT()
  const capture = useCapture()
  if (!capture) {
    return (
      <Screen title={t('confirm.title')} testID="screen-confirm">
        <StateCard
          kind="empty"
          title={t('confirm.noCaptureTitle')}
          body={t('confirm.noCaptureBody')}
          actionLabel={t('today.scanCta')}
          onAction={() => router.replace('/scan')}
          testID="confirm-no-capture"
        />
      </Screen>
    )
  }
  // A new capture starts a fresh grid.
  return <ConfirmBoard key={capture.id} capture={capture} />
}

function ConfirmBoard({ capture }: { capture: Capture }) {
  const { t, lang } = useT()
  const colors = useColors()
  const [state, dispatch] = useReducer(confirmReducer, capture, (c: Capture) =>
    c.parse ? stateFromParse(c.parse) : emptyState(),
  )
  const evaluation = useMemo(() => evaluate(state), [state])
  const placements = useMemo(() => chipPlacements(state), [state])
  const [editing, setEditing] = useState<SlotKey | null>(null)
  const [showExtra, setShowExtra] = useState(() =>
    EXTRA_KINDS.some((k) => state.slots[`${k}.b`] || state.slots[`${k}.s`]),
  )
  const [photoFailed, setPhotoFailed] = useState(false)
  const [hash, setHash] = useState<HashState>({ status: capture.photo ? 'working' : 'none' })
  const [submitError, setSubmitError] = useState<string | null>(null)

  const photoUri = capture.photo?.uri ?? null
  // SHA-256 of the photo, started as soon as Confirm opens; `hashRun` restarts it after a failure.
  const [hashRun, setHashRun] = useState(0)
  useEffect(() => {
    if (!photoUri) return
    let alive = true
    photoSha256(photoUri)
      .then((hex) => alive && setHash({ status: 'done', hex }))
      .catch(() => alive && setHash({ status: 'failed' }))
    return () => {
      alive = false
    }
  }, [photoUri, hashRun])
  const retryHash = () => {
    setHash({ status: 'working' })
    setHashRun((n) => n + 1)
  }
  const [openedAt] = useState(() => Date.now())

  const observedAt = new Date(capture.observedAt)
  const seen = dualTime(observedAt)
  const tooOld = openedAt - observedAt.getTime() > MAX_REPORT_AGE_MS

  const holding = state.selected !== null
  const chips: PhotoChip[] = state.chips.map((chip) => {
    const placed = placements.get(chip.id)
    const value = chipValue(chip, state.unit, state.scale)
    const outOfRange = checkValue(value, state.unit, state.scale) !== null
    const code = placed ? slotCode(t, splitKey(placed).kind, splitKey(placed).side) : undefined
    return {
      chip,
      look: state.selected === chip.id ? 'selected' : placed ? 'locked' : 'loose',
      outOfRange,
      code,
      label: placed
        ? t('confirm.chipAssigned', { n: chip.digits, slot: code ?? '' })
        : t('confirm.chipLoose', { n: chip.digits }),
    }
  })

  const onSlot = (slot: SlotView) => {
    setSubmitError(null)
    if (state.selected !== null) {
      dispatch({ type: 'assign', slot: slot.key })
      haptic('chipLocked')
      return
    }
    setEditing(slot.key)
  }

  const onFix = (s: Suggestion) => {
    if (s === 'per-chi') dispatch({ type: 'unit', unit: 'chi' })
    else if (s === 'per-luong') dispatch({ type: 'unit', unit: 'luong' })
    else if (s === 'thousands-on') dispatch({ type: 'scale', scale: 1000 })
    else dispatch({ type: 'scale', scale: 1 })
  }

  const editingEntry = editing ? state.slots[editing] : undefined
  const editingInitial = (() => {
    if (!editingEntry) return null
    if (editingEntry.from === 'typed') return editingEntry.number
    const chip = state.chips.find((c) => c.id === editingEntry.chipId)
    const v = chip ? chipValue(chip, state.unit, state.scale) : null
    // Start from the chip's number as the board writes it; a reading that is not a whole multiple starts empty.
    return v !== null && v % state.scale === 0 ? v / state.scale : null
  })()

  const looksRight = () => {
    // The fingerprint must be finished (or knowingly skipped) so the draft never silently drops it.
    if (!evaluation.ready || hash.status === 'working' || hash.status === 'failed') return
    setSubmitError(null)
    const img = hash.status === 'done' ? hash.hex : null
    const built = buildReportDraft({ unit: state.unit, rows: confirmedRows(evaluation), observedAt, img })
    if (!built.ok) {
      setSubmitError(built.errors.join(', '))
      return
    }
    const handed = handToResult({ draft: built.report, photoUri, sample: capture.sample })
    if (!handed.ok) {
      setSubmitError(handed.errors.join(', '))
      return
    }
    router.push('/result')
  }

  const continueWithoutHash = () => {
    setHash({ status: 'none' })
  }

  const blockerText =
    evaluation.blocker?.code === 'row'
      ? t('confirm.fixRowFirst', { kind: t(KIND_KEY[evaluation.blocker.kind]) })
      : evaluation.blocker?.code === 'empty'
        ? t('confirm.empty')
        : hash.status === 'working'
          ? t('confirm.fingerprinting')
          : hash.status === 'failed'
            ? t('confirm.hashFailed')
            : undefined

  const visibleRows = evaluation.rows.filter((r) => !EXTRA_KINDS.includes(r.kind) || showExtra)
  const hint = holding
    ? t('confirm.hintSelected')
    : state.chips.length > 0
      ? t('confirm.hint')
      : capture.photo
        ? t('scan.noPrices')
        : t('confirm.hintNoChips')

  const blocked = !evaluation.ready || hash.status === 'working' || hash.status === 'failed'

  return (
    <Screen
      title={t('confirm.title')}
      testID="screen-confirm"
      footer={
        <Button
          label={t('confirm.looksRight')}
          onPress={looksRight}
          icon={<CheckGlyph size={20} color={colors.onGoldLeaf} />}
          disabled={blocked}
          disabledReason={blockerText}
          testID="confirm-looks-right"
        />
      }
    >
      <View
        style={[
          styles.hint,
          holding
            ? { backgroundColor: colors.goldTint, borderColor: colors.gold }
            : { backgroundColor: 'transparent', borderColor: 'transparent' },
        ]}
      >
        <InfoIcon size={20} color={holding ? colors.ink : colors.inkMuted} />
        <Text
          variant="body"
          tone={holding ? 'ink' : 'inkMuted'}
          style={styles.grow}
          accessibilityLiveRegion="polite"
          testID="confirm-hint"
        >
          {hint}
        </Text>
        {holding ? (
          <Button
            label={t('common.cancel')}
            variant="ghost"
            onPress={() => dispatch({ type: 'deselect' })}
            testID="confirm-deselect"
          />
        ) : null}
      </View>

      {capture.photo && !photoFailed ? (
        <PhotoBoard
          uri={capture.photo.uri}
          width={capture.photo.width}
          height={capture.photo.height}
          chips={chips}
          chipHint={t('confirm.chipHint')}
          photoLabel={t('confirm.photoA11y', { n: state.chips.length })}
          onChip={(id) => dispatch({ type: 'select', chipId: id })}
          onError={() => setPhotoFailed(true)}
        />
      ) : null}
      {capture.photo && photoFailed ? (
        <StateCard
          kind="error"
          title={t('confirm.photoFailed')}
          actionLabel={t('confirm.chooseAnother')}
          onAction={() => router.back()}
          testID="confirm-photo-failed"
        />
      ) : null}

      <PaperSlip testID="confirm-slip">
        {capture.sample ? (
          <Badge
            label={t('confirm.sampleBadge')}
            glyph={<FlaskIcon size={16} color={colors.ink} />}
            style={styles.badge}
            testID="confirm-sample-badge"
          />
        ) : null}
        <Text variant="ledger" tone="inkMuted" testID="confirm-seen">
          {t('sealed.seen', { utc: seen.utc, local: seen.local, offset: seen.offset })}
        </Text>
        {tooOld ? (
          <View style={styles.noteLine}>
            <ClockGlyph size={16} color={colors.warn} />
            <Text variant="small" tone="warn" style={styles.grow} testID="confirm-too-old">
              {t('confirm.tooOld')}
            </Text>
          </View>
        ) : null}
        <Perforation style={styles.perforation} />
        <SlotGrid
          rows={visibleRows}
          unit={state.unit}
          holding={holding}
          onSlot={onSlot}
          onFix={onFix}
          onSwap={(kind) => dispatch({ type: 'swap', kind })}
        />
        {!showExtra ? (
          <Button
            label={t('confirm.addMore')}
            variant="text"
            onPress={() => setShowExtra(true)}
            testID="confirm-add-more"
          />
        ) : null}
      </PaperSlip>

      <Card variant="sunken" style={styles.settings}>
        <Text variant="bodyStrong">{t('confirm.unit')}</Text>
        <View style={styles.chips}>
          {(['luong', 'chi'] as Unit[]).map((u) => (
            <Chip
              key={u}
              label={t(u === 'luong' ? 'unit.perLuong' : 'unit.perChi')}
              selected={state.unit === u}
              onPress={() => dispatch({ type: 'unit', unit: u })}
              testID={`confirm-unit-${u}`}
            />
          ))}
        </View>
        <View style={[styles.hairline, { backgroundColor: colors.line }]} />
        <View style={styles.switchRow}>
          <Text variant="body" style={styles.grow} nativeID="confirm-thousands-label">
            {t('confirm.thousands')}
          </Text>
          <Switch
            testID="confirm-thousands"
            value={state.scale === 1000}
            onValueChange={(on) => dispatch({ type: 'scale', scale: on ? 1000 : 1 })}
            accessibilityLabel={t('confirm.thousands')}
            trackColor={{ true: colors.gold, false: colors.lineStrong }}
            thumbColor={state.scale === 1000 ? colors.goldLeaf : colors.surface}
          />
        </View>
        {state.scale !== 1 && state.scale !== 1000 ? (
          <Text variant="small" tone="inkMuted" testID="confirm-scale-other">
            {t('confirm.scaleOther', { n: groupDigits(state.scale, lang) })}
          </Text>
        ) : null}
      </Card>

      {hash.status === 'failed' ? (
        <StateCard kind="error" title={t('confirm.hashFailed')} onAction={retryHash} testID="confirm-hash-failed" />
      ) : null}
      {hash.status === 'failed' ? (
        <Button
          label={t('confirm.continueWithoutHash')}
          variant="text"
          onPress={continueWithoutHash}
          testID="confirm-continue-without-hash"
        />
      ) : null}
      {submitError ? (
        <StateCard kind="error" title={t('error.invalidReport')} code={submitError} testID="confirm-draft-error" />
      ) : null}

      <SlotEditor
        visible={editing !== null}
        title={editing ? slotCode(t, splitKey(editing).kind, splitKey(editing).side) : ''}
        unit={state.unit}
        scale={state.scale}
        initial={editingInitial}
        canClear={Boolean(editingEntry)}
        onSave={(n) => {
          if (editing) dispatch({ type: 'type', slot: editing, number: n })
          setEditing(null)
        }}
        onClear={() => {
          if (editing) dispatch({ type: 'clear', slot: editing })
          setEditing(null)
        }}
        onClose={() => setEditing(null)}
      />
    </Screen>
  )
}

const styles = StyleSheet.create({
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radii.control,
    borderWidth: 1,
    marginHorizontal: -spacing.md,
  },
  badge: { alignSelf: 'flex-start' },
  noteLine: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
  perforation: { marginVertical: spacing.xs },
  settings: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  hairline: { height: StyleSheet.hairlineWidth },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48 },
  grow: { flex: 1 },
})
