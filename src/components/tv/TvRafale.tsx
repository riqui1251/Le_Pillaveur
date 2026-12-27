"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, WifiOff } from 'lucide-react'
import type { TvRoomDto } from '@/lib/online-room'
import { cn } from '@/lib/utils'
import { keepName } from '@/i18n/typography'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { PAWN_RATIO } from '@/components/pawns/PlayerPawn'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { useRafaleTableText } from '@/components/online/rafale/use-table-text'
import { useServerNow } from '@/components/online/rafale/use-server-now'
import { useOnlineTablePawns } from '@/hooks/useTablePawns'
import { BoomBurst } from '@/app/[locale]/games/patate-chaude/components/bomb'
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
import { TvPodium } from './TvPodium'
import { TvBigCountdown, TvPill, tvFit, tvFitBox } from './tv-shared'

/**
 * LA RAFALE sur grand écran. Pendant une manche chacun regarde son téléphone : la télé redit la
 * consigne et coche qui a fini. La Patate Chaude, elle, se suit ici, de pion en pion ; puis tout le
 * monde court jusqu'à ses points. À gauche le tapis de la table, à droite le classement : 77 × 37 rem
 * sous le store, jusqu'à 12 joueurs.
 */

const rem = (value: number) => `${Math.round(value * 1000) / 1000}rem`

/** Hauteur de la liste du classement, sous son titre. */
export const RAFALE_TV_LIST_BUDGET_REM = 32

export function rafaleTvRowTier(count: number) {
  if (count <= 6) return { rowRem: 4.5, pawnRem: 3.7, nameRem: 2 }
  if (count <= 9) return { rowRem: 3.5, pawnRem: 2.9, nameRem: 1.75 }
  return { rowRem: 2.65, pawnRem: 2.25, nameRem: 1.5 }
}

/** Les couloirs d'une révélation, au-dessus du verdict. */
export const RAFALE_TV_LANES_BUDGET_REM = 24.5
export const RAFALE_TV_LANE_GAP_REM = 0.25

export const rafaleTvLaneRem = (count: number) =>
  Math.min(4.5, (RAFALE_TV_LANES_BUDGET_REM - (count - 1) * RAFALE_TV_LANE_GAP_REM) / Math.max(1, count))

/** Largeur utile du tapis, marges ôtées. */
const MAT_REM = 46

/** Les pions posés sur la table : une rangée, ou deux. `NAME_REM` : la ligne du nom et l'air dessous. */
const NAME_REM = 2.5
type Layout = { columns: number; pawnRem: number }

function cellOf(index: number, count: number, { columns, pawnRem }: Layout) {
  const row = Math.floor(index / columns)
  const inRow = Math.min(columns, count - row * columns)
  return { left: (((index % columns) + 0.5 + (columns - inRow) / 2) / columns) * 100, top: row * (pawnRem + NAME_REM) }
}

function PawnTable({
  seats,
  layout,
  width,
  holder = null,
  fallen = null,
  children,
}: {
  seats: readonly RafaleTableSeat[]
  layout: Layout
  /** Largeur de la table, en rem : les noms se règlent sur la place de chacun. */
  width: number
  holder?: string | null
  fallen?: string | null
  children?: ReactNode
}) {
  const rows = Math.ceil(seats.length / layout.columns)
  const room = width / layout.columns - 0.5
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
              className="max-w-full truncate px-1 text-center font-poster leading-[1.75rem]"
              style={{ marginTop: rem(layout.pawnRem * 0.09), fontSize: rem(tvFit(seat.name, room, 1.75, 1.25)) }}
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
    <div className="on-paper relative w-full max-w-[44rem] rounded-[1.75rem] border-[0.1875rem] border-coal bg-sheet px-8 pb-9 pt-7 text-center text-ink">
      <p className="text-2xl font-bold text-pop">{t('tv.phones')}</p>
      <p className="mt-4 text-balance font-poster leading-[0.95]" style={{ fontSize: rem(tvFitBox(title, 38, 14, 7.5, 3, 0.95)) }}>
        {title}
      </p>
      <p className="mt-5 text-balance text-3xl font-bold leading-snug">{sub}</p>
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
  const layout = { columns: twoRows ? Math.ceil(seats.length / 2) : seats.length, pawnRem: twoRows ? 7.75 : 11 }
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
  const owner = seats.find((seat) => seat.id === spotOwner(spot))?.name ?? ''

  return (
    <>
      {boomed !== null && (
        <>
          <span aria-hidden className="absolute inset-0 bg-suit-red" />
          <BoomBurst />
        </>
      )}
      <PawnTable seats={seats} layout={layout} width={MAT_REM} holder={spot.t === 'held' ? spot.by : null} fallen={boomed}>
        {boomed === null && (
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
              className="absolute -translate-y-1/2 [&>svg]:overflow-visible"
              style={{ width: rem(size), left: rem(layout.pawnRem * 0.12), top: rem(size * -0.5) }}
              animate={{ rotate: flying ? [0, 360] : 0 }}
              transition={{ duration: flying && spot.t === 'flying' ? spot.ms / 1000 : 0, ease: 'linear' }}
            >
              <PotatoArt />
            </motion.div>
          </motion.div>
        )}
      </PawnTable>
      <p
        className="relative flex h-[6.5rem] max-w-full items-center font-poster leading-none"
        style={{ fontSize: rem(boomed ? 7.5 : tvFit(owner, MAT_REM, 5, 2.5)) }}
      >
        {boomed ? t('rounds.patate.boom') : owner}
      </p>
    </>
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

  const nameOf = (id: string) => keepName(seats.find((seat) => seat.id === id)?.name ?? '—')
  const laneRem = rafaleTvLaneRem(reveal.rows.length)
  const last = phrases.last(reveal.rows, nameOf)
  const answer = reveal.answer && phrases.answer(reveal.answer)
  return (
    <>
      <ol className="flex w-full flex-col" style={{ gap: rem(RAFALE_TV_LANE_GAP_REM) }}>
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
      <div className={cn('flex h-[5.5rem] w-full flex-col items-center justify-center gap-1 transition-opacity duration-300', !arrived && 'opacity-0')}>
        <p
          className={cn('text-balance font-poster leading-none', reveal.rows.some((row) => row.drinks) && 'text-gold')}
          style={{ fontSize: rem(tvFitBox(last, MAT_REM, answer ? 3.5 : 5.5, 3.5, 1.625)) }}
        >
          {last}
        </p>
        {answer && <p className="text-2xl font-bold leading-tight">{answer}</p>}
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
  const size = Math.min(2.25, Math.max(1.375, laneRem * 0.6))
  return (
    <li
      className={cn(
        'flex shrink-0 items-center gap-4 rounded-xl border-[0.125rem] px-3 font-poster leading-none transition-colors duration-300',
        out ? 'border-coal bg-suit-red' : 'border-transparent'
      )}
      style={{ height: rem(laneRem), fontSize: rem(size) }}
    >
      <span className="w-[10rem] shrink-0 truncate py-[0.08em] text-left" style={{ fontSize: rem(tvFit(seat.name, 9.75, size, 1.25)) }}>
        {seat.name}
      </span>
      <span className="relative h-full min-w-0 flex-1 overflow-hidden rounded-lg border-b-[0.25rem] bg-felt-deep" style={{ borderColor: seat.color }}>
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
        className="flex w-[12.5rem] shrink-0 items-center justify-end gap-4"
        initial={runMs > 0 ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ delay: duration, duration: 0.2 }}
      >
        <span className={cn('min-w-0 truncate font-sans font-bold', laneRem < 2.5 ? 'text-xl leading-none' : 'text-2xl leading-tight')}>{label}</span>
        <span className={cn('w-[1.6em] shrink-0 text-right tabular-nums', arrived && row.best && 'text-gold')}>{row.points}</span>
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
  /** Ce que laissent au nom le rang, le pion, les points et la coche. */
  const room = 18.25 - tier.pawnRem * PAWN_RATIO - tier.nameRem * 2.6
  // La patate passe de main en main : personne n'y « finit » sa manche.
  const checking = view.phase === 'round' && !view.potato
  const present = rafalePresentHumans(view.players)
  return (
    <aside className="flex min-h-0 w-[26rem] shrink-0 flex-col gap-2 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-5 py-3">
      <div className="flex h-9 shrink-0 items-center justify-between gap-3 font-poster text-[2rem] leading-none">
        <p className="text-pop">{tTv('standings')}</p>
        {checking && (
          <p className="flex shrink-0 items-center gap-2 tabular-nums">
            <Check aria-hidden className="h-7 w-7" strokeWidth={3.5} />
            {`${present.filter((p) => p.done).length}/${present.length}`}
          </p>
        )}
      </div>
      <ol className="flex min-h-0 flex-col">
        {rows.map((row, i) => {
          const seat = seats.find(({ id }) => id === row.playerId)
          if (!seat) return null
          return (
            <motion.li
              key={row.playerId}
              layout={reduceMotion ? false : 'position'}
              transition={{ duration: 0.45, ease: 'easeInOut' }}
              className={cn(
                'flex shrink-0 items-center gap-3 border-line/40 font-poster leading-none',
                i > 0 && 'border-t-[0.125rem] border-dashed',
                seat.away && 'opacity-50'
              )}
              style={{ height: rem(tier.rowRem), fontSize: rem(tier.nameRem) }}
            >
              <span className="w-[1.2em] shrink-0 text-center tabular-nums">{row.rank}</span>
              <TvPawn look={seat.look} height={tier.pawnRem} ringColor={seat.color} />
              <span className="min-w-0 flex-1 truncate py-[0.08em]" style={{ fontSize: rem(tvFit(seat.name, room, tier.nameRem, 1.25)) }}>
                {seat.name}
              </span>
              <span className="shrink-0 tabular-nums text-pop">{row.score}</span>
              <span className="flex w-6 shrink-0 justify-center">
                {seat.away ? (
                  <WifiOff aria-hidden className="h-6 w-6" strokeWidth={2.4} />
                ) : (
                  checking && seat.done && <Check aria-hidden className="h-6 w-6" strokeWidth={4} />
                )}
              </span>
            </motion.li>
          )
        })}
      </ol>
    </aside>
  )
}

function EndStage({
  room,
  view,
  seats,
  text,
  soft,
}: {
  room: TvRoomDto
  view: RafaleClientView
  seats: readonly RafaleTableSeat[]
  text: RafaleText
  soft: boolean
}) {
  const t = useTranslations('games.rafale')
  const seatOf = (id: string) => seats.find((seat) => seat.id === id)
  const winners = view.ranking.filter((row) => row.won).map((row) => seatOf(row.playerId))
  const alone = winners.length === 1 ? winners[0] : undefined
  return (
    <TvPodium
      room={room}
      votes={view.rematchVotes}
      hero={alone && <TvPawn look={alone.look} height={8} ringColor={alone.color} active />}
      title={
        winners.length === 0
          ? t('online.end.nobody')
          : t('online.end.winner', { names: text.names(winners.map((seat) => seat?.name ?? '—')), count: winners.length })
      }
      subtitle={t('online.end.subtitle', { count: view.total })}
      rows={view.ranking.flatMap((row) => {
        const seat = seatOf(row.playerId)
        if (!seat) return []
        return {
          id: row.playerId,
          position: row.rank,
          icon: <TvPawn look={seat.look} height={2.7} ringColor={seat.color} />,
          name: seat.name,
          value: row.score,
          sips: soft ? undefined : row.sips,
        }
      })}
    />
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

  if (phase === 'finished') return <EndStage room={room} view={view} seats={seats} text={text} soft={soft} />

  if (phase === 'ready') {
    const twoRows = seats.length > 6
    const layout = { columns: twoRows ? Math.ceil(seats.length / 2) : Math.max(1, seats.length), pawnRem: twoRows ? 5.5 : 9.5 }
    const ready = t('tv.ready')
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-6 pb-5 pt-3 text-center">
        <h2 className="shrink-0 text-balance font-poster leading-none" style={{ fontSize: rem(tvFit(ready, 76, 4, 2.5)) }}>
          {ready}
        </h2>
        <PawnTable seats={seats} layout={layout} width={77} />
        <PhaseCountdown endsAt={view.phaseEndsAt === null ? null : view.phaseEndsAt + offsetMs}>
          {({ seconds }) => <TvBigCountdown seconds={Math.max(1, seconds)} />}
        </PhaseCountdown>
      </div>
    )
  }

  // Clé en toutes lettres : la manche et sa révélation vivent à la même place.
  const key = `${phase}-${index}`
  const name = view.roundId && t(`rounds.${view.roundId}.name`)
  /** La consigne porte souvent le nom de la manche : pas deux fois à l'écran. */
  const named = phase === 'round' && !potato && view.roundId !== null && text.brief({ id: view.roundId, seconds: view.seconds }).title === name
  return (
    <div className="flex min-h-0 flex-1 gap-6 px-6 pb-5 pt-3">
      <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <div className="flex h-12 shrink-0 items-center gap-5">
          <p className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">
            {t('arena.progress', { current: index + 1, total: view.total })}
          </p>
          {name && !named && <TvPill className="shrink">{name}</TvPill>}
        </div>
        <div className="on-felt relative flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-hidden rounded-[1.75rem] border-[0.1875rem] border-coal bg-felt px-6 py-4 text-center text-cream">
          {/* La mèche brûle : toute la table chauffe. */}
          {potato && (
            <span
              aria-hidden
              className="absolute inset-0 bg-suit-red/[0.55] transition-opacity duration-500"
              style={{ opacity: potato.heat }}
            />
          )}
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
