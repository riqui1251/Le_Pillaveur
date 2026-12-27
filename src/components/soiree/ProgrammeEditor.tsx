"use client"

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { ArrowDown, ArrowUp, Plus, RefreshCw, Shuffle, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useGameDrinkLevel } from '@/hooks/useGameCatalog'
import { useLocalizedGames } from '@/lib/games-i18n'
import { gamePoster } from '@/lib/moods'
import type { SoireeHeat } from '@/lib/soiree/catalog'
import { cn } from '@/lib/utils'
import { addRound, moveRound, programHeat, programMinutes, removeRound, replaceRound, SOIREE_MAX_ROUNDS } from '@/lib/soiree/program'
import { GameBadge, GameFacts } from './soiree-ui'
import { GamePickerDialog } from './GamePickerDialog'

/** Courbe d'intensité du programme, de la chauffe au final (échelle 1 à 3). */
function HeatCurve({ program, heatOf }: { program: readonly string[]; heatOf: (gameId: string) => SoireeHeat }) {
  const t = useTranslations('soiree.programme')
  if (program.length < 2) return null
  const heats = programHeat(program, heatOf)
  const W = 300
  const x0 = 12
  const x1 = W - 12
  const points = heats.map((h, i) => [x0 + (i * (x1 - x0)) / (heats.length - 1), 50 - (h - 1) * 18] as const)
  const line = points.map((p) => p.join(',')).join(' ')
  return (
    <svg viewBox={`0 0 ${W} 78`} className="h-auto w-full" role="img" aria-label={t('curve')}>
      <polygon points={`${x0},60 ${line} ${x1},60`} fill="#fcbb28" />
      <path d={`M${x0} 60H${x1}`} stroke="#1a100b" strokeWidth={1.8} strokeDasharray="4 4" />
      <polyline points={line} fill="none" stroke="#1a100b" strokeWidth={2.4} strokeLinejoin="round" />
      {points.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={7} fill={gamePoster(program[i]).color} stroke="#1a100b" strokeWidth={2.2} />
      ))}
      <text x={2} y={75} fill="#1a100b" fontSize={12.5} fontWeight={700}>{t('warm')}</text>
      <text x={W - 2} y={75} fill="#1a100b" fontSize={12.5} fontWeight={700} textAnchor="end">{t('final')}</text>
    </svg>
  )
}

const TOOL =
  'grid h-11 w-11 place-items-center rounded-xl border-2 border-line transition-colors hover:bg-gold/40 disabled:opacity-30 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus'

type Picking = { mode: 'add' } | { mode: 'replace'; index: number } | null

/**
 * Le programme modifiable : monter, descendre, changer, retirer, ajouter.
 * `firstNumber` numérote la suite d'une soirée déjà commencée (entracte) ;
 * `maxRounds` y est ce qu'il reste sous le plafond de la soirée.
 */
export function ProgrammeEditor({
  program,
  onChange,
  playerCount,
  firstNumber = 1,
  maxRounds = SOIREE_MAX_ROUNDS,
  onReroll,
}: {
  program: string[]
  onChange: (next: string[]) => void
  playerCount: number
  firstNumber?: number
  maxRounds?: number
  onReroll?: () => void
}) {
  const t = useTranslations('soiree.programme')
  const games = useLocalizedGames()
  const drinkLevelOf = useGameDrinkLevel()
  const title = (id: string) => games.find((g) => g.id === id)?.title ?? id
  const [picking, setPicking] = useState<Picking>(null)
  const full = program.length >= maxRounds

  const pick = (gameId: string) => {
    if (picking?.mode === 'replace') onChange(replaceRound(program, picking.index, gameId))
    else onChange(addRound(program, gameId, maxRounds))
    setPicking(null)
  }

  return (
    <div className="space-y-5">
      <p className="text-[16.5px] font-semibold">
        {program.length > 0 ? t('summary', { count: program.length, minutes: programMinutes(program) }) : t('empty')}
      </p>
      <HeatCurve program={program} heatOf={drinkLevelOf} />

      <ol className="space-y-3" aria-label={t('listLabel')}>
        {program.map((gameId, i) => {
          const isLast = i === program.length - 1
          return (
            <li key={`${gameId}-${i}`} className="soiree-deal rounded-[18px] border-[2.5px] border-line bg-sheet p-3" style={{ animationDelay: `${i * 70}ms` }}>
              <div className="flex items-center gap-3">
                <span aria-hidden className="w-6 shrink-0 text-center font-poster text-[40px] leading-none text-pop">
                  {firstNumber + i}
                </span>
                <GameBadge gameId={gameId} />
                <div className="min-w-0 flex-1">
                  <p className="font-poster text-[27px] leading-[0.95]">
                    <span className="sr-only">{t('roundNumber', { number: firstNumber + i })} · </span>
                    {title(gameId)}
                  </p>
                  <GameFacts gameId={gameId} className="mt-1.5" />
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <button type="button" onClick={() => onChange(moveRound(program, i, i - 1))} disabled={i === 0} aria-label={t('up', { game: title(gameId) })} className={TOOL}>
                  <ArrowUp aria-hidden className="h-5 w-5" strokeWidth={2.6} />
                </button>
                <button type="button" onClick={() => onChange(moveRound(program, i, i + 1))} disabled={isLast} aria-label={t('down', { game: title(gameId) })} className={TOOL}>
                  <ArrowDown aria-hidden className="h-5 w-5" strokeWidth={2.6} />
                </button>
                <button type="button" onClick={() => setPicking({ mode: 'replace', index: i })} className={cn(TOOL, 'ml-auto flex w-auto items-center gap-2 px-3.5 text-[15px] font-bold')}>
                  <RefreshCw aria-hidden className="h-4 w-4" strokeWidth={2.6} />
                  {t('change')}
                </button>
                <button type="button" onClick={() => onChange(removeRound(program, i))} aria-label={t('remove', { game: title(gameId) })} className={TOOL}>
                  <X aria-hidden className="h-5 w-5" strokeWidth={2.6} />
                </button>
              </div>
            </li>
          )
        })}
      </ol>

      <div className="flex flex-wrap gap-2.5">
        <Button variant="quiet" size="game" onClick={() => setPicking({ mode: 'add' })} disabled={full}>
          <Plus aria-hidden className="mr-1.5 h-5 w-5" strokeWidth={2.6} />
          {t('add')}
        </Button>
        {onReroll && (
          <Button variant="quiet" size="game" onClick={onReroll}>
            <Shuffle aria-hidden className="mr-1.5 h-5 w-5" strokeWidth={2.6} />
            {t('reroll')}
          </Button>
        )}
      </div>
      {full && <p className="text-[15px] font-semibold text-ink/75">{t('full', { max: SOIREE_MAX_ROUNDS })}</p>}

      <GamePickerDialog
        open={picking !== null}
        title={picking?.mode === 'replace' ? t('replaceTitle', { game: title(program[picking.index]) }) : t('addTitle')}
        playerCount={playerCount}
        inProgram={program}
        onPick={pick}
        onClose={() => setPicking(null)}
      />
    </div>
  )
}
