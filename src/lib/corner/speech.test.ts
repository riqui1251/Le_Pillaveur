import { describe, expect, it } from 'vitest'
import { textWidth } from '@/lib/moods/lettering'
import { speechBox, type SpeechSpot } from './speech'

const spot = (over: Partial<SpeechSpot> = {}): SpeechSpot => ({ cx: 195, bottom: 210, left: 6, right: 384, top: 70, max: 27, place: 250, ...over })

describe('la bulle', () => {
  it('courte, elle tient sur une ligne ; plus longue, elle se partage', () => {
    expect(speechBox('Trop facile.', spot()).lines).toEqual(['Trop facile.'])
    expect(speechBox('Le hasard fait bien les choses.', spot()).lines).toEqual(['Le hasard fait', 'bien les choses.'])
    expect(speechBox('Trop facile.', spot()).size).toBe(27)
  })

  it('elle se coupe là où l’on respire', () => {
    const large = spot({ max: 46, place: 238, bottom: 250 })
    expect(speechBox('Ah ! Quand même.', large).lines).toEqual(['Ah\u00a0!', 'Quand même.'])
    expect(speechBox('Hein ? J’ai gagné ?', large).lines).toEqual(['Hein\u00a0?', 'J’ai gagné\u00a0?'])
    expect(speechBox('L’important, c’est de trinquer.', large).lines).toEqual(['L’important,', 'c’est de trinquer.'])
  })

  it('le signe final ne passe jamais seul à la ligne', () => {
    for (const text of ['Ah ! Quand même !', 'Vous avez une idée ?', 'Qui a pris ma place ?']) {
      for (const place of [80, 120, 180, 250]) {
        for (const line of speechBox(text, spot({ place, right: 6 + place + 40 })).lines) expect(line).not.toMatch(/^\s*[!?…]/)
      }
    }
  })

  it.each([
    ['au milieu', 195],
    ['contre le mur de gauche', 30],
    ['contre le mur de droite', 370],
  ])('%s : dans ses limites, sa pointe vers celui qui parle', (_cas, cx) => {
    const box = speechBox('Je vous ai laissés gagner.', spot({ cx }))
    expect(box.left).toBeGreaterThanOrEqual(6)
    expect(box.left + box.width).toBeLessThanOrEqual(384)
    expect(box.tail).toBeGreaterThanOrEqual(7)
    expect(box.tail + 38).toBeLessThanOrEqual(box.width)
    if (cx === 195) expect(Math.abs(box.left + box.tail + 15.5 - cx)).toBeLessThan(0.2)
  })

  it('le texte rentre dans la bulle, marges comprises', () => {
    for (const text of ['Zzz…', 'L’important, c’est de trinquer.', 'Aouuuuuuuh !', 'On dit pareil, j’adore.']) {
      const box = speechBox(text, spot({ max: 46, place: 238, capitals: false }))
      for (const line of box.lines) expect(textWidth(line) * box.size).toBeLessThanOrEqual(box.width - 2 * box.padding.x - 5)
    }
  })

  it('pièce basse : la bulle rapetisse, puis descend plutôt que de sortir par le haut', () => {
    const tight = speechBox('Le hasard fait bien les choses.', spot({ bottom: 130 }))
    expect(tight.size).toBeLessThan(27)
    expect(tight.bottom - tight.height).toBeGreaterThanOrEqual(70)
    const tiny = speechBox('Le hasard fait bien les choses.', spot({ bottom: 85 }))
    expect(tiny.size).toBeGreaterThanOrEqual(15)
    expect(tiny.bottom - tiny.height).toBeGreaterThanOrEqual(70)
  })
})
