"use client"

import { useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { useRouter } from '@/i18n/navigation'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { closeCurrentRound } from '@/lib/soiree/actions'
import { getStoredPlayers } from '@/lib/players'
import { getSelectedPlayerIds, SELECTED_PLAYERS_EVENT } from '@/lib/selectedPlayers'
import { isRoundComplete, playingRoundOf, withTable } from '@/lib/soiree/state'
import { readSoiree } from '@/lib/soiree/storage'
import { useSoiree } from './useSoiree'

/** Id du jeu d'une page `/games/<id>` (chemin sans langue), ou null. */
export function gameIdOf(pathname: string): string | null {
  const match = /^\/games\/([^/]+)/.exec(pathname)
  return match ? match[1] : null
}

/**
 * Bandeau de la soirée sur la page d'un jeu local : quelle manche on joue,
 * et le chemin du retour. Quand le jeu a remonté la fin de partie de tous
 * les joueurs de la manche, il passe à l'or : « continuer la soirée » clôt
 * la manche et ouvre l'entracte. Rien hors d'une manche de CE jeu.
 */
export function SoireeRoundBar({ pathname }: { pathname: string }) {
  const t = useTranslations('soireeBar')
  const router = useRouter()
  const { soiree, save } = useSoiree()
  const gameId = gameIdOf(pathname)
  const round = gameId ? playingRoundOf(soiree, gameId) : null
  const playing = round !== null

  // « Modifier » sur la page du jeu change la table de l'appareil : la bande suit.
  useEffect(() => {
    if (!playing) return
    const followTable = () => {
      const current = readSoiree()
      if (!current) return
      const selected = getSelectedPlayerIds()
      const next = withTable(current, getStoredPlayers().filter((p) => selected.includes(p.id)))
      if (next !== current) save(next)
    }
    followTable()
    window.addEventListener(SELECTED_PLAYERS_EVENT, followTable)
    return () => window.removeEventListener(SELECTED_PLAYERS_EVENT, followTable)
  }, [playing, save])

  if (!soiree || !round) return null

  const complete = isRoundComplete(round)
  const label = t('label', { number: soiree.current + 1, total: soiree.rounds.length })

  const goBack = () => {
    if (complete) save(closeCurrentRound(soiree, Date.now()))
    router.push('/soiree')
  }

  return (
    <div
      role="status"
      className={cn(
        'flex items-center gap-3 rounded-2xl border-[2.5px] border-line py-2 pl-4 pr-2',
        complete ? 'bg-gold text-coal' : 'bg-sheet'
      )}
    >
      <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{complete ? t('complete') : label}</span>
      <button
        type="button"
        onClick={goBack}
        className={buttonVariants({ variant: complete ? 'primary' : 'quiet', size: 'game', className: 'h-11 shrink-0' })}
      >
        {complete ? t('continue') : t('back')}
      </button>
    </div>
  )
}
