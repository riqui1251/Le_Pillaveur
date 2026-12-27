import { describe, expect, it } from 'vitest'
import { BOT_PERSONAS } from '@/lib/online/bot-personas'
import { PAWN_SLOTS, PAWN_STYLES, findPawnPiece } from '@/lib/pawns/catalog'
import { RAFALE_BOTS, RAFALE_BOT_PAWNS, rafaleBots, rafalePace } from './bots'

const SEEDS = Array.from({ length: 300 }, (_, i) => `graine ${i}`)

describe('les bots de La Rafale', () => {
  it('sont trois par série : un vif, un posé, un lent, jamais deux fois le même', () => {
    for (const seed of SEEDS) {
      const bots = rafaleBots(seed)
      expect(bots).toHaveLength(RAFALE_BOTS)
      expect(bots.map((bot) => bot.pace).sort()).toEqual(['fast', 'medium', 'slow'])
      expect(new Set(bots.map((bot) => bot.name)).size).toBe(RAFALE_BOTS)
    }
  })

  it('sont les mêmes pour le téléphone et pour le serveur, et changent d’une série à l’autre', () => {
    expect(rafaleBots('abc')).toEqual(rafaleBots('abc'))
    const tables = new Set(SEEDS.map((seed) => rafaleBots(seed).map((bot) => bot.name).join(' ')))
    expect(tables.size).toBeGreaterThan(100)
  })

  it('le vif ne s’assoit pas toujours à la même place', () => {
    expect(new Set(SEEDS.map((seed) => rafaleBots(seed).findIndex((bot) => bot.pace === 'fast'))).size).toBe(RAFALE_BOTS)
  })

  it('chaque personnage du site peut s’asseoir, avec un pion à lui', () => {
    const seen = new Set(SEEDS.flatMap((seed) => rafaleBots(seed).map((bot) => bot.name)))
    expect([...seen].sort()).toEqual(BOT_PERSONAS.map((persona) => persona.name).sort())
    expect(Object.keys(RAFALE_BOT_PAWNS).sort()).toEqual(BOT_PERSONAS.map((persona) => persona.name).sort())
    expect(new Set(Object.values(RAFALE_BOT_PAWNS).map((look) => JSON.stringify(look))).size).toBe(BOT_PERSONAS.length)
  })

  it('portent chacun un style de pion différent, jamais toujours le même pour un personnage', () => {
    const styles = new Map<string, Set<string>>()
    for (const seed of SEEDS) {
      const bots = rafaleBots(seed)
      expect(new Set(bots.map((bot) => bot.look.style))).toEqual(new Set(PAWN_STYLES))
      for (const { name, look } of bots) {
        styles.set(name, (styles.get(name) ?? new Set()).add(look.style))
        expect({ ...look, style: '' }, name).toEqual({ ...RAFALE_BOT_PAWNS[name], style: '' })
      }
    }
    expect([...styles.values()].every((seen) => seen.size === PAWN_STYLES.length)).toBe(true)
  })

  it('leurs pions n’utilisent que des pièces du catalogue', () => {
    for (const [name, look] of Object.entries(RAFALE_BOT_PAWNS)) {
      for (const slot of PAWN_SLOTS) expect(findPawnPiece(slot, look[slot]), `${name}, ${slot} : ${look[slot]}`).toBeTruthy()
    }
  })

  it('gardent le tempérament qu’on leur connaît en ligne', () => {
    const paces = Object.fromEntries(BOT_PERSONAS.map((persona) => [persona.name, rafalePace(persona.tempoMinMs)]))
    expect(paces).toMatchObject({ Dédé: 'fast', Marcel: 'medium', Huguette: 'slow' })
  })
})
