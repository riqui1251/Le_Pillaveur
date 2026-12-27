"use client"

import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { DifficultyBadge } from '@/components/game/DifficultyBadge'
import { DrinkLevelBadge } from '@/components/game/DrinkLevelBadge'
import { PageTitle } from '@/components/layout/PageTitle'
import { useGameDifficulty, useGameDrinkLevel } from '@/hooks/useGameCatalog'
import { usePlayers } from '@/hooks/usePlayers'
import { useLocalTablePawns } from '@/hooks/useTablePawns'
import { defaultPawnLook, type PawnLook } from '@/lib/pawns/look'
import { getColorFromClass } from '@/lib/playerUtils'
import { soireeCounting, soireeMinutes } from '@/lib/soiree/catalog'
import type { Soiree, SoireeMetric } from '@/lib/soiree/state'
import { cn } from '@/lib/utils'
import { useSiteBackdrop } from './site-backdrop'

/**
 * Colonne largeur téléphone posée sur le papier du site ; la barre d'action vit en bas (SoireeCta).
 * `accent` : le jeu dont la couleur teinte le fond du site (la manche en cours ou à venir).
 */
export function SoireeShell({ children, className, accent }: { children: ReactNode; className?: string; accent?: string }) {
  useSiteBackdrop(accent)
  return (
    <main className="relative min-h-screen overflow-x-clip text-ink">
      <div className={cn('relative mx-auto flex w-full max-w-lg flex-col gap-6 px-4 pb-48 pt-6', className)}>{children}</div>
    </main>
  )
}

export function StepHeader({ eyebrow, title, lead }: { eyebrow?: string; title: string; lead?: string }) {
  return <PageTitle eyebrow={eyebrow} title={title} lead={lead} />
}

/** Titre d'une partie d'écran : « Comment on joue », « Palmarès »… */
export function SoireeHeading({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 className={cn('text-balance font-poster text-[34px] leading-[0.95] text-pop', className)}>{children}</h2>
}

export { GameBadge } from '@/components/game/GameBadge'
export { scrollPageTop } from '@/lib/scroll-page-top'

/** Barre d'action fixée sous le pouce, au-dessus de la zone de sécurité du téléphone. */
export function SoireeCta({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t-[2.5px] border-line bg-sheet px-4 pb-[calc(0.85rem+env(safe-area-inset-bottom,0px))] pt-3.5">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-2.5">{children}</div>
    </div>
  )
}

/** Ce que la table veut savoir d'un jeu : s'il fait boire, s'il est facile, combien de temps il prend, qui compte. */
export function GameFacts({ gameId, className, children }: { gameId: string; className?: string; children?: ReactNode }) {
  const t = useTranslations('soiree.programme')
  const drinkLevelOf = useGameDrinkLevel()
  const difficultyOf = useGameDifficulty()
  const counting = soireeCounting(gameId)
  return (
    <span className={cn('flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-ink/80', className)}>
      <DrinkLevelBadge level={drinkLevelOf(gameId)} />
      <DifficultyBadge level={difficultyOf(gameId)} />
      <span>{t('minutes', { minutes: soireeMinutes(gameId) })}</span>
      {counting !== 'auto' && <span>{t(`counting.${counting}`)}</span>}
      {children}
    </span>
  )
}

type SoireePlayer = { name: string; look: PawnLook; color: string }

/**
 * Les joueurs de la soirée par leur id : leur prénom du lancement, leur pion et leur couleur.
 * Un joueur supprimé depuis garde son prénom et le pion de base de son id.
 */
export function useSoireePlayers(soiree: Pick<Soiree, 'playerIds' | 'playerNames'>): (id: string) => SoireePlayer {
  const { players } = usePlayers()
  const preferencesOf = (id: string) => players.find((p) => p.id === id)?.preferences
  const { looks } = useLocalTablePawns(soiree.playerIds.map((id) => ({ id, preferences: preferencesOf(id) })))
  return (id) => ({
    name: soiree.playerNames[id] ?? '?',
    look: looks.get(id) ?? defaultPawnLook(id),
    color: getColorFromClass(preferencesOf(id)?.color ?? 'bg-yellow-500'),
  })
}

/** Une ligne d'écran qui parle d'un joueur : son pion, son prénom, et ce qui suit à droite. */
export function SoireePlayerRow({ player, children, className }: { player: SoireePlayer; children?: ReactNode; className?: string }) {
  return (
    <li className={cn('flex min-h-[3.25rem] items-center gap-2.5', className)}>
      <PlayerPawn look={player.look} height={48} />
      <span className="min-w-0 flex-1 truncate font-poster text-[27px] leading-[1.1]">{player.name}</span>
      {children}
    </li>
  )
}

/** « 3 gorgées » avec alcool, « 3 victoires » sans. */
export function useSoireeUnits() {
  const t = useTranslations('soiree.units')
  return (metric: SoireeMetric, count: number) => t(metric, { count })
}
