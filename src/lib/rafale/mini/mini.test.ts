import { describe, expect, it } from 'vitest'
import { createRng } from '@/lib/petit-buveur/rng'
import type { RafalePace } from '../bots'
import {
  RAFALE_MINI_IDS,
  drawMini,
  miniBot,
  miniIdle,
  miniLabel,
  miniMinMs,
  miniPlayMs,
  miniPoints,
  miniWord,
  parseMini,
  type MiniMeasure,
  type MiniPlan,
  type MiniPlanOf,
  type RafaleMiniId,
} from './index'
import { zincBest, zincRun } from './zinc'
import { crowdPlaces } from './foule'
import { SLIDE_PULL_MAX, SLIDE_START } from './glisse'
import { perfectMini } from './perfect.fixture'
import { PHOTO_SITTERS, photoPoses } from './photo'
import { rondTrace } from './rond'
import { TOC_RING } from './toc'

const speedAt = (index: number) => 1 - (0.3 * index) / 7
const planOf = <K extends RafaleMiniId>(id: K, seed: number, index = seed % 8) =>
  drawMini(id, createRng(`${id}:${seed}`), speedAt(index)) as MiniPlanOf<K>
const travel = (measure: MiniMeasure) => JSON.parse(JSON.stringify(measure)) as Record<string, unknown>
const PACES: readonly RafalePace[] = ['slow', 'medium', 'fast']

describe('les règles des mini-jeux', () => {
  it.each(RAFALE_MINI_IDS)('%s : une graine donne toujours le même plan, qui voyage sans se déformer', (id) => {
    for (let seed = 0; seed < 60; seed += 1) {
      const plan = planOf(id, seed)
      expect(plan).toEqual(planOf(id, seed))
      expect(JSON.parse(JSON.stringify(plan))).toEqual(plan)
      expect(JSON.stringify(plan).length).toBeLessThan(1_100)
    }
  })

  it.each(RAFALE_MINI_IDS)('%s : un sans-faute vaut le maximum, ne rien faire presque rien', (id) => {
    const seeds = 200
    let idle = 0
    for (let seed = 0; seed < seeds; seed += 1) {
      const plan: MiniPlan = planOf(id, seed)
      const best = perfectMini(plan)
      const points = miniPoints(plan, best)
      expect(Number.isInteger(points)).toBe(true)
      expect(points).toBeLessThanOrEqual(100)
      expect(points).toBeGreaterThanOrEqual(id === 'debout' ? 20 : 97)
      expect(parseMini(plan, travel(best))).toEqual(best)
      const nothing = miniIdle(plan)
      expect(parseMini(plan, travel(nothing))).toEqual(nothing)
      idle += miniPoints(plan, nothing)
    }
    expect(idle / seeds).toBeLessThanOrEqual(25)
  })

  it.each(RAFALE_MINI_IDS)('%s : mieux jouer rapporte plus, et un téléphone aurait pu envoyer la mesure de chaque bot', (id) => {
    const seeds = 300
    const means = PACES.map((pace) => {
      let total = 0
      for (let seed = 0; seed < seeds; seed += 1) {
        const plan: MiniPlan = planOf(id, seed)
        const measure = miniBot(plan, pace, createRng(`${pace}:${seed}`))
        expect(parseMini(plan, travel(measure))).toEqual(measure)
        const points = miniPoints(plan, measure)
        expect(Number.isInteger(points) && points >= 0 && points <= 100).toBe(true)
        total += points
      }
      return total / seeds
    })
    expect(means[0]).toBeLessThan(means[1])
    expect(means[1]).toBeLessThan(means[2])
  })

  it.each(RAFALE_MINI_IDS)('%s : la durée la plus courte ne dépasse jamais la plus longue, et le mot de la fin a ses chiffres', (id) => {
    for (let seed = 0; seed < 80; seed += 1) {
      const plan: MiniPlan = planOf(id, seed)
      const longest = miniPlayMs(plan)
      expect(longest).toBeGreaterThan(3_000)
      expect(longest).toBeLessThan(12_500)
      for (const measure of [miniIdle(plan), perfectMini(plan), ...PACES.map((pace) => miniBot(plan, pace, createRng(seed)))]) {
        const shortest = miniMinMs(plan, measure)
        expect(shortest).toBeGreaterThan(0)
        expect(shortest).toBeLessThanOrEqual(longest)
        const { word, ...values } = miniWord(plan, measure)
        expect(word).toMatch(/^[a-z]+$/)
        for (const value of [...Object.values(values), ...Object.values(miniLabel(plan, measure)).filter((v) => typeof v === 'number')]) {
          expect(Number.isFinite(value)).toBe(true)
        }
      }
    }
  })
})

describe('Rond de verre', () => {
  const plan = planOf('rond', 1, 0)
  const drawn = (radius: (a: number) => number, turn = 360): MiniMeasure => ({
    id: 'rond',
    trace: rondTrace(
      Array.from({ length: 160 }, (_, i): [number, number] => {
        const a = ((i / 159) * turn * Math.PI) / 180
        return [radius(a) * Math.cos(a), radius(a) * Math.sin(a)]
      })
    ),
    splash: false,
  })
  const oval = (k: number) => miniPoints(plan, drawn((a) => (100 * k) / Math.hypot(k * Math.cos(a), Math.sin(a))))

  it('accepte un œuf, refuse un carré et une patate', () => {
    expect(miniPoints(plan, drawn((a) => 90 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))))).toBeLessThan(60)
    expect(oval(0.85)).toBeGreaterThanOrEqual(75)
    expect(oval(0.65)).toBeLessThan(60)
  })

  it('pardonne un rond à peine ouvert, pas un tour inachevé', () => {
    expect(miniPoints(plan, drawn(() => 100, 320))).toBeGreaterThanOrEqual(85)
    expect(miniPoints(plan, drawn(() => 100, 295))).toBeLessThan(60)
  })
})

describe('1, 2, 3, zinc !', () => {
  it('laisse toujours le temps d’arriver, et renvoie au départ celui qui est vu', () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const plan = planOf('zinc', seed)
      expect(plan.looks.length).toBeGreaterThanOrEqual(2)
      expect(plan.looks.length).toBeLessThanOrEqual(5)
      expect(zincBest(plan)).toBeLessThan(plan.durationMs - 900)
      const stubborn = zincRun(plan, [[0, plan.durationMs]])
      expect(stubborn).toMatchObject({ arrivedAt: null, pos: 0, seen: 1 })
    }
  })
})

describe('La photo', () => {
  it('n’offre que deux bons moments, assez longs, et annonce leur arrivée', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const plan = planOf('photo', seed)
      expect(plan.windows).toHaveLength(2)
      expect(Math.min(...plan.windows.map(([from, to]) => to - from))).toBeGreaterThanOrEqual(1_150)
      const moments = Array.from({ length: Math.floor(plan.durationMs / 10) }, (_, i) => {
        const posing = photoPoses(plan, i * 10).filter((pose) => pose === null).length
        return { posing, right: plan.windows.some(([from, to]) => i * 10 >= from && i * 10 < to) }
      })
      expect(moments.filter(({ posing, right }) => right !== (posing === PHOTO_SITTERS))).toEqual([])
      expect(Math.min(...moments.map(({ posing }) => posing))).toBeGreaterThanOrEqual(2)
    }
  })
})

describe('Toc toc', () => {
  it('ne se gagne qu’en écoutant : ni au métronome, ni à l’envers', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const plan = planOf('toc', seed)
      expect(plan.knocks).toHaveLength(seed % 8 < 4 ? 3 : 4)
      const steady = plan.knocks.map((_, i) => i * 400)
      expect(miniPoints(plan, { id: 'toc', knocks: steady })).toBeLessThan(60)
      const last = plan.knocks[plan.knocks.length - 1]
      const backwards = plan.knocks.map((t) => last - t).reverse()
      const same = backwards.every((t, i) => Math.abs(t - plan.knocks[i]) < 20)
      if (!same) expect(miniPoints(plan, { id: 'toc', knocks: backwards })).toBeLessThan(60)
    }
  })

  it('ouvre toujours la porte à qui met tous ses coups dans les ronds', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const plan = planOf('toc', seed)
      for (const side of [-1, 1]) {
        const worst = plan.knocks.map((t, i) => (i === 0 ? 0 : t + (i % 2 ? side : -side) * TOC_RING * plan.unitMs))
        expect(miniPoints(plan, { id: 'toc', knocks: worst })).toBeGreaterThanOrEqual(60)
      }
    }
  })
})

describe('les autres plans', () => {
  it('Glissade : le sous-bock est toujours à portée d’élastique', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const { target } = planOf('glisse', seed)
      expect(Math.hypot(SLIDE_START[0] - target[0], SLIDE_START[1] - target[1]) / 3.3).toBeLessThan(SLIDE_PULL_MAX - 4)
    }
  })

  it('Trois gobelets : la fin annoncée est bien celle des échanges', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const plan = planOf('gobelets', seed)
      const end = plan.swaps.reduce((at, [a, b]) => (at === a ? b : at === b ? a : at), plan.start)
      expect(plan.end).toBe(end)
      expect(plan.swaps.every((swap, i) => i === 0 || String(swap) !== String(plan.swaps[i - 1]))).toBe(true)
    }
  })

  it('Où es-tu ? : le joueur n’est ni au bord ni au premier rang', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const plan = planOf('foule', seed)
      const places = crowdPlaces(plan.crowd)
      expect(places).toHaveLength(33)
      expect(places[plan.me].x).toBeGreaterThan(40)
      expect(places[plan.me].x).toBeLessThan(320)
      expect(places[plan.me].y).toBeLessThan(420)
    }
  })

  it('Cacahuètes : neuf cacahuètes à portée, et jamais un glaçon par-dessus', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const { drops, durationMs } = planOf('cacahuetes', seed)
      expect(drops.filter((drop) => !drop.ice)).toHaveLength(9)
      expect(drops.every((drop) => drop.atMs < durationMs && drop.x >= 40 && drop.x <= 320)).toBe(true)
    }
  })

  it('une faute qui coûte des points se lit à côté du résultat', () => {
    const crowd = planOf('foule', 3)
    expect(miniLabel(crowd, { id: 'foule', ms: 2_100, misses: 2 })).toEqual({ t: 'seconds', ms: 2_100, misses: 2 })
    const plan = planOf('cacahuetes', 3)
    const greedy = { id: 'cacahuetes' as const, xs: plan.drops.map(({ x }) => x) }
    const ice = plan.drops.filter((drop) => drop.ice).length
    expect(ice).toBeGreaterThan(0)
    expect(miniLabel(plan, greedy)).toEqual({ t: 'of', n: 9, goal: 9, misses: ice })
  })
})

describe('ce qu’aucun doigt n’a pu faire', () => {
  const refused: { [K in RafaleMiniId]: readonly unknown[] } = {
    rond: [{ trace: [1, 2, 3], splash: false }, { trace: Array(200).fill(1), splash: false }, { trace: [0.5, 1], splash: false }, { trace: [] }],
    zinc: [{ holds: [[10, 5]] }, { holds: [[0, 500], [400, 600]] }, { holds: [[0, 99_999]] }, { holds: [[0, null]] }, {}],
    photo: [{ at: 20 }, { at: 99_999 }, { at: '900' }, {}],
    toc: [{ knocks: [100, 200] }, { knocks: [0, 300, 200] }, { knocks: [0, 1, 2, 3, 4, 5] }, {}],
    glisse: [{ pulls: [[0, 300]] }, { pulls: [[0, -40]] }, { pulls: [[0, 2]] }, { pulls: [[0, 40], [0, 40], [0, 40]] }, {}],
    club: [{ drops: [50] }, { drops: [500, 500, 500, 500, 500, 500] }, { drops: [5_000, 5_000] }, {}],
    gobelets: [{ cup: 3, ms: 500 }, { cup: 1, ms: -5 }, { cup: 1, ms: 9_000 }, {}],
    foule: [{ ms: 99_999, misses: 0 }, { ms: 900, misses: -1 }, { ms: 900 }],
    cacahuetes: [{ xs: [180] }, { xs: Array(13).fill(9_000) }, {}],
    saute: [{ jumps: [0, 100] }, { jumps: [-5] }, { jumps: [99_999] }, {}],
    debout: [{ pushes: [[10, 2]] }, { pushes: [[500, 1], [400, 1]] }, { pushes: [[10]] }, {}],
    pression: [{ ms: 20 }, { ms: 99_999 }, { ms: 'x' }, {}],
  }

  it.each(RAFALE_MINI_IDS)('%s : la mesure est refusée', (id) => {
    const plan: MiniPlan = planOf(id, 3, 0)
    for (const raw of refused[id]) expect(parseMini(plan, raw as Record<string, unknown>)).toBeNull()
  })
})
