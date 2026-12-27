"use client"

import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import type { Player } from '@/lib/players'
import { PlayerCoaster } from '@/components/ui/PlayerCoaster'
import { assignLanes, scalePosition, type VdnScale } from '@/lib/vue-de-nez/engine'
import { cn } from '@/lib/utils'

export type RulerTone = 'win' | 'lose' | null

export type RulerMarker = {
  id: string
  value: number
  /** Valeur courte déjà formatée (« 1,2 M »). */
  label: string
  player: Pick<Player, 'name'> & { preferences?: Player['preferences'] }
  /** Jeton tout fait (portrait de bot, icône de compte en ligne) à la place de l'icône du joueur local. */
  avatar?: ReactNode
  tone: RulerTone
}

/** Hauteur d'une rangée de marqueurs : valeur (20 px) + jeton (40 px) + air. */
const LANE_PX = 62
const STEM_PX = 12
/** Écart minimal (fraction de la règle) entre deux marqueurs d'une même rangée, ~50 px sur un téléphone. */
const MIN_GAP = 0.17
const MAX_LANES = 4
const BELOW_AXIS_PX = 62
/** Place (fraction de la règle) qu'occupe la moitié d'une borne comme « 1,2 M ». */
const EDGE_LABEL_ROOM = 0.1

const TONE_LABEL: Record<'win' | 'lose' | 'none', string> = {
  win: 'text-ink',
  lose: 'text-red-300',
  none: 'text-ink',
}

const TONE_DISC: Record<'win' | 'lose' | 'none', string> = {
  win: 'border-line bg-gold text-coal',
  lose: 'border-suit-red bg-sheet',
  none: 'border-line bg-sheet',
}

const DISC = 'mt-0.5 flex h-10 w-10 items-center justify-center rounded-full border-[3px] leading-none'

/**
 * Règle graduée de la révélation : les estimations s'y posent une à une
 * (`shownCount`), puis le drapeau or de la réponse tombe. Décorative pour un
 * lecteur d'écran : la liste des résultats dit la même chose en texte.
 */
export function VdnRuler({
  scale,
  markers,
  shownCount,
  answer,
  startLabel,
  endLabel,
  reduceMotion,
}: {
  scale: VdnScale
  markers: RulerMarker[]
  shownCount: number
  /** null tant que la réponse n'est pas tombée : elle n'est pas dans le DOM avant. */
  answer: { value: number; label: string } | null
  startLabel: string
  endLabel: string
  reduceMotion: boolean
}) {
  const positions = markers.map(m => scalePosition(scale, m.value))
  const lanes = assignLanes(positions, MIN_GAP, MAX_LANES)
  const laneCount = lanes.reduce((max, lane) => Math.max(max, lane + 1), 1)
  const axisTop = laneCount * LANE_PX + STEM_PX
  const height = axisTop + BELOW_AXIS_PX
  const answerX = answer ? scalePosition(scale, answer.value) : 0
  // Près d'un bord, l'étiquette de la réponse se décale vers l'intérieur ; la hampe, elle, reste juste.
  const answerShift = answerX < 0.12 ? 12 : answerX > 0.88 ? 88 : 50
  // La hampe de la réponse barrerait la borne voisine : la réponse, affichée juste dessous, la remplace.
  const showStart = !answer || answerX >= EDGE_LABEL_ROOM
  const showEnd = !answer || answerX <= 1 - EDGE_LABEL_ROOM

  return (
    <div aria-hidden className="relative mx-8" style={{ height }}>
      <div className="absolute inset-x-0 h-1 rounded-full bg-line" style={{ top: axisTop - 2 }} />
      {scale.ticks.map(tick => (
        <span
          key={tick}
          className="absolute h-3 w-0.5 -translate-x-1/2 rounded-full bg-line"
          style={{ left: `${scalePosition(scale, tick) * 100}%`, top: axisTop - 6 }}
        />
      ))}
      {showStart && (
        <span className="absolute -translate-x-1/2 whitespace-nowrap text-[15px] font-semibold tabular-nums" style={{ left: 0, top: axisTop + 8 }}>
          {startLabel}
        </span>
      )}
      {showEnd && (
        <span className="absolute translate-x-1/2 whitespace-nowrap text-[15px] font-semibold tabular-nums" style={{ right: 0, top: axisTop + 8 }}>
          {endLabel}
        </span>
      )}

      {markers.map((marker, i) => {
        if (i >= shownCount) return null
        const tone = answer ? (marker.tone ?? 'none') : 'none'
        return (
          <div
            key={marker.id}
            className="absolute -translate-x-1/2"
            // Les rangées basses passent devant : la hampe d'un marqueur haut ne barre pas leur valeur.
            style={{ left: `${positions[i] * 100}%`, bottom: height - axisTop, zIndex: MAX_LANES - lanes[i] }}
          >
            <motion.div
              className="flex flex-col items-center"
              initial={reduceMotion ? false : { opacity: 0, y: -16, scale: 0.6 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 26 }}
            >
              <span className={cn('whitespace-nowrap rounded bg-sheet px-1 font-poster text-[22px] leading-[0.9] tabular-nums', TONE_LABEL[tone])}>
                {marker.label}
              </span>
              <span className={cn(DISC, 'text-[18px]', TONE_DISC[tone])}>
                {marker.avatar ?? <PlayerCoaster player={marker.player} className="h-7 w-7 text-base" />}
              </span>
              <span className="w-0.5 bg-line" style={{ height: STEM_PX - 2 + lanes[i] * LANE_PX }} />
            </motion.div>
          </div>
        )
      })}

      {answer && (
        <div className="absolute" style={{ left: `${answerX * 100}%`, top: axisTop }}>
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: -30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 16 }}
          >
            <span className="absolute left-0 top-0 h-7 w-1 -translate-x-1/2 bg-line" />
            <span
              className="absolute top-7 whitespace-nowrap rounded-lg border-2 border-coal bg-gold px-2 py-0.5 font-poster text-[26px] leading-none tabular-nums text-coal"
              style={{ transform: `translateX(-${answerShift}%)` }}
            >
              {answer.label}
            </span>
          </motion.div>
        </div>
      )}
    </div>
  )
}
