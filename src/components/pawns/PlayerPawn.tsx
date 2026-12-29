"use client"

import { usePawnImage } from '@/hooks/usePawnImage'
import { cn } from '@/lib/utils'
import type { PawnFace } from '@/lib/pawns/expressions'
import type { PawnLook } from '@/lib/pawns/look'

/** Proportions du dessin (viewBox 100 × 142) : la largeur se déduit de la hauteur. */
export const PAWN_RATIO = 100 / 142

/**
 * Pion d'un joueur, debout sur l'anneau de son siège. La couleur de l'anneau
 * (palette TV, rang du joueur à la table) distingue deux pions identiques ;
 * l'initiale s'ajoute quand deux joueurs ont choisi exactement le même pion.
 * Le dessin est une image SVG : ses dégradés restent isolés, quel que soit le
 * nombre de pions sur la page.
 */
export function PlayerPawn({
  look,
  height,
  ringColor,
  active = false,
  initial,
  counter,
  face,
  label,
  className,
  imgClassName,
}: {
  look: PawnLook
  /** Hauteur en px ; la largeur suit les proportions du dessin. */
  height: number
  /** Couleur du siège : anneau sous le socle. Absent = pas d'anneau. */
  ringColor?: string
  /** Joueur au tour : second anneau, jaune, autour du premier. */
  active?: boolean
  /** Initiale affichée quand un autre joueur a le même pion. */
  initial?: string
  /** Victoires gravées sur le socle « certifié ». */
  counter?: number
  /** La tête qu'il fait ; sans elle, celle de son dessin. */
  face?: PawnFace
  /** Nom accessible ; sans lui, le pion est décoratif. */
  label?: string
  className?: string
  imgClassName?: string
}) {
  const src = usePawnImage(look, { counter, face })
  const width = Math.round(height * PAWN_RATIO)
  const ring = height >= 48 ? 2 : 1.5
  return (
    <span
      className={cn('relative inline-block shrink-0', className)}
      style={{ width, height }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {ringColor && (
        <span
          aria-hidden
          className="absolute left-1/2 top-[90%] h-[17%] w-[96%] -translate-x-1/2 -translate-y-1/2 rounded-[50%]"
          style={{
            border: `${ring}px solid ${ringColor}`,
            boxShadow: active
              ? '0 0 0 1px var(--coal), 0 0 0 3.5px var(--gold), 0 0 0 4.5px var(--coal)'
              : '0 0 0 1px var(--coal)',
          }}
        />
      )}
      {/* eslint-disable-next-line @next/next/no-img-element -- SVG généré sur l'appareil (data URI) */}
      <img
        src={src}
        alt=""
        draggable={false}
        className={cn('relative block h-full w-full select-none', imgClassName)}
      />
      {initial && (
        <span
          aria-hidden
          className="absolute -right-1 top-0 flex items-center justify-center rounded-full border-[1.5px] border-coal font-bold leading-none text-coal"
          style={{
            width: Math.max(12, Math.round(height * 0.26)),
            height: Math.max(12, Math.round(height * 0.26)),
            fontSize: Math.max(8, Math.round(height * 0.16)),
            background: ringColor ?? 'rgb(var(--cream-rgb))',
          }}
        >
          {initial}
        </span>
      )}
    </span>
  )
}
