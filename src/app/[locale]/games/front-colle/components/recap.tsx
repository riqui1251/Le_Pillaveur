"use client"

import { useTranslations } from 'next-intl'
import { Check, Undo2, X } from 'lucide-react'
import type { Player } from '@/lib/players'
import { PlayerCoaster } from '@/components/ui/PlayerCoaster'
import { PlayerName } from '@/components/ui/PlayerName'
import { FC_SAID_COST, type FcAmbiance, type FcLogEntry, type FcTurnSummary, type FcWord } from '@/lib/front-colle/engine'
import { cn } from '@/lib/utils'

interface RecapProps {
  log: readonly FcLogEntry[]
  wordsById: ReadonlyMap<string, FcWord>
  summary: FcTurnSummary
  guesser: Player | undefined
  /** Fautifs possibles : toute la table sauf le devineur. */
  others: readonly Player[]
  ambiance: FcAmbiance
  onFlag: (playerId: string) => void
  onUndo: () => void
}

/** Récapitulatif d'un tour : mots trouvés et passés, gorgées (ou points) du tour, mot prononcé. */
export function Recap({ log, wordsById, summary, guesser, others, ambiance, onFlag, onUndo }: RecapProps) {
  const t = useTranslations('games.front-colle')
  const soft = ambiance === 'soft'
  const guesserName = guesser?.name ?? ''
  const net = summary.found - summary.passed
  const saidCount = (playerId: string) => summary.said.find((entry) => entry.playerId === playerId)?.count ?? 0
  const canUndo = summary.said.length > 0

  const guesserLine = soft
    ? net > 0
      ? t('soft.recap.guesserGain', { name: guesserName, count: net })
      : net < 0
        ? t('soft.recap.guesserLoss', { name: guesserName, count: -net })
        : t('soft.recap.guesserZero', { name: guesserName })
    : summary.passed > 0
      ? t('recap.guesserDrinks', { name: guesserName, count: summary.passed })
      : t('recap.guesserDry', { name: guesserName })

  const drinking = soft ? net < 0 : summary.passed > 0

  return (
    <div className="flex flex-col gap-4">
      {/* Ce que le tour coûte, avant la liste : c'est ce que la table attend. */}
      <section className="flex flex-col items-center gap-1 text-center">
        <h3 className="text-[15px] font-bold text-pop">
          {soft ? t('soft.recap.tallyTitle') : t('recap.tallyTitle')}
        </h3>
        <ul className="space-y-1.5">
          <li
            className={cn(
              'text-balance font-poster text-[40px] leading-[0.95]',
              drinking && 'text-red-300'
            )}
          >
            {guesserLine}
          </li>
          {summary.said.map(({ playerId, count }) => {
            const name = others.find((player) => player.id === playerId)?.name ?? ''
            return (
              <li key={playerId} className="text-balance font-poster text-[28px] leading-[0.95] text-red-300">
                {soft
                  ? t('soft.recap.saidLine', { name, count: count * FC_SAID_COST })
                  : t('recap.saidLine', { name, count: count * FC_SAID_COST })}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
        <h3 className="font-poster text-[28px] leading-none text-pop">{t('recap.words')}</h3>
        {log.length === 0 ? (
          <p className="mt-2 text-base font-medium">{t('recap.noWords')}</p>
        ) : (
          <ul className="mt-1">
            {log.map((entry, index) => {
              const found = entry.result === 'found'
              // Partie reprise dans une autre langue : le mot n'est plus dans la banque, son résultat compte toujours.
              const word = wordsById.get(entry.wordId)?.word
              return (
                <li
                  key={`${entry.wordId}-${index}`}
                  className="flex items-center justify-between gap-3 border-t-2 border-dashed border-line/40 py-2 first:border-t-0"
                >
                  <span className="min-w-0">
                    {word ? (
                      <span className="block font-poster text-[28px] leading-[1.05] [overflow-wrap:anywhere]">
                        {word}
                      </span>
                    ) : (
                      <span className="block text-[15px] font-medium italic">{t('recap.unknownWord')}</span>
                    )}
                    <span className="text-sm font-semibold text-ink/75">{t(`modes.${entry.mode}`)}</span>
                  </span>
                  <span
                    className={cn(
                      'flex shrink-0 items-center gap-1 rounded-full border-2 border-coal px-3 py-1 text-[15px] font-bold text-cream',
                      found ? 'bg-emerald-700' : 'bg-suit-red'
                    )}
                  >
                    {found ? <Check aria-hidden className="h-4 w-4" strokeWidth={3} /> : <X aria-hidden className="h-4 w-4" strokeWidth={3} />}
                    {found ? t('recap.found') : t('recap.passed')}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {others.length > 0 && (
        <section className="rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-poster text-[28px] leading-none text-pop">{t('recap.saidTitle')}</h3>
            {/* Toujours monté : retiré après la dernière annulation, il emportait le focus du clavier. */}
            <button
              type="button"
              onClick={canUndo ? onUndo : undefined}
              aria-disabled={!canUndo}
              className={cn(
                'inline-flex min-h-[44px] shrink-0 items-center gap-1 text-[15px] font-bold',
                canUndo ? 'underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line' : 'cursor-default text-ink/75 opacity-60'
              )}
            >
              <Undo2 aria-hidden className="h-4 w-4" />
              {t('recap.undo')}
            </button>
          </div>
          <p className="mb-3 text-pretty text-[15px] font-medium leading-snug">
            {soft ? t('soft.recap.saidHint', { count: FC_SAID_COST }) : t('recap.saidHint', { count: FC_SAID_COST })}
          </p>
          <div className="flex flex-wrap gap-2">
            {others.map((player) => {
              const count = saidCount(player.id)
              return (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => onFlag(player.id)}
                  aria-label={t('recap.flag', { name: player.name, count })}
                  className={cn(
                    'flex min-h-[44px] max-w-full items-center gap-2 rounded-full border-2 border-line py-1 pl-1.5 pr-3 text-base font-semibold transition-colors',
                    count > 0 ? 'bg-suit-red text-cream' : 'bg-sheet hover:bg-gold/40'
                  )}
                >
                  <PlayerCoaster player={player} className="h-8 w-8 text-base" />
                  <span className="min-w-0 truncate">
                    <PlayerName player={player} />
                  </span>
                  {count > 0 && (
                    <span className="rounded-full bg-carton px-1.5 text-sm font-bold leading-5 text-coal">
                      {t('recap.flagCount', { count })}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
