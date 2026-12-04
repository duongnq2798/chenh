/**
 * Scan (DESIGN §9.2): the camera with viewfinder corners and a 72 dp shutter, plus three other ways in:
 * Choose photo, Try a sample board (only when real sample photos are bundled), Type prices.
 * A photo is read on this phone (ML Kit OCR, no network) and then checked on Confirm.
 */
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as ImagePicker from 'expo-image-picker'
import { router, useIsFocused } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native'
import { Button, Card, Screen, StateCard, Text, useColors } from '@/components/ui'
import { radii, spacing } from '@/constants/theme'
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

  const otherWays = (
    <View style={styles.ways}>
      {noCamera && samples.length > 0 ? <SampleList samples={samples} onPick={trySample} disabled={busy} /> : null}
      <Button
        label={t('scan.choosePhoto')}
        variant={showCamera ? 'text' : 'secondary'}
        onPress={() => void choose()}
        disabled={busy}
        testID="scan-choose-photo"
      />
      {!noCamera && samples.length > 0 ? <SampleList samples={samples} onPick={trySample} disabled={busy} /> : null}
      <Button
        label={t('scan.typePrices')}
        variant={showCamera ? 'text' : 'secondary'}
        onPress={() => typePrices()}
        disabled={busy}
        testID="scan-type-prices"
      />
    </View>
  )

  const status =
    phase.kind === 'reading' ? (
      <View style={styles.reading} testID="scan-reading" accessibilityLiveRegion="polite">
        <ActivityIndicator color={colors.ink} importantForAccessibility="no" />
        <Text variant="body">{t('scan.reading')}</Text>
      </View>
    ) : phase.kind === 'none' ? (
      <Card testID="scan-no-numbers">
        <Text variant="body" accessibilityLiveRegion="polite">
          {t('scan.noPrices')}
        </Text>
        <Button
          label={t('scan.typeForPhoto')}
          variant="secondary"
          onPress={() => typePrices(phase.pending)}
          testID="scan-type-for-photo"
        />
        <Button
          label={t('scan.tryAgain')}
          variant="text"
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
            onPress={() => typePrices(phase.pending)}
            testID="scan-type-for-photo"
          />
        ) : null}
      </View>
    ) : null

  return (
    <Screen title={t('scan.title')} testID="screen-scan">
      {showCamera ? (
        <View style={[styles.camera, { backgroundColor: colors.photoBg }]}>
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
          <Viewfinder />
          <View style={[styles.cameraHint, { backgroundColor: colors.chipScrim }]}>
            <Text variant="small" tone="onChip">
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
            disabled={!ready || busy}
            accessibilityRole="button"
            accessibilityLabel={t('scan.capture')}
            accessibilityState={{ disabled: !ready || busy, busy }}
            style={({ pressed }) => [
              styles.shutter,
              { borderColor: colors.ink, opacity: !ready || busy ? 0.45 : pressed ? 0.8 : 1 },
            ]}
          >
            <View style={[styles.shutterInner, { backgroundColor: colors.ink }]} />
          </Pressable>
        </View>
      ) : null}

      {cameraOk === true && !granted && permission ? (
        permission.canAskAgain ? (
          <Card testID="scan-permission">
            <Text variant="heading">{t('scan.permissionTitle')}</Text>
            <Text variant="body" tone="inkMuted">
              {t('scan.permissionBody')}
            </Text>
            <Button
              label={t('scan.permissionAllow')}
              onPress={() => void requestPermission().catch(() => setCameraOk(false))}
              testID="scan-permission-allow"
            />
          </Card>
        ) : (
          <Card testID="scan-permission-denied">
            <Text variant="heading">{t('scan.permissionDenied')}</Text>
            <Text variant="body" tone="inkMuted">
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
        <Text variant="body" tone="inkMuted" testID="scan-no-camera">
          {t('scan.noCamera')}
        </Text>
      ) : null}

      {status}
      {otherWays}
    </Screen>
  )
}

function SampleList({
  samples,
  onPick,
  disabled,
}: {
  samples: SampleBoard[]
  onPick: (s: SampleBoard) => void
  disabled: boolean
}) {
  const { t } = useT()
  return (
    <View style={styles.ways} testID="scan-samples">
      <Text variant="bodyStrong">{t('scan.sample')}</Text>
      {samples.map((s) => (
        <Card
          key={s.id}
          onPress={disabled ? undefined : () => onPick(s)}
          accessibilityLabel={t('result.sampleFrom', { shop: s.shop, date: s.date, who: s.takenBy })}
          testID={`scan-sample-${s.id}`}
        >
          <Text variant="bodyStrong">{s.shop}</Text>
          <Text variant="small" tone="inkMuted">
            {t('result.sampleFrom', { shop: s.shop, date: s.date, who: s.takenBy })}
          </Text>
        </Card>
      ))}
    </View>
  )
}

/** Four still corner marks over the live camera (white on the photo, so they read on any board; they never move,
 * so reduced motion changes nothing here). */
function Viewfinder() {
  const colors = useColors()
  const c = { borderColor: colors.onChip }
  return (
    <View pointerEvents="none" style={styles.finder} importantForAccessibility="no-hide-descendants">
      <View style={[styles.corner, styles.tl, c]} />
      <View style={[styles.corner, styles.tr, c]} />
      <View style={[styles.corner, styles.bl, c]} />
      <View style={[styles.corner, styles.br, c]} />
    </View>
  )
}

const CORNER = 28
const styles = StyleSheet.create({
  camera: { height: 420, borderRadius: radii.paper, overflow: 'hidden' },
  finder: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, margin: spacing.xl },
  corner: { position: 'absolute', width: CORNER, height: CORNER },
  tl: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3 },
  tr: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3 },
  br: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3 },
  cameraHint: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    bottom: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radii.paper,
  },
  shutterRow: { alignItems: 'center' },
  shutter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 56, height: 56, borderRadius: 28 },
  reading: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48 },
  ways: { gap: spacing.sm },
})
