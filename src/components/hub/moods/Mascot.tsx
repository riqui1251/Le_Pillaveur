import type { SyntheticEvent } from 'react'
import { GameIconById } from '@/components/hub/GameIconById'
import { MASCOTS } from '@/lib/moods/mascots'
import { cn } from '@/lib/utils'
import '@/styles/mascot.css'

/** Réseau perdu en route : une place vide vaut mieux que l'icône d'image cassée. */
const hide = (event: SyntheticEvent<HTMLImageElement>) => {
  event.currentTarget.style.visibility = 'hidden'
}

/** Le personnage d'un jeu : son décor derrière, lui devant. `alone` : lui seul. */
export function Mascot({
  id,
  alone = false,
  lazy = false,
  className,
}: {
  id: string
  alone?: boolean
  /** Chargé en approchant de l'écran : la liste complète en aligne plus de trente. */
  lazy?: boolean
  className?: string
}) {
  const art = MASCOTS[id]
  const loading = lazy ? 'lazy' : undefined
  if (!art) {
    return (
      <span aria-hidden className={cn('mood-mascot mood-mascot-icon', className)}>
        <GameIconById id={id} className="h-1/2 w-1/2" />
      </span>
    )
  }
  return (
    <span aria-hidden className={cn('mood-mascot', className)}>
      {art.back && !alone && (
        // eslint-disable-next-line @next/next/no-img-element -- dessin SVG du dépôt, rien à optimiser
        <img src={art.back} alt="" draggable={false} loading={loading} decoding="async" onError={hide} className="mood-back" />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
      <img src={art.front} alt="" draggable={false} loading={loading} decoding="async" onError={hide} className="mood-front" />
    </span>
  )
}
