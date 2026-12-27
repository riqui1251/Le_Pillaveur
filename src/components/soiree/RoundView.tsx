"use client"

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { BookOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { GameBanner } from '@/components/game/GameBanner'
import { useLocalizedGame } from '@/lib/games-i18n'
import { soireeCounting } from '@/lib/soiree/catalog'
import { isRoundComplete, roundHasData, soireeMetric, type Soiree } from '@/lib/soiree/state'
import { SoireeCta, SoireePlayerRow, useSoireePlayers, useSoireeUnits } from './soiree-ui'
import { TutorialSteps, useHasTutorial } from './TutorialSteps'

/**
 * La manche lancée, vue depuis la soirée : où en est le jeu, ce qu'il a déjà
 * remonté, et les sorties (retourner au jeu, clore, relancer, passer).
 */
export function RoundView({
  soiree,
  onGoToGame,
  onClose,
  onRestart,
  onSkip,
}: {
  soiree: Soiree
  onGoToGame: () => void
  onClose: () => void
  onRestart: () => void
  onSkip: () => void
}) {
  const t = useTranslations('soiree.round')
  const units = useSoireeUnits()
  const playerOf = useSoireePlayers(soiree)
  const round = soiree.rounds[soiree.current]
  const game = useLocalizedGame(round?.gameId ?? '')
  const [showTuto, setShowTuto] = useState(false)
  const hasTutorial = useHasTutorial(round?.gameId ?? '')
  if (!round) return null
  const metric = soireeMetric(soiree)
  const complete = isRoundComplete(round)
  const hasData = roundHasData(round)
  const manual = soireeCounting(round.gameId) === 'manual'

  return (
    <>
      <div className="space-y-3">
        <p className="text-[15px] font-bold text-pop">{t('eyebrow', { number: soiree.current + 1, total: soiree.rounds.length })}</p>
        <GameBanner gameId={round.gameId} title={game?.title ?? round.gameId} />
        <p className="text-pretty text-[16.5px] font-semibold leading-[1.3]">{manual ? t('manual') : t('lead')}</p>
      </div>

      {hasTutorial && (
        <>
          <Button variant="quiet" size="game" className="self-start" onClick={() => setShowTuto(true)}>
            <BookOpen aria-hidden className="mr-2 h-5 w-5" />
            {t('howTo')}
          </Button>
          <Dialog open={showTuto} onOpenChange={setShowTuto}>
            <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>{game?.title ?? round.gameId}</DialogTitle>
                <DialogDescription>{t('howTo')}</DialogDescription>
              </DialogHeader>
              <TutorialSteps gameId={round.gameId} soft={soiree.soft} />
            </DialogContent>
          </Dialog>
        </>
      )}

      <section aria-label={t('tallyLabel')} className="rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
        <p className="mb-2 text-[15px] font-bold">{complete ? t('complete') : hasData ? t('partial') : t('waiting')}</p>
        <ul>
          {round.playerIds.map((id) => {
            const tally = round.results[id]
            return (
              <SoireePlayerRow key={id} player={playerOf(id)}>
                <span className="text-[15px] font-semibold tabular-nums text-ink/75">{tally && tally.played > 0 ? units(metric, tally[metric]) : '—'}</span>
              </SoireePlayerRow>
            )
          })}
        </ul>
      </section>

      <SoireeCta>
        {complete ? (
          <Button variant="primary" size="page" className="w-full" onClick={onClose}>
            {t('validate')}
          </Button>
        ) : (
          <Button variant="primary" size="page" className="w-full" onClick={onGoToGame}>
            {t('goToGame')}
          </Button>
        )}
        <div className="grid grid-cols-3 gap-2">
          {!complete && (
            <Button variant="quiet" size="game" onClick={onClose}>
              {t('done')}
            </Button>
          )}
          <Button variant="quiet" size="game" className={complete ? 'col-span-2' : undefined} onClick={onRestart}>
            {t('restart')}
          </Button>
          <Button variant="quiet" size="game" onClick={onSkip}>
            {t('skip')}
          </Button>
        </div>
      </SoireeCta>
    </>
  )
}
