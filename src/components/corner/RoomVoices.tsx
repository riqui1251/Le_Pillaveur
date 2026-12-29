"use client"

import { useMemo, type ReactNode } from 'react'
import { usePawnTop } from '@/hooks/usePawnImage'
import type { RoomGeometry } from '@/lib/corner/geometry'
import { speechBox, type SpeechBox, type SpeechSpot } from '@/lib/corner/speech'
import type { PawnLook } from '@/lib/pawns/look'
import { PAWN_FEET } from './PosedPawn'
import { SpeechBubble } from './SpeechBubble'

export type RoomVoice = {
  /** Change à chaque prise de parole : la bulle repart. */
  key: string | number
  text: string
  /** Celui qui parle : la bulle se pose sur sa tête, chapeau compris. */
  look: PawnLook
  /** Seul au comptoir, à deux (soi à gauche, l'hôte à droite), ou à telle place de l'étagère. */
  from: 'counter' | 'self' | 'host' | { shelf: number }
  /** En grandes capitales, quand on règle ce qu'il dit. */
  loud?: boolean
  delay?: number
}

const EDGE = 6
/** Sous l'enseigne. */
const CEILING = 70
/** De la pointe d'une bulle au sommet de la tête. */
const GAP = { counter: 21, shelf: 18 }
/** Un voisin d'étagère : son pion fait 78 de haut dans une case de 80. */
const PERSON = { inset: 2, scale: 78 / 142, middle: 28 }
/** Hauteur d'une petite bulle : en dessous, deux bulles se gênent. */
const SMALL = 38
/** En grand : le haut de la bulle, et la hauteur de deux lignes (tant qu'elles tiennent dessous, la lampe reste à voir). */
const LOUD = { ceiling: 76, lines: 114 }

/** Du milieu de la pièce au bord de chaque flèche : la grande bulle tient entre les deux. */
export const arrowReach = (geo: RoomGeometry) => Math.min(143, geo.cx - 52)

function spotOf(geo: RoomGeometry, { from, loud }: RoomVoice, top: number, beside?: SpeechBox): SpeechSpot {
  const free = { left: EDGE, right: geo.w - EDGE, top: CEILING }
  let spot: SpeechSpot
  if (typeof from === 'object') {
    const shelf = geo.shelf ?? { people: geo.speech, places: [] }
    spot = {
      ...free,
      cx: (shelf.places[from.shelf] ?? geo.cx) + PERSON.middle,
      bottom: shelf.people + PERSON.inset + (top + 12) * PERSON.scale - GAP.shelf,
      max: 20,
      place: 130,
    }
  } else {
    const duo = from !== 'counter'
    const bottom = geo.pawn.feet - ((PAWN_FEET - top) * (duo ? geo.pair.width : geo.pawn.width)) / 100 - GAP.counter
    const reach = arrowReach(geo) - 2
    spot = {
      ...free,
      ...(loud && { left: geo.cx - reach, right: geo.cx + reach }),
      cx: duo ? geo.pair[from] : geo.cx,
      bottom,
      top: loud ? Math.max(LOUD.ceiling, Math.min(geo.light + 4, bottom - LOUD.lines)) : CEILING,
      max: loud ? 46 : 27,
      place: loud ? 238 : duo ? 170 : 250,
      capitals: loud,
    }
  }
  if (!beside || beside.bottom <= spot.bottom - SMALL) return spot
  // La seconde se glisse à côté de la première, jamais dessous.
  return spot.cx < beside.left + beside.width / 2 ? { ...spot, right: beside.left - 5 } : { ...spot, left: beside.left + beside.width + 5 }
}

function Voice({ geo, voice, beside, children }: { geo: RoomGeometry; voice: RoomVoice; beside?: SpeechBox; children?: (box: SpeechBox) => ReactNode }) {
  const top = usePawnTop(voice.look)
  const box = useMemo(() => speechBox(voice.text, spotOf(geo, voice, top, beside)), [geo, voice, top, beside])
  return (
    <>
      <SpeechBubble key={voice.key} box={box} delay={voice.delay} />
      {children?.(box)}
    </>
  )
}

/** Ce qui se dit dans la pièce : quelqu'un, puis celui qui lui répond. `children` : ce qui se pose autour de la première bulle. */
export function RoomVoices({ geo, voices, children }: { geo: RoomGeometry; voices: readonly RoomVoice[]; children?: (box: SpeechBox) => ReactNode }) {
  const [first, second] = voices
  return (
    <>
      <p role="status" className="sr-only">
        {voices.map((voice) => voice.text).join(' ')}
      </p>
      {first && (
        <Voice geo={geo} voice={first}>
          {(box) => (
            <>
              {second && <Voice geo={geo} voice={second} beside={box} />}
              {children?.(box)}
            </>
          )}
        </Voice>
      )}
    </>
  )
}
