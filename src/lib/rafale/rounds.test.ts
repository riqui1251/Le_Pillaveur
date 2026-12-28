import { describe, expect, it } from 'vitest'
import { createRng } from '@/lib/petit-buveur/rng'
import { rafaleBots } from './bots'
import { MINI_GESTURES, MINI_OPENERS, RAFALE_MINI_IDS, isMiniId } from './mini/ids'
import {
  BALLON_LAST_MS,
  COUPS_WINDOW_MS,
  PATATE_FIRST_FLIGHT_MS,
  PATATE_PASS_FLIGHT_MS,
  RAFALE_DECK_WEEKS,
  RAFALE_ROUNDS,
  RAFALE_ROUND_IDS,
  drawSoloRound,
  rafaleHasBots,
  rafaleOrder,
  rafaleSpeed,
  rafaleWeekOrder,
  soloPlans,
  type RafalePlan,
  type RafaleRoundId,
} from './rounds'

const planOf = <Id extends RafaleRoundId>(id: Id, seed: string, index = 0) =>
  drawSoloRound(id, index, seed) as Extract<RafalePlan, { id: Id }>

const SEEDS = Array.from({ length: 300 }, (_, i) => `graine ${i}`)
const LAST = RAFALE_ROUNDS - 1
/** Les jeudis à partir du 31/12/2026, premier jour d'un paquet. */
const thursday = (i: number) => new Date(Date.UTC(2026, 11, 31 + 7 * i)).toISOString().slice(0, 10)

describe('ordre des manches', () => {
  const orders = SEEDS.map((seed) => rafaleOrder(createRng(seed)))

  it('tire huit manches différentes : cinq mini-jeux, trois jeux du site, dont un au moins contre les bots', () => {
    for (const order of orders) {
      expect(order).toHaveLength(RAFALE_ROUNDS)
      expect(new Set(order).size).toBe(RAFALE_ROUNDS)
      expect(order.filter(isMiniId)).toHaveLength(5)
      expect(order.some(rafaleHasBots)).toBe(true)
    }
  })

  it('ouvre toujours sur un mini-jeu qui se comprend sans lire', () => {
    expect([...new Set(orders.map((order) => order[0]))].sort()).toEqual([...MINI_OPENERS].sort())
  })

  it('n’enchaîne jamais deux jeux du site, ni deux mini-jeux au même geste', () => {
    for (const order of orders) {
      const gestures = order.map((id) => (isMiniId(id) ? MINI_GESTURES[id] : 'site'))
      expect(gestures.filter((gesture, i) => gesture === gestures[i - 1]), order.join(' ')).toEqual([])
    }
  })

  it('laisse sa chance à chaque manche', () => {
    expect([...new Set(orders.flat())].sort()).toEqual([...RAFALE_ROUND_IDS].sort())
  })

  it('donne le même ordre à tout le monde pour une semaine, et le change la semaine suivante', () => {
    expect(rafaleWeekOrder('2026-12-17')).toEqual(rafaleWeekOrder('2026-12-17'))
    expect(rafaleWeekOrder('2026-12-24')).not.toEqual(rafaleWeekOrder('2026-12-17'))
  })

  it('fait passer tous les mini-jeux en neuf jeudis, et le jeudi reste une série comme les autres', () => {
    expect(RAFALE_DECK_WEEKS).toBe(9)
    for (const deck of [-1, 0, 1, 2, 7]) {
      const weeks = Array.from({ length: RAFALE_DECK_WEEKS }, (_, i) => rafaleWeekOrder(thursday(deck * RAFALE_DECK_WEEKS + i)))
      for (const order of weeks) {
        const gestures = order.map((id) => (isMiniId(id) ? MINI_GESTURES[id] : 'site'))
        expect(new Set(order).size).toBe(RAFALE_ROUNDS)
        expect(MINI_OPENERS).toContain(order[0])
        expect(order.filter(isMiniId)).toHaveLength(5)
        expect(gestures.filter((gesture, i) => gesture === gestures[i - 1]), order.join(' ')).toEqual([])
      }
      const minis = weeks.map((order) => order.filter(isMiniId))
      expect(new Set(minis.flat())).toEqual(new Set(RAFALE_MINI_IDS))
      // Avant le dernier jeudi, aucun mini-jeu ne revient.
      expect(new Set(minis.slice(0, -1).flat()).size).toBe(5 * (RAFALE_DECK_WEEKS - 1))
    }
  })

  // Février 2027 passé, ce test n'a plus de raison d'être : tout nouveau mini-jeu rebat les cartes.
  it('montre tout de suite Tape-taupes, puis en sept jeudis les trente mini-jeux arrivés ensemble', () => {
    const weeks = Array.from({ length: 7 }, (_, i) => rafaleWeekOrder(thursday(i)))
    expect(rafaleWeekOrder(thursday(-1))).toContain('taupes')
    expect(weeks[0][0]).toBe('taupes')
    expect(RAFALE_MINI_IDS.slice(12).filter((id) => !weeks.flat().includes(id))).toEqual([])
  })

  it("accélère d'une manche à l'autre", () => {
    expect(rafaleSpeed(0)).toBe(1)
    expect(rafaleSpeed(LAST)).toBeCloseTo(0.7)
  })
})

describe('tirage des manches jouées seul', () => {
  it('Monsieur 3 : aucun trois avant le bon lancer, un seul dedans', () => {
    for (const seed of SEEDS) {
      const { decoys, target } = planOf('trois', seed)
      expect(decoys.length).toBeGreaterThanOrEqual(2)
      for (const { roll } of decoys) expect(roll.dice).not.toContain(3)
      expect(target.dice.filter((face) => face === 3)).toHaveLength(1)
    }
  })

  it('Hi-Lo : deux cartes de valeur différente, la première jamais aux extrêmes', () => {
    for (const seed of SEEDS) {
      const { card, next } = planOf('hilo', seed)
      expect(card.rank).toBeGreaterThanOrEqual(4)
      expect(card.rank).toBeLessThanOrEqual(11)
      expect(next.rank).toBeGreaterThanOrEqual(1)
      expect(next.rank).toBeLessThanOrEqual(13)
      expect(next.rank).not.toBe(card.rank)
    }
  })

  it('Vue de Nez : quatre à huit verres bien séparés, tous sur la nappe, aucun sous le total', () => {
    const counts = new Set<number>()
    for (const seed of SEEDS) {
      const { glasses } = planOf('compte', seed)
      counts.add(glasses.length)
      for (const [i, a] of glasses.entries()) {
        expect(a.x).toBeGreaterThanOrEqual(12)
        expect(a.x).toBeLessThanOrEqual(88)
        expect(a.y).toBeGreaterThanOrEqual(15)
        expect(a.y).toBeLessThanOrEqual(85)
        expect(Math.abs(a.x - 50) >= 18 || Math.abs(a.y - 50) >= 22).toBe(true)
        for (const b of glasses.slice(i + 1)) {
          expect(Math.abs(a.x - b.x) >= 20 || Math.abs(a.y - b.y) >= 26).toBe(true)
        }
      }
    }
    expect([...counts].sort()).toEqual([4, 5, 6, 7, 8])
  })

  it('Vue de Nez : les verres ne retombent pas sur la grille de secours', () => {
    const tilted = SEEDS.filter((seed) => planOf('compte', seed).glasses.some((g) => g.tilt !== 0))
    expect(tilted.length).toBe(SEEDS.length)
  })
})

describe('tirage des manches contre les bots', () => {
  it('sont les quatre qui n’ont pas de sens seul', () => {
    expect(RAFALE_ROUND_IDS.filter(rafaleHasBots)).toEqual(['degaine', 'patate', 'ballon', 'coups'])
  })

  it('Dégaine : un à trois leurres, tous différents', () => {
    for (const seed of SEEDS) {
      const { decoys } = planOf('degaine', seed)
      expect(decoys.length).toBeGreaterThanOrEqual(1)
      expect(decoys.length).toBeLessThanOrEqual(3)
      expect(new Set(decoys.map((d) => d.word)).size).toBe(decoys.length)
    }
  })

  it('Dégaine : chaque bot réagit selon son tempérament, et parfois un leurre en a un, jamais avant qu’il se lise', () => {
    let fooled = 0
    for (const seed of SEEDS) {
      for (const index of [0, LAST]) {
        const { decoys, bots } = planOf('degaine', seed, index)
        const paces = rafaleBots(seed).map((bot) => bot.pace)
        const rt = Object.fromEntries(bots.map((bot, i) => [paces[i], bot.rt]))
        expect(rt.fast).toBeGreaterThanOrEqual(250)
        expect(rt.fast).toBeLessThanOrEqual(rt.medium)
        expect(rt.medium).toBeLessThanOrEqual(rt.slow)
        expect(rt.slow).toBeLessThanOrEqual(620)
        const caught = bots.filter((bot) => bot.fooledAt !== null)
        expect(caught.length).toBeLessThanOrEqual(1)
        fooled += caught.length
        for (const { fooledAt } of caught) {
          let start = 0
          const shown = decoys.find((decoy) => fooledAt! < (start += decoy.ms))
          expect(shown).toBeTruthy()
          expect(fooledAt! - (start - shown!.ms)).toBeGreaterThanOrEqual(250)
        }
      }
    }
    expect(fooled / (2 * SEEDS.length)).toBeGreaterThan(0.25)
    expect(fooled / (2 * SEEDS.length)).toBeLessThan(0.45)
  })

  it('Patate : part d’un bot, revient au joueur après un ou deux bots, et ne reste jamais sur place', () => {
    for (const seed of SEEDS) {
      const { route, botHolds } = planOf('patate', seed)
      expect(route[0]).toBeGreaterThan(0)
      let away = 0
      for (const [i, seat] of route.entries()) {
        expect(seat).toBeGreaterThanOrEqual(0)
        expect(seat).toBeLessThanOrEqual(3)
        if (i > 0) expect(seat).not.toBe(route[i - 1])
        away = seat === 0 ? 0 : away + 1
        expect(away).toBeLessThanOrEqual(2)
        if (seat === 0) expect(botHolds[i]).toBe(0)
        else expect(botHolds[i]).toBeGreaterThanOrEqual(190)
      }
    }
  })

  it('Patate : la mèche brûle toujours avant la fin du trajet, même si le joueur renvoie tout dans l’instant', () => {
    for (const seed of SEEDS) {
      for (const index of [0, LAST]) {
        const { route, botHolds, fuseMs } = planOf('patate', seed, index)
        const shortest = PATATE_FIRST_FLIGHT_MS + botHolds.reduce((sum, ms) => sum + ms, 0) + (route.length - 1) * PATATE_PASS_FLIGHT_MS
        expect(shortest).toBeGreaterThan(fuseMs + 1_000)
        expect(fuseMs).toBeGreaterThanOrEqual(6_500)
        expect(fuseMs).toBeLessThanOrEqual(9_000)
      }
    }
  })

  it('Ballon : les bots le font éclater tout seuls, de plus en plus vite', () => {
    for (const seed of SEEDS) {
      const { limit, schedule } = planOf('ballon', seed)
      expect(limit).toBeGreaterThanOrEqual(22)
      expect(limit).toBeLessThanOrEqual(34)
      expect(schedule).toHaveLength(limit)
      expect(schedule.every((shot) => shot.seat >= 1 && shot.seat <= 3)).toBe(true)
      const times = schedule.map((shot) => shot.ms)
      expect(times).toEqual([...times].sort((a, b) => a - b))
      expect(times[0]).toBeGreaterThan(900)
      expect(times[limit - 1]).toBeLessThanOrEqual(BALLON_LAST_MS)
      const half = schedule.filter((shot) => shot.ms < BALLON_LAST_MS / 2).length
      expect(half).toBeLessThan(limit * 0.4)
    }
  })

  it('Course : tous les bots arrivent avant la fin, le vif devant', () => {
    for (const seed of SEEDS) {
      const { bots } = planOf('coups', seed)
      const paces = rafaleBots(seed).map((bot) => bot.pace)
      const at = Object.fromEntries(bots.map((ms, i) => [paces[i], ms]))
      expect(at.fast).toBeGreaterThanOrEqual(2_800)
      expect(at.fast).toBeLessThan(at.medium)
      expect(at.medium).toBeLessThanOrEqual(at.slow)
      expect(at.slow).toBeLessThan(COUPS_WINDOW_MS)
    }
  })
})

describe('série', () => {
  it("se retrouve à l'identique depuis la semaine et la graine : c'est ce que fait le serveur", () => {
    expect(soloPlans('2026-12-17', 'abc')).toEqual(soloPlans('2026-12-17', 'abc'))
  })

  it("garde l'ordre d'un essai à l'autre et change les détails", () => {
    const first = soloPlans('2026-12-17', 'abc')
    const second = soloPlans('2026-12-17', 'def')
    expect(second.map((p) => p.id)).toEqual(first.map((p) => p.id))
    expect(second).not.toEqual(first)
  })
})
