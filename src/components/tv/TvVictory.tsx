"use client"

import { Beer } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import type { TCClientView, TeamId } from '@/lib/toucher-coule/engine'
import { EndConfetti } from '@/components/online/EndConfetti'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { cn } from '@/lib/utils'
import { TvAvatar } from './tv-shared'

type Standing = {
  id: string
  name: string
  index: number
  team: TeamId
  drinks?: number
}

/** Jusqu'à 4 joueurs (1v1, 2v2) une colonne large ; au-delà (3v3, 4v4) deux colonnes. */
type Density = 'roomy' | 'medium'

const AVATAR_PX: Record<Density, number> = { roomy: 56, medium: 44 }
const NAME_CLASS: Record<Density, string> = { roomy: 'text-[2.75rem]', medium: 'text-[2rem]' }

const TEAM_CLASS: Record<TeamId, string> = {
  A: 'bg-chip-blue text-cream',
  B: 'bg-suit-red text-cream',
}

/**
 * Écran TV de fin de partie du Toucher-Coulé : l'équipe gagnante en grand puis
 * le tableau final, avec ce que la modale de fin montre à tous les téléphones
 * (équipe et gorgées) — rien de personnel (XP, précision « à moi »).
 */
export function TvVictory({
  state,
}: {
  room: TvRoomDto
  gameId: string
  state: TCClientView
}) {
  const t = useTranslations('tv')
  const tTc = useTranslations('games.toucher-coule.game')
  const { mode: ambiance } = useAmbianceMode()
  const soft = ambiance === 'soft'

  const winnerTeam: TeamId | null = state.winner === 'A' || state.winner === 'B' ? state.winner : null
  const winnerLabel = winnerTeam === 'A' ? t('teamA') : winnerTeam === 'B' ? t('teamB') : '—'
  const winnerSub = winnerTeam && !soft ? tTc('defeatDrinks', { team: winnerTeam === 'A' ? 'B' : 'A' }) : null
  const turnCount = typeof state.turnCount === 'number' ? state.turnCount : null
  const standings: Standing[] = state.players
    .map((p, index) => ({ p, index }))
    .sort((a, b) =>
      soft
        ? (a.p.team === winnerTeam ? 0 : 1) - (b.p.team === winnerTeam ? 0 : 1) || a.p.name.localeCompare(b.p.name)
        : b.p.drinks - a.p.drinks
    )
    .map(({ p, index }) => ({
      id: p.id,
      name: p.name,
      index,
      team: p.team,
      drinks: soft ? undefined : p.drinks,
    }))

  const density: Density = standings.length <= 4 ? 'roomy' : 'medium'
  const columns = density === 'roomy' ? 1 : 2
  const rows = Math.ceil(standings.length / columns)

  return (
    <div className="relative flex min-h-0 flex-1 flex-col justify-center gap-6 px-10 py-5">
      <EndConfetti pieces={160} />

      <div className="relative flex items-end gap-8">
        <div className="min-w-0 flex-1">
          <p className="text-2xl font-bold text-pop">{t('winnerTeam')}</p>
          <h2 className="truncate py-2 font-poster text-[8.5rem] leading-[0.85]">{winnerLabel}</h2>
          {winnerSub && <p className="truncate text-2xl font-semibold">{winnerSub}</p>}
        </div>
        <dl className="flex shrink-0 gap-10 pb-1 text-center">
          {turnCount !== null && (
            <div className="flex flex-col-reverse">
              <dt className="mt-2 text-xl font-bold">{tTc('statTurns')}</dt>
              <dd className="font-poster text-[5rem] leading-[0.8] tabular-nums text-pop">{turnCount}</dd>
            </div>
          )}
          <div className="flex flex-col-reverse">
            <dt className="mt-2 text-xl font-bold">{t('players')}</dt>
            <dd className="font-poster text-[5rem] leading-[0.8] tabular-nums text-pop">{standings.length}</dd>
          </div>
        </dl>
      </div>

      <div className={cn('relative rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-7 pb-3 pt-5', density === 'roomy' && 'mx-auto w-[56rem]')}>
        <h3 className="font-poster text-[2.5rem] leading-none text-pop">{tTc('finalBoard')}</h3>
        {/* Le téléphone trie par gorgées sans numéroter : ce n'est pas un podium. */}
        <ol
          className="mt-2 grid gap-x-10"
          style={{
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${rows}, auto)`,
            gridAutoFlow: 'column',
          }}
        >
          {standings.map((s, i) => (
            <li
              key={s.id}
              className={cn(
                'flex min-w-0 items-center gap-4 border-line/40',
                density === 'roomy' ? 'py-3' : 'py-2.5',
                i % rows > 0 && 'border-t-[0.125rem] border-dashed'
              )}
            >
              <TvAvatar name={s.name} index={s.index} size={AVATAR_PX[density]} />
              <span className={cn('min-w-0 flex-1 truncate py-[0.08em] font-poster', NAME_CLASS[density], 'leading-none')}>{s.name}</span>
              <span className={cn('shrink-0 rounded-full border-[0.125rem] border-coal px-4 py-0.5 text-lg font-bold', TEAM_CLASS[s.team])}>
                {s.team === 'A' ? t('teamA') : t('teamB')}
              </span>
              {s.drinks !== undefined && (
                <span className="flex min-w-[4.5rem] shrink-0 items-center justify-end gap-2 font-poster text-[2.75rem] leading-none tabular-nums text-pop">
                  <span className="sr-only">{tTc('statDrinks')}</span>
                  <span>{s.drinks}</span>
                  <Beer aria-hidden className="h-7 w-7 text-ink" strokeWidth={2.4} />
                </span>
              )}
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
