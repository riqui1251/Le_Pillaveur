"use client"

import { Check } from 'lucide-react'
import { usePawnImage } from '@/hooks/usePawnImage'
import { letteringWidth } from '@/lib/moods/lettering'
import type { PawnLook } from '@/lib/pawns/look'
import { cn } from '@/lib/utils'

const FESTOONS = 18

/** Le contour d'un sous-verre : un rond au bord festonné, dans un carré de 100. */
const SCALLOPS = Array.from({ length: FESTOONS }, (_, i) => {
  const at = (turn: number, radius: number) =>
    `${(50 + Math.cos(turn * 2 * Math.PI) * radius).toFixed(2)} ${(50 + Math.sin(turn * 2 * Math.PI) * radius).toFixed(2)}`
  const start = i / FESTOONS
  const end = (i + 1) / FESTOONS
  return `${i === 0 ? `M${at(start, 46.5)}` : ''}Q${at((start + end) / 2, 55.4)} ${at(end, 46.5)}`
}).join('')

/** Le rond festonné, sans pion : plein de `color`, ou blanc tant que personne n’y est posé. */
export function CoasterDisc({ color, on = true, className }: { color: string; on?: boolean; className?: string }) {
  return (
    <svg aria-hidden viewBox="-4 -4 108 108" className={className}>
      <path d={SCALLOPS} fill={on ? color : 'var(--carton)'} stroke="var(--coal)" strokeWidth={2.4} strokeLinejoin="round" />
      <circle cx={50} cy={50} r={38} fill="none" stroke={on ? 'rgba(26,16,11,0.55)' : '#c9b594'} strokeWidth={1.8} strokeDasharray="4 4" />
    </svg>
  )
}

/** Corps du nom sous le sous-verre : 31 px (23 en petit), moins si le prénom est long. */
function nameSize(name: string, small: boolean): number {
  const width = letteringWidth(name) * 0.82
  const [least, most, room] = small ? [16, 23, 78] : [20, 31, 108]
  return Math.round(Math.max(least, Math.min(most, room / Math.max(width, 0.1))))
}

/**
 * Un joueur posé sur son sous-verre : son pion, sa couleur, son prénom. Retenu,
 * le rond est droit et plein ; sinon il est blanc, de travers, le pion en retrait.
 */
export function PawnCoaster({
  look,
  name,
  color,
  on = true,
  tick = true,
  small = false,
  className,
}: {
  look: PawnLook
  name: string
  color: string
  on?: boolean
  /** La coche d'un sous-verre retenu ; sans elle, il ne fait que présenter le joueur. */
  tick?: boolean
  /** Quatre ou cinq par rangée au lieu de trois. */
  small?: boolean
  className?: string
}) {
  const src = usePawnImage(look)
  return (
    <span className={cn('flex w-full flex-col items-center', className)}>
      <span aria-hidden className="relative block aspect-square w-full">
        <CoasterDisc
          color={color}
          on={on}
          className={cn('absolute inset-0 h-full w-full transition-transform duration-300', !on && 'rotate-[14deg]')}
        />
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG composé sur l'appareil (data URI) */}
        <img
          src={src}
          alt=""
          draggable={false}
          className={cn(
            'absolute left-[20%] top-[2%] w-[60%] origin-[50%_90%] select-none transition duration-300',
            !on && 'scale-[0.86] opacity-40'
          )}
        />
        {tick && (
          <span
            className={cn(
              'absolute right-[1%] top-0 grid h-[27%] w-[27%] place-items-center rounded-full bg-coal text-cream transition-transform duration-200',
              on ? 'scale-100' : 'scale-0'
            )}
          >
            <Check className="h-[60%] w-[60%]" strokeWidth={4} />
          </span>
        )}
      </span>
      <span
        className="mt-1 block w-full truncate px-0.5 pb-1 text-center font-poster leading-none"
        style={{ fontSize: nameSize(name, small) }}
      >
        {name}
      </span>
    </span>
  )
}
