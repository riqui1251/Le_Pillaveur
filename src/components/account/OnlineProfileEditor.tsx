"use client"

import { useEffect, useId, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, fieldLabel, pageField } from '@/components/ui/input'
import { OnlineCollection } from '@/components/online/OnlineCollection'
import { OnlinePlayerIcon, OnlinePlayerName, RankCrest } from '@/components/online/OnlinePlayerTag'
import { useAuth } from '@/hooks/useAuth'
import { useOnlineProgression } from '@/hooks/useOnlineProgression'
import { useSaveOnlinePreferences } from '@/hooks/useSaveOnlinePreferences'
import { apiErrorMessage } from '@/lib/api-response'
import { cn } from '@/lib/utils'
import { patchOnlineDisplayName } from './online-display-name'

/** Même borne que DISPLAY_NAME_MAX_LENGTH (src/lib/display-name.ts, module serveur). */
const ONLINE_NAME_MAX_LENGTH = 30

/**
 * L'identité EN LIGNE du compte connecté : pseudo affiché aux tables, look
 * (icône, effet, cadre) et progression partagée — ce que lisent la fiche
 * compte, la feuille « Mon compte » et la Collection.
 */
export function useOnlineIdentity() {
  const { user } = useAuth()
  const { progression, loading: progressionLoading } = useOnlineProgression()
  const name = user?.onlineDisplayName ?? user?.displayName ?? 'Joueur'
  const cosmetics = useMemo(
    () => ({
      preferences: { color: 'bg-gold' as const, ...user?.onlinePreferences },
      level: progression?.level ?? 1,
      role: user?.role ?? 'user',
    }),
    [user?.onlinePreferences, user?.role, progression?.level]
  )
  return { name, cosmetics, progression, progressionLoading }
}

/**
 * Collection en ligne du compte (icônes, effets, cadres). Enregistre les
 * TROIS champs fusionnés avec le profil, puis rafraîchit session et
 * progression partagées (useSaveOnlinePreferences).
 */
export function AccountOnlineCollection({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { user } = useAuth()
  const { name, cosmetics, progression } = useOnlineIdentity()
  const { save } = useSaveOnlinePreferences()
  return (
    <OnlineCollection
      open={open}
      onOpenChange={onOpenChange}
      displayName={name}
      role={user?.role ?? 'user'}
      preferences={cosmetics.preferences}
      progression={progression}
      onSave={(preferences) => {
        void save(preferences)
      }}
    />
  )
}

/**
 * Pseudo en ligne du compte (chaque réglage s'enregistre seul) et aperçu du
 * look, dont le bouton « Personnaliser » ouvre la Collection — c'est
 * l'appelant qui la monte (AccountOnlineCollection), car d'autres gestes
 * l'ouvrent aussi (carte Premiers pas, lien ?focus=profil).
 *
 * - `page` : la carte de la page /compte ;
 * - `sheet` : les champs de la feuille « Mon compte », sous son titre de section.
 */
export function OnlineProfileEditor({
  onCustomize,
  variant = 'page',
}: {
  onCustomize: () => void
  variant?: 'page' | 'sheet'
}) {
  const t = useTranslations('account')
  const tCommon = useTranslations('common')
  const tApiErrors = useTranslations('onlineLobby.errors')
  const { user, refresh } = useAuth()
  const { name, cosmetics } = useOnlineIdentity()
  const inputId = useId()
  const hintId = useId()

  const [onlineName, setOnlineName] = useState(() => user?.onlineDisplayName ?? user?.displayName ?? '')
  const [onlineNameError, setOnlineNameError] = useState<string | null>(null)
  const [onlineNameSaved, setOnlineNameSaved] = useState(false)

  useEffect(() => {
    setOnlineName(user?.onlineDisplayName ?? user?.displayName ?? '')
  }, [user?.id, user?.onlineDisplayName, user?.displayName])

  const saveOnlineName = async () => {
    const value = onlineName.trim()
    if (!value) return
    setOnlineNameError(null)
    setOnlineNameSaved(false)
    const result = await patchOnlineDisplayName(value)
    if (!result.ok) {
      setOnlineNameError(apiErrorMessage(result.error, tApiErrors, tApiErrors('server_error')))
      return
    }
    setOnlineName(value)
    await refresh()
    setOnlineNameSaved(true)
    window.setTimeout(() => setOnlineNameSaved(false), 1500)
  }

  const onNameChange = (value: string) => {
    setOnlineName(value)
    if (onlineNameError) setOnlineNameError(null)
  }

  /* Aperçu de l'identité en ligne (écusson de rang + icône encadrée + effet) */
  const preview = (
    <div
      className="flex flex-wrap items-center gap-3 rounded-2xl border-[2.5px] border-line bg-sheet p-3"
    >
      <RankCrest role={user?.role} />
      <OnlinePlayerIcon cosmetics={cosmetics} className="h-10 w-10 text-xl" />
      <p className="min-w-0 flex-1 truncate text-lg font-bold">
        <OnlinePlayerName name={name} cosmetics={cosmetics} />
      </p>
      {/* Libellé visible PARTOUT : un crayon seul ne disait pas que
          les niveaux débloquent de quoi s'habiller (23 joueurs de
          niveau 2+ n'y avaient jamais touché). En mobile, le bouton
          passe sur sa propre ligne, pleine largeur : le pseudo garde
          la place (il se tronquait à 3 caractères à 375px). */}
      <Button type="button" variant="quiet" size="game" onClick={onCustomize} className="w-full gap-2 bg-paper sm:w-auto">
        <Pencil className="h-5 w-5" strokeWidth={2.4} aria-hidden />
        {t('playersList.customize')}
      </Button>
    </div>
  )

  if (variant === 'sheet') {
    return (
      <div className="space-y-3">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            void saveOnlineName()
          }}
          className="space-y-2"
        >
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor={inputId} className="text-[15px] font-bold leading-tight">
              {t('sheet.onlineNameLabel')}
            </label>
            <span aria-hidden className="text-sm font-semibold tabular-nums text-ink/75">
              {onlineName.length}/{ONLINE_NAME_MAX_LENGTH}
            </span>
          </div>
          <div className="flex gap-2">
            <Input
              id={inputId}
              value={onlineName}
              onChange={(e) => onNameChange(e.target.value)}
              maxLength={ONLINE_NAME_MAX_LENGTH}
              autoComplete="nickname"
              aria-describedby={hintId}
              aria-invalid={onlineNameError ? true : undefined}
              placeholder={t('onlineName.placeholder')}
              className={cn(pageField, 'min-w-0 flex-1')}
            />
            <Button type="submit" variant="quiet" size="game" className="h-[58px] shrink-0">
              {tCommon('save')}
            </Button>
          </div>
          <p id={hintId} className="text-sm font-medium leading-snug text-ink/80">
            {t('onlineName.hint')}
          </p>
          {onlineNameError && (
            <p role="alert" className="text-[15px] font-bold leading-snug text-red-300">
              {onlineNameError}
            </p>
          )}
          {onlineNameSaved && (
            <p role="status" className="text-[15px] font-bold leading-snug text-emerald-300">
              {t('onlineName.saved')}
            </p>
          )}
        </form>
        {preview}
        <p className="text-sm font-medium leading-snug text-ink/80">{t('progression.hint')}</p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={inputId} className={fieldLabel}>
          {t('onlineName.title')}
        </label>
        <p className="text-sm font-medium leading-snug text-ink/80">{t('onlineName.hint')}</p>
      </div>

      {preview}

      <div className="flex gap-2">
        <Input
          id={inputId}
          value={onlineName}
          onChange={(e) => onNameChange(e.target.value)}
          maxLength={ONLINE_NAME_MAX_LENGTH}
          placeholder={t('onlineName.placeholder')}
          className={cn(pageField, 'min-w-0 flex-1')}
        />
        <Button
          type="button"
          variant="quiet"
          size="game"
          onClick={() => {
            void saveOnlineName()
          }}
          className="h-[58px] shrink-0"
        >
          {tCommon('save')}
        </Button>
      </div>
      {onlineNameError && <p role="alert" className="text-[15px] font-bold leading-snug text-red-300">{onlineNameError}</p>}
      {onlineNameSaved && <p role="status" className="text-[15px] font-bold leading-snug text-emerald-300">{t('onlineName.saved')}</p>}
    </div>
  )
}
