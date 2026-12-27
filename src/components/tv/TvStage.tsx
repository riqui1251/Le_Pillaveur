"use client"

import { useEffect, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { Maximize2, Minimize2 } from 'lucide-react'
import { BrandMark } from '@/components/brand/BrandLogo'
import { useFullscreen } from '@/hooks/useFullscreen'
import { isCapacitorApp } from '@/lib/native-app'
import { cn } from '@/lib/utils'
import { JoinQR } from './JoinQR'
import { useHtmlClass } from './TvModeRoot'
import { useKeepScreenAwake } from './use-keep-screen-awake'

/** Un bouton ou une plaque posée sur la télé : feuille blanche cernée d'encre, en rem. */
export const tvPlate = 'border-[0.1875rem] border-coal bg-carton text-coal'

/** Le code en deux groupes de trois, comme sur les téléphones. */
export function TvCode({ code, className }: { code: string; className?: string }) {
  return (
    <p className={cn('flex justify-center gap-[0.22em] font-poster leading-none', className)}>
      <span>{code.slice(0, 3)}</span>
      <span>{code.slice(3)}</span>
    </p>
  )
}

/**
 * Ossature plein écran de l'affichage TV : le store rouge du site en haut, le
 * papier dessous, et le code + QR sur un écriteau qui pend du store. Pensé
 * paysage, gros textes, lisible à 3 m.
 *
 * C'est aussi ici que se règlent les deux misères d'un écran de salon :
 * l'ordinateur branché en HDMI qui s'endort au bout de dix minutes de lobby
 * (verrou d'écran), et la barre d'onglets qui mange le haut de la télé
 * (plein écran, forcément à la demande — les navigateurs n'accordent
 * `requestFullscreen` que sur un geste de l'utilisateur).
 */
export function TvStage({
  title,
  code,
  joinUrl,
  children,
}: {
  title: string
  code: string
  joinUrl?: string
  children: ReactNode
}) {
  const t = useTranslations('tv')
  const { isFullscreen, isSupported, toggleFullscreen } = useFullscreen()
  useKeepScreenAwake()
  useHtmlClass('tv-canvas')
  // Coquille mobile, connue après montage (comme FullscreenButton) : la
  // WebView y annule aussitôt tout plein écran d'élément — le bouton restait
  // visible mais ne faisait rien, alors que l'app occupe déjà l'écran.
  const [inApp, setInApp] = useState(false)
  useEffect(() => {
    setInApp(isCapacitorApp())
  }, [])

  return (
    <div className="tv-stage fixed inset-0 flex flex-col overflow-hidden bg-paper text-ink">
      {/* Le store et sa frange prennent 6 rem sur une toile de 45 : chaque rem
          pris ici manque au jeu. L'écriteau du code pend par-dessus la frange. */}
      <header className="tv-awning relative z-10 mb-[1.75rem] flex h-[4.25rem] shrink-0 items-center gap-5 px-8 text-cream">
        <BrandMark className="h-[3.25rem] w-auto shrink-0" />
        <h1 className="min-w-0 flex-1 truncate py-1 font-poster text-[3rem] leading-none">{title}</h1>
        {joinUrl && (
          <div className={cn('z-10 mt-[0.375rem] flex shrink-0 items-center gap-4 self-start rounded-2xl py-0.5 pl-5 pr-1', tvPlate)}>
            <div className="text-center">
              <p className="text-lg font-bold leading-tight">{t('scanToJoin')}</p>
              <TvCode code={code} className="text-[2.75rem]" />
            </div>
            <JoinQR url={joinUrl} size={64} className="p-1" />
          </div>
        )}
        {/* Plein écran : impossible à déclencher au chargement (les
            navigateurs l'exigent sur un geste), d'où ce bouton. Absent là où
            l'API n'existe pas (iPhone Safari) ou reste sans effet (app
            mobile) plutôt qu'inerte. */}
        {isSupported && !inApp && (
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? t('exitFullscreen') : t('fullscreen')}
            className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-xl focus-visible:outline-gold', tvPlate)}
          >
            {isFullscreen ? (
              <Minimize2 aria-hidden className="h-6 w-6" strokeWidth={2.5} />
            ) : (
              <Maximize2 aria-hidden className="h-6 w-6" strokeWidth={2.5} />
            )}
          </button>
        )}
      </header>
      <main className="flex min-h-0 flex-1 flex-col">{children}</main>
    </div>
  )
}
