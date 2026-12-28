"use client"

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Droplets, Minus, Pencil, Plus } from 'lucide-react'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { RankingRow } from '@/components/ranking/RankingRow'
import { BistroCard } from '@/components/ui/BistroCard'
import { Button } from '@/components/ui/button'
import { useLocalizedGames } from '@/lib/games-i18n'
import { soireeCounting } from '@/lib/soiree/catalog'
import { seatedIds, soireeMetric, soireeStandings, upcomingProgram, upcomingRoom, type Soiree } from '@/lib/soiree/state'
import { GameBadge, GameFacts, SoireeCta, SoireePlayerRow, StepHeader, useSoireePlayers, useSoireeUnits } from './soiree-ui'
import { ProgrammeEditor } from './ProgrammeEditor'
import { SoireeVote } from './SoireeVote'

/**
 * Entre deux manches : l'ardoise de la soirée, la manche qui vient de finir
 * (corrigeable à la main, et notée par la table) et la suite du programme
 * (modifiable).
 */
export function EntracteView({
  soiree,
  onLaunchNext,
  onSkipNext,
  onFinish,
  onCorrect,
  onEditUpcoming,
  onRoundVote,
}: {
  soiree: Soiree
  onLaunchNext: () => void
  onSkipNext: () => void
  onFinish: () => void
  onCorrect: (roundIndex: number, playerId: string, value: number) => void
  onEditUpcoming: (program: string[]) => void
  onRoundVote: (roundIndex: number, rating: number) => void
}) {
  const t = useTranslations('soiree.entracte')
  const units = useSoireeUnits()
  const playerOf = useSoireePlayers(soiree)
  const games = useLocalizedGames()
  const title = (id: string) => games.find((g) => g.id === id)?.title ?? id
  const metric = soireeMetric(soiree)
  const lastIndex = soiree.current - 1
  const last = soiree.rounds[lastIndex]
  const next = soiree.rounds[soiree.current]
  const needsInput = Boolean(last && last.status === 'done' && !last.edited && soireeCounting(last.gameId) !== 'auto')
  const [editing, setEditing] = useState(needsInput)
  const [editingProgram, setEditingProgram] = useState(false)
  const [confirmFinish, setConfirmFinish] = useState(false)

  const standings = soireeStandings(soiree)
  const lastTotal = last ? Object.values(last.results).reduce((sum, r) => sum + r[metric], 0) : 0
  const showWater = !soiree.soft && soiree.current > 0 && soiree.current % 2 === 0 && Boolean(next)

  return (
    <>
      <StepHeader
        eyebrow={t('eyebrow', { done: soiree.current, total: soiree.rounds.length })}
        title={t('title')}
        lead={metric === 'drinks' ? t('leadDrinks') : t('leadWins')}
      />

      <BistroCard className="px-4 py-5">
        <ol aria-label={t('title')}>
          {standings.map((row, i) => {
            const player = playerOf(row.playerId)
            return (
              <RankingRow
                key={row.playerId}
                position={i + 1}
                figure={<PlayerPawn look={player.look} height={56} />}
                name={player.name}
                value={row[metric]}
                className="soiree-deal"
                style={{ animationDelay: `${i * 80}ms` }}
              />
            )
          })}
        </ol>
      </BistroCard>

      {last && (
        <section className="rounded-[18px] border-[2.5px] border-line bg-sheet p-4" aria-label={t('lastLabel')}>
          <div className="flex items-center gap-3">
            <GameBadge gameId={last.gameId} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-pop">{t('lastEyebrow', { number: lastIndex + 1 })}</p>
              <p className="font-poster text-[28px] leading-[0.95]">{title(last.gameId)}</p>
              <p className="mt-0.5 text-[15px] font-semibold text-ink/75">
                {last.status === 'skipped' ? t('skipped') : lastTotal > 0 ? units(metric, lastTotal) : metric === 'drinks' ? t('nobodyDrank') : t('nobodyWon')}
              </p>
            </div>
            {last.status === 'done' && (
              <Button variant="quiet" size="gameIcon" onClick={() => setEditing((v) => !v)} aria-expanded={editing} aria-label={t('correct')}>
                <Pencil aria-hidden className="h-5 w-5" />
              </Button>
            )}
          </div>
          {editing && last.status === 'done' && (
            <div className="mt-4 space-y-3 border-t-2 border-dashed border-line/40 pt-3">
              <p className="text-[15px] font-semibold">
                {soireeCounting(last.gameId) === 'manual'
                  ? t('manualPrompt', { game: title(last.gameId) })
                  : soireeCounting(last.gameId) === 'partial'
                    ? t('partialPrompt', { game: title(last.gameId) })
                    : t('correctLead')}
              </p>
              <ul>
                {last.playerIds.map((id) => {
                  const value = last.results[id]?.[metric] ?? 0
                  const player = playerOf(id)
                  return (
                    <SoireePlayerRow key={id} player={player}>
                      <Button variant="quiet" size="gameIcon" onClick={() => onCorrect(lastIndex, id, value - 1)} disabled={value <= 0} aria-label={t('less', { name: player.name })}>
                        <Minus aria-hidden className="h-5 w-5" strokeWidth={3} />
                      </Button>
                      <span className="w-9 text-center font-poster text-[34px] leading-none" aria-live="polite">{value}</span>
                      <Button variant="quiet" size="gameIcon" onClick={() => onCorrect(lastIndex, id, value + 1)} aria-label={t('more', { name: player.name })}>
                        <Plus aria-hidden className="h-5 w-5" strokeWidth={3} />
                      </Button>
                    </SoireePlayerRow>
                  )
                })}
              </ul>
              <Button variant="quiet" size="game" className="w-full" onClick={() => setEditing(false)}>
                {t('correctDone')}
              </Button>
            </div>
          )}
          {last.status === 'done' && (
            <SoireeVote
              className="mt-4 border-t-2 border-dashed border-line/40 pt-3"
              target={{ scope: 'round', soireeId: soiree.id, round: lastIndex, gameId: last.gameId }}
              soft={soiree.soft}
              value={last.vote}
              onVoted={(rating) => onRoundVote(lastIndex, rating)}
            />
          )}
        </section>
      )}

      {showWater && (
        <p className="flex items-center gap-3 text-[15px] font-bold">
          <Droplets aria-hidden className="h-7 w-7 shrink-0 fill-sky-300 text-ink" />
          {t('water')}
        </p>
      )}

      {next && (
        <section className="space-y-3" aria-label={t('nextLabel')}>
          <div className="soiree-deal flex items-center gap-3 rounded-[18px] border-[2.5px] border-line bg-gold p-3 text-coal" style={{ animationDelay: '250ms' }}>
            <GameBadge gameId={next.gameId} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">{t('nextEyebrow', { number: soiree.current + 1 })}</p>
              <p className="font-poster text-[28px] leading-[0.95]">{title(next.gameId)}</p>
              <GameFacts gameId={next.gameId} className="mt-1.5 text-coal" />
            </div>
          </div>
          <button type="button" onClick={() => setEditingProgram((v) => !v)} aria-expanded={editingProgram} className="py-1 text-[15px] font-bold underline underline-offset-4">
            {editingProgram ? t('closeProgram') : t('editProgram')}
          </button>
          {editingProgram && (
            <ProgrammeEditor
              program={upcomingProgram(soiree)}
              onChange={onEditUpcoming}
              playerCount={seatedIds(soiree).length}
              firstNumber={soiree.current + 1}
              maxRounds={upcomingRoom(soiree)}
            />
          )}
        </section>
      )}

      {confirmFinish && (
        <div role="alertdialog" aria-label={t('confirmTitle')} className="space-y-3 rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
          <p className="font-poster text-[28px] leading-[0.95]">{t('confirmTitle')}</p>
          <p className="text-[15px] font-medium">{t('confirmBody', { count: soiree.current })}</p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="primary" size="game" onClick={onFinish}>{t('confirmOk')}</Button>
            <Button variant="quiet" size="game" onClick={() => setConfirmFinish(false)}>{t('confirmCancel')}</Button>
          </div>
        </div>
      )}

      <SoireeCta>
        {next ? (
          <>
            <Button variant="primary" size="page" className="w-full" onClick={onLaunchNext}>
              {t('nextLabel')}
            </Button>
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="quiet" size="game" onClick={onSkipNext}>{t('skip')}</Button>
              <Button variant="quiet" size="game" onClick={() => setConfirmFinish(true)}>{t('finish')}</Button>
            </div>
          </>
        ) : (
          <Button variant="primary" size="page" className="w-full" onClick={onFinish}>
            {t('addition')}
          </Button>
        )}
      </SoireeCta>
    </>
  )
}
