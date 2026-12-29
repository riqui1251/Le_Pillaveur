"use client"

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocale, useTranslations } from 'next-intl'
import { usePathname } from '@/i18n/navigation'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { isRoomGamePath } from '@/components/online/room-page'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import type { TablePauseView } from '@/lib/online/pause-registry'

/** Le temps que la reprise écrite par le serveur arrive, avant de lâcher l'écran sans elle. */
const RESUME_LATE_MS = 1_500

/** Les mots d'une pause, communs au téléphone et à la TV. */
export function usePauseWords(pause: TablePauseView | null): { title: string; hint: string } | null {
  const t = useTranslations('onlineLobby.pause')
  const locale = useLocale()
  if (!pause) return null
  if (pause.resuming) return { title: t('resumeTitle'), hint: t('resumeHint') }
  // Intl.ListFormat manque avant Safari 14.1 (vieilles télés) : repli sur la virgule.
  const names =
    typeof Intl.ListFormat === 'function'
      ? new Intl.ListFormat(locale, { type: 'conjunction' }).format(pause.names)
      : pause.names.join(', ')
  return { title: t('title', { names }), hint: t('hint') }
}

/** Fin de la pause sur l'horloge de cet appareil, calée à la réception. */
export function usePauseEnd(pause: TablePauseView): number {
  return useMemo(() => Date.now() + pause.leftMs, [pause])
}

/**
 * Un joueur a perdu la connexion, la table l'attend (online/reconnect-pause.ts).
 * Posée sur la barre d'action, dont aucun bouton ne répond pendant ce temps : le
 * plateau ou le bilan de la manche restent lisibles derrière un voile léger. En
 * portail, au-dessus des feuilles que les jeux ouvrent eux-mêmes (z-[125]).
 *
 * Montée une fois par la coquille des jeux, et muette ailleurs que sur la page
 * du jeu de la salle.
 */
export function TablePause() {
  const { room } = useOnlineRoom()
  const pathname = usePathname()
  // Zéro : la table était vide et attendait un premier retour, le nôtre. La
  // reprise suit dans l'instant, inutile de dire au joueur qu'on l'attend.
  const shown = isRoomGamePath(pathname, room?.gameId) && Boolean(room?.pause?.leftMs)
  const pause = (shown && room?.pause) || null
  const words = usePauseWords(pause)

  return (
    <>
      {/* Toujours montée, vide tant que tout va bien : une région vivante créée
          avec son texte n'est pas annoncée partout. */}
      <p role="status" aria-live="polite" className="sr-only">
        {words && `${words.title}. ${words.hint}`}
      </p>
      {pause && words && createPortal(<PauseCard key={pause.id} pause={pause} {...words} />, document.body)}
    </>
  )
}

function PauseCard({ pause, title, hint }: { pause: TablePauseView; title: string; hint: string }) {
  const endsAt = usePauseEnd(pause)
  const [over, setOver] = useState(false)
  useEffect(() => {
    setOver(false)
    const timer = setTimeout(() => setOver(true), endsAt - Date.now() + RESUME_LATE_MS)
    return () => clearTimeout(timer)
  }, [endsAt])
  if (over) return null

  return (
    <div
      aria-hidden="true"
      className="fixed inset-x-0 bottom-0 top-[calc(var(--bar-h)+var(--fringe-h))] z-[126] flex items-end justify-center bg-coal/30 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] motion-safe:animate-in motion-safe:fade-in sm:pb-10"
    >
      <div className="w-full max-w-md rounded-[22px] border-[3px] border-line bg-gold p-4 text-coal motion-safe:animate-in motion-safe:slide-in-from-bottom-4">
        <div className="flex items-center gap-4">
          <PhaseCountdown
            endsAt={endsAt}
            className="min-w-[3.25rem] text-center font-poster text-[64px] leading-[0.8] tabular-nums"
          />
          <div className="min-w-0 flex-1">
            <p className="text-balance break-words font-poster text-[30px] leading-[0.95]">{title}</p>
            <p className="mt-1.5 text-pretty text-[15px] font-semibold leading-snug">{hint}</p>
          </div>
        </div>
        <PhaseCountdown
          endsAt={endsAt}
          total={pause.totalMs}
          variant="bar"
          className="mt-3.5 h-3 overflow-hidden rounded-full border-2 border-coal bg-carton"
          colorClassName="bg-action"
        />
      </div>
    </div>
  )
}
