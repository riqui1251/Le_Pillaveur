"use client"

import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import type { PawnLook } from '@/lib/pawns/look'
import { PAWN_RATIO, PlayerPawn } from '@/components/pawns/PlayerPawn'
import { tvColor } from '@/components/tv/tv-shared'

/** Le pion debout est plus haut que l'ancien jeton rond, pour une largeur à peine moindre. */
export const PB_PAWN_SCALE = 1.4

/** Sur le plateau, `--pb-cell` agrandit les pions avec leur case (petit-buveur-board.css) ; ailleurs, il n'existe pas. */
const cellPx = (px: number) => `calc(${px}px * var(--pb-cell, 1))`

/**
 * Pion du plateau — partagé local + en ligne, cousin du pion TV (TvPbPawn).
 *
 * C'est le pion choisi par le joueur (ou son pion de base), debout sur une
 * rondelle à sa couleur — la MÊME que sur la TV (palette TV, rang du joueur
 * dans la table) — cernée de jaune plein pour le joueur au tour.
 *
 * `size` reste le diamètre de l'ancien jeton (px) : le pion fait 1,4 fois
 * cette hauteur. Sur une case (`standing`), il garde la place du jeton dans
 * la grille et en déborde autant en haut qu'en bas, pour que la case ne
 * grandisse pas.
 */
export function PbPawn({
  look,
  colorIndex,
  size,
  active = false,
  initial,
  standing = false,
  className,
  children,
}: {
  look: PawnLook
  /** Rang du joueur dans la table : choisit la couleur de sa rondelle. */
  colorIndex: number
  /** Diamètre de l'ancien jeton, en px. */
  size: number
  /** Joueur au tour : un cerne jaune autour de la rondelle. */
  active?: boolean
  /** Initiale, quand un autre joueur a choisi le même pion. */
  initial?: string
  /** Pion posé sur une case : occupe un carré de `size`, le dessin en déborde. */
  standing?: boolean
  className?: string
  /** Superposé au pion (badge « +N » qui s'envole, par exemple). */
  children?: ReactNode
}) {
  const height = Math.round(size * PB_PAWN_SCALE)
  const width = Math.round(height * PAWN_RATIO)
  const line = height >= 40 ? 2 : 1.5
  const pawn = (
    <>
      <span
        aria-hidden
        className="absolute left-1/2 top-[90%] h-[20%] w-[104%] -translate-x-1/2 -translate-y-1/2 rounded-[50%]"
        style={{
          background: tvColor(colorIndex),
          border: `${line}px solid rgb(var(--coal-rgb))`,
          boxShadow: active
            ? `0 0 0 ${line * 1.5}px rgb(var(--gold-rgb)), 0 0 0 ${line * 2.5}px rgb(var(--coal-rgb))`
            : undefined,
        }}
      />
      <PlayerPawn look={look} height={height} initial={initial} className="!h-full !w-full" />
      {children}
    </>
  )
  if (!standing) {
    return (
      <span className={cn('relative inline-flex shrink-0', className)} style={{ width: cellPx(width), height: cellPx(height) }}>
        {pawn}
      </span>
    )
  }
  return (
    <span className={cn('relative inline-flex shrink-0', className)} style={{ width: cellPx(size), height: cellPx(size) }}>
      <span
        className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2"
        style={{ width: cellPx(width), height: cellPx(height) }}
      >
        {pawn}
      </span>
    </span>
  )
}

/**
 * Diamètre de l'ancien jeton selon le nombre de pions sur la case (environ
 * 42 px utiles au téléphone) : seul, il se voit de loin ; jusqu'à quatre, une
 * grille 2 × 2 ; jusqu'à neuf (case de départ), une grille 3 × 3 ; au-delà
 * (le jeu local accepte de grandes tablées), 4 colonnes. Le pion debout
 * déborde de son carré de 0,2 × ce diamètre en haut et en bas : trois rangées
 * de 12 px tiennent encore dans la case, marge comprise.
 */
export function pbPawnSize(onCase: number): number {
  if (onCase <= 1) return 28
  if (onCase <= 4) return 18
  if (onCase <= 9) return 12
  return 8
}

/** Colonnes de la grille des pions d'une case (voir pbPawnSize). */
export function pbPawnColumns(onCase: number): string {
  if (onCase <= 1) return 'grid-cols-1'
  if (onCase <= 4) return 'grid-cols-2'
  if (onCase <= 9) return 'grid-cols-3'
  return 'grid-cols-4'
}
