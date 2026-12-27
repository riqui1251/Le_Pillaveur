import { describe, expect, it, vi } from 'vitest'
import { offlineMascotUrls } from './offline-mascots'

vi.mock('@/lib/moods/mascots', () => ({
  MASCOTS: {
    quiz: { front: '/_next/static/media/quiz-front.svg', back: '/_next/static/media/quiz-back.svg' },
    espion: { front: '/_next/static/media/espion-front.svg' },
  },
}))

describe('offlineMascotUrls', () => {
  it('liste chaque dessin, décors compris, et rien d’indéfini', () => {
    expect(offlineMascotUrls()).toEqual([
      '/_next/static/media/espion-front.svg',
      '/_next/static/media/quiz-back.svg',
      '/_next/static/media/quiz-front.svg',
    ])
  })
})
