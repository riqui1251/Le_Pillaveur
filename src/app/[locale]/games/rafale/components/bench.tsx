"use client"

import { memo, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'
import { usePawnImage } from '@/hooks/usePawnImage'
import type { RafaleTone } from '@/lib/rafale/engine'
import type { PawnLook } from '@/lib/pawns/look'
import { Chip } from './chip'

export type ArenaSeat = {
  name: string
  /** Couleur du siège : le jeton sous le pion. */
  color: string
  look: PawnLook
}

type SeatView = {
  seat: ArenaSeat
  index: number
  bubble: string | null
  tone: RafaleTone
  down: boolean
  glow: boolean
  ok: boolean
  /** En ligne : a quitté la table. */
  away?: boolean
  register: (index: number, node: HTMLElement | null) => void
}

const flag = (on: boolean) => (on ? '' : undefined)

const seatProps = ({ seat, index, down, glow, ok, away = false, register }: SeatView) => ({
  ref: (node: HTMLElement | null) => register(index, node),
  className: 'rf-seat',
  style: { '--c': seat.color, '--i': index } as CSSProperties,
  'data-seat': index,
  'data-down': flag(down),
  'data-glow': flag(glow),
  'data-ok': flag(ok),
  'data-away': flag(away),
})

/** Un pion debout sur son jeton, son nom dessous, ce qu'il vient de faire dans une bulle. */
function Standing({ seat, bubble, tone }: Pick<SeatView, 'seat' | 'bubble' | 'tone'>) {
  const src = usePawnImage(seat.look)
  return (
    <>
      <Chip />
      <span className="rf-stand">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG généré sur l'appareil (data URI) */}
        <img src={src} alt="" draggable={false} className="rf-pawn" />
      </span>
      <span className="rf-name">{seat.name}</span>
      {bubble && (
        <span className="rf-bubble" data-tone={tone}>
          {bubble}
        </span>
      )}
    </>
  )
}

/**
 * Le joueur. Tout se joue au toucher (`pointerdown`), pas au clic : le clic n'arrive qu'au relâcher,
 * 50 à 150 ms plus tard, et une manche se gagne à moins.
 */
export const PlayerSeat = memo(function PlayerSeat({
  label,
  onPress,
  onAssistedPress,
  ...view
}: SeatView & {
  label: string
  onPress: (timeStamp: number) => void
  /** Clic venu d'un lecteur d'écran, sans doigt ni touche. */
  onAssistedPress: (timeStamp: number) => void
}) {
  return (
    <button
      type="button"
      {...seatProps(view)}
      aria-label={label}
      onPointerDown={(event: PointerEvent) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return
        onPress(event.timeStamp)
      }}
      onClick={(event: MouseEvent) => onAssistedPress(event.timeStamp)}
      onContextMenu={(event) => event.preventDefault()}
    >
      <Standing seat={view.seat} bubble={view.bubble} tone={view.tone} />
    </button>
  )
})

/** Un bot : le même pion sur le même jeton, qui s'enfonce tout seul. */
export const BotSeat = memo(function BotSeat(view: SeatView) {
  return (
    <div {...seatProps(view)} aria-hidden>
      <Standing seat={view.seat} bubble={view.bubble} tone={view.tone} />
    </div>
  )
})
