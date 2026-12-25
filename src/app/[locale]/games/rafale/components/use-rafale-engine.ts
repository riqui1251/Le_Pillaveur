"use client"

import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { playSeatNote } from '@/lib/sound/game-sounds'
import {
  finishRafale,
  tapRafale,
  tickRafale,
  type RafaleEvent,
  type RafalePhase,
  type RafaleState,
  type RafaleStep,
} from '@/lib/rafale/engine'
import type { MiniMeasure } from '@/lib/rafale/mini'
import type { Point } from './fx'
import { vibrate, type ArenaBody } from './use-arena-body'
import { eventTime } from './use-arena-input'

/** Événements d'un toucher qui ont leur propre bruit : la note du pion se tait. */
const LOUD: ReadonlySet<RafaleEvent['t']> = new Set(['pass', 'pump', 'pop', 'boom', 'bad'])

/** Le moteur au rythme de l'écran : un pas par image, et le doigt du joueur entre deux. */
export function useRafaleEngine({
  open,
  until,
  body: { react, blast, sink },
  place,
  onFrame,
  onOver,
}: {
  /** L'état de départ, lu une seule fois. */
  open: () => RafaleState
  /** La phase où la boucle s'arrête. */
  until: RafalePhase
  body: ArenaBody
  /** Où la patate explose, quand elle fait partie de la manche. */
  place?: (seat: number) => Point
  onFrame?: (state: RafaleState, at: number) => void
  onOver: (state: RafaleState) => void
}) {
  const [state, setState] = useState<RafaleState>(open)
  /** L'état vrai : deux touchers dans la même image se suivent sans attendre un rendu. */
  const live = useRef(state)
  const over = useRef(false)

  const play = useCallback(
    (step: RafaleStep, inFrame = false) => {
      if (step.state !== live.current) {
        live.current = step.state
        // Dans l'image en cours : un signal peint une image plus tard fausserait toutes les réactions.
        if (inFrame) flushSync(() => setState(step.state))
        else setState(step.state)
      }
      react(step.events)
      const { round } = step.state
      if (place && round?.id === 'patate' && step.events.some((event) => event.t === 'boom')) blast('potato', place(round.boomed ?? 0))
    },
    [react, blast, place]
  )

  useEffect(() => {
    let frame = 0
    const loop = () => {
      const at = performance.now()
      const step = tickRafale(live.current, at)
      if (step.state !== live.current) play(step, true)
      onFrame?.(live.current, at)
      if (live.current.phase !== until) frame = requestAnimationFrame(loop)
      else if (!over.current) {
        over.current = true
        onOver(live.current)
      }
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [play, until, onFrame, onOver])

  const press = useCallback(
    (at: number) => {
      sink(0)
      const step = tapRafale(live.current, at)
      if (step.state === live.current) return
      vibrate(12)
      if (!step.events.some((event) => LOUD.has(event.t))) playSeatNote(0)
      play(step)
    },
    [sink, play]
  )
  /** Le gros bouton du Doigt du Destin : il ne passe pas par le pion. */
  const onPoke = useCallback((timeStamp: number) => play(tapRafale(live.current, eventTime(timeStamp))), [play])
  /** Une manche dessinée a rendu sa mesure. */
  const onFinish = useCallback((measure: MiniMeasure) => play(finishRafale(live.current, measure, performance.now())), [play])

  return { state, live, play, press, onPoke, onFinish }
}
