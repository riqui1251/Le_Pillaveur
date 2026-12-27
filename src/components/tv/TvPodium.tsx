"use client"

import type { ReactNode } from 'react'
import { Beer } from 'lucide-react'
import type { TvRoomDto } from '@/lib/online-room'
import { MedalDot } from '@/components/online/MedalDot'
import { cn } from '@/lib/utils'
import { TvRematch, tvFit } from './tv-shared'

export type TvPodiumRow = {
  id: string
  /** Les ex æquo partagent leur rang. */
  position: number
  icon: ReactNode
  name: string
  value: ReactNode
  /** À côté du nom, en petit : ce que le chiffre ne dit pas. */
  note?: ReactNode
  /** Gorgées, avec leur chope ; absent en « Sans alcool ». */
  sips?: number
}

/** Le titre tient sur une ligne tant qu'il reste grand, sur deux ensuite. */
function titleFit(title: string, width: number): { size: number; lines: number } {
  const oneLine = tvFit(title, width, 6.5, 0)
  return oneLine >= 4 ? { size: oneLine, lines: 1 } : { size: Math.min(4.5, oneLine * 1.7), lines: 2 }
}

/**
 * Hauteur d'une ligne (rem) : la plus grande qui laisse au titre, à la phrase
 * du dessous et au compte des revanches leur place sur la toile de 37 rem. La
 * place des revanches est toujours gardée, le classement ne bouge pas au
 * premier vote.
 */
function rowRem(cols: number, perCol: number, titleHeight: number, subtitle: boolean): number {
  const free = 37 - (titleHeight + 1) - (subtitle ? 2.5 : 0) - 3.75 - 1.5 - 1.9
  return Math.min(cols === 1 ? 3.9 : cols === 2 ? 3.5 : 3, Math.floor((free / perCol) * 20) / 20)
}

/** Fin de partie : qui gagne, en grand, puis le classement de toute la table (16 joueurs au plus). */
export function TvPodium({
  room,
  votes,
  rematch,
  hero,
  title,
  subtitle,
  rows,
  children,
}: {
  /** Absente d'une partie locale diffusée, qui n'a pas de votes. */
  room?: TvRoomDto
  /** Joueurs qui veulent rejouer. */
  votes?: readonly string[] | null
  /** À la place du compte des votes, quand le jeu a le sien. */
  rematch?: ReactNode
  /** À gauche du titre, dans 8 rem de côté : le pion du vainqueur. */
  hero?: ReactNode
  title: string
  subtitle?: ReactNode
  rows: readonly TvPodiumRow[]
  children?: ReactNode
}) {
  const count = rows.length
  const cols = count <= 6 ? 1 : count <= 12 ? 2 : 3
  const perCol = Math.ceil(count / cols)
  const { size, lines } = titleFit(title, hero ? 60 : 70)
  const height = rowRem(cols, perCol, size * 0.9 * lines, Boolean(subtitle))
  const text = cols === 1 ? 'text-[2.5rem]' : cols === 2 ? 'text-[2.125rem]' : 'text-[1.75rem]'

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-8 py-4">
      <div className="flex w-full min-w-0 items-center justify-center gap-6 text-center">
        {hero && <div className="-my-4 flex h-32 w-32 shrink-0 items-center justify-center">{hero}</div>}
        <div className="min-w-0">
          <h2 className="line-clamp-2 text-balance break-words py-2 font-poster leading-[0.9]" style={{ fontSize: `${size}rem` }}>
            {title}
          </h2>
          {subtitle && <p className="mt-1 truncate text-3xl font-bold text-pop">{subtitle}</p>}
        </div>
      </div>
      <ol
        className={cn(
          'grid grid-flow-col gap-x-10 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-7 py-3',
          cols === 1 ? 'w-[48rem]' : 'w-full'
        )}
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${perCol}, auto)`,
        }}
      >
        {rows.map((r, idx) => (
          <li
            key={r.id}
            className={cn(
              'flex min-w-0 items-center gap-3 border-line/40 font-poster',
              text,
              'leading-none',
              idx % perCol > 0 && 'border-t-[0.125rem] border-dashed'
            )}
            style={{ height: `${height}rem` }}
          >
            {r.position <= 3 ? (
              <MedalDot position={r.position} className="h-10 w-10 border-[0.1875rem] pt-0 text-[1.75rem]" />
            ) : (
              <span className="w-10 shrink-0 text-center tabular-nums">{r.position}</span>
            )}
            <span className="flex w-[1.25em] shrink-0 justify-center" aria-hidden>{r.icon}</span>
            <span className="min-w-0 flex-1 truncate py-[0.08em]">{r.name}</span>
            {r.note && <span className="shrink-0 font-sans text-xl font-semibold">{r.note}</span>}
            <span className="flex shrink-0 items-center gap-2 tabular-nums text-pop">{r.value}</span>
            {r.sips !== undefined && (
              <span className="flex min-w-[3.5rem] shrink-0 items-center justify-end gap-1.5">
                <span className="tabular-nums">{r.sips}</span>
                <Beer aria-hidden className="h-6 w-6" strokeWidth={2.4} />
              </span>
            )}
          </li>
        ))}
      </ol>
      {children}
      {rematch === undefined && room ? <TvRematch room={room} votes={votes} /> : rematch}
    </div>
  )
}
