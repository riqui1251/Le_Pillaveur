"use client"

import { useCallback, useEffect, useRef, useState } from 'react'
import { isSoundMuted, playGameSound, playSeatNote, type GameSound } from '@/lib/sound/game-sounds'
import type { RafaleEvent } from '@/lib/rafale/engine'
import { burst, type Point } from './fx'

/** Le bouton reste enfoncé le temps d'être vu, même sous un doigt très bref. */
const PRESS_MS = 130

const EVENT_SOUNDS: Partial<Record<RafaleEvent['t'], GameSound>> = {
  beat: 'tick',
  card: 'card',
  signal: 'shot',
  roll: 'dice-result',
  pass: 'whoosh',
  pump: 'pump',
  pop: 'pop',
  boom: 'boom',
  cover: 'whoosh',
  flip: 'card',
  tempt: 'turn',
  bad: 'skip',
}

/**
 * En ligne, les téléphones sont souvent côte à côte : le signal entendu chez le voisin trahirait le
 * sien. Seul le doigt du joueur y fait du bruit.
 */
const TABLE_SOUNDS: ReadonlySet<RafaleEvent['t']> = new Set(['pump', 'pop', 'bad'])

const BLASTS = {
  potato: { colors: ['#F0C35F', '#C98647', '#5A5040', '#E5533D'], count: 38 },
  balloon: { colors: ['#D8453A', '#8E211A', '#FFD9CF'], count: 40 },
} as const

/** Le son coupé coupe aussi la vibration (convention des autres jeux). */
export function vibrate(pattern: number | number[]) {
  if (isSoundMuted()) return
  try {
    navigator.vibrate?.(pattern)
  } catch {
    // vibration absente (iPhone) ou refusée : le son et l'écran suffisent
  }
}

export type ArenaBody = ReturnType<typeof useArenaBody>

/**
 * Le corps de l'arène, commun à la série solo et à la table en ligne : où sont les pions, comment ils
 * réagissent, ce qu'on entend. Place 0 : le joueur de ce téléphone.
 */
export function useArenaBody({ atTable = false }: { atTable?: boolean } = {}) {
  const [calm] = useState(() => (typeof window === 'undefined' ? false : window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false))
  const [flash, setFlash] = useState(0)
  const root = useRef<HTMLElement>(null)
  const fx = useRef<HTMLDivElement>(null)
  const nodes = useRef<(HTMLElement | null)[]>([])
  const releases = useRef<number[]>([])

  useEffect(() => {
    const timers = releases.current
    return () => timers.forEach((timer) => window.clearTimeout(timer))
  }, [])

  const register = useCallback((index: number, node: HTMLElement | null) => {
    nodes.current[index] = node
  }, [])
  /** Où est ce nœud dans l'arène, qui commence sous la barre du site en ligne. */
  const within = useCallback((node: Element | null | undefined): DOMRect | null => {
    if (!node || !root.current) return null
    const { left, top } = root.current.getBoundingClientRect()
    const r = node.getBoundingClientRect()
    return new DOMRect(r.left - left, r.top - top, r.width, r.height)
  }, [])
  const rect = useCallback((seat: number) => within(nodes.current[seat]), [within])
  const centre = useCallback((): Point => {
    const r = within(root.current?.querySelector('.rf-scene'))
    return r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : { x: window.innerWidth / 2, y: window.innerHeight / 2 }
  }, [within])

  const hop = useCallback(
    (seat: number, height = 1) => {
      if (calm) return
      nodes.current[seat]?.querySelector('.rf-stand')?.animate(
        [
          { transform: 'none' },
          { transform: `translateY(${-26 * height}%) rotate(-5deg)`, offset: 0.4 },
          { transform: 'translateY(0) scale(1.05,.94)', offset: 0.8 },
          { transform: 'none' },
        ],
        { duration: 460, easing: 'ease-out' }
      )
    },
    [calm]
  )
  /** Le bouton s'enfonce et le pion s'écrase : le même geste pour le joueur et pour un bot. */
  const sink = useCallback(
    (seat: number) => {
      const node = nodes.current[seat]
      if (!node) return
      node.dataset.pressed = ''
      window.clearTimeout(releases.current[seat])
      releases.current[seat] = window.setTimeout(() => delete node.dataset.pressed, PRESS_MS)
      if (calm) return
      node.querySelector('.rf-pawn')?.animate(
        [{ transform: 'scale(1.1,.86)' }, { transform: 'translateY(-16%) scale(.95,1.07)', offset: 0.45 }, { transform: 'none' }],
        { duration: 230, easing: 'ease-out' }
      )
    },
    [calm]
  )
  const blast = useCallback(
    (kind: keyof typeof BLASTS, at: Point) => {
      if (!calm && fx.current) burst(fx.current, at, BLASTS[kind].colors, BLASTS[kind].count)
    },
    [calm]
  )

  /** Ce qu'une transition du moteur fait entendre et voir. */
  const react = useCallback(
    (events: readonly RafaleEvent[]) => {
      const blown = events.some((event) => event.t === 'boom' || event.t === 'pop')
      for (const event of events) {
        const sound = EVENT_SOUNDS[event.t]
        if (sound && !(event.t === 'bad' && blown) && (!atTable || TABLE_SOUNDS.has(event.t))) playGameSound(sound)
        switch (event.t) {
          case 'press':
            sink(event.seat)
            break
          case 'ready':
          case 'good':
            hop(event.seat)
            if (event.seat > 0) playSeatNote(event.seat)
            break
          case 'catch':
            playSeatNote(event.seat)
            if (event.seat === 0) vibrate(20)
            break
          case 'signal':
            setFlash((n) => n + 1)
            vibrate(20)
            break
          case 'boom':
            vibrate([60, 30, 90])
            break
          case 'pop':
            vibrate([40, 20, 80])
            blast('balloon', centre())
            break
          case 'verdict':
            if (!atTable) playGameSound(event.good ? 'correct' : 'skip')
            break
        }
      }
    },
    [atTable, hop, sink, blast, centre]
  )

  return { root, fx, calm, flash, register, rect, centre, hop, sink, blast, react }
}
