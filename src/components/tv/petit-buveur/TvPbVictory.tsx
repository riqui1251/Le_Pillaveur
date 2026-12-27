"use client"

import { useTranslations } from 'next-intl'
import { Beer, Leaf } from 'lucide-react'
import type { TvRoomDto } from '@/lib/online-room'
import { EndConfetti } from '@/components/online/EndConfetti'
import { WinPawn } from '@/components/game/PawnFxLayer'
import type { TvPbPlayer } from './model'
import type { PbTexts } from './online-view'
import { TvPodium } from '../TvPodium'
import { TvPbPawn } from './TvPbScreen'

/** Trois colonnes de six ; au-delà, la dernière place dit combien manquent. */
const ROWS_MAX = 18

/**
 * Fin de partie, comme l'écran de victoire du téléphone : le vainqueur et son
 * pion, les tours et le niveau, puis le classement final (case et gorgées).
 * `players` porte les positions et gorgées FINALES.
 */
export function TvPbVictory({
  players,
  winnerId,
  turnCount,
  difficulty,
  texts,
  room,
  votes,
}: {
  players: TvPbPlayer[]
  winnerId: string | null
  turnCount: number | null
  difficulty: string | null
  texts: PbTexts
  /** Partie en ligne : la table et ses votes de revanche. */
  room?: TvRoomDto
  votes?: readonly string[] | null
}) {
  const t = useTranslations('tv')
  const winner = players.find((p) => p.id === winnerId) ?? null
  const ranking = [...players].sort((a, b) => b.position - a.position)
  const visible = ranking.slice(0, ROWS_MAX)
  const hidden = ranking.length - visible.length
  const DrinkGlyph = texts.soft ? Leaf : Beer
  const level = difficulty && ['facile', 'normal', 'difficile', 'extreme'].includes(difficulty) ? texts.t(`difficultyLabels.${difficulty}`) : null

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <EndConfetti pieces={220} />
      <div className="relative flex min-h-0 flex-1 flex-col">
        <TvPodium
          room={room}
          votes={votes}
          hero={
            winner && (
              <WinPawn win={winner.look.win} soft={texts.soft}>
                <TvPbPawn player={winner} size={7.5} active />
              </WinPawn>
            )
          }
          title={winner ? texts.t('game.victory.title', { name: winner.name }) : texts.t('online.gameOver')}
          subtitle={
            turnCount == null
              ? undefined
              : level
                ? texts.t('game.victory.summary', { count: turnCount, difficulty: level })
                : texts.t('online.turn', { count: turnCount })
          }
          rows={visible.map((p, i) => ({
            id: p.id,
            position: i + 1,
            icon: <TvPbPawn player={p} size={2.4} />,
            name: p.name,
            note: `${t('position')} ${p.position + 1}`,
            value: (
              <>
                <span aria-hidden>{p.drinks}</span>
                <DrinkGlyph aria-hidden className="h-6 w-6 text-ink" strokeWidth={2.4} />
                <span className="sr-only">{texts.t('game.drinksShort', { count: p.drinks })}</span>
              </>
            ),
          }))}
        >
          {hidden > 0 && <p className="shrink-0 font-poster text-3xl leading-none">+{hidden}</p>}
        </TvPodium>
      </div>
    </div>
  )
}
