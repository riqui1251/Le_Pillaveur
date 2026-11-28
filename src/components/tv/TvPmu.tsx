"use client"

import type { ComponentProps } from 'react'
import { Trophy } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import type { PmuCastState, PmuCastFrame } from '@/lib/cast-types'
import { cn } from '@/lib/utils'
import { useCastTablePawns } from '@/hooks/useTablePawns'
import { tablePawnOf } from '@/lib/table-pawns'
import { TvPawn } from './TvPawn'
import { tvColor } from './tv-shared'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { PawnFxLayer, WinPawn } from '@/components/game/PawnFxLayer'
import { horseTrailWidth, RaceHorse } from '@/components/game/RaceHorse'
import { HorseRosette } from '@/components/game/HorseRosette'
import { rankHorses, shownPercent, standingPlaces } from '@/app/[locale]/games/pmu/components/race'

type CastHorse = PmuCastState['horses'][number]

/** Largeur (rem) de la colonne d'étiquette d'un couloir : sert aussi au calcul des parieurs visibles. */
const LABEL_REM = 30
/** Largeur (rem) du cheval sur son couloir. */
const HORSE_REM = 7

const MEDALS = ['🥇', '🥈', '🥉']

/** Gains visibles à l'écran de fin (8 rangées de 2) : au-delà, la colonne déborderait de la toile de 39 rem. */
const MAX_PAYOUT_CELLS = 16

/** Largeur que la pastille de couleur du siège ajoute à celle d'un parieur : point (w-3.5) et écart gap-1.5. */
const CHIP_DOT_WIDTH_REM = 0.875 + 0.375

type SeatPawn = Omit<ComponentProps<typeof TvPawn>, 'height'>
/** Pion d'un joueur de la table diffusée, par son id ; null sans `seats` (ancien téléphone) ou id inconnu. */
type PawnOf = (id: string | null | undefined, name: string) => SeatPawn | null

/**
 * Pions de la table, calculés comme sur le téléphone : mêmes ids, même ordre
 * (couleur de l'anneau = rang), pion choisi revalidé en pièces gratuites.
 */
function usePmuPawns(state: PmuCastState): PawnOf {
  const seats = state.seats ?? []
  const pawns = useCastTablePawns(seats.map((s) => ({ id: s.id, preferences: { pawn: s.pawn } })))
  return (id, name) => {
    const seat = id ? seats.findIndex((s) => s.id === id) : -1
    if (!id || seat < 0) return null
    return { ...tablePawnOf(pawns, id, name), ringColor: tvColor(seat) }
  }
}

/**
 * Parieurs d'un couloir qui tiennent sur deux lignes de la colonne d'étiquette
 * (estimation de largeur en text-xl gras), le reste résumé en « +N » : des
 * dizaines de parieurs sur un cheval ne doivent pas pousser la piste hors écran.
 */
export function fitRiders(names: string[], bets: (number | undefined)[], widthRem = LABEL_REM, lines = 2, pawnRem = 0) {
  const chipRem = (i: number) => names[i].length * 0.68 + (bets[i] != null ? 2.9 : 0) + pawnRem + 1.5 + 0.5
  const plusRem = 3.5
  let line = 0
  let used = 0
  for (let i = 0; i < names.length; ) {
    const w = chipRem(i)
    const reserve = line === lines - 1 && i < names.length - 1 ? plusRem : 0
    if (used === 0 || used + w + reserve <= widthRem) {
      used += w
      i += 1
    } else if (line < lines - 1) {
      line += 1
      used = 0
    } else {
      return { visible: i, hidden: names.length - i }
    }
  }
  return { visible: names.length, hidden: 0 }
}

/**
 * Rendu TV du cast Course PMU, alimenté par le téléphone : en attente (parieurs
 * et mises), la piste en direct (positions par les trames de la course en
 * cours), puis le vainqueur, les gorgées à distribuer et le classement — ce que
 * l'écran du téléphone montre à toute la tablée, au même moment.
 */
export function TvPmu({ state, frame }: { state: PmuCastState; frame: PmuCastFrame | null }) {
  const finished = state.phase === 'finished'
  const finish = state.finish || 100
  // Une trame d'une course précédente (rejouer) remettrait les chevaux à l'arrivée au départ.
  const liveFrame =
    state.phase === 'racing' && frame?.positions && (frame.race == null || state.race == null || frame.race === state.race)
      ? frame
      : null

  const posOf = (h: CastHorse) => Math.min(liveFrame?.positions[h.key] ?? h.position, finish)
  const pawnOf = usePmuPawns(state)
  // File de pions la plus longue de la course : tous les chevaux partent de la même ligne.
  const trail = horseTrailWidth(Math.max(0, ...state.horses.map((h) => horseRiders(h, pawnOf).length)), HORSE_REM)

  if (finished) return <PmuFinished state={state} posOf={posOf} finish={finish} pawnOf={pawnOf} />

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 px-10 py-5">
      <PmuBanner state={state} />
      <div className="flex min-h-0 flex-1 flex-col justify-center gap-3">
        {state.horses.map((h, i) => (
          <Lane
            key={h.key}
            horse={h}
            number={i + 1}
            running={state.phase === 'racing'}
            pct={(posOf(h) / finish) * 100}
            trail={trail}
            pawnOf={pawnOf}
          />
        ))}
      </div>
    </div>
  )
}

function PmuBanner({ state }: { state: PmuCastState }) {
  const t = useTranslations('tv')
  const tp = useTranslations('games.pmu')
  if (state.phase === 'racing') {
    return <p className="shrink-0 text-center text-5xl font-black text-white">🏇 {t('racing')}</p>
  }
  if (state.stage === 'betting') {
    return (
      <div className="flex shrink-0 items-center justify-center gap-8">
        <p className="shrink-0 text-5xl font-black text-white">{tp('titleBetting')}</p>
        <p className="min-w-0 text-xl leading-snug text-white/80">{tp('betting.info')}</p>
      </div>
    )
  }
  return (
    <div className="flex shrink-0 items-baseline justify-center gap-6">
      {state.mode && <p className="text-5xl font-black text-white">{tp(`modes.${state.mode}.title`)}</p>}
      <p className={cn('font-bold', state.mode ? 'text-2xl text-white/80' : 'text-5xl text-white')}>{t('waiting')}</p>
    </div>
  )
}

/** Parieurs d'un cheval qui ont un pion (aucun avec un ancien téléphone, sans `seats`). */
function horseRiders(horse: CastHorse, pawnOf: PawnOf) {
  return horse.players.flatMap((name, i) => {
    const pawn = pawnOf(horse.riderIds?.[i], name)
    return pawn ? [{ key: horse.riderIds?.[i] ?? `${i}`, pawn }] : []
  })
}

const remOf = (value: number) => Math.round(value * 1000) / 1000

/**
 * Couloir d'un cheval. Les pions des parieurs le suivent, derrière lui ; dans
 * la colonne d'étiquette, la couleur du siège (celle de l'anneau du pion) relie
 * chaque nom à son pion. Le numéro suit l'ordre des chevaux, comme au téléphone.
 * `trail` (rem) : place de la file de pions, réservée au départ de chaque couloir.
 */
function Lane({
  horse,
  number,
  running,
  pct,
  trail,
  pawnOf,
}: {
  horse: CastHorse
  number: number
  running: boolean
  pct: number
  trail: number
  pawnOf: PawnOf
}) {
  const tp = useTranslations('games.pmu')
  const bets = horse.players.map((_, i) => horse.bets?.[i])
  const pawns = horse.players.map((name, i) => pawnOf(horse.riderIds?.[i], name))
  const riders = horseRiders(horse, pawnOf)
  const { visible, hidden } = fitRiders(horse.players, bets, LABEL_REM, 2, pawns.some(Boolean) ? CHIP_DOT_WIDTH_REM : 0)
  return (
    <div className="flex max-h-36 min-h-0 flex-1 items-center gap-6">
      <div className="flex h-full min-w-0 shrink-0 flex-col justify-center gap-1 overflow-hidden" style={{ width: `${LABEL_REM}rem` }}>
        <p className="flex min-w-0 items-center gap-3 text-3xl font-black text-white">
          <HorseRosette number={number} color={horse.colorFrom} size={2.75} unit="rem" />
          <span className="truncate">{horse.name}</span>
        </p>
        {horse.players.length === 0 ? (
          <p className="text-xl text-white/70">{tp('setup.noPlayer')}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {horse.players.slice(0, visible).map((name, i) => (
              <span
                key={`${name}-${i}`}
                className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-black/30 px-3 py-0.5 text-xl font-bold text-white/90"
              >
                {pawns[i] && (
                  <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: pawns[i].ringColor }} />
                )}
                <span className="truncate">{name}</span>
                {bets[i] != null && <span className="shrink-0 text-gold">{bets[i]}🍺</span>}
              </span>
            ))}
            {hidden > 0 && (
              <span className="rounded-full bg-black/30 px-3 py-0.5 text-xl font-black text-gold">+{hidden}</span>
            )}
          </div>
        )}
      </div>
      <div className="relative h-[6.5rem] min-w-0 flex-1 overflow-hidden rounded-2xl border-2 border-white/10 bg-black/30">
        {/* Barre de progression jusqu'au nez du cheval (même calcul et même transition que
            lui) : il court dessus avec sa file de pions. */}
        <div
          className="absolute inset-y-0 left-0"
          style={{
            width: `calc(${remOf(trail + HORSE_REM)}rem + (100% - ${remOf(HORSE_REM + trail)}rem) * ${pct / 100})`,
            background: `linear-gradient(90deg, ${horse.colorFrom}40, ${horse.colorTo}90)`,
            transition: 'width 90ms linear',
          }}
        />
        <div
          className="absolute inset-y-0 right-0 w-2 opacity-60"
          style={{ backgroundImage: 'repeating-linear-gradient(0deg, #fff, #fff 0.4rem, transparent 0.4rem, transparent 0.8rem)' }}
        />
        <div
          className="absolute bottom-1 flex"
          style={{
            left: `calc(${remOf(trail)}rem + (100% - ${remOf(HORSE_REM + trail)}rem) * ${pct / 100})`,
            transition: 'left 90ms linear',
          }}
        >
          <RaceHorse
            number={number}
            color={horse.colorFrom}
            running={running}
            width={HORSE_REM}
            unit="rem"
            riders={riders}
            riderKey={(r) => r.key}
            renderRider={(r, height) => <TvPawn {...r.pawn} height={height} />}
          />
        </div>
      </div>
      <span className="w-28 shrink-0 text-right text-3xl font-black tabular-nums text-white/80">{shownPercent(pct, 100, pct >= 100)}%</span>
    </div>
  )
}

/** Chevaux vainqueurs (plusieurs s'ils sont arrivés au même pas de course) ; `winnerKey` seul avec un ancien téléphone. */
export function castWinnerKeys(state: Pick<PmuCastState, 'winnerKey' | 'winnerKeys'>): string[] {
  return state.winnerKeys ?? (state.winnerKey ? [state.winnerKey] : [])
}

/** Pion d'une ligne de gains : la hauteur de sa ligne de texte, la ligne ne grandit pas. */
function PayoutPawn({ pawn, dense }: { pawn: SeatPawn | null; dense: boolean }) {
  return pawn ? <TvPawn {...pawn} height={dense ? 1.75 : 2} /> : null
}

function PmuFinished({
  state,
  posOf,
  finish,
  pawnOf,
}: {
  state: PmuCastState
  posOf: (h: CastHorse) => number
  finish: number
  pawnOf: PawnOf
}) {
  const t = useTranslations('tv')
  const tp = useTranslations('games.pmu')
  const tc = useTranslations('common')
  const soft = useAmbianceMode().mode === 'soft'
  const locale = useLocale()
  // Intl.ListFormat manque avant Safari 14.1 (vieilles télés) : repli sur la virgule.
  const listNames = (names: string[]) =>
    typeof Intl.ListFormat === 'function' ? new Intl.ListFormat(locale, { type: 'conjunction' }).format(names) : names.join(', ')
  const winnerKeys = castWinnerKeys(state)
  const winners = state.horses.filter((h) => winnerKeys.includes(h.key))
  const deadHeat = winners.length > 1
  const winnerPlayers = winners.flatMap((h) => h.players)
  const ranked = rankHorses(
    state.horses.map((h) => ({ ...h, position: posOf(h) })),
    winnerKeys
  )
  const places = standingPlaces(ranked, winnerKeys)
  // Numéro d'un cheval : son rang dans l'ordre des chevaux, comme au téléphone et sur la piste.
  const numberOf = (key: string) => state.horses.findIndex((h) => h.key === key) + 1
  const payouts = state.payouts ?? []
  const picking = state.stage === 'payout'
  const twoCols = payouts.length > 4
  const dense = payouts.length > 10
  const overflow = payouts.length > MAX_PAYOUT_CELLS
  const shown = overflow ? payouts.slice(0, MAX_PAYOUT_CELLS - 1) : payouts

  return (
    <PawnFxLayer tv>
      <div className="flex min-h-0 flex-1 gap-10 px-10 py-6">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col justify-center gap-6">
          {winners.length > 0 && (
            <div className="flex min-w-0 shrink-0 items-center gap-6">
              <div className="flex shrink-0 gap-3">
                {winners.map((w) => (
                  <HorseRosette key={w.key} number={numberOf(w.key)} color={w.colorFrom} size={deadHeat ? 6 : 7} unit="rem" />
                ))}
              </div>
              <div className="min-w-0">
                <p className="flex items-center gap-3 font-display text-base font-semibold uppercase tracking-[0.3em] text-gold/90">
                  <Trophy aria-hidden className="h-6 w-6 text-gold" />
                  {deadHeat ? `${t('winners')} · ${tp('results.deadHeat')}` : t('winner')}
                </p>
                <p className={cn('font-black leading-tight text-gold', deadHeat ? 'line-clamp-2 text-4xl' : 'truncate text-5xl')}>
                  {deadHeat
                    ? tp('results.winners', { names: listNames(winners.map((w) => w.name)) })
                    : tp('results.winner', { name: winners[0].name })}
                </p>
                {winnerPlayers.length > 0 && (
                  <p className="truncate text-2xl font-bold text-white/80">{winnerPlayers.join(', ')}</p>
                )}
              </div>
            </div>
          )}

          {state.mode === 'libre' && state.distSips != null && winners.length > 0 && (
            <div className="flex shrink-0 flex-col items-center gap-2 rounded-3xl border border-gold/30 bg-black/25 px-8 py-6 text-center">
              <p className="text-8xl font-black tabular-nums text-gold">{state.distSips} 🍺</p>
              <p className="text-2xl font-bold text-white/90">
                {winnerPlayers.length > 0
                  ? tp('results.libreVerdict', { names: listNames(winnerPlayers), riders: winnerPlayers.length, count: state.distSips })
                  : deadHeat
                    ? tp('results.libreWinMany', { names: listNames(winners.map((w) => w.name)), count: state.distSips })
                    : tp('results.libreWin', { name: winners[0].name, count: state.distSips })}
              </p>
            </div>
          )}

          {state.mode === 'paris' && winners.length > 0 && (
            <div className="flex min-h-0 flex-col gap-3 overflow-hidden">
              {(picking || state.noTargets) && payouts.length > 0 && (
                <p className="shrink-0 text-xl text-cream/80">
                  {state.noTargets ? tp('results.allWinners') : tp('results.pickTarget')}
                </p>
              )}
              {payouts.length === 0 ? (
                <p className="text-2xl text-white/80">{tp(deadHeat ? 'results.noRiders' : 'results.noRider')}</p>
              ) : (
                <div className={cn('grid min-h-0', twoCols ? 'grid-cols-2' : 'grid-cols-1', dense ? 'gap-2' : 'gap-3')}>
                  {shown.map((p, i) => (
                    <div
                      key={`${p.name}-${i}`}
                      className={cn(
                        'flex min-w-0 items-center gap-4 rounded-2xl border border-white/10 bg-black/25 px-5 font-bold',
                        dense ? 'py-1.5 text-xl' : 'py-2.5 text-2xl',
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <WinPawn win={pawnOf(p.id, p.name)?.look.win ?? null} soft={soft} playKey={`${state.race ?? 0}:${p.id}`}>
                          <PayoutPawn pawn={pawnOf(p.id, p.name)} dense={dense} />
                        </WinPawn>
                        <span className="min-w-0 truncate text-white">{p.name}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-gold">
                        {twoCols ? `${p.sips}` : tc('sipsCount', { count: p.sips })} 🍺
                      </span>
                      {p.target ? (
                        <span className="flex min-w-0 items-center gap-2 text-white/80">
                          <span className="shrink-0">{tp('results.giveTo')}</span>
                          <PayoutPawn pawn={pawnOf(p.targetId, p.target)} dense={dense} />
                          <span className="truncate text-white">{p.target}</span>
                        </span>
                      ) : picking && !state.noTargets ? (
                        <span className="shrink-0 text-white/70">{tp('results.toWhom')}</span>
                      ) : null}
                    </div>
                  ))}
                  {overflow && (
                    <div className="flex items-center rounded-2xl border border-white/10 bg-black/25 px-5 py-1.5 text-xl font-black text-gold">
                      +{payouts.length - shown.length}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex w-[26rem] shrink-0 flex-col justify-center gap-3">
          <p className="font-display text-base font-semibold uppercase tracking-[0.3em] text-gold/90">{t('standings')}</p>
          {ranked.map((h, i) => (
            <div
              key={h.key}
              className={cn(
                'flex min-w-0 items-center gap-4 rounded-2xl border px-5 py-3',
                winnerKeys.includes(h.key) ? 'border-gold/60 bg-gold/10' : 'border-white/10 bg-black/25',
              )}
            >
              <span className="w-10 shrink-0 text-center text-3xl font-black text-white/80">{MEDALS[places[i] - 1] ?? `${places[i]}.`}</span>
              <HorseRosette number={numberOf(h.key)} color={h.colorFrom} size={2.5} unit="rem" />
              <span className="min-w-0 flex-1 truncate text-3xl font-black text-white">{h.name}</span>
              <span className="shrink-0 text-2xl font-bold tabular-nums text-white/80">
                {shownPercent(h.position, finish, winnerKeys.includes(h.key))}%
              </span>
            </div>
          ))}
        </div>
      </div>
    </PawnFxLayer>
  )
}
