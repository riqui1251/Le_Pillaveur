"use client"

import type { CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import rafaleBack from '@/lib/moods/art/rafale-back.svg'
import rafaleFront from '@/lib/moods/art/rafale-front.svg'
import { letteringWidth } from '@/lib/moods/lettering'
import handBack from './art/hand-back.svg'
import handFront from './art/hand-front.svg'
import libreBack from './art/libre-back.svg'
import libreFront from './art/libre-front.svg'
import soireeBack from './art/soiree-back.svg'
import soireeFront from './art/soiree-front.svg'
import { homeCards, type HomePick } from './home-choice'

type Drawing = { src: string }

const ART: Record<HomePick, { back: Drawing; front: Drawing }> = {
  soiree: { back: soireeBack, front: soireeFront },
  rafale: { back: rafaleBack, front: rafaleFront },
  libre: { back: libreBack, front: libreFront },
}

/** Où se tient une carte : devant, ou de dos derrière, d'un côté ou de l'autre. */
function placeOf(index: number, front: number, count: number): 'front' | 'left' | 'right' {
  const turn = (index - front + count) % count
  return turn === 0 ? 'front' : turn === 1 ? 'right' : 'left'
}

function useCardTitle(): (id: HomePick) => string {
  const t = useTranslations('soiree.home')
  return (id) => t(id === 'soiree' ? 'eyebrow' : `modes.${id}.title`)
}

type HandProps = { pick: HomePick; onPick: (pick: HomePick) => void; rafale: boolean }

/**
 * Les modes de jeu dans une main gantée : celui qu'on a choisi devant, de face,
 * les autres derrière, de dos. La Rafale, cachée depuis la Supervision, quitte
 * la main. Les cartes se touchent ; au clavier et au lecteur d'écran, ce sont
 * les noms (ModeNames) qui choisissent, les cartes ne font que les doubler.
 */
export function HandOfCards({ pick, onPick, gameCount, rafale }: HandProps & { gameCount: number }) {
  const t = useTranslations('soiree.home')
  const tGame = useTranslations('nav.pages.game')
  const titleOf = useCardTitle()
  const cards = homeCards(rafale)
  const subtitles: Record<HomePick, string> = {
    soiree: tGame('local'),
    rafale: t('modes.rafale.subtitle'),
    libre: t('modes.libre.subtitle', { count: gameCount }),
  }

  return (
    <div aria-hidden className="home-hand">
      {/* eslint-disable-next-line @next/next/no-img-element -- dessin SVG du dépôt, rien à optimiser */}
      <img src={handBack.src} alt="" draggable={false} className="home-glove" />
      {cards.map((id, index) => (
        <button
          key={id}
          type="button"
          tabIndex={-1}
          className="home-card"
          data-card={id}
          data-place={placeOf(index, cards.indexOf(pick), cards.length)}
          onClick={() => onPick(id)}
        >
          <span className="home-face">
            <span className="home-card-title" style={{ '--em': letteringWidth(titleOf(id), -0.02).toFixed(3) } as CSSProperties}>
              {titleOf(id)}
            </span>
            <span className="home-card-sub">{subtitles[id]}</span>
            <span className="home-figure">
              {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
              <img src={ART[id].back.src} alt="" draggable={false} />
              {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
              <img src={ART[id].front.src} alt="" draggable={false} />
            </span>
          </span>
        </button>
      ))}
      {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
      <img src={handFront.src} alt="" draggable={false} className="home-glove home-glove-front" />
    </div>
  )
}

/** Les noms des modes, toujours visibles : celui de devant prend la couleur de sa carte. */
export function ModeNames({ pick, onPick, rafale }: HandProps) {
  const t = useTranslations('soiree.home')
  const titleOf = useCardTitle()
  return (
    <div role="group" aria-label={t('modes.label')} className="home-names">
      {homeCards(rafale).map((id) => (
        <button key={id} type="button" data-card={id} aria-pressed={pick === id} onClick={() => onPick(id)}>
          {titleOf(id)}
        </button>
      ))}
    </div>
  )
}
