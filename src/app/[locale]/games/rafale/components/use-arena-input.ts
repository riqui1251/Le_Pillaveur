"use client"

import { useCallback, useEffect, useRef, type RefObject } from 'react'

/** `timeStamp` partage l'horloge de `performance.now()`, sauf sur de rares navigateurs restés à l'heure murale. */
export function eventTime(timeStamp: number): number {
  const now = performance.now()
  return Math.abs(now - timeStamp) < 10_000 ? timeStamp : now
}

/**
 * Toutes les façons de toucher son pion : le doigt ou la souris, le lecteur d'écran, et au clavier
 * espace ou entrée. `onEscape` : Échap, quand l'arène occupe tout l'écran.
 */
export function useArenaInput(root: RefObject<HTMLElement | null>, press: (at: number) => void, onEscape?: () => void) {
  /** Un clic suit chaque doigt ou souris : seul celui d'un lecteur d'écran arrive sans pointeur. */
  const pointed = useRef(false)
  const onPress = useCallback(
    (timeStamp: number) => {
      pointed.current = true
      press(eventTime(timeStamp))
    },
    [press]
  )
  const onAssistedPress = useCallback(
    (timeStamp: number) => {
      if (!pointed.current) press(eventTime(timeStamp))
      pointed.current = false
    },
    [press]
  )

  useEffect(() => {
    // Un bouton de la barre, un champ ou une fenêtre ouverte par-dessus gardent leurs touches.
    const isTap = ({ code, target }: KeyboardEvent) =>
      (code === 'Space' || code === 'Enter') &&
      target instanceof Element &&
      (target === document.body || root.current?.contains(target)) &&
      !target.closest('.rf-bar')
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'Escape') return onEscape?.()
      if (!isTap(event)) return
      event.preventDefault()
      if (!event.repeat) press(eventTime(event.timeStamp))
    }
    // Firefox déclenche le clic de la barre d'espace au relâcher : le pion serait touché deux fois.
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space' && isTap(event)) event.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [root, press, onEscape])

  return { onPress, onAssistedPress }
}

/** Safari iOS ne se contente pas de `touch-action: none` : il faut annuler défilement et pincement. */
export function useStillPage(root: RefObject<HTMLElement | null>, mounted = true) {
  useEffect(() => {
    const node = root.current
    if (!mounted || !node) return
    const block = (event: Event) => event.preventDefault()
    node.addEventListener('touchmove', block, { passive: false })
    node.addEventListener('gesturestart', block)
    return () => {
      node.removeEventListener('touchmove', block)
      node.removeEventListener('gesturestart', block)
    }
  }, [root, mounted])
}
