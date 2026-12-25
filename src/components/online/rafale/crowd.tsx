"use client"

import { BotSeat } from '@/app/[locale]/games/rafale/components/bench'
import type { ArenaBody } from '@/app/[locale]/games/rafale/components/use-arena-body'
import type { RafaleTableSeat } from '@/lib/rafale/table-seats'

/** Au-delà, les noms ne se liraient plus sur un téléphone : une deuxième rangée. */
const ONE_ROW = 5
export const crowdRows = (count: number): 1 | 2 => (count > ONE_ROW ? 2 : 1)

export type CrowdMark = { bubble?: string; ok?: boolean; glow?: boolean; down?: boolean }

/** Le reste de la table, en face. Le n-ième a la place n : la 0 est celle du joueur de ce téléphone. */
export function Crowd({
  seats,
  mark,
  register,
}: {
  seats: readonly RafaleTableSeat[]
  mark?: (seat: RafaleTableSeat) => CrowdMark
  register: ArenaBody['register']
}) {
  const cut = Math.ceil(seats.length / crowdRows(seats.length))
  const rows = [seats.slice(0, cut), seats.slice(cut)].filter((row) => row.length > 0)
  return (
    <div className="rf-crowd" data-rows={rows.length}>
      {rows.map((row, r) => (
        <div key={r} className="rf-bench" data-row="crowd">
          {row.map((seat, i) => {
            const { bubble = null, ok = false, glow = false, down = false } = mark?.(seat) ?? {}
            return (
              <BotSeat
                key={seat.id}
                seat={seat}
                index={r * cut + i + 1}
                bubble={bubble}
                tone="top"
                ok={ok}
                glow={glow}
                down={down}
                away={seat.away}
                register={register}
              />
            )
          })}
        </div>
      ))}
    </div>
  )
}

/** Qui a fini sa manche. */
export const finished = (seat: RafaleTableSeat): CrowdMark => (seat.done ? { ok: true, bubble: '✓' } : {})
