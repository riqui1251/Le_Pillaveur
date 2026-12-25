"use client"

import { useId, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { useAccountSheets } from '@/components/account/AccountSheets'
import { requestAgeVerification } from '@/components/legal/AgeGate'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/hooks/useAuth'
import { apiErrorMessage } from '@/lib/api-response'
import { createGuestSession, rejectGuestName } from '@/lib/guest-session-client'
import type { RafaleSubmission } from '@/hooks/useRafaleSubmission'

/** Où en est le score : un pseudo à donner, un envoi en cours, une place au classement, ou un refus. */
export function ScoreStatus({ submission, points }: { submission: RafaleSubmission; points: number }) {
  const t = useTranslations('games.rafale.claim')
  const tErrors = useTranslations('onlineLobby.errors')
  const tRetry = useTranslations('errors.page')

  switch (submission.status) {
    case 'idle':
      return null
    case 'checking':
    case 'sending':
      return (
        <p role="status" className="animate-pulse text-center text-sm text-cream/80">
          {t('sending')}
        </p>
      )
    case 'guest':
      return <ScoreClaim points={points} />
    case 'sent': {
      const { me, total } = submission.response.board
      return (
        <p role="status" className="[text-wrap:balance] text-center text-lg font-semibold text-gold">
          {/* Absent du classement rendu : la série a changé (jeudi 18 h) entre le départ et l'envoi. */}
          {me ? t('rank', { position: me.position, total }) : t('closed')}
        </p>
      )
    }
    case 'failed':
      return (
        <div role="alert" className="space-y-3 rounded-2xl border border-gold/20 bg-felt-deep/70 p-4 text-center">
          <p className="[text-wrap:balance] text-sm text-cream/90">{apiErrorMessage(submission.error, tErrors, t('failed'))}</p>
          {submission.retry && (
            <Button variant="quiet" size="game" onClick={submission.retry}>
              {tRetry('retry')}
            </Button>
          )}
        </div>
      )
  }
}

/** Un visiteur entre au classement avec un pseudo : ni adresse, ni mot de passe. */
function ScoreClaim({ points }: { points: number }) {
  const t = useTranslations('games.rafale.claim')
  const tJoin = useTranslations('joinGate')
  const tCommon = useTranslations('common')
  const tAuth = useTranslations('auth.errors')
  const tErrors = useTranslations('onlineLobby.errors')
  const locale = useLocale()
  const { refresh, setPlayMode } = useAuth()
  const { openAuth } = useAccountSheets()
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const id = useId()

  const enter = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    const rejection = rejectGuestName(name)
    if (rejection) {
      setError(tCommon(`nameValidation.${rejection}`))
      return
    }
    setBusy(true)
    try {
      let result = await createGuestSession(name, locale)
      // Âge jamais certifié sur ce navigateur : la porte 18+ s'ouvre, puis on reprend.
      if (result.kind === 'age-gate' && (await requestAgeVerification())) result = await createGuestSession(name, locale)
      switch (result.kind) {
        case 'created':
          // Un invité naît « en ligne » ; ici il joue sur son téléphone. Avant `refresh`, sinon la page changerait de mode.
          await setPlayMode('local').catch(() => null)
          await refresh()
          return
        case 'age-gate':
          setError(tJoin('ageGateRequired'))
          return
        case 'rate-limited':
          setError(tJoin('rateLimited', { seconds: result.retryAfterSec }))
          return
        case 'refused':
          setError(apiErrorMessage(result.error, tErrors, tAuth('generic')))
          return
        case 'network':
          setError(tAuth('network'))
      }
    } catch {
      setError(tAuth('generic'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby={`${id}-title`} className="rounded-2xl border border-gold/50 bg-felt-deep/80 p-4">
      <h3 id={`${id}-title`} className="[text-wrap:balance] text-center font-display text-xl font-bold text-cream">
        {t('title', { points })}
      </h3>
      <form onSubmit={enter} noValidate className="mt-3 flex flex-wrap gap-2">
        <label htmlFor={`${id}-name`} className="sr-only">
          {t('placeholder')}
        </label>
        <Input
          id={`${id}-name`}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t('placeholder')}
          maxLength={30}
          autoComplete="nickname"
          enterKeyHint="send"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error ${id}-note` : `${id}-note`}
          className="h-12 min-w-0 flex-[1_1_11rem] rounded-2xl border-gold/50 bg-black/25 px-3.5 text-base font-semibold text-cream placeholder:font-normal placeholder:text-cream/60 focus-visible:ring-gold focus-visible:ring-offset-felt-deep"
        />
        <Button type="submit" variant="primary" size="game" disabled={busy || name.trim().length === 0} className="flex-[1_0_auto]">
          {busy ? tCommon('loading') : t('submit')}
        </Button>
      </form>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-2 rounded-lg bg-red-500/[0.15] px-3 py-2 text-sm text-red-300">
          {error}
        </p>
      )}
      <p id={`${id}-note`} className="mt-2 text-xs leading-snug text-cream/70">
        {t('note')}
      </p>
      <button
        type="button"
        onClick={() => openAuth({ tab: 'login' })}
        className="mt-1 inline-flex min-h-[44px] items-center text-sm font-semibold text-gold underline-offset-4 hover:underline"
      >
        {t('login')}
      </button>
    </section>
  )
}
