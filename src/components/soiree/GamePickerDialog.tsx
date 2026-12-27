"use client"

import { useTranslations } from 'next-intl'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useLocalizedGames } from '@/lib/games-i18n'
import { useGameCatalog, useGameDrinkLevel, useSoireeGameIds } from '@/hooks/useGameCatalog'
import { cn } from '@/lib/utils'
import { soireeMinPlayers } from '@/lib/soiree/catalog'
import { GameBadge, GameFacts } from './soiree-ui'

/** Choisir un jeu à ajouter (ou à mettre à la place d'une manche) parmi les jeux de la soirée. */
export function GamePickerDialog({
  open,
  title,
  playerCount,
  inProgram,
  onPick,
  onClose,
}: {
  open: boolean
  title: string
  playerCount: number
  inProgram: readonly string[]
  onPick: (gameId: string) => void
  onClose: () => void
}) {
  const t = useTranslations('soiree.picker')
  const games = useLocalizedGames()
  const { hiddenIds } = useGameCatalog()
  const soireeIds = useSoireeGameIds()
  const drinkLevelOf = useGameDrinkLevel()
  const byId = new Map(games.map((g) => [g.id, g]))
  const rows = soireeIds.filter((id) => !hiddenIds.includes(id)).map((id) => ({ id, game: byId.get(id) }))
    .filter((row) => row.game)
    .sort((a, b) => drinkLevelOf(a.id) - drinkLevelOf(b.id) || a.game!.title.localeCompare(b.game!.title))

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{t('lead')}</DialogDescription>
        </DialogHeader>
        <ul className="space-y-2.5">
          {rows.map(({ id, game }) => {
            const tooFew = playerCount < soireeMinPlayers(id)
            return (
              <li key={id}>
                <button
                  type="button"
                  disabled={tooFew}
                  onClick={() => onPick(id)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-2xl border-2 border-line bg-sheet p-2.5 text-left transition-colors hover:bg-gold/40',
                    'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus',
                    tooFew && 'cursor-not-allowed opacity-50'
                  )}
                >
                  <GameBadge gameId={id} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-poster text-[26px] leading-[0.95]">{game!.title}</span>
                    <GameFacts gameId={id} className="mt-1.5">
                      {inProgram.includes(id) && <span className="font-bold text-pop">{t('inProgram')}</span>}
                      {tooFew && <span className="font-bold">{t('minPlayers', { count: soireeMinPlayers(id) })}</span>}
                    </GameFacts>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
