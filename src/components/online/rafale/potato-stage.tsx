"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useTranslations } from 'next-intl'
import { PlayerSeat } from '@/app/[locale]/games/rafale/components/bench'
import { Plan, Potato, TableCard, type PotatoPlace } from '@/app/[locale]/games/rafale/components/scene'
import { vibrate } from '@/app/[locale]/games/rafale/components/use-arena-body'
import { useArenaInput } from '@/app/[locale]/games/rafale/components/use-arena-input'
import type { PotatoFlight } from '@/lib/rafale/engine'
import { rafaleRelayDelay } from '@/lib/rafale/online-clock'
import type { RafalePotatoView } from '@/lib/rafale/online-view'
import {
  potatoAt,
  sameSpot,
  spotOwner,
  syncTrip,
  tapTrip,
  tickTrip,
  type PotatoPass,
  type PotatoSpot,
  type PotatoTrip,
  type TripStep,
} from '@/lib/rafale/potato-trip'
import { playGameSound, playSeatNote } from '@/lib/sound/game-sounds'
import { Crowd, crowdRows } from './crowd'
import type { StageProps } from './stage'

/** Sa taille chez les autres, selon leurs rangées : on doit encore voir qui la tient. */
const CROWD_SCALE = { 1: 0.8, 2: 0.6 } as const

/** Touché trop tôt, le pion reste couché un instant : taper sans regarder ne paie pas. */
const DAZED_MS = 450

/** La Patate Chaude à plusieurs téléphones : une seule patate, qui passe pour de vrai d'un écran à l'autre. */
export function PotatoStage({
  view,
  potato,
  me,
  others,
  body,
  text,
  serverNow,
  say,
  onPass,
}: StageProps & { potato: RafalePotatoView; onPass: (index: number, pass: PotatoPass) => void }) {
  const t = useTranslations('games.rafale')
  const { index } = view
  const { root, calm, register, rect, centre, sink, blast } = body
  const myId = me?.id ?? ''

  /** Le départ, à l'horloge de l'écran. */
  const [opensAt] = useState(() => performance.now() + rafaleRelayDelay(view, serverNow()))
  const trip = useRef<PotatoTrip | null>(null)
  const [spot, setSpot] = useState<PotatoSpot>({ t: 'waiting' })
  const shown = useRef(spot)
  const [dazed, setDazed] = useState(false)
  const dazedUntil = useRef(0)

  const seatOf = useCallback(
    (id: string | null) => (id === null ? null : id === myId ? 0 : 1 + others.findIndex((seat) => seat.id === id)),
    [myId, others]
  )
  /** Devant le joueur, elle flotte au-dessus du pion ; en face, elle se pose sur le pion : les rangées sont serrées. */
  const scale = CROWD_SCALE[crowdRows(others.length)]
  const place = useCallback(
    (seat: number): PotatoPlace => {
      const r = rect(seat)
      if (!r) return centre()
      const x = r.left + r.width / 2
      return seat === 0 ? { x, y: r.top - 14 } : { x, y: r.top + r.height * 0.4, scale }
    },
    [rect, centre, scale]
  )

  const heat = useRef(potato.heat)
  heat.current = potato.heat

  /** Le trajet avance : l'écran suit dans l'image en cours, et le serveur apprend ce que ce doigt a fait. */
  const show = useCallback(
    ({ trip: next, pass }: TripStep, at: number, inFrame: boolean) => {
      trip.current = next
      if (pass) {
        onPass(index, pass)
        if (!pass.boom) playGameSound('whoosh')
      }
      const to = potatoAt(next, at)
      const before = shown.current
      if (sameSpot(before, to)) return
      shown.current = to
      if (inFrame) flushSync(() => setSpot(to))
      else setSpot(to)
      if (to.t === 'held' && to.by === myId) {
        playSeatNote(0)
        vibrate(20)
      }
      if (to.t === 'boom') {
        playGameSound('boom')
        vibrate(to.by === myId ? [60, 30, 90] : 40)
        blast('potato', place(seatOf(to.by) ?? 0))
      }
    },
    [index, myId, onPass, blast, place, seatOf]
  )

  // Une vue du serveur : un nouveau trajet, ou la confirmation de celui qui est déjà parti d'ici.
  useEffect(() => {
    trip.current = syncTrip(trip.current, potato, performance.now(), opensAt)
  }, [potato, opensAt])

  const lastTick = useRef(0)
  useEffect(() => {
    let frame = 0
    const loop = () => {
      const at = performance.now()
      if (trip.current) show(tickTrip(trip.current, myId, at), at, true)
      // Le tic-tac ne sonne que chez celui qui la tient : six téléphones désaccordés feraient un vacarme.
      if (shown.current.t === 'held' && shown.current.by === myId && at - lastTick.current > 300 - 170 * heat.current) {
        lastTick.current = at
        playGameSound('tick')
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [show, myId])

  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const press = useCallback(
    (at: number) => {
      sink(0)
      if (!trip.current || at < dazedUntil.current) return
      const step = tapTrip(trip.current, myId, at)
      show(step, at, false)
      if (!step.early) return vibrate(12)
      dazedUntil.current = at + DAZED_MS
      setDazed(true)
      timer.current = window.setTimeout(() => setDazed(false), DAZED_MS)
      playGameSound('skip')
    },
    [sink, show, myId]
  )
  const { onPress, onAssistedPress } = useArenaInput(root, press)

  const seat = seatOf(spotOwner(spot))
  const flight = useMemo<PotatoFlight | null>(
    () => (spot.t === 'flying' ? { from: seatOf(spot.from), to: seatOf(spot.to) ?? 0, at: spot.at, ms: spot.ms } : null),
    [spot, seatOf]
  )
  const mine = me !== null && spot.t === 'held' && spot.by === me.id
  const cue = spot.t === 'boom' ? 'boom' : mine ? 'mine' : 'wait'
  const holder = spot.t === 'held' || spot.t === 'boom' ? spot.by : null

  const { title, sub } = text.brief({ id: 'patate' })
  const waiting = spot.t === 'waiting'
  useEffect(
    () => say(waiting ? `${title}. ${sub}` : cue === 'wait' ? '' : t(`rounds.patate.${cue}`)),
    [say, waiting, title, sub, cue, t]
  )

  return (
    <>
      <div className="rf-heat" aria-hidden style={{ opacity: waiting ? 0 : potato.heat }} />
      <Crowd
        seats={others}
        register={register}
        mark={({ id }) => (id === holder ? { glow: spot.t === 'held', down: spot.t === 'boom' } : {})}
      />
      <div className="rf-scene">
        {waiting ? (
          <Plan>
            <TableCard fitTo={title}>
              <b className="rf-big">{title}</b>
              <span className="rf-sub">{me ? sub : t('online.watching')}</span>
            </TableCard>
          </Plan>
        ) : (
          <Plan instant>
            <p className="rf-cue" data-tone={me || cue === 'boom' ? cue : undefined}>
              {me || cue === 'boom' ? t(`rounds.patate.${cue}`) : t('rounds.patate.name')}
            </p>
          </Plan>
        )}
      </div>
      {me && (
        <div className="rf-bench" data-row="player">
          <PlayerSeat
            seat={me}
            index={0}
            bubble={dazed ? text.label({ t: 'early' }) : null}
            tone="bad"
            down={dazed || (spot.t === 'boom' && spot.by === me.id)}
            glow={mine}
            ok={false}
            register={register}
            label={t('arena.mySeat')}
            onPress={onPress}
            onAssistedPress={onAssistedPress}
          />
        </div>
      )}
      {seat !== null && spot.t !== 'boom' && <Potato seat={seat} flight={flight} still={calm} place={place} centre={centre} />}
    </>
  )
}
