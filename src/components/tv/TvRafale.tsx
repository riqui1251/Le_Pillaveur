"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, Trophy, WifiOff } from 'lucide-react'
import type { TvRoomDto } from '@/lib/online-room'
import { cn } from '@/lib/utils'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { rematchCounter } from '@/components/online/end-screen'
import { useRafaleTableText } from '@/components/online/rafale/use-table-text'
import { useServerNow } from '@/components/online/rafale/use-server-now'
import { useOnlineTablePawns } from '@/hooks/useTablePawns'
import { PotatoArt } from '@/app/[locale]/games/rafale/components/pieces'
import { useRafaleText, type RafaleText } from '@/app/[locale]/games/rafale/components/use-rafale-text'
import { rafaleRelayDelay, rafaleRunMs } from '@/lib/rafale/online-clock'
import {
  rafalePresentHumans,
  rafaleRankingBefore,
  type RafaleClientView,
  type RafalePotatoView,
  type RafaleReveal,
  type RafaleRevealRow,
} from '@/lib/rafale/online-view'
import { potatoAt, sameSpot, spotOwner, syncTrip, type PotatoSpot, type PotatoTrip } from '@/lib/rafale/potato-trip'
import { RAFALE_ROUND_POINTS } from '@/lib/rafale/rounds'
import { rafaleTableSeats, type RafaleTableSeat } from '@/lib/rafale/table-seats'
import { TvPawn } from './TvPawn'
import { TvBigCountdown } from './tv-shared'

/**
 * LA RAFALE sur grand écran. Pendant une manche chacun regarde son téléphone : la télé redit la
 * consigne et coche qui a fini. La Patate Chaude, elle, se suit ici, de pion en pion ; puis tout le
 * monde court jusqu'à ses points. Toile 80 × 45 rem, dont ≈ 38,5 sous l'en-tête, jusqu'à 12 joueurs.
 */

// Règle de la TV : en rem (l'écran TV met le rem à l'échelle de la télé).
const rem = (value: number) => `${Math.round(value * 1000) / 1000}rem`

/** Hauteur de la colonne de droite sous son titre. */
export const RAFALE_TV_LIST_BUDGET_REM = 33.5

export function rafaleTvRowTier(count: number) {
  if (count <= 6) return { rowRem: 4.5, gapRem: 0.5, pawnRem: 3.6, list: 'gap-2', row: 'h-[4.5rem] gap-3 rounded-2xl px-4 text-2xl' }
  if (count <= 9) return { rowRem: 3.25, gapRem: 0.375, pawnRem: 2.75, list: 'gap-1.5', row: 'h-[3.25rem] gap-3 rounded-xl px-3 text-2xl' }
  return { rowRem: 2.5, gapRem: 0.25, pawnRem: 2.1, list: 'gap-1', row: 'h-10 gap-3 rounded-lg px-3 text-xl' }
}

/** Les couloirs d'une révélation, au-dessus du verdict. */
export const RAFALE_TV_LANES_BUDGET_REM = 26
const LANE_GAP_REM = 0.25

export const rafaleTvLaneRem = (count: number) =>
  Math.min(4, (RAFALE_TV_LANES_BUDGET_REM - (count - 1) * LANE_GAP_REM) / Math.max(1, count))

/** Les pions posés sur la table : une rangée, ou deux. `nameRem` : la ligne du nom et l'air dessous. */
const NAME_REM = 2.75
type Layout = { columns: number; pawnRem: number }

function cellOf(index: number, count: number, { columns, pawnRem }: Layout) {
  const row = Math.floor(index / columns)
  const inRow = Math.min(columns, count - row * columns)
  return { left: (((index % columns) + 0.5 + (columns - inRow) / 2) / columns) * 100, top: row * (pawnRem + NAME_REM) }
}

function PawnTable({
  seats,
  layout,
  holder = null,
  fallen = null,
  children,
}: {
  seats: readonly RafaleTableSeat[]
  layout: Layout
  holder?: string | null
  fallen?: string | null
  children?: ReactNode
}) {
  const rows = Math.ceil(seats.length / layout.columns)
  return (
    <div className="relative w-full shrink-0" style={{ height: rem(rows * (layout.pawnRem + NAME_REM)) }}>
      {seats.map((seat, i) => {
        const { left, top } = cellOf(i, seats.length, layout)
        return (
          <div
            key={seat.id}
            className={cn('absolute flex -translate-x-1/2 flex-col items-center', seat.away && 'opacity-40')}
            style={{ left: `${left}%`, top: rem(top), width: `${100 / layout.columns}%` }}
          >
            <TvPawn look={seat.look} height={layout.pawnRem} ringColor={seat.color} active={seat.id === holder} down={seat.id === fallen} />
            {/* L'air laissé sous le pion est celui de l'anneau doré du porteur. */}
            <span
              className="w-full truncate px-1 text-center text-xl font-bold leading-7 text-white"
              style={{ marginTop: rem(layout.pawnRem * 0.09) }}
            >
              {seat.name}
            </span>
          </div>
        )
      })}
      {children}
    </div>
  )
}

/** La consigne, en grand : la même que sur les téléphones. */
function BriefCard({ view, text }: { view: RafaleClientView; text: RafaleText }) {
  const t = useTranslations('games.rafale')
  if (!view.roundId) return null
  const { title, sub } = text.brief({ id: view.roundId, seconds: view.seconds })
  return (
    <div className="rounded-3xl border-2 border-[#D8CCAE] bg-cream px-10 py-10 text-center text-[#24201A] shadow-[0_0.875rem_1.875rem_-0.875rem_rgba(0,0,0,0.8)]">
      <p className="text-2xl font-bold uppercase tracking-widest text-rose-800">{t('tv.phones')}</p>
      <p className="mt-4 font-display text-7xl font-black leading-tight [text-wrap:balance]">{title}</p>
      <p className="mt-4 text-3xl font-semibold leading-snug text-[#55503F] [text-wrap:balance]">{sub}</p>
    </div>
  )
}

/** La patate vue de la télé : personne ne la touche d'ici, l'écran ne fait que dérouler son trajet. */
function useWatchedPotato(potato: RafalePotatoView, opensAt: number): PotatoSpot {
  const trip = useRef<PotatoTrip | null>(null)
  const [spot, setSpot] = useState<PotatoSpot>({ t: 'waiting' })
  useEffect(() => {
    trip.current = syncTrip(trip.current, potato, performance.now(), opensAt)
  }, [potato, opensAt])
  useEffect(() => {
    let frame = 0
    const loop = () => {
      if (trip.current) {
        const next = potatoAt(trip.current, performance.now())
        setSpot((shown) => (sameSpot(shown, next) ? shown : next))
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [])
  return spot
}

function PotatoStage({
  view,
  potato,
  seats,
  text,
  serverNow,
}: {
  view: RafaleClientView
  potato: RafalePotatoView
  seats: readonly RafaleTableSeat[]
  text: RafaleText
  serverNow: () => number
}) {
  const t = useTranslations('games.rafale')
  const reduceMotion = useReducedMotion() ?? false
  const [opensAt] = useState(() => performance.now() + rafaleRelayDelay(view, serverNow()))
  const spot = useWatchedPotato(potato, opensAt)
  if (spot.t === 'waiting') return <BriefCard view={view} text={text} />

  const twoRows = seats.length > 6
  const layout = { columns: twoRows ? Math.ceil(seats.length / 2) : seats.length, pawnRem: twoRows ? 8 : 11 }
  const size = layout.pawnRem * 0.55
  /** Contre l'épaule du pion : son visage reste visible. */
  const spotRem = (id: string | null) => {
    if (id === null) return { left: 50, top: -4 }
    const { left, top } = cellOf(Math.max(0, seats.findIndex((seat) => seat.id === id)), seats.length, layout)
    return { left, top: top + layout.pawnRem * 0.62 }
  }
  const flying = spot.t === 'flying' && !reduceMotion
  const from = spotRem(spot.t === 'flying' ? spot.from : spotOwner(spot))
  // Sans mouvement, elle reste chez le précédent jusqu'à l'instant où elle se pose.
  const to = spot.t === 'flying' && reduceMotion ? from : spotRem(spotOwner(spot))
  const boomed = spot.t === 'boom' ? spot.by : null
  const owner = seats.find((seat) => seat.id === spotOwner(spot))

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <PawnTable seats={seats} layout={layout} holder={spot.t === 'held' ? spot.by : null} fallen={boomed}>
        {boomed === null ? (
          <motion.div
            aria-hidden
            className="absolute z-10 h-0 w-0"
            initial={{ left: `${from.left}%`, top: rem(from.top) }}
            animate={
              flying
                ? {
                    left: [`${from.left}%`, `${to.left}%`],
                    top: [rem(from.top), rem(Math.min(from.top, to.top) - 3), rem(to.top)],
                  }
                : { left: `${to.left}%`, top: rem(to.top) }
            }
            transition={{ duration: flying && spot.t === 'flying' ? spot.ms / 1000 : 0, ease: 'linear' }}
          >
            <motion.div
              className="absolute -translate-y-1/2 drop-shadow-[0_0.375rem_0.375rem_rgba(0,0,0,0.45)] [&>svg]:overflow-visible"
              style={{ width: rem(size), left: rem(layout.pawnRem * 0.12), top: rem(size * -0.5) }}
              animate={{ rotate: flying ? [0, 360] : 0 }}
              transition={{ duration: flying && spot.t === 'flying' ? spot.ms / 1000 : 0, ease: 'linear' }}
            >
              <PotatoArt />
            </motion.div>
          </motion.div>
        ) : (
          !reduceMotion && (
            <div aria-hidden className="absolute h-0 w-0" style={{ left: `${to.left}%`, top: rem(to.top) }}>
              <motion.div
                className="absolute rounded-full bg-[radial-gradient(circle,#FFF2CF_0%,#F0C35F_35%,#E5533D_60%,transparent_72%)]"
                style={{ width: rem(16), height: rem(16), left: rem(-8), top: rem(-8) }}
                initial={{ scale: 0.3, opacity: 1 }}
                animate={{ scale: 1.7, opacity: 0 }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
              />
            </div>
          )
        )}
      </PawnTable>
      <p className={cn('line-clamp-1 h-24 font-display font-black leading-[6rem]', boomed ? 'text-8xl text-red-300' : 'text-6xl text-cream')}>
        {boomed ? t('rounds.patate.boom') : owner?.name}
      </p>
    </div>
  )
}

/** Chaque pion court jusqu'à ses points ; celui qui s'arrête le premier est le dernier de la manche. */
function RevealStage({
  view,
  reveal,
  seats,
  text,
  soft,
  serverNow,
  arrived,
  onArrived,
}: {
  view: RafaleClientView
  reveal: RafaleReveal
  seats: readonly RafaleTableSeat[]
  text: RafaleText
  soft: boolean
  serverNow: () => number
  arrived: boolean
  onArrived: () => void
}) {
  const phrases = useRafaleTableText(text, soft)
  const reduceMotion = useReducedMotion() ?? false
  const [runMs] = useState(() => rafaleRunMs(view, serverNow()))
  useEffect(() => {
    if (runMs === 0) return onArrived()
    const timer = window.setTimeout(onArrived, runMs)
    return () => window.clearTimeout(timer)
  }, [runMs, onArrived])

  const nameOf = (id: string) => seats.find((seat) => seat.id === id)?.name ?? '—'
  const laneRem = rafaleTvLaneRem(reveal.rows.length)
  const last = phrases.last(reveal.rows, nameOf)
  // Avec trois prénoms longs, la phrase rapetisse et prend deux lignes : coupée, elle perdrait « boivent une gorgée ».
  const lastSize = last.length <= 40 ? 'line-clamp-1 text-4xl' : reveal.answer ? 'line-clamp-2 text-2xl' : 'line-clamp-2 text-3xl'
  return (
    <>
      <ol className="flex w-full flex-col" style={{ gap: rem(LANE_GAP_REM) }}>
        {reveal.rows.map((row) => {
          const seat = seats.find(({ id }) => id === row.playerId)
          return (
            seat && (
              <Lane
                key={row.playerId}
                row={row}
                seat={seat}
                label={text.label(row.label)}
                laneRem={laneRem}
                runMs={reduceMotion ? 0 : runMs}
                arrived={arrived}
              />
            )
          )
        })}
      </ol>
      {/* La place est prise d'avance : rien ne saute quand le verdict tombe. */}
      <div className={cn('flex h-24 w-full flex-col items-center justify-center text-center transition-opacity duration-300', !arrived && 'opacity-0')}>
        <p className={cn('font-display font-black leading-tight', lastSize, reveal.rows.some((row) => row.drinks) ? 'text-gold' : 'text-cream')}>{last}</p>
        {reveal.answer && <p className="text-2xl font-semibold text-white/80">{phrases.answer(reveal.answer)}</p>}
      </div>
    </>
  )
}

function Lane({
  row,
  seat,
  label,
  laneRem,
  runMs,
  arrived,
}: {
  row: RafaleRevealRow
  seat: RafaleTableSeat
  label: string
  laneRem: number
  runMs: number
  arrived: boolean
}) {
  const percent = (100 * row.points) / RAFALE_ROUND_POINTS
  const duration = (runMs * percent) / 100_000
  const out = arrived && row.drinks
  const large = laneRem >= 2.5
  return (
    <li
      className={cn(
        'flex shrink-0 items-center gap-4 rounded-xl px-4 transition-colors duration-300',
        large ? 'text-2xl' : 'text-xl leading-none',
        out && 'bg-suit-red'
      )}
      style={{ height: rem(laneRem) }}
    >
      <span className="w-44 shrink-0 truncate font-bold text-white">{seat.name}</span>
      <span className="relative h-full min-w-0 flex-1 overflow-hidden rounded-lg border-b-4 bg-black/25" style={{ borderColor: seat.color }}>
        <motion.span
          className="absolute bottom-0 block"
          initial={runMs > 0 ? { left: '0%', x: '0%' } : false}
          animate={{ left: `${percent}%`, x: `${-percent}%` }}
          transition={{ duration, ease: 'linear' }}
        >
          {/* Il tombe vers la droite : près du bout, il recule pour rester dans son couloir. */}
          <span className="block transition-transform duration-300" style={{ transform: out ? `translateX(${-0.9 * percent}%)` : undefined }}>
            <TvPawn look={seat.look} height={laneRem - 0.3} ringColor={seat.color} down={out} className="block" />
          </span>
        </motion.span>
      </span>
      <motion.span
        className="flex w-56 shrink-0 items-center justify-end gap-4"
        initial={runMs > 0 ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ delay: duration, duration: 0.2 }}
      >
        <span className="min-w-0 truncate font-semibold text-white/80">{label}</span>
        <span className={cn('w-14 shrink-0 text-right font-display font-black lining-nums tabular-nums', arrived && row.best ? 'text-gold' : 'text-white')}>
          {row.points}
        </span>
      </motion.span>
    </li>
  )
}

/** Le classement de la partie ; pendant une manche, qui a déjà fini. */
function Standings({
  view,
  seats,
  arrived,
}: {
  view: RafaleClientView
  seats: readonly RafaleTableSeat[]
  arrived: boolean
}) {
  const tTv = useTranslations('tv')
  const reduceMotion = useReducedMotion() ?? false
  const rows = view.reveal && !arrived ? rafaleRankingBefore(view) : view.ranking
  const tier = rafaleTvRowTier(rows.length)
  // La patate passe de main en main : personne n'y « finit » sa manche.
  const checking = view.phase === 'round' && !view.potato
  const present = rafalePresentHumans(view.players)
  return (
    <aside className="flex min-h-0 w-96 shrink-0 flex-col gap-2">
      <div className="flex h-8 shrink-0 items-center justify-between gap-3">
        <p className="text-xl font-semibold uppercase tracking-[0.25em] text-gold/90">{tTv('standings')}</p>
        {checking && (
          <span className="flex shrink-0 items-center gap-1.5 text-2xl font-black tabular-nums text-emerald-200">
            <Check aria-hidden className="h-7 w-7" strokeWidth={3} />
            {present.filter((p) => p.done).length}/{present.length}
          </span>
        )}
      </div>
      <ol className={cn('flex min-h-0 flex-col overflow-hidden', tier.list)}>
        {rows.map((row) => {
          const seat = seats.find(({ id }) => id === row.playerId)
          if (!seat) return null
          return (
            <motion.li
              key={row.playerId}
              layout={reduceMotion ? false : 'position'}
              transition={{ duration: 0.45, ease: 'easeInOut' }}
              className={cn('flex shrink-0 items-center border-2 border-white/10 bg-black/20', tier.row, seat.away && 'opacity-50')}
            >
              <span className="w-8 shrink-0 text-center font-display font-black lining-nums tabular-nums text-gold">{row.rank}</span>
              <TvPawn look={seat.look} height={tier.pawnRem} ringColor={seat.color} />
              <span className="min-w-0 flex-1 truncate font-bold text-white">{seat.name}</span>
              <span className="shrink-0 font-display font-black lining-nums tabular-nums text-gold">{row.score}</span>
              {seat.away ? (
                <WifiOff aria-hidden className="h-6 w-6 shrink-0 text-white/70" />
              ) : checking && seat.done ? (
                <Check aria-hidden className="h-6 w-6 shrink-0 text-emerald-300" strokeWidth={3} />
              ) : (
                <span className="w-6 shrink-0" />
              )}
            </motion.li>
          )
        })}
      </ol>
    </aside>
  )
}

/** Fin de partie : une colonne et le trophée jusqu'à six joueurs, deux colonnes sans trophée au-delà. */
export const RAFALE_TV_END_BUDGET_REM = 37.5

export function rafaleTvEndLayout(count: number) {
  const twoColumns = count > 6
  return {
    twoColumns,
    rows: twoColumns ? Math.ceil(count / 2) : count,
    rowRem: 3.25,
    gapRem: 0.375,
    /** Trophée, titre, sous-titre, pastille de revanche, et les écarts de la colonne. */
    chromeRem: (twoColumns ? 0 : 3.5 + 0.75) + 3.75 + 0.75 + 2 + 0.75 + 0.75 + 3.25,
  }
}

function EndStage({ room, view, seats, text }: { room: TvRoomDto; view: RafaleClientView; seats: readonly RafaleTableSeat[]; text: RafaleText }) {
  const t = useTranslations('games.rafale')
  const tTv = useTranslations('tv')
  const seatOf = (id: string) => seats.find((seat) => seat.id === id)
  const winners = view.ranking.filter((row) => row.won).map((row) => seatOf(row.playerId)?.name ?? '—')
  // Même quorum que les téléphones : les bots et les absents ne votent jamais la revanche.
  const rematch = rematchCounter(room.members, view.rematchVotes, null)
  const layout = rafaleTvEndLayout(view.ranking.length)
  return (
    <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-3 px-12 py-4 text-center">
      {!layout.twoColumns && <Trophy aria-hidden className="h-14 w-14 shrink-0 text-gold" />}
      <p className="line-clamp-1 w-full shrink-0 font-display text-5xl font-bold leading-tight text-gold">
        {winners.length === 0 ? t('online.end.nobody') : t('online.end.winner', { names: text.names(winners), count: winners.length })}
      </p>
      <p className="shrink-0 text-2xl text-white/80">{t('online.end.subtitle', { count: view.total })}</p>
      <ol
        className={cn('grid min-h-0 w-full max-w-[64rem] gap-x-4 gap-y-1.5 overflow-hidden', layout.twoColumns ? 'grid-flow-col grid-cols-2' : 'grid-cols-1')}
        style={layout.twoColumns ? { gridTemplateRows: `repeat(${layout.rows}, minmax(0, auto))` } : undefined}
      >
        {view.ranking.map((row) => {
          const seat = seatOf(row.playerId)
          return (
            seat && (
              <li
                key={row.playerId}
                className={cn(
                  'flex h-[3.25rem] min-w-0 items-center gap-3 rounded-2xl border-2 px-4 text-left text-2xl',
                  row.won ? 'border-gold bg-gold/[0.15]' : 'border-white/10 bg-black/20'
                )}
              >
                <span className="w-10 shrink-0 text-center font-display font-black lining-nums tabular-nums text-gold">{row.rank}</span>
                <TvPawn look={seat.look} height={2.75} ringColor={seat.color} />
                <span className="min-w-0 flex-1 truncate font-bold text-white">{seat.name}</span>
                <span className="shrink-0 font-display font-black lining-nums tabular-nums text-gold">{t('solo.points', { points: row.score })}</span>
              </li>
            )
          )
        })}
      </ol>
      {rematch.total > 1 && rematch.count > 0 && (
        <p className="shrink-0 rounded-full border-2 border-gold/50 bg-gold/10 px-8 py-2 text-2xl font-bold text-gold">
          {tTv('rematchPending')} {rematch.count}/{rematch.total}
        </p>
      )}
    </div>
  )
}

export function TvRafale({ room, state: view }: { room: TvRoomDto; state: RafaleClientView }) {
  const t = useTranslations('games.rafale')
  const text = useRafaleText({ atTable: true })
  const { mode } = useAmbianceMode()
  const soft = mode === 'soft'
  const pawns = useOnlineTablePawns(view.players, room.members)
  const seats = useMemo(() => rafaleTableSeats(view.players, pawns), [view.players, pawns])
  const { serverNow, offsetMs } = useServerNow(view.at)
  const { index, phase, potato, reveal } = view
  /** Manche dont les pions ont fini leur course : le classement peut bouger. */
  const [arrived, setArrived] = useState(-1)
  const onArrived = useCallback(() => setArrived(index), [index])

  if (phase === 'finished') return <EndStage room={room} view={view} seats={seats} text={text} />

  if (phase === 'ready') {
    // Toute la largeur de l'écran : douze pions y tiennent sur une rangée.
    const pawnRem = Math.min(11, (70 / Math.max(1, seats.length)) * 1.3)
    return (
      <div className="flex h-full min-h-0 w-full flex-col items-center justify-center gap-6 px-8 py-4 text-center">
        <p className="shrink-0 font-display text-4xl font-bold leading-tight text-cream">{t('tv.ready')}</p>
        <PawnTable seats={seats} layout={{ columns: Math.max(1, seats.length), pawnRem }} />
        <PhaseCountdown endsAt={view.phaseEndsAt === null ? null : view.phaseEndsAt + offsetMs}>
          {({ seconds }) => <TvBigCountdown seconds={Math.max(1, seconds)} />}
        </PhaseCountdown>
      </div>
    )
  }

  // Clé en toutes lettres : la manche et sa révélation vivent à la même place.
  const key = `${phase}-${index}`
  return (
    <div className="relative flex h-full min-h-0 w-full gap-6 px-8 py-4">
      {/* La mèche brûle : tout l'écran chauffe. */}
      {potato && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_70%_at_35%_45%,rgb(229_83_61/0.05),rgb(179_56_46/0.72))] transition-opacity duration-500"
          style={{ opacity: potato.heat }}
        />
      )}
      <section className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-4">
        <div className="flex shrink-0 items-center gap-5">
          <span className="shrink-0 rounded-full border border-white/20 bg-white/10 px-5 py-1 text-2xl font-black tabular-nums text-white">
            {t('arena.progress', { current: index + 1, total: view.total })}
          </span>
          {view.roundId && <span className="min-w-0 truncate font-display text-3xl font-bold text-gold">{t(`rounds.${view.roundId}.name`)}</span>}
        </div>
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3">
          {phase === 'reveal' && reveal ? (
            <RevealStage
              key={key}
              view={view}
              reveal={reveal}
              seats={seats}
              text={text}
              soft={soft}
              serverNow={serverNow}
              arrived={arrived === index}
              onArrived={onArrived}
            />
          ) : potato ? (
            <PotatoStage key={key} view={view} potato={potato} seats={seats} text={text} serverNow={serverNow} />
          ) : (
            <BriefCard view={view} text={text} />
          )}
        </div>
      </section>
      <Standings view={view} seats={seats} arrived={arrived === index} />
    </div>
  )
}
