"use client"

import { useTranslations } from 'next-intl'
import { Volume2, VolumeX } from 'lucide-react'
import { useGameSounds } from '@/hooks/useGameSounds'

export function SoundButton() {
  const t = useTranslations('games.rafale')
  const { muted, toggleMuted } = useGameSounds()
  return (
    <button type="button" className="rf-bar-button" onClick={toggleMuted} aria-label={t(muted ? 'arena.soundOn' : 'arena.soundOff')}>
      {muted ? <VolumeX aria-hidden size={20} /> : <Volume2 aria-hidden size={20} />}
    </button>
  )
}

/** Le titre ou les points, et une case par manche. `index` null : la première n'a pas commencé. */
export function Thread({ points, index, total, over = false }: { points: number; index: number | null; total: number; over?: boolean }) {
  const t = useTranslations('games.rafale')
  const mark = (i: number) => (index === null ? undefined : over || i < index ? 'done' : i === index ? 'now' : undefined)
  return (
    <div className="rf-thread">
      <b>{points > 0 ? t('solo.points', { points }) : t('title')}</b>
      <span className="rf-pips" role="img" aria-label={t('arena.progress', { current: Math.min((index ?? 0) + 1, total), total })}>
        {Array.from({ length: total }, (_, i) => (
          <i key={i} data-s={mark(i)} />
        ))}
      </span>
    </div>
  )
}
