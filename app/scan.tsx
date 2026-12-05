/**
 * Scan (DESIGN §9.2), direction A: the live camera in a frame with still white viewfinder corners and the hint on a
 * scrim, then the shutter, a gold-leaf coin (the one thing to touch here), and the other ways in as rows on paper:
 * Choose photo, Type prices, and Try a sample board (only when real sample photos are bundled).
 * A photo is read on this phone (ML Kit OCR, no network) and then checked on Confirm.
 */
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as ImagePicker from 'expo-image-picker'
import { router, useIsFocused } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native'
import { Button, Card, FlaskIcon, InfoIcon, ScanIcon, Screen, StateCard, Text, useColors } from '@/components/ui'
import { elevation, radii, spacing } from '@/constants/theme'
import { useT } from '@/lib/i18n'
import {
  hasNumbers,
  observedAtFromExif,
  readBoard,
  setCapture,
  type CapturedPhoto,
  type CaptureSource,
} from '@/features/scan/capture'
import type { BoardParse } from '@/features/scan/parse-board'
import { sampleBoards, sampleUri, type SampleBoard } from '@/features/scan/samples'
import { OptionList, OptionRow } from '@/features/scan/option-row'
import { CameraIcon, PhotoIcon, TypeIcon, ViewfinderCorners } from '@/features/scan/scan-icons'
import { openLink } from '@/utils/open-link'

/**
 * For someone with no board in front of them (a judge, an emulator): SJC's own price page, read in CI from a phone
 * screenshot (e2e/fixtures/boards/sjc-phone-*). Every number is still confirmed on Confirm.
 */
export const PRICE_PAGE_URL = 'https://sjc.com.vn/gia-vang-online'

type Phase =
  | { kind: 'idle' }
  | { kind: 'reading' }
  | { kind: 'none'; pending: Pending }
  | { kind: 'failed'; pending: Pending | null; code: string }

interface Pending {
  source: CaptureSource
  photo: CapturedPhoto
  sample: SampleBoard | null
  observedAt: string
  parse: BoardParse | null
}

/** The native module's error code when it gives one (expo CodedError), else our own. */
function errorCode(e: unknown, fallback: string): string {
  const code = e && typeof e === 'object' && 'code' in e ? (e as { code: unknown }).code : null
  return typeof code === 'string' && /^[\w:.-]{1,64}$/.test(code) ? code : fallback
}

export default function ScanScreen() {
  const { t } = useT()
  const colors = useColors()
  const focused = useIsFocused()
  const [permission, requestPermission] = useCameraPermissions()
  const [cameraOk, setCameraOk] = useState<boolean | null>(null)
  const [ready, setReady] = useState(false)
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [frame, setFrame] = useState({ width: 0, height: 0 })
  const camera = useRef<CameraView>(null)
  const samples = sampleBoards()
  const busy = phase.kind === 'reading'

  useEffect(() => {
    let alive = true
    CameraView.isAvailableAsync()
      .then((ok) => alive && setCameraOk(ok))
      .catch(() => alive && setCameraOk(false))
    return () => {
      alive = false
    }
  }, [])

  const goConfirm = (p: Omit<Pending, 'photo'> & { photo: CapturedPhoto | null }) => {
    setCapture(p)
    setPhase({ kind: 'idle' })
    router.push('/confirm')
  }

  /** OCR on the phone, then Confirm; "no numbers" and OCR failures stay here with the ways forward. */
  const read = async (pending: Omit<Pending, 'parse'>) => {
    setPhase({ kind: 'reading' })
    let parse: BoardParse
    try {
      parse = await readBoard(pending.photo.uri)
    } catch (e) {
      setPhase({ kind: 'failed', pending: { ...pending, parse: null }, code: errorCode(e, 'ocr-failed') })
      return
    }
    if (!hasNumbers(parse)) {
      setPhase({ kind: 'none', pending: { ...pending, parse } })
      return
    }
    goConfirm({ ...pending, parse })
  }

  const shoot = async () => {
    if (!camera.current || busy) return
    const now = new Date()
    try {
      const pic = await camera.current.takePictureAsync({ quality: 0.85, shutterSound: false })
      if (!pic?.uri) throw new Error('no-photo')
      await read({
        source: 'camera',
        photo: { uri: pic.uri, width: pic.width ?? 0, height: pic.height ?? 0 },
        sample: null,
        observedAt: now.toISOString(),
      })
    } catch (e) {
      setPhase({ kind: 'failed', pending: null, code: errorCode(e, 'capture-failed') })
    }
  }

  const choose = async () => {
    if (busy) return
    try {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, exif: true })
      if (res.canceled || !res.assets?.[0]) return
      const a = res.assets[0]
      const observedAt = observedAtFromExif(a.exif ?? null, new Date())
      await read({
        source: 'library',
        photo: { uri: a.uri, width: a.width ?? 0, height: a.height ?? 0 },
        sample: null,
        observedAt: observedAt.toISOString(),
      })
    } catch (e) {
      setPhase({ kind: 'failed', pending: null, code: errorCode(e, 'picker-failed') })
    }
  }

  const trySample = async (sample: SampleBoard) => {
    if (busy) return
    setPhase({ kind: 'reading' })
    try {
      const uri = await sampleUri(sample)
      await read({ source: 'sample', photo: { uri, width: 0, height: 0 }, sample, observedAt: sample.takenAt })
    } catch (e) {
      setPhase({ kind: 'failed', pending: null, code: errorCode(e, 'sample-failed') })
    }
  }

  const typePrices = (pending?: Pending | null) => {
    if (pending) goConfirm({ ...pending, parse: pending.parse })
    else goConfirm({ source: 'manual', photo: null, sample: null, observedAt: new Date().toISOString(), parse: null })
  }

  const granted = Boolean(permission?.granted)
  const showCamera = cameraOk === true && granted
  const noCamera = cameraOk === false
  const sampleRows = samples.map((s) => (
    <OptionRow
      key={s.id}
      label={s.shop}
      detail={t('result.sampleFrom', { shop: s.shop, date: s.date, who: s.takenBy })}
      accessibilityLabel={t('result.sampleFrom', { shop: s.shop, date: s.date, who: s.takenBy })}
      icon={<FlaskIcon size={22} color={colors.ink} />}
      onPress={() => void trySample(s)}
      disabled={busy}
      testID={`scan-sample-${s.id}`}
    />
  ))

  const otherWays = (
    <View style={styles.ways}>
      {showCamera ? (
        <Text variant="caption" tone="inkMuted" style={styles.waysHead}>
          {t('scan.otherWays')}
        </Text>
      ) : null}
      <OptionList>
        <OptionRow
          label={t('scan.choosePhoto')}
          detail={t('scan.choosePhotoDetail')}
          icon={<PhotoIcon size={22} color={colors.ink} />}
          onPress={() => void choose()}
          disabled={busy}
          testID="scan-choose-photo"
        />
        <OptionRow
          label={t('scan.typePrices')}
          icon={<TypeIcon size={22} color={colors.ink} />}
          onPress={() => typePrices()}
          disabled={busy}
          testID="scan-type-prices"
        />
      </OptionList>
      <Card testID="scan-no-board">
        <View style={styles.noteLine}>
          <InfoIcon size={20} color={colors.ink} />
          <View style={styles.grow}>
            <Text variant="label">{t('scan.noBoardTitle')}</Text>
            <Text variant="small" tone="inkMuted">
              {t('scan.noBoardBody')}
            </Text>
          </View>
        </View>
        <Button
          label={t('scan.noBoardOpen')}
          variant="ghost"
          block
          onPress={() => void openLink(PRICE_PAGE_URL)}
          testID="scan-open-price-page"
        />
      </Card>
      {samples.length > 0 ? (
        <View style={styles.ways} testID="scan-samples">
          <Text variant="caption" tone="inkMuted" style={styles.waysHead}>
            {t('scan.sample')}
          </Text>
          <OptionList>{sampleRows}</OptionList>
        </View>
      ) : null}
    </View>
  )

  const status =
    phase.kind === 'reading' ? (
      <View
        style={[styles.reading, { backgroundColor: colors.surfaceSunken }]}
        testID="scan-reading"
        accessibilityLiveRegion="polite"
      >
        <ActivityIndicator color={colors.ink} importantForAccessibility="no" />
        <Text variant="body">{t('scan.reading')}</Text>
      </View>
    ) : phase.kind === 'none' ? (
      <Card testID="scan-no-numbers">
        <View style={styles.noteLine}>
          <InfoIcon size={20} color={colors.ink} />
          <Text variant="body" style={styles.grow} accessibilityLiveRegion="polite">
            {t('scan.noPrices')}
          </Text>
        </View>
        <Button
          label={t('scan.typeForPhoto')}
          variant="secondary"
          icon={<TypeIcon size={20} color={colors.ink} />}
          onPress={() => typePrices(phase.pending)}
          testID="scan-type-for-photo"
        />
        <Button
          label={t('scan.tryAgain')}
          variant="ghost"
          block
          onPress={() => setPhase({ kind: 'idle' })}
          testID="scan-try-again"
        />
      </Card>
    ) : phase.kind === 'failed' ? (
      <View style={styles.ways}>
        <StateCard
          kind="error"
          title={t('error.ocrFailed')}
          code={phase.code}
          onAction={() => setPhase({ kind: 'idle' })}
          testID="scan-error"
        />
        {phase.pending ? (
          <Button
            label={t('scan.typeForPhoto')}
            variant="secondary"
            icon={<TypeIcon size={20} color={colors.ink} />}
            onPress={() => typePrices(phase.pending)}
            testID="scan-type-for-photo"
          />
        ) : null}
      </View>
    ) : null

  const shutterOff = !ready || busy

  return (
    <Screen title={t('scan.title')} testID="screen-scan">
      {showCamera ? (
        <View
          style={[styles.camera, { backgroundColor: colors.photoBg, borderColor: colors.lineStrong }]}
          onLayout={(e) =>
            setFrame({
              width: Math.round(e.nativeEvent.layout.width),
              height: Math.round(e.nativeEvent.layout.height),
            })
          }
        >
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing="back"
            mode="picture"
            active={focused && phase.kind !== 'reading'}
            animateShutter={false}
            onCameraReady={() => setReady(true)}
            onMountError={() => setCameraOk(false)}
            testID="scan-camera"
          />
          <ViewfinderCorners width={frame.width} height={frame.height} />
          <View style={[styles.cameraHint, { backgroundColor: colors.chipScrim }]}>
            <ScanIcon size={18} color={colors.onChip} />
            <Text variant="small" tone="onChip" style={styles.grow}>
              {t('scan.hint')}
            </Text>
          </View>
        </View>
      ) : null}

      {showCamera ? (
        <View style={styles.shutterRow}>
          <Pressable
            testID="scan-shutter"
            onPress={() => void shoot()}
            disabled={shutterOff}
            accessibilityRole="button"
            accessibilityLabel={t('scan.capture')}
            accessibilityState={{ disabled: shutterOff, busy }}
            style={({ pressed }) => [styles.shutterPress, { opacity: shutterOff ? 0.45 : pressed ? 0.85 : 1 }]}
          >
            <View
              style={[
                styles.shutter,
                { backgroundColor: colors.surface, borderColor: colors.gold },
                shutterOff ? null : { elevation: elevation.button, shadowColor: colors.shadow },
              ]}
            >
              <View style={[styles.shutterLeaf, { backgroundColor: colors.goldLeaf, borderColor: colors.gold }]}>
                <View pointerEvents="none" style={[styles.shutterFrame, { borderColor: colors.goldFrame }]} />
                <ScanIcon size={26} color={colors.onGoldLeaf} />
              </View>
            </View>
            <Text variant="label" importantForAccessibility="no">
              {t('scan.capture')}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {cameraOk === true && !granted && permission ? (
        permission.canAskAgain ? (
          <Card testID="scan-permission" style={styles.permission}>
            <View style={[styles.permissionSeat, { backgroundColor: colors.goldTint, borderColor: colors.gold }]}>
              <CameraIcon size={28} color={colors.ink} />
            </View>
            <Text variant="heading" align="center">
              {t('scan.permissionTitle')}
            </Text>
            <Text variant="body" tone="inkMuted" align="center">
              {t('scan.permissionBody')}
            </Text>
            <Button
              label={t('scan.permissionAllow')}
              onPress={() => void requestPermission().catch(() => setCameraOk(false))}
              testID="scan-permission-allow"
            />
          </Card>
        ) : (
          <Card testID="scan-permission-denied" style={styles.permission}>
            <View style={[styles.permissionSeat, { backgroundColor: colors.surfaceSunken, borderColor: colors.line }]}>
              <CameraIcon size={28} color={colors.inkMuted} />
            </View>
            <Text variant="heading" align="center">
              {t('scan.permissionDenied')}
            </Text>
            <Text variant="body" tone="inkMuted" align="center">
              {t('scan.permissionBody')}
            </Text>
            <Button
              label={t('scan.openSettings')}
              variant="secondary"
              onPress={() => void Linking.openSettings().catch(() => {})}
              testID="scan-open-settings"
            />
          </Card>
        )
      ) : null}

      {noCamera ? (
        <View style={styles.noteLine}>
          <InfoIcon size={20} color={colors.inkMuted} />
          <Text variant="body" tone="inkMuted" style={styles.grow} testID="scan-no-camera">
            {t('scan.noCamera')}
          </Text>
        </View>
      ) : null}

      {status}
      {otherWays}
    </Screen>
  )
}

const CAMERA_HEIGHT = 400
const SHUTTER = 76
const LEAF = 60
const styles = StyleSheet.create({
  camera: { height: CAMERA_HEIGHT, borderRadius: radii.control, borderWidth: 1, overflow: 'hidden' },
  cameraHint: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.control,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  shutterRow: { alignItems: 'center' },
  shutterPress: { alignItems: 'center', gap: spacing.xs, minWidth: 96, paddingVertical: spacing.xxs },
  shutter: {
    width: SHUTTER,
    height: SHUTTER,
    borderRadius: SHUTTER / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterLeaf: {
    width: LEAF,
    height: LEAF,
    borderRadius: LEAF / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterFrame: {
    position: 'absolute',
    top: 3,
    left: 3,
    right: 3,
    bottom: 3,
    borderRadius: (LEAF - 6) / 2,
    borderWidth: 1,
  },
  permission: { alignItems: 'stretch', gap: spacing.md, paddingVertical: spacing.xl },
  permissionSeat: {
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.control,
  },
  noteLine: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  grow: { flex: 1 },
  ways: { gap: spacing.sm },
  waysHead: { marginTop: spacing.xs },
})
