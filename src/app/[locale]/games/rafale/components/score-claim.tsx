"use client"

import { useId, useState, type FormEvent } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { useAccountSheets } from '@/components/account/AccountSheets'
import { requestAgeVerification } from '@/components/legal/AgeGate'
import { Button } from '@/components/ui/button'
import { Input, pageField } from '@/components/ui/input'
import { Notice } from '@/components/ui/Notice'
import { useAuth } from '@/hooks/useAuth'
import { apiErrorMessage } from '@/lib/api-response'
import { createGuestSession, rejectGuestName } from '@/lib/guest-session-client'
import type { RafaleSubmission } from '@/hooks/useRafaleSubmission'
import { cn } from '@/lib/utils'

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
        <p role="status" className="text-center text-base font-semibold motion-safe:animate-pulse">
          {t('sending')}
        </p>
      )
    case 'guest':
      return <ScoreClaim points={points} />
    case 'sent': {
      const { me, total } = submission.response.board
      return (
        <p role="status" className="text-balance text-center font-poster text-[32px] leading-none">
          {/* Absent du classement rendu : la série a changé (jeudi 18 h) entre le départ et l'envoi. */}
          {me ? t('rank', { position: me.position, total }) : t('closed')}
        </p>
      )
    }
    case 'failed':
      return (
        <Notice tone="error" role="alert">
          <p>{apiErrorMessage(submission.error, tErrors, t('failed'))}</p>
          {submission.retry && (
            <Button variant="quiet" size="game" className="mt-2.5" onClick={submission.retry}>
              {tRetry('retry')}
            </Button>
          )}
        </Notice>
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
    <section aria-labelledby={`${id}-title`} className="rounded-[18px] border-[2.5px] border-line bg-gold p-4 text-coal">
      <h3 id={`${id}-title`} className="text-balance text-center font-poster text-[30px] leading-[0.95]">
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
          className={cn(pageField, 'min-w-0 flex-[1_1_11rem]')}
        />
        <Button type="submit" variant="primary" size="gameLg" disabled={busy || name.trim().length === 0} className="h-[58px] flex-[1_0_auto]">
          {busy ? tCommon('loading') : t('submit')}
        </Button>
      </form>
      {error && (
        <Notice tone="error" id={`${id}-error`} role="alert" className="mt-2.5 bg-carton">
          {error}
        </Notice>
      )}
      <p id={`${id}-note`} className="mt-2.5 text-pretty text-sm font-medium leading-snug">
        {t('note')}
      </p>
      <button
        type="button"
        onClick={() => openAuth({ tab: 'login' })}
        className="mt-1 min-h-[44px] text-[15px] font-bold underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line"
      >
        {t('login')}
      </button>
    </section>
  )
}
