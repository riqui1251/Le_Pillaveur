"use client"

import { useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { GameBanner } from '@/components/game/GameBanner'
import { PawnCoaster } from '@/components/pawns/PawnCoaster'
import { Button } from '@/components/ui/button'
import { useLocalizedGame } from '@/lib/games-i18n'
import { playGameSound } from '@/lib/sound/game-sounds'
import { seatedIds, type Soiree } from '@/lib/soiree/state'
import { GameFacts, SoireeCta, SoireeHeading, useSoireePlayers } from './soiree-ui'
import { TutorialSteps, useHasTutorial } from './TutorialSteps'

/**
 * Avant chaque manche : l'affiche du jeu, son tuto en trois temps et les
 * joueurs annoncés — puis « C'est parti » ouvre le vrai jeu.
 */
export function RoundIntro({
  soiree,
  onStart,
  onBack,
  onSkip,
}: {
  soiree: Soiree
  onStart: () => void
  onBack: () => void
  onSkip: () => void
}) {
  const t = useTranslations('soiree.intro')
  const playerOf = useSoireePlayers(soiree)
  const round = soiree.rounds[soiree.current]
  const game = useLocalizedGame(round?.gameId ?? '')
  const hasTutorial = useHasTutorial(round?.gameId ?? '')

  useEffect(() => {
    playGameSound('reveal')
  }, [])

  if (!round) return null

  return (
    <>
      <div className="space-y-3">
        <p className="text-[15px] font-bold text-pop">
          {t('eyebrow', { number: soiree.current + 1, total: soiree.rounds.length })}
        </p>
        <GameBanner gameId={round.gameId} title={game?.title ?? round.gameId} className="soiree-flip" />
        <GameFacts gameId={round.gameId} />
      </div>

      {hasTutorial && (
        <section className="space-y-3" aria-label={t('howTo')}>
          <SoireeHeading>{t('howTo')}</SoireeHeading>
          <TutorialSteps gameId={round.gameId} soft={soiree.soft} />
        </section>
      )}

      <section className="space-y-3" aria-label={t('players')}>
        <SoireeHeading>{t('players')}</SoireeHeading>
        <ul className="grid grid-cols-4 gap-x-2 gap-y-1 sm:grid-cols-6">
          {seatedIds(soiree).map((id, i) => {
            const player = playerOf(id)
            return (
              <li key={id} className="soiree-deal min-w-0" style={{ animationDelay: `${450 + i * 60}ms` }}>
                <PawnCoaster look={player.look} name={player.name} color={player.color} tick={false} small />
              </li>
            )
          })}
        </ul>
      </section>

      <SoireeCta>
        <Button variant="primary" size="page" className="w-full" onClick={onStart}>
          {t('start')}
        </Button>
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="quiet" size="game" onClick={onBack}>
            {t('back')}
          </Button>
          <Button variant="quiet" size="game" onClick={onSkip}>
            {t('skip')}
          </Button>
        </div>
      </SoireeCta>
    </>
  )
}
