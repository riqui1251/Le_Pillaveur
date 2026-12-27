"use client"

import type { CSSProperties } from 'react'
import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { letteringWidth } from '@/lib/moods/lettering'
import handBack from './art/hand-back.svg'
import handFront from './art/hand-front.svg'
import libreBack from './art/libre-back.svg'
import libreFront from './art/libre-front.svg'
import soireeBack from './art/soiree-back.svg'
import soireeFront from './art/soiree-front.svg'
import type { HomePick } from './home-choice'

type Drawing = { src: string }

/** Largeur du personnage sur la carte, au téléphone puis à l'ordinateur (src/styles/home.css). */
const CARDS: Record<HomePick, { back: Drawing; front: Drawing; size: number; sizeLarge: number }> = {
  soiree: { back: soireeBack, front: soireeFront, size: 138, sizeLarge: 238 },
  libre: { back: libreBack, front: libreFront, size: 146, sizeLarge: 240 },
}

function Card({
  id,
  pressed,
  title,
  subtitle,
  onPress,
}: {
  id: HomePick
  pressed: boolean
  title: string
  subtitle: string
  onPress: () => void
}) {
  const { back, front, size, sizeLarge } = CARDS[id]
  return (
    <button type="button" className="home-card" data-card={id} aria-pressed={pressed} onClick={onPress}>
      <span className="home-face">
        <span className="home-card-title" style={{ '--em': letteringWidth(title, -0.02).toFixed(3) } as CSSProperties}>
          {title}
        </span>
        <span className="home-card-sub">{subtitle}</span>
        <span aria-hidden className="home-figure" style={{ '--size': size, '--size-lg': sizeLarge } as CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element -- dessin SVG du dépôt, rien à optimiser */}
          <img src={back.src} alt="" draggable={false} />
          {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
          <img src={front.src} alt="" draggable={false} />
        </span>
        <span aria-hidden className="home-tick">
          <Check className="h-[55%] w-[55%]" strokeWidth={4} />
        </span>
      </span>
    </button>
  )
}

/** Les deux portes de l'accueil : une main gantée tend deux cartes, on en tire une. */
export function HandOfCards({
  pick,
  onPick,
  gameCount,
}: {
  pick: HomePick | null
  onPick: (pick: HomePick) => void
  gameCount: number
}) {
  const t = useTranslations('soiree.home')
  const tGame = useTranslations('nav.pages.game')

  return (
    <div role="group" aria-label={t('modes.label')} className="home-hand" data-pick={pick ?? undefined}>
      <div className="home-fan">
        {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
        <img src={handBack.src} alt="" draggable={false} className="home-glove" />
        <Card id="soiree" pressed={pick === 'soiree'} title={t('eyebrow')} subtitle={tGame('local')} onPress={() => onPick('soiree')} />
        <Card
          id="libre"
          pressed={pick === 'libre'}
          title={t('modes.libre.title')}
          subtitle={t('modes.libre.subtitle', { count: gameCount })}
          onPress={() => onPick('libre')}
        />
        {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
        <img src={handFront.src} alt="" draggable={false} className="home-glove home-glove-front" />
      </div>
    </div>
  )
}
