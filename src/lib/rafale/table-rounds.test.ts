import { describe, expect, it } from 'vitest'
import { createRng } from '@/lib/petit-buveur/rng'
import { BOT_PERSONAS } from '@/lib/online/bot-personas'
import { MINI_OPENERS } from './mini/ids'
import { RAFALE_ROUND_IDS, drawTableRound, rafalePlayMs, rafaleTableOrder, type RafaleTableRoundId } from './rounds'
import { parseRafaleMeasure, rafaleRoundPoints } from './solo'
import { rafaleBotMeasure, rafaleDrinkers, rafaleMeasureLabel, rafaleSeatPace } from './table-rounds'

const TABLE_IDS = RAFALE_ROUND_IDS.filter((id): id is RafaleTableRoundId => id !== 'patate')
const SEEDS = Array.from({ length: 120 }, (_, i) => `graine ${i}`)
const PACES = ['fast', 'medium', 'slow'] as const

describe('manches d’une table', () => {
  it('n’ouvre jamais sur la patate, ni sur un piège', () => {
    const openers = new Set(SEEDS.map((seed) => rafaleTableOrder(seed)[0]))
    expect([...openers].sort()).toEqual([...MINI_OPENERS].sort())
  })

  it('se tirent sans bots dans le plan', () => {
    for (const seed of SEEDS) {
      expect(drawTableRound('degaine', 0, seed)).toMatchObject({ bots: [] })
      expect(drawTableRound('coups', 0, seed)).toMatchObject({ bots: [] })
      expect(drawTableRound('ballon', 0, seed)).toMatchObject({ schedule: [] })
    }
  })

  it('durent quelques secondes, douze au plus', () => {
    for (const seed of SEEDS) {
      for (const id of TABLE_IDS) {
        const ms = rafalePlayMs(drawTableRound(id, 0, seed))
        expect(ms, id).toBeGreaterThan(2_000)
        expect(ms, id).toBeLessThan(12_500)
      }
    }
  })
})

describe('bots', () => {
  it('font des mesures qu’un téléphone aurait pu envoyer', () => {
    for (const seed of SEEDS) {
      for (const id of TABLE_IDS) {
        const plan = drawTableRound(id, 3, seed)
        for (const pace of PACES) {
          const measure = rafaleBotMeasure(plan, pace, createRng(`${seed}:${id}:${pace}`))
          expect(parseRafaleMeasure(plan, JSON.parse(JSON.stringify(measure))), `${id} ${JSON.stringify(measure)}`).toEqual(measure)
        }
      }
    }
  })

  it('se laissent battre : ni imbattables, ni figurants', () => {
    for (const id of TABLE_IDS) {
      const points = SEEDS.flatMap((seed) =>
        PACES.map((pace) => {
          const plan = drawTableRound(id, 3, seed)
          return rafaleRoundPoints(plan, rafaleBotMeasure(plan, pace, createRng(`${seed}:${id}:${pace}`)))
        })
      )
      const mean = points.reduce((sum, n) => sum + n, 0) / points.length
      expect(mean, id).toBeGreaterThan(30)
      expect(mean, id).toBeLessThan(92)
    }
  })

  it('jouent selon leur personnage, un remplaçant moyennement', () => {
    expect(new Set(BOT_PERSONAS.map((persona) => rafaleSeatPace(persona.name)))).toEqual(new Set(PACES))
    expect(rafaleSeatPace('Zoé du 42')).toBe('medium')
  })
})

describe('étiquettes', () => {
  it('distinguent trop tôt et trop tard', () => {
    const plan = drawTableRound('degaine', 0, 'x')
    expect(rafaleMeasureLabel(plan, { id: 'degaine', rt: null })).toEqual({ t: 'early' })
    expect(rafaleMeasureLabel(plan, { id: 'degaine', rt: null, late: true })).toEqual({ t: 'late' })
    expect(rafaleMeasureLabel(plan, { id: 'degaine', rt: 240 })).toEqual({ t: 'seconds', ms: 240 })
  })

  it('disent ce que chacun a fait', () => {
    const race = drawTableRound('coups', 0, 'x')
    expect(rafaleMeasureLabel(race, { id: 'coups', taps: 12, ms: null })).toEqual({ t: 'of', n: 12, goal: 20 })
    expect(rafaleMeasureLabel(race, { id: 'coups', taps: 20, ms: 3_100 })).toEqual({ t: 'seconds', ms: 3_100 })
    const balloon = drawTableRound('ballon', 0, 'x')
    expect(rafaleMeasureLabel(balloon, { id: 'ballon', pumps: 9, popped: true })).toEqual({ t: 'pop' })
    expect(rafaleMeasureLabel(balloon, { id: 'ballon', pumps: 0, popped: false })).toEqual({ t: 'none' })
    const cards = drawTableRound('hilo', 0, 'x')
    const up = cards.id === 'hilo' && cards.next.rank > cards.card.rank
    expect(rafaleMeasureLabel(cards, { id: 'hilo', up })).toEqual({ t: 'right' })
    expect(rafaleMeasureLabel(cards, { id: 'hilo', up: !up })).toEqual({ t: 'wrong' })
  })
})

describe('qui boit', () => {
  const rows = (...points: number[]) => points.map((n, i) => ({ id: `p${i + 1}`, points: n }))

  it('le dernier, et tous ceux qui ont fait aussi mal que lui', () => {
    expect(rafaleDrinkers(rows(80, 40, 60))).toEqual(['p2'])
    expect(rafaleDrinkers(rows(100, 0, 0, 100))).toEqual(['p2', 'p3'])
  })

  it('personne quand toute la table a réussi pareil, toute la table quand personne n’a rien marqué', () => {
    expect(rafaleDrinkers(rows(100, 100, 100))).toEqual([])
    expect(rafaleDrinkers(rows(0, 0, 0))).toEqual(['p1', 'p2', 'p3'])
  })

  it('personne si un seul a répondu', () => {
    expect(rafaleDrinkers(rows(0))).toEqual([])
    expect(rafaleDrinkers([])).toEqual([])
  })
})
