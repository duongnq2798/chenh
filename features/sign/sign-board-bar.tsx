/**
 * Result's sticky bottom bar (DESIGN §3.1, §9.4): "Sign this board" opens the Sign sheet; when signed out it
 * reads "Connect to sign" and runs sign-in first, then opens the sheet. Put it in <Screen footer={…}>.
 * Look (direction A): the lacquer-red seal button with its inner frame and the double-ring seal glyph.
 */
import { useState } from 'react'
import { Button } from '@/components/ui'
import type { ReportDraft } from '@/lib/api'
import { useT } from '@/lib/i18n'
import { useSession } from '@/features/session/use-session'
import { SealFace } from './seal-face'
import { SignSheet } from './sign-sheet'
import type { SealedResult } from './sign-machine'

export interface SignBoardBarProps {
  /** The confirmed board; null keeps the bar disabled (nothing to sign yet). */
  draft: ReportDraft | null
  /** Off for a reason outside the flow ("Signing needs the internet", sample board), shown under the button. */
  disabledReason?: string
  onSealed?: (result: SealedResult) => void
}

export function SignBoardBar({ draft, disabledReason, onSealed }: SignBoardBarProps) {
  const { t } = useT()
  const { session, busy, status, signIn } = useSession()
  const [open, setOpen] = useState(false)

  const label = session
    ? t('result.signCta')
    : status === 'wallet'
      ? t('sign.approve')
      : busy
        ? t('session.verifying')
        : t('sign.connectToSign')

  return (
    <>
      <Button
        label={label}
        variant="seal"
        icon={<SealFace size={26} />}
        loading={busy}
        disabled={!draft || Boolean(disabledReason)}
        disabledReason={disabledReason}
        onPress={async () => {
          if (!session) {
            const next = await signIn()
            if (!next) return
          }
          setOpen(true)
        }}
        testID="sign-open"
      />
      {draft && open ? (
        <SignSheet
          visible={open}
          draft={draft}
          onClose={() => setOpen(false)}
          onSealed={onSealed}
          disabledReason={disabledReason}
        />
      ) : null}
    </>
  )
}
