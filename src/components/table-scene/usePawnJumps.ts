'use client'

import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react'

/** Durée d'un saut, du banc à la table. */
const JUMP_MS = 520

/**
 * Le pion qu'on touche saute jusqu'à sa place au lieu d'y apparaître. Le geste
 * note d'où il part (`jumpFrom`) ; une fois la table redessinée, on le retrouve
 * par son `data-pawn` et on lui fait faire le trajet, en cloche.
 */
export function usePawnJumps(scene: RefObject<HTMLElement | null>) {
  const starts = useRef(new Map<string, DOMRect>())

  useLayoutEffect(() => {
    starts.current.forEach((from, id) => {
      const pawn = [...(scene.current?.querySelectorAll<HTMLElement>('[data-pawn]') ?? [])].find((el) => el.dataset.pawn === id)
      if (!pawn) return
      starts.current.delete(id)
      const to = pawn.getBoundingClientRect()
      if (!to.width || !pawn.animate) return
      const x = from.left + from.width / 2 - (to.left + to.width / 2)
      const y = from.bottom - to.bottom
      const scale = from.width / to.width
      pawn.animate(
        [
          { transform: `translate(${x}px, ${y}px) scale(${scale})`, opacity: 1 },
          { transform: `translate(${x * 0.35}px, ${Math.min(y, 0) * 0.35 - to.height * 0.7}px) scale(${(1 + scale) / 2})`, opacity: 1, offset: 0.55 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: JUMP_MS, easing: 'cubic-bezier(.35,.1,.45,1)' }
      )
    })
  })

  return useCallback((id: string, element: HTMLElement) => {
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) starts.current.set(id, element.getBoundingClientRect())
  }, [])
}
