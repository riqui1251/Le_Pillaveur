"use client"

import type { RefObject } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { Player } from '@/lib/players'
import { Button } from '@/components/ui/button'
import { GameShell } from '@/components/game/GameShell'
import { EndActionDock } from '@/components/game/EndActionDock'
import { FirstGameFeedbackCard } from '@/components/feedback/FirstGameFeedbackCard'
import { PlayerCoaster } from '@/components/ui/PlayerCoaster'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { PlayerName } from '@/components/ui/PlayerName'
import { capCardsPlayed, ranking, type CapState } from '@/lib/cap-ou-pas-cap/engine'

/**
 * Bilan : cartes relevées et refusées par joueur, gorgées bues (ou points en Sans alcool),
 * classé par audace — prix relevés moins prix refusés.
 */
export function CapEndScreen({
  game,
  players,
  soft,
  titleRef,
  onReplay,
  onQuit,
}: {
  game: CapState
  players: Player[]
  soft: boolean
  titleRef: RefObject<HTMLHeadingElement>
  onReplay: () => void
  onQuit: () => void
}) {
  const t = useTranslations('games.cap-ou-pas-cap')
  const tc = useTranslations('common')
  const locale = useLocale()
  const rows = ranking(game)
  const playerById = (id: string) => players.find((p) => p.id === id)
  const plain = new Intl.NumberFormat(locale)
  // « +3 » / « −2 » : un vieux navigateur sans signDisplay affiche « 3 », sans planter.
  const signed = new Intl.NumberFormat(locale, { signDisplay: 'exceptZero' })
  const boldest = rows
    .filter((row) => row.won)
    .map((row) => playerById(row.playerId)?.name)
    .filter((name): name is string => Boolean(name))

  return (
    <GameShell title={t('title')} headerSubtitle={t('end.results')} onBack={onQuit} maxWidth={640} contentClassName="gap-5">
      <EndHeading ref={titleRef} title={t('end.title')}>
        <p>{t('end.cardsPlayed', { count: capCardsPlayed(game) })}</p>
        {boldest.length > 0 && (
          <p className="font-poster text-[30px] leading-[1.05] text-pop">{t('end.boldest', { names: boldest.join(', ') })}</p>
        )}
        {/* En gorgées, le grand chiffre (gorgées bues) ne classe pas : la règle est dite et chaque
            ligne montre son audace. En points, le grand chiffre est déjà celui qui classe. */}
        {!soft && <p className="text-[15px] font-medium leading-snug">{t('end.rankedBy')}</p>}
      </EndHeading>

      <EndScores title={soft ? t('end.points') : t('end.drunk')}>
        {rows.map((row) => {
          const player = playerById(row.playerId)
          const details = [t('end.done', { count: row.done }), t('end.refused', { count: row.refused })]
          if (!soft) details.unshift(t('end.boldness', { score: signed.format(row.points) }))
          if (!soft) details.push(t('end.given', { count: row.donePrice }))
          return (
            <RankingRow
              key={row.playerId}
              position={row.rank}
              figure={player && <PlayerCoaster player={player} className="h-10 w-10 text-xl" />}
              name={player && <PlayerName player={player} />}
              value={soft ? signed.format(row.points) : plain.format(row.refusedPrice)}
              note={details.join(', ')}
            />
          )
        })}
      </EndScores>

      <EndActionDock
        voiceGutter={false}
        feedback={<FirstGameFeedbackCard variant="banner" mode="local" gameId="cap-ou-pas-cap" />}
      >
        <Button variant="primary" size="page" className="w-full" onClick={onReplay}>
          {tc('replay')}
        </Button>
        <Button variant="quiet" size="game" className="w-full" onClick={onQuit}>
          {tc('quit')}
        </Button>
      </EndActionDock>
    </GameShell>
  )
}
