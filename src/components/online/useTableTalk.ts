"use client"

import { useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useSpeech } from '@/components/corner/useSpeech'
import { useElementWidth } from '@/hooks/useElementSize'
import { onTableReaction } from '@/hooks/table-reactions'
import { tableTalk, type Head, type Saying, type TableTalk } from '@/lib/corner/table-talk'
import type { Voice } from '@/lib/corner/temperaments'
import type { PawnLook } from '@/lib/pawns/look'
import { pawnArtKey, pawnArtState, pawnChin, pawnTop } from '@/lib/pawns/render'

/** Quelqu'un à la table d'attente ; `name` : ce qu'un lecteur d'écran dit de lui. */
export type TableVoice = { id: string; name: string; look: PawnLook; voice: Voice }

/** Ce que la table montre : les bulles, et où la mesurer. */
export type SeatTalk = { sceneRef: RefObject<HTMLDivElement>; sayings: readonly Saying[] }

/** Les pions tombent sur la table avant d'ouvrir la bouche. */
const OPENING_MS = 750
/** Les places glissent, puis le nouveau venu parle. */
const NEWCOMER_MS = 600
/** Le haut du cadre d'un pion, dans les unités de son dessin. */
const FRAME_TOP = 12

const moves = (element: Element | null) => (element?.getAnimations?.().length ?? 0) > 0

/** Ce qui se dit autour de la table d'attente : chacun en arrivant, puis les réactions des joueurs. */
export function useTableTalk(roomId: string, voices: readonly TableVoice[], missing: number): { talk: SeatTalk; announced: { name: string; text: string } | null } {
  const speech = useSpeech()
  const [sceneRef, width] = useElementWidth()
  const [sayings, setSayings] = useState<readonly Saying[]>([])
  const [announced, setAnnounced] = useState<{ name: string; text: string } | null>(null)
  const latest = useRef({ voices, speech })
  useEffect(() => {
    latest.current = { voices, speech }
  })

  const director = useRef<TableTalk | null>(null)
  const known = useRef(new Set<string>())
  useEffect(() => {
    const talk = tableTalk({
      speakers: () => latest.current.voices,
      words: () => latest.current.speech,
      measure: () => {
        const scene = sceneRef.current
        if (!scene) return null
        const box = scene.getBoundingClientRect()
        const heads = new Map<string, Head>()
        for (const { id, look } of latest.current.voices) {
          const place = scene.querySelector(`[data-seat="${CSS.escape(id)}"]`)
          if (!place) continue
          const seat = place.getBoundingClientRect()
          const at = (y: number) => seat.top - box.top + ((y + FRAME_TOP) * seat.width) / 100
          heads.set(id, {
            cx: seat.left - box.left + seat.width / 2,
            top: at(pawnTop(look)),
            chin: at(pawnChin(look)),
            width: seat.width,
            busy: pawnArtState(pawnArtKey(look)) === 'waiting' || moves(place) || moves(place.querySelector('[data-pawn]')),
          })
        }
        return { width: box.width, heads }
      },
      show: setSayings,
    })
    director.current = talk
    known.current = new Set()
    const unsubscribe = onTableReaction(({ roomId: where, from, code }) => {
      if (where !== roomId) return
      talk.react(from, code)
      const { voices: here, speech: words } = latest.current
      const name = here.find((voice) => voice.id === from)?.name
      if (name) setAnnounced({ name, text: words.reaction(code) })
    })
    return () => {
      unsubscribe()
      talk.stop()
      setSayings([])
    }
  }, [roomId, sceneRef])

  const seated = JSON.stringify(voices.map((voice) => voice.id))
  useEffect(() => {
    if (width === 0) return
    const ids = JSON.parse(seated) as string[]
    const opening = known.current.size === 0
    const fresh = ids.filter((id) => !known.current.has(id))
    known.current = new Set(ids)
    director.current?.settle(fresh, opening ? OPENING_MS : NEWCOMER_MS)
  }, [seated, missing, width])

  const talk = useMemo(() => ({ sceneRef, sayings }), [sceneRef, sayings])
  return { talk, announced }
}
