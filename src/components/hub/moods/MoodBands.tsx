"use client"

import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import type { Mood, MoodId } from '@/lib/moods'
import { Mascot } from './Mascot'

/** Les six envies : une bande de couleur chacune, son mot en grand, son personnage qui se balance. */
export function MoodBands({
  moods,
  paused,
  onOpen,
}: {
  moods: readonly Mood[]
  /** Un écran les recouvre : inutile d'animer dessous. */
  paused: boolean
  onOpen: (id: MoodId, element: HTMLElement) => void
}) {
  const t = useTranslations('hub.moods')
  return (
    <ul
      data-tour="hub-moods"
      data-paused={paused || undefined}
      className="mood-bands"
    >
      {moods.map((mood, index) => (
        <li
          key={mood.id}
          data-mood={mood.id}
          className="mood-band"
          style={{ '--mood-color': mood.color, '--mood-ink': mood.ink, '--turn': index } as CSSProperties}
        >
          <button type="button" aria-haspopup="dialog" onClick={(event) => onOpen(mood.id, event.currentTarget)}>
            <span className="mood-name">{t(`names.${mood.id}`)}</span>
            <span className="mood-hint">{t(`hints.${mood.id}`)}</span>
            <Mascot id={mood.face} alone={mood.faceAlone} />
          </button>
        </li>
      ))}
    </ul>
  )
}
