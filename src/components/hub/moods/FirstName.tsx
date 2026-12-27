"use client"

import { useId, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { useAccountSheets } from '@/components/account/AccountSheets'
import { requestAgeVerification } from '@/components/legal/AgeGate'
import { useAuth } from '@/hooks/useAuth'
import { apiErrorMessage } from '@/lib/api-response'
import { createGuestSession, rejectGuestName } from '@/lib/guest-session-client'

/** Longueur acceptée par la création d'un compte invité. */
const NAME_MAX = 30

/**
 * Jouer chacun sur son téléphone sans compte : un prénom suffit. Il ouvre un
 * compte invité, lié à ce navigateur. L'écran qui porte ce champ tient le
 * prénom : il en dessine le pion au fil des lettres.
 */
export function FirstName({
  name,
  onName,
  submitLabel,
  accountHref,
  onNamed,
  autoFocus = false,
}: {
  name: string
  onName: (name: string) => void
  submitLabel: string
  /** Où revenir, connecté, pour qui a déjà un compte. */
  accountHref: string
  /** La session est là : la suite. */
  onNamed: () => void
  autoFocus?: boolean
}) {
  const t = useTranslations('hub.table.name')
  const tGate = useTranslations('joinGate')
  const tCommon = useTranslations('common')
  const tApiErrors = useTranslations('onlineLobby.errors')
  const locale = useLocale()
  const { refresh } = useAuth()
  const { openAuth } = useAccountSheets()
  const [refusal, setRefusal] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const hintId = useId()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || !name.trim()) return
    const rejected = rejectGuestName(name)
    if (rejected) return setRefusal(tCommon(`nameValidation.${rejected}`))
    setRefusal(null)
    setBusy(true)
    const result = await createGuestSession(name, locale)
    if (result.kind === 'created') {
      await refresh()
      onNamed()
    }
    // Âge jamais certifié sur ce navigateur : la porte s'ouvre par-dessus, le prénom attend dessous.
    else if (result.kind === 'age-gate') void requestAgeVerification()
    else if (result.kind === 'rate-limited') setRefusal(tGate('rateLimited', { seconds: result.retryAfterSec }))
    else setRefusal(result.kind === 'refused' ? apiErrorMessage(result.error, tApiErrors, tGate('error')) : tGate('error'))
    setBusy(false)
  }

  return (
    <form className="mood-first-name" onSubmit={submit}>
      <input
        value={name}
        onChange={(event) => {
          setRefusal(null)
          onName(event.target.value)
        }}
        placeholder={t('placeholder')}
        aria-label={t('placeholder')}
        aria-describedby={hintId}
        aria-invalid={refusal !== null || undefined}
        autoFocus={autoFocus}
        maxLength={NAME_MAX}
        autoComplete="given-name"
        autoCapitalize="words"
        enterKeyHint="go"
        className="mood-field"
      />
      {refusal && (
        <p role="alert" className="mood-refusal">
          {refusal}
        </p>
      )}
      <button type="submit" aria-disabled={busy || !name.trim() || undefined} className="mood-play">
        {busy ? tCommon('loading') : submitLabel}
      </button>
      <button type="button" className="mood-link" onClick={() => openAuth({ redirectTo: accountHref })}>
        {t('account')}
      </button>
      <p id={hintId} className="mood-first-name-hint">
        {tGate('guestHintDevice')}
      </p>
    </form>
  )
}
