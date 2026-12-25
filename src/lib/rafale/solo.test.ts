import { describe, expect, it } from 'vitest'
import { isMiniPlan, miniIdle } from './mini'
import { soloPlans, type RafalePlan } from './rounds'
import {
  minimumSoloMs,
  parseRafaleMeasure,
  parseRafaleMeasures,
  rafaleBotsAhead,
  reactionPoints,
  rafaleRoundPoints,
  soloTotal,
  type RafaleMeasure,
} from './solo'

const HILO: RafalePlan = { id: 'hilo', card: { rank: 6, suit: 'club' }, next: { rank: 9, suit: 'heart' }, durationMs: 3000 }
const BALLON: RafalePlan = {
  id: 'ballon',
  limit: 20,
  schedule: Array.from({ length: 20 }, (_, i) => ({ seat: 1 + (i % 3), ms: 350 * (i + 1) })),
}
const PILE: RafalePlan = { id: 'pile', seconds: 5 }
const COUPS: RafalePlan = { id: 'coups', goal: 20, bots: [3000, 4000, 5000] }
const DEGAINE: RafalePlan = {
  id: 'degaine',
  decoys: [{ word: 'decoy1', ms: 800 }],
  bots: [
    { rt: 300, fooledAt: null },
    { rt: 500, fooledAt: 400 },
    { rt: 400, fooledAt: null },
  ],
}
const TROIS: RafalePlan = {
  id: 'trois',
  decoys: [{ roll: { dice: [1, 2], tilt: [0, 0] }, ms: 700 }],
  target: { dice: [3, 1], tilt: [0, 0] },
}
const PATATE: RafalePlan = { id: 'patate', fuseMs: 7000, route: [1, 0, 2, 0, 3, 0], botHolds: [400, 0, 400, 0, 400, 0] }
const COMPTE: RafalePlan = {
  id: 'compte',
  showMs: 1500,
  glasses: Array.from({ length: 6 }, (_, i) => ({ x: 12 + i * 10, y: 20, tilt: 0 })),
}
const RIEN: RafalePlan = { id: 'rien', temptations: ['hurry', 'free', 'press', 'won'], stepMs: 1000 }

describe('points d’une manche', () => {
  it('Monsieur 3 : cent points à 150 ms, jamais plus', () => {
    expect([100, 150, 250, 400, 640, 1700].map(reactionPoints)).toEqual([100, 100, 80, 50, 5, 5])
    expect(rafaleRoundPoints(TROIS, { id: 'trois', rt: 250 })).toBe(80)
    expect(rafaleRoundPoints(TROIS, { id: 'trois', rt: null })).toBe(0)
  })

  it('Dégaine : pareil, moins dix points par bot plus rapide, sans compter celui qui s’est fait avoir', () => {
    const points = (rt: number | null) => rafaleRoundPoints(DEGAINE, { id: 'degaine', rt })
    expect(points(250)).toBe(80)
    expect(points(300)).toBe(70)
    expect(points(350)).toBe(50)
    expect(points(450)).toBe(20)
    expect(points(900)).toBe(5)
    expect(points(null)).toBe(0)
    expect(rafaleBotsAhead(DEGAINE, { id: 'degaine', rt: 1_000 })).toEqual([1, 3])
  })

  it('à temps affiché égal, le joueur passe devant : ni Dégaine ni la course ne se perdent au millième', () => {
    const drawn = [300, 304, 305].map((rt) => rafaleBotsAhead(DEGAINE, { id: 'degaine', rt }))
    expect(drawn).toEqual([[], [], [1]])
    const raced = [3_004, 3_005].map((ms) => rafaleBotsAhead(COUPS, { id: 'coups', taps: 20, ms }))
    expect(raced).toEqual([[], [1]])
  })

  it('Pile Poil : cent points à deux centièmes près, zéro au-delà d’une seconde et quelque', () => {
    const points = (at: number | null) => rafaleRoundPoints(PILE, { id: 'pile', at })
    expect([5000, 5020, 4980, 5200, 4500, 6200].map(points)).toEqual([100, 100, 100, 84, 57, 0])
    expect(points(null)).toBe(0)
  })

  it('Patate : moins on la garde, plus ça paie ; trop tôt coûte dix points, l’explosion prend tout', () => {
    const points = (holds: number[], early = 0, boom = false) => rafaleRoundPoints(PATATE, { id: 'patate', holds, early, boom })
    expect(points([0, 60, 90])).toBe(100)
    expect(points([200, 200])).toBe(72)
    expect(points([200, 400])).toBe(52)
    expect(points([900])).toBe(10)
    expect(points([200, 200], 2)).toBe(52)
    expect(points([900], 3)).toBe(0)
    expect(points([100, 100], 0, true)).toBe(0)
  })

  it('Ballon : sept coups sur dix valent cent points, zéro s’il éclate sur le joueur', () => {
    const points = (pumps: number, popped = false) => rafaleRoundPoints(BALLON, { id: 'ballon', pumps, popped })
    expect([0, 7, 14, 19].map((n) => points(n))).toEqual([0, 50, 100, 100])
    expect(points(15, true)).toBe(0)
  })

  it('Hi-Lo, Doigt du Destin, Vue de Nez', () => {
    expect(rafaleRoundPoints(HILO, { id: 'hilo', up: true })).toBe(100)
    expect(rafaleRoundPoints(HILO, { id: 'hilo', up: false })).toBe(0)
    expect(rafaleRoundPoints(RIEN, { id: 'rien', touched: false })).toBe(100)
    expect(rafaleRoundPoints(RIEN, { id: 'rien', touched: true })).toBe(0)
    expect([6, 5, 8, 9, 0].map((taps) => rafaleRoundPoints(COMPTE, { id: 'compte', taps }))).toEqual([100, 65, 30, 0, 0])
  })

  it('Course : le temps quand on finit, une part de quarante points sinon, moins dix par bot déjà arrivé', () => {
    expect(rafaleRoundPoints(COUPS, { id: 'coups', taps: 20, ms: 1700 })).toBe(100)
    expect(rafaleRoundPoints(COUPS, { id: 'coups', taps: 20, ms: 3000 })).toBe(66)
    expect(rafaleRoundPoints(COUPS, { id: 'coups', taps: 20, ms: 3500 })).toBe(42)
    expect(rafaleRoundPoints(COUPS, { id: 'coups', taps: 20, ms: 5500 })).toBe(5)
    expect(rafaleRoundPoints(COUPS, { id: 'coups', taps: 19, ms: null })).toBe(8)
    expect(rafaleRoundPoints(COUPS, { id: 'coups', taps: 5, ms: null })).toBe(0)
  })

  it('ne paie pas la mesure d’une autre manche', () => {
    expect(rafaleRoundPoints(HILO, { id: 'rien', touched: false })).toBe(0)
  })
})

describe('mesures reçues', () => {
  it('refuse ce qui ne peut pas sortir de la manche', () => {
    const potato = { id: 'patate', holds: [200], early: 0, boom: false }
    const refused: [RafalePlan, unknown][] = [
      [DEGAINE, { id: 'degaine', rt: 60 }],
      [DEGAINE, { id: 'degaine', rt: 1701 }],
      [DEGAINE, { id: 'degaine', rt: 200.5 }],
      [DEGAINE, { id: 'degaine' }],
      [DEGAINE, { id: 'trois', rt: 200 }],
      [PILE, { id: 'pile', at: 100 }],
      [PILE, { id: 'pile', at: 9000 }],
      [PATATE, { ...potato, holds: [] }],
      [PATATE, { ...potato, holds: [1, 2, 3, 4] }],
      [PATATE, { ...potato, holds: [-1] }],
      [PATATE, { ...potato, holds: [9_501] }],
      [PATATE, { ...potato, holds: [20.5] }],
      [PATATE, { ...potato, holds: 200 }],
      [PATATE, { ...potato, early: -1 }],
      [PATATE, { ...potato, early: 100 }],
      [PATATE, { ...potato, boom: 'non' }],
      [PATATE, { id: 'patate', held: 7000 }],
      [BALLON, { id: 'ballon', pumps: 21, popped: true }],
      [BALLON, { id: 'ballon', pumps: 0, popped: true }],
      [BALLON, { id: 'ballon', pumps: 20, popped: false }],
      [BALLON, { id: 'ballon', pumps: 5 }],
      [HILO, { id: 'hilo', up: 1 }],
      [RIEN, { id: 'rien', touched: 'non' }],
      [COMPTE, { id: 'compte', taps: 999 }],
      [COUPS, { id: 'coups', taps: 20, ms: null }],
      [COUPS, { id: 'coups', taps: 12, ms: 3000 }],
      [COUPS, { id: 'coups', taps: 20, ms: 300 }],
      [COUPS, null],
      [COUPS, 'coups'],
    ]
    for (const [plan, raw] of refused) expect(parseRafaleMeasure(plan, raw), JSON.stringify(raw)).toBeNull()
  })

  it('ne garde que les champs attendus', () => {
    expect(parseRafaleMeasure(HILO, { id: 'hilo', up: true, points: 100 })).toEqual({ id: 'hilo', up: true })
    expect(parseRafaleMeasure(PATATE, { id: 'patate', holds: [], early: 3, boom: true, points: 100 })).toEqual({
      id: 'patate',
      holds: [],
      early: 3,
      boom: true,
    })
  })

  it('exige les huit manches de la série, dans l’ordre', () => {
    const plans = soloPlans('2026-12-17', 'abc')
    const measures = plans.map(blank)
    expect(parseRafaleMeasures(plans, measures)).toEqual(measures)
    expect(parseRafaleMeasures(plans, measures.slice(1))).toBeNull()
    expect(parseRafaleMeasures(plans, [...measures].reverse())).toBeNull()
    expect(parseRafaleMeasures(plans, 'rien')).toBeNull()
  })
})

/** La pire série possible : rien touché, ou tout raté. */
function blank(plan: RafalePlan): RafaleMeasure {
  if (isMiniPlan(plan)) return miniIdle(plan)
  switch (plan.id) {
    case 'degaine':
    case 'trois':
      return { id: plan.id, rt: null }
    case 'pile':
      return { id: 'pile', at: null }
    case 'patate':
      return { id: 'patate', holds: [], early: 0, boom: true }
    case 'ballon':
      return { id: 'ballon', pumps: 0, popped: false }
    case 'hilo':
      return { id: 'hilo', up: false }
    case 'rien':
      return { id: 'rien', touched: true }
    case 'compte':
      return { id: 'compte', taps: 0 }
    case 'coups':
      return { id: 'coups', taps: 0, ms: null }
  }
}

describe('série complète', () => {
  it('additionne les huit manches', () => {
    const plans = soloPlans('2026-12-17', 'abc')
    const measures = plans.map(blank)
    expect(soloTotal(plans, measures)).toBe(plans.reduce((sum, plan, i) => sum + rafaleRoundPoints(plan, measures[i]), 0))
  })

  it('ne peut pas durer moins d’une trentaine de secondes, même tout raté', () => {
    for (const seed of ['a', 'b', 'c', 'd']) {
      const plans = soloPlans('2026-12-17', seed)
      expect(minimumSoloMs(plans, plans.map(blank))).toBeGreaterThan(30_000)
    }
  })

  it('compte le temps que les bots ont mis à faire éclater le ballon', () => {
    const at = (pumps: number, popped: boolean) => minimumSoloMs([BALLON], [{ id: 'ballon', pumps, popped }])
    expect(at(0, false) - at(12, false)).toBe(350 * 12)
    expect(at(12, true)).toBeLessThan(at(19, false))
  })
})
