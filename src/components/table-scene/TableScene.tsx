"use client"

import type { ReactNode } from 'react'
import { usePawnImage } from '@/hooks/usePawnImage'
import { seatSpots } from '@/lib/moods/seats'
import type { TableWay } from '@/lib/moods/ways'
import type { PawnFace } from '@/lib/pawns/expressions'
import type { PawnLook } from '@/lib/pawns/look'
import { cn } from '@/lib/utils'
import { OwnPhone, SharedPhone } from './phones'
import '@/styles/table-scene.css'

/** Un joueur et son pion. */
export type TablePawn = { id: string; name: string; look: PawnLook }

/** Au-delà, les noms ne tiennent plus sous les pions sans se marcher dessus : ils rapetissent. */
const CROWD = 8

/** `face` : la tête de son caractère ; sans elle, celle de son dessin. */
export function PawnFigure({ look, face }: { look: PawnLook; face?: PawnFace }) {
  // eslint-disable-next-line @next/next/no-img-element -- SVG composé sur l'appareil (data URI)
  return <img src={usePawnImage(look, { face })} alt="" draggable={false} className="table-pawn" />
}

/** Une place à prendre. */
function EmptySeat() {
  return (
    <svg viewBox="0 0 84 62" aria-hidden className="table-empty">
      <ellipse cx="42" cy="33" rx="34" ry="17" fill="#1a100b" fillOpacity=".72" stroke="#fdeccb" strokeWidth="3" strokeDasharray="8 7" strokeLinecap="round" />
      <path d="M42 25v16M34 33h16" stroke="#fdeccb" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

/**
 * La table, vue de devant : un grand téléphone au milieu et les pions dessus
 * (`ici`), ou un petit téléphone sous chaque pion (`chacun`). Elle montre d'un
 * coup d'œil qui joue, sur quoi, et combien il manque de monde.
 */
export function TableScene({
  way,
  pawns,
  missing = 0,
  names = true,
  renderSeat,
  renderEmpty,
  className,
}: {
  way: TableWay
  pawns: readonly TablePawn[]
  /** Places encore vides, en pointillé. */
  missing?: number
  names?: boolean
  /** Enveloppe le pion : un bouton, une étiquette en plus… */
  renderSeat?: (pawn: TablePawn, figure: ReactNode) => ReactNode
  renderEmpty?: (figure: ReactNode) => ReactNode
  className?: string
}) {
  const count = pawns.length + missing
  const spots = seatSpots(count, way)
  return (
    <div data-way={way} data-crowded={count > CROWD || undefined} className={cn('table-scene', className)}>
      {way === 'ici' && <SharedPhone className="table-shared" />}
      <ul>
        {spots.map((spot, index) => {
          const pawn = pawns[index]
          const figure = pawn ? (
            <>
              <PawnFigure look={pawn.look} />
              {names && <span className="table-name">{pawn.name}</span>}
            </>
          ) : (
            <EmptySeat />
          )
          return (
            <li
              key={pawn?.id ?? `vide-${index}`}
              data-empty={!pawn || undefined}
              data-seat={pawn?.id}
              style={{ left: `${spot.left}%`, top: `${spot.foot}%`, width: `${spot.width}%`, zIndex: spot.depth }}
            >
              {way === 'chacun' && <OwnPhone className="table-own" />}
              {pawn ? (renderSeat?.(pawn, figure) ?? figure) : (renderEmpty?.(figure) ?? figure)}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
