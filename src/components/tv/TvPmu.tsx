"use client"

import type { ComponentProps } from 'react'
import { Beer } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import type { PmuCastState, PmuCastFrame } from '@/lib/cast-types'
import { cn } from '@/lib/utils'
import { useCastTablePawns } from '@/hooks/useTablePawns'
import { tablePawnOf } from '@/lib/table-pawns'
import { TvPawn } from './TvPawn'
import { tvColor, tvFit, tvFitBox } from './tv-shared'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { PawnFxLayer, WinPawn } from '@/components/game/PawnFxLayer'
import { horseTrailWidth, RaceHorse } from '@/components/game/RaceHorse'
import { HorseRosette } from '@/components/game/HorseRosette'
import { MedalDot } from '@/components/online/MedalDot'
import { rankHorses, shownPercent, standingPlaces } from '@/app/[locale]/games/pmu/components/race'

type CastHorse = PmuCastState['horses'][number]

/** Largeur (rem) de la colonne d'étiquette d'un couloir : sert aussi au calcul des parieurs visibles. */
const LABEL_REM = 30
/** Largeur (rem) du cheval sur son couloir. */
const HORSE_REM = 7

/** Damier crème et encre de la ligne d'arrivée, comme au téléphone. */
const CHECKER = 'repeating-conic-gradient(#fdeccb 0% 25%, #1a100b 0% 50%)'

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
  const chipRem = (i: number) => names[i].length * 0.68 + (bets[i] != null ? 1.6 : 0) + pawnRem + 1.5 + 0.5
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

  const lanes = state.horses.map((h) => ({ horse: h, pct: (posOf(h) / finish) * 100 }))
  const nameRem = tvFit(state.horses.map((h) => h.name), LABEL_REM - 4, 2.75, 1.75)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 pb-5 pt-3">
      <PmuBanner state={state} />
      {/* Trois colonnes de quatre rangées égales : les étiquettes et l'avancée sur le papier, la piste d'un seul tenant. */}
      <div className="flex min-h-0 flex-1 gap-5">
        <div className="flex shrink-0 flex-col" style={{ width: `${LABEL_REM}rem` }}>
          {lanes.map(({ horse }, i) => (
            <LaneLabel key={horse.key} horse={horse} number={i + 1} nameRem={nameRem} pawnOf={pawnOf} />
          ))}
        </div>
        <div className="on-felt relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-[1.75rem] border-[0.1875rem] border-coal bg-felt text-cream">
          {lanes.map(({ horse, pct }, i) => (
            <Lane
              key={horse.key}
              horse={horse}
              number={i + 1}
              running={state.phase === 'racing'}
              pct={pct}
              trail={trail}
              pawnOf={pawnOf}
            />
          ))}
          <div
            aria-hidden
            className="absolute inset-y-0 right-0 w-3"
            style={{ backgroundImage: CHECKER, backgroundSize: '0.75rem 0.75rem' }}
          />
        </div>
        <div className="flex w-[6.5rem] shrink-0 flex-col">
          {lanes.map(({ horse, pct }) => (
            <span key={horse.key} className="flex flex-1 items-center justify-end font-poster text-[3rem] leading-none tabular-nums">
              {shownPercent(pct, 100, pct >= 100)}%
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

function PmuBanner({ state }: { state: PmuCastState }) {
  const t = useTranslations('tv')
  const tp = useTranslations('games.pmu')
  const title = 'shrink-0 font-poster text-[4rem] leading-none'
  if (state.phase === 'racing') {
    return <p className={title}>{t('racing')}</p>
  }
  if (state.stage === 'betting') {
    return (
      <div className="flex shrink-0 items-center gap-8">
        <p className={title}>{tp('titleBetting')}</p>
        <p className="min-w-0 text-pretty text-xl font-semibold leading-snug">{tp('betting.info')}</p>
      </div>
    )
  }
  return (
    <div className="flex shrink-0 items-baseline gap-6">
      {state.mode && <p className={title}>{tp(`modes.${state.mode}.title`)}</p>}
      <p className={state.mode ? 'text-2xl font-bold' : title}>{t('waiting')}</p>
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
 * Étiquette d'un couloir : le cheval et ses parieurs, dont la couleur du siège
 * (celle de l'anneau du pion) relie chaque nom à son pion. Le numéro suit
 * l'ordre des chevaux, comme au téléphone.
 */
function LaneLabel({ horse, number, nameRem, pawnOf }: { horse: CastHorse; number: number; nameRem: number; pawnOf: PawnOf }) {
  const tp = useTranslations('games.pmu')
  const bets = horse.players.map((_, i) => horse.bets?.[i])
  const pawns = horse.players.map((name, i) => pawnOf(horse.riderIds?.[i], name))
  const { visible, hidden } = fitRiders(horse.players, bets, LABEL_REM, 2, pawns.some(Boolean) ? CHIP_DOT_WIDTH_REM : 0)
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center gap-1 overflow-hidden border-t-[0.125rem] border-dashed border-line/40 first:border-t-0">
      <p className="flex min-w-0 items-center gap-3 font-poster leading-[1.1]" style={{ fontSize: `${nameRem}rem` }}>
        <HorseRosette number={number} color={horse.colorFrom} size={2.75} unit="rem" />
        <span className="truncate">{horse.name}</span>
      </p>
      {horse.players.length === 0 ? (
        <p className="text-xl font-medium">{tp('setup.noPlayer')}</p>
      ) : (
        <div className="flex flex-wrap gap-x-1.5 gap-y-1">
          {horse.players.slice(0, visible).map((name, i) => (
            <span
              key={`${name}-${i}`}
              className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full border-[0.125rem] border-line bg-sheet px-2.5 text-xl font-bold leading-[1.4]"
            >
              {pawns[i] && (
                <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ background: pawns[i].ringColor }} />
              )}
              <span className="truncate">{name}</span>
              {bets[i] != null && <span className="shrink-0 font-poster text-2xl leading-none tabular-nums text-pop">{bets[i]}</span>}
            </span>
          ))}
          {hidden > 0 && (
            <span className="rounded-full border-[0.125rem] border-coal bg-gold px-2.5 text-xl font-bold leading-[1.4] text-coal">+{hidden}</span>
          )}
        </div>
      )}
    </div>
  )
}

/**
 * Couloir d'un cheval : les pions des parieurs le suivent, derrière lui.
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
  return (
    <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden border-t-[0.1875rem] border-dashed border-cream/50 first:border-t-0">
      {/* Barre de progression jusqu'au nez du cheval (même calcul et même transition que
          lui) : il court dessus avec sa file de pions. */}
      <div
        className="absolute inset-y-0 left-0 border-r-[0.1875rem] border-coal"
        style={{
          width: `calc(${remOf(trail + HORSE_REM)}rem + (100% - ${remOf(HORSE_REM + trail)}rem) * ${pct / 100})`,
          background: horse.colorFrom,
          transition: 'width 90ms linear',
        }}
      />
      <div
        className="absolute bottom-1.5 flex"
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
          riders={horseRiders(horse, pawnOf)}
          riderKey={(r) => r.key}
          renderRider={(r, height) => <TvPawn {...r.pawn} height={height} />}
        />
      </div>
    </div>
  )
}

/** Chevaux vainqueurs (plusieurs s'ils sont arrivés au même pas de course) ; `winnerKey` seul avec un ancien téléphone. */
export function castWinnerKeys(state: Pick<PmuCastState, 'winnerKey' | 'winnerKeys'>): string[] {
  return state.winnerKeys ?? (state.winnerKey ? [state.winnerKey] : [])
}

/** Pion d'une ligne de gains : la hauteur de sa ligne de texte, la ligne ne grandit pas. */
function PayoutPawn({ pawn, dense }: { pawn: SeatPawn | null; dense: boolean }) {
  return pawn ? <TvPawn {...pawn} height={dense ? 1.9 : 2.75} /> : null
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
  const listed = state.mode === 'paris' && payouts.length > 0

  const title =
    winners.length === 0
      ? null
      : deadHeat
        ? tp('results.winners', { names: listNames(winners.map((w) => w.name)) })
        : tp('results.winner', { name: winners[0].name })
  // Au-delà de 4 gains, le classement passe sous eux : ils ont besoin de toute la largeur pour écrire deux noms par ligne.
  const mainRem = twoCols ? 76 : 48
  const rosetteRem = (deadHeat ? 6.5 : 8) * winners.length + 1.5
  const heading = title && (
    <div className="flex min-w-0 shrink-0 items-center gap-6">
      <div className="flex shrink-0 gap-2">
        {winners.map((w) => (
          <HorseRosette key={w.key} number={numberOf(w.key)} color={w.colorFrom} size={dense ? 5 : deadHeat ? 6 : 7.5} unit="rem" />
        ))}
      </div>
      <div className="min-w-0">
        {deadHeat && <p className="text-2xl font-bold text-pop">{tp('results.deadHeat')}</p>}
        <h2
          className="text-balance break-words font-poster leading-[0.92]"
          style={{ fontSize: `${tvFitBox(title, mainRem - rosetteRem, twoCols ? 5 : 9, dense ? 5 : 6, 2.5, 0.92)}rem` }}
        >
          {title}
        </h2>
        {/* Les gagnants d'un pari sont déjà nommés un par un dans la liste. */}
        {winnerPlayers.length > 0 && !listed && (
          <p className="mt-1.5 line-clamp-2 text-2xl font-bold leading-snug">{winnerPlayers.join(', ')}</p>
        )}
      </div>
    </div>
  )

  const rowWidth = twoCols ? (mainRem - 5.5) / 2 : mainRem - 3.5
  const withTargets = !state.noTargets
  // Ce que la ligne porte en plus des deux noms : pions, gorgées, « à », écarts.
  const nameWidth = withTargets ? (rowWidth - (twoCols ? 11.5 : 21)) / 2 : rowWidth - (twoCols ? 7 : 14)
  const nameRem = tvFit(payouts.flatMap((p) => [p.name, p.target ?? '']), nameWidth, dense ? 2 : 2.5, 1.5)
  const sips = (count: number) =>
    twoCols ? (
      <span className="flex shrink-0 items-center gap-1.5 text-pop">
        {count}
        <Beer aria-hidden className="h-6 w-6" strokeWidth={2.4} />
      </span>
    ) : (
      <span className="shrink-0 text-pop">{tc('sipsCount', { count })}</span>
    )
  const payoutList = listed && (
    <section className="flex min-h-0 flex-col gap-2 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-6 py-3">
      {(picking || state.noTargets) && (
        <p className="shrink-0 text-pretty text-2xl font-bold leading-snug">
          {state.noTargets ? tp('results.allWinners') : tp('results.pickTarget')}
        </p>
      )}
      <ul className={cn('grid gap-x-10', twoCols ? 'grid-cols-2' : 'grid-cols-1')}>
        {shown.map((p, i) => (
          <li
            key={`${p.name}-${i}`}
            className={cn(
              'flex min-w-0 items-center gap-3 font-poster leading-none',
              dense ? 'h-[2.6rem]' : twoCols ? 'h-[3.6rem]' : 'h-[4.25rem]',
              i >= (twoCols ? 2 : 1) && 'border-t-[0.125rem] border-dashed border-line/40',
            )}
            style={{ fontSize: `${nameRem}rem` }}
          >
            <span className="flex min-w-0 items-center gap-2">
              <WinPawn win={pawnOf(p.id, p.name)?.look.win ?? null} soft={soft} playKey={`${state.race ?? 0}:${p.id}`}>
                <PayoutPawn pawn={pawnOf(p.id, p.name)} dense={dense} />
              </WinPawn>
              <span className="min-w-0 truncate py-[0.08em]">{p.name}</span>
            </span>
            {sips(p.sips)}
            {p.target ? (
              <span className="flex min-w-0 items-center gap-2">
                <span className="shrink-0">{tp('results.giveTo')}</span>
                <PayoutPawn pawn={pawnOf(p.targetId, p.target)} dense={dense} />
                <span className="truncate py-[0.08em]">{p.target}</span>
              </span>
            ) : picking && !state.noTargets ? (
              <span className="shrink-0 rounded-full border-[0.125rem] border-coal bg-gold px-3 font-sans text-xl font-bold leading-[1.4] text-coal">{tp('results.toWhom')}</span>
            ) : null}
          </li>
        ))}
        {overflow && (
          <li className="flex items-center border-t-[0.125rem] border-dashed border-line/40 font-poster text-[2rem] leading-none text-pop">
            +{payouts.length - shown.length}
          </li>
        )}
      </ul>
    </section>
  )

  const standing = (h: (typeof ranked)[number], i: number) => {
    const won = winnerKeys.includes(h.key)
    return (
      <li
        key={h.key}
        className={cn(
          'flex min-w-0 items-center font-poster leading-none',
          twoCols ? 'h-11 gap-2 text-[1.75rem]' : 'h-[4.5rem] gap-3 border-t-[0.125rem] border-dashed border-line/40 text-[2.5rem] first:border-t-0',
        )}
      >
        {places[i] <= 3 ? (
          <MedalDot position={places[i]} className={cn('border-[0.1875rem] pt-0', twoCols ? 'h-9 w-9 text-[1.5rem]' : 'h-10 w-10 text-[1.75rem]')} />
        ) : (
          <span className={cn('shrink-0 text-center tabular-nums', twoCols ? 'w-9' : 'w-10')}>{places[i]}</span>
        )}
        <HorseRosette number={numberOf(h.key)} color={h.colorFrom} size={twoCols ? 2.25 : 2.5} unit="rem" />
        <span className={cn('min-w-0 truncate py-[0.08em]', !twoCols && 'flex-1', won && 'text-pop')}>{h.name}</span>
        <span className="shrink-0 tabular-nums">{shownPercent(h.position, finish, won)}%</span>
      </li>
    )
  }

  if (twoCols) {
    return (
      <PawnFxLayer tv>
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-4 px-8 pb-5 pt-3">
          {heading}
          {payoutList}
          <section className="flex shrink-0 items-center gap-8 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-6 py-1.5">
            <h3 className="shrink-0 font-poster text-[2.25rem] leading-none text-pop">{t('standings')}</h3>
            <ol className="flex min-w-0 flex-1 justify-between gap-4">{ranked.map(standing)}</ol>
          </section>
        </div>
      </PawnFxLayer>
    )
  }

  return (
    <PawnFxLayer tv>
      <div className="flex min-h-0 flex-1 items-center gap-6 px-6 pb-5 pt-3">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col justify-center gap-6">
          {heading}

          {state.mode === 'libre' && state.distSips != null && winners.length > 0 && (
            <div className="flex shrink-0 flex-col items-center rounded-[1.75rem] border-[0.1875rem] border-coal bg-emerald-700 px-8 pb-6 pt-8 text-center text-cream">
              <p className="font-poster text-[11rem] leading-[0.8] tabular-nums">{state.distSips}</p>
              <p className="mt-2 text-2xl font-bold">{tp('results.sipUnit', { count: state.distSips })}</p>
              <p className="mt-4 text-balance font-poster text-[2.75rem] leading-[0.95]">
                {winnerPlayers.length > 0
                  ? tp('results.libreVerdict', { names: listNames(winnerPlayers), riders: winnerPlayers.length, count: state.distSips })
                  : deadHeat
                    ? tp('results.libreWinMany', { names: listNames(winners.map((w) => w.name)), count: state.distSips })
                    : tp('results.libreWin', { name: winners[0].name, count: state.distSips })}
              </p>
            </div>
          )}

          {state.mode === 'paris' && winners.length > 0 && payouts.length === 0 && (
            <p className="rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-7 py-6 text-center text-3xl font-bold">
              {tp(deadHeat ? 'results.noRiders' : 'results.noRider')}
            </p>
          )}
          {winners.length > 0 && payoutList}
        </div>

        <section className="w-[27rem] shrink-0 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-6 pb-2 pt-4">
          <h3 className="pb-1 font-poster text-[2.25rem] leading-none text-pop">{t('standings')}</h3>
          <ol>{ranked.map(standing)}</ol>
        </section>
      </div>
    </PawnFxLayer>
  )
}
