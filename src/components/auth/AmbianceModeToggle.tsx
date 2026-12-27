"use client"

import { useEffect, useId, useState } from 'react'
import { Beer, Leaf } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useAuth } from '@/components/providers/AuthProvider'
import { useAmbianceMode, type AmbianceMode } from '@/components/providers/AmbianceAttribute'
import { isCapacitorApp } from '@/lib/native-app'
import { cn } from '@/lib/utils'

const MODES: { id: AmbianceMode; icon: typeof Beer }[] = [
  { id: 'alcool', icon: Beer },
  { id: 'soft', icon: Leaf },
]

const frame =
  'grid h-[50px] w-full grid-cols-2 overflow-hidden rounded-2xl border-[2.5px] border-line bg-sheet sm:h-[58px] sm:gap-1 sm:p-1'

const segment =
  'flex h-full min-w-0 items-center justify-center gap-2 px-2 text-base font-bold transition-colors sm:rounded-xl sm:text-lg'

/**
 * Bascule d'ambiance. Les deux libellés sont TOUJOURS écrits : en icônes
 * seules (une chope, une feuille), personne ne devinait ni le réglage, ni son
 * état — or il change les textes des jeux ET les couleurs du site.
 */
export function AmbianceModeToggle({
  className,
  hint = true,
}: {
  className?: string
  /** `app` : pas d'aide, sauf la mention de modération que l'app Android doit porter. */
  hint?: boolean | 'app'
}) {
  const t = useTranslations('hub.ambianceMode')
  const { loading } = useAuth()
  // Le réglage vise d'abord la table SANS compte (un téléphone posé au milieu) :
  // la bascule n'est plus réservée aux connectés, l'appareil se souvient pour
  // eux (cf. useAmbianceMode). On attend quand même la réponse de l'auth pour
  // ne pas afficher « Alcool » à un connecté qui a choisi Soft.
  const { mode, setMode } = useAmbianceMode()
  // App Android lue après montage : le serveur ne voit pas la coquille, et un
  // message rendu d'emblée côté client seulement casserait l'hydratation.
  const [inApp, setInApp] = useState(false)
  useEffect(() => {
    setInApp(isCapacitorApp())
  }, [])
  // L'accueil et la feuille « Mon compte » l'affichent en même temps : des id
  // fixes s'y dédoubleraient et aria-describedby viserait le premier.
  const hintId = useId()
  const moderationId = useId()

  // Même place avant et après la réponse : l'accueil est posé dessus, il sauterait.
  if (loading) {
    return (
      <div aria-hidden className={cn(frame, className)}>
        {MODES.map(({ id, icon: Icon }) => (
          <span key={id} className={segment}>
            <Icon className="h-5 w-5 shrink-0" strokeWidth={2.2} />
            <span className="truncate">{t(id)}</span>
          </span>
        ))}
      </div>
    )
  }

  // Dans l'app, l'aide de l'ambiance alcool porte aussi le message de
  // modération : c'est la condition posée pour garder l'alcool accessible
  // malgré la politique alcool de Google Play. Le site, lui, reste tel quel.
  const showModeration = Boolean(hint) && inApp && mode === 'alcool'
  const showHint = hint === true

  return (
    <div className={cn('w-full min-w-0', className)}>
      <div
        role="radiogroup"
        aria-label={t('label')}
        aria-describedby={[showHint && hintId, showModeration && moderationId].filter(Boolean).join(' ') || undefined}
        className={frame}
      >
        {MODES.map(({ id, icon: Icon }) => {
          const active = mode === id
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => {
                if (!active) setMode(id)
              }}
              className={cn(
                segment,
                'focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-[5px] focus-visible:outline-focus',
                active ? 'bg-coal text-cream' : 'text-ink hover:bg-ink/10'
              )}
            >
              <Icon className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden />
              <span className="truncate">{t(id)}</span>
            </button>
          )
        })}
      </div>
      {/* Ce que la bascule change vraiment, en une ligne : sans elle, le
          joueur voit le site changer de couleur sans comprendre pourquoi. */}
      {showHint && (
        <p id={hintId} className="mt-1.5 px-1 text-sm leading-snug text-ink/80">
          {t(mode === 'soft' ? 'hintSoft' : 'hintAlcool')}
        </p>
      )}
      {showModeration && (
        <p id={moderationId} className="mt-1.5 px-1 text-sm font-semibold leading-snug text-ink/90">
          {t('moderation')}
        </p>
      )}
    </div>
  )
}
