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
import { ARTIFICE_FUSE_MS } from './artifice'
import { CHAISES_HOP_MS, chaisesFree } from './chaises'
import { CHENILLE_START } from './chenille'
import { DARTS } from './cible'
import { CLES_START } from './cles'
import { CORRIDOR_HOME, CORRIDOR_START, bumpsInto, corridorMess, corridorRowY, corridorWithin } from './couloir'
import { DANSE_SIDE, DANSE_START, DANSE_WAYS } from './danse'
import { crowdPlaces } from './foule'
import { FUSEE_TALL, FUSEE_TOP } from './fusee'
import { SLIDE_PULL_MAX, SLIDE_START } from './glisse'
import type { Spot } from './kit'
import { LAVE_START, laveBurns } from './lave'
import { limboRun } from './limbo'
import { perfectMini } from './perfect.fixture'
import { karaokeNotes, karaokeSung } from './karaoke'
import { strawEnd } from './pailles'
import { PHOTO_SITTERS, photoPoses } from './photo'
import { BRIDGE_MS, strawLands } from './pont'
import { RASBORD_ENDS, RASBORD_STEP_MS, carry, fullGlass } from './rasbord'
import { rondTrace } from './rond'
import { tartesHits } from './tartes'
import { popAt } from './taupes'
import { TOC_RING } from './toc'
import { TRAVERSE_GOAL, traverseRun } from './traverse'
import { letsIn } from './videur'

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

const average = (seeds: number, score: (seed: number) => number) => Array.from({ length: seeds }, (_, seed) => score(seed)).reduce((sum, n) => sum + n, 0) / seeds

describe('Tape-taupes', () => {
  it('montre deux taupes avant le premier ami, et jamais deux têtes dans le même trou', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const plan = planOf('taupes', seed)
      expect(plan.pops.filter(([, , who]) => who === 0)).toHaveLength(13)
      expect(plan.pops.slice(0, 2).every(([, , who]) => who === 0)).toBe(true)
      for (const [i, [at, hole]] of plan.pops.entries()) {
        expect(at + plan.upMs).toBeLessThan(plan.durationMs)
        expect(plan.pops.slice(i + 1).every(([next, other]) => other !== hole || next > at + plan.upMs + 200)).toBe(true)
      }
    }
  })

  it('reconnaît qui est dehors, et fait payer un ami écrasé', () => {
    const plan = planOf('taupes', 4)
    const friend = plan.pops.findIndex(([, , who]) => who > 0)
    const [at, hole] = plan.pops[friend]
    expect(popAt(plan, hole, at + 400)).toBe(friend)
    // Il sort juste sous le doigt : personne n'a pu le voir venir.
    expect(popAt(plan, hole, at + 60)).toBe(-1)
    const best = perfectMini(plan)
    if (best.id !== 'taupes') throw new Error('taupes attendu')
    const clumsy = { id: 'taupes' as const, hits: best.hits.map((ms, i) => (i === friend ? 400 : ms)) }
    expect(miniPoints(plan, clumsy)).toBe(90)
    expect(miniLabel(plan, clumsy)).toEqual({ t: 'of', n: 13, goal: 13, misses: 1 })
  })
})

describe('Verres chantants', () => {
  it('ne sonne jamais deux fois de suite le même verre, et une fausse note arrête l’air', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const plan = planOf('verres', seed)
      expect(new Set(plan.notes).size).toBeGreaterThanOrEqual(3)
      expect(plan.notes.every((note, i) => note !== plan.notes[i - 1])).toBe(true)
      const wrong = (plan.notes[1] + 1) % 4
      const slip = { id: 'verres' as const, taps: [[400, plan.notes[0]], [800, wrong]] as const }
      expect(parseMini(plan, travel(slip))).toEqual(slip)
      expect(miniPoints(plan, slip)).toBeLessThan(30)
      expect(parseMini(plan, { taps: [...slip.taps, [1_200, plan.notes[2]]] })).toBeNull()
    }
  })
})

describe('Cible vivante', () => {
  it('ne se gagne pas en lançant sans regarder', () => {
    const blind = (every: number) =>
      average(300, (seed) => {
        const plan = planOf('cible', seed)
        const throws = Array.from({ length: DARTS }, (_, i) => 400 + i * every).filter((t) => t <= plan.durationMs)
        return miniPoints(plan, { id: 'cible', throws })
      })
    for (const every of [330, 450, 600, 800]) expect(blind(every)).toBeLessThan(65)
  })
})

describe('Coup de torchon', () => {
  it('sépare toujours les taches, et les garde dans la scène', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const { stains } = planOf('torchon', seed)
      expect(stains).toHaveLength(5)
      for (const [i, a] of stains.entries()) {
        expect(a.x - a.r).toBeGreaterThan(20)
        expect(a.x + a.r).toBeLessThan(340)
        expect(stains.slice(i + 1).every((b) => Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r - 14)).toBe(true)
      }
    }
  })
})

describe('Sans bruit', () => {
  it('laisse toujours un chemin libre jusqu’au lit, et aucun le long des murs', () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const plan = planOf('couloir', seed)
      const mess = corridorMess(plan)
      const clear = (x: number, y: number) => mess.every((thing) => !bumpsInto(thing, x, y))
      const stops: (readonly [number, number])[] = [
        CORRIDOR_START,
        ...plan.gaps.flatMap((gap, row) => [[gap, corridorRowY(row) + 31] as const, [gap, corridorRowY(row) - 31] as const]),
        [180, CORRIDOR_HOME],
      ]
      const steps = Array.from({ length: 51 }, (_, i) => i / 50)
      const path = stops.slice(1).flatMap(([x, y], i) => steps.map((k) => [stops[i][0] + (x - stops[i][0]) * k, stops[i][1] + (y - stops[i][1]) * k] as const))
      expect(path.filter(([x, y]) => !clear(x, y))).toEqual([])
      const across = Array.from({ length: corridorWithin(360) - corridorWithin(0) + 1 }, (_, i) => corridorWithin(0) + i)
      const holes = plan.gaps.flatMap((gap, row) =>
        across.filter((x) => Math.abs(x - gap) >= plan.half && [-4, -2, 0, 2, 4].every((dy) => clear(x, corridorRowY(row) + dy)))
      )
      expect(holes).toEqual([])
    }
  })
})

describe('Fusée à bulles', () => {
  it('ne se passe ni sans rien faire, ni le doigt collé au bouton', () => {
    const score = (holds: (durationMs: number) => readonly (readonly [number, number])[]) =>
      average(200, (seed) => {
        const plan = planOf('fusee', seed)
        return miniPoints(plan, { id: 'fusee', holds: holds(plan.durationMs) })
      })
    expect(score(() => [])).toBe(0)
    expect(score((durationMs) => [[0, durationMs]])).toBeLessThan(20)
    expect(score((durationMs) => Array.from({ length: 12 }, (_, i) => [i * 600, i * 600 + 300] as const).filter(([, to]) => to <= durationMs))).toBeLessThan(50)
  })

  it('garde chaque passage entre le sol et le plafond', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const { gates, open } = planOf('fusee', seed)
      for (const { low } of gates) {
        expect(low).toBeGreaterThanOrEqual(40)
        expect(low + open).toBeLessThanOrEqual(FUSEE_TOP + FUSEE_TALL - 20)
      }
    }
  })
})

describe('Pont de paille', () => {
  it('tient d’un bord à l’autre du tonneau, pas au-delà', () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const plan = planOf('pont', seed)
      for (const [i, [gap, wide]] of plan.spans.entries()) {
        const ms = (length: number) => length / plan.grow
        expect(strawLands(plan, i, ms(gap - 8))).toBe(-1)
        expect(strawLands(plan, i, ms(gap + 2))).toBe(0)
        expect(strawLands(plan, i, ms(gap + wide - 2))).toBe(0)
        expect(strawLands(plan, i, ms(gap + wide + 8))).toBe(1)
        // Au moins un dixième de seconde pour lâcher juste.
        expect(wide / plan.grow).toBeGreaterThan(100)
      }
      const best = perfectMini(plan)
      if (best.id !== 'pont') throw new Error('pont attendu')
      expect(best.holds.reduce((sum, ms) => sum + ms + BRIDGE_MS, 0)).toBeLessThan(plan.durationMs - 1_500)
    }
  })
})

describe('Karaoké', () => {
  it('donne chaque toucher à une seule note, et compte les autres comme fausses', () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const plan = planOf('karaoke', seed)
      const notes = karaokeNotes(plan)
      expect(karaokeSung(plan, notes.map(({ atMs }) => atMs + 40))).toEqual(notes.map((_, i) => i))
      expect(karaokeSung(plan, [notes[0].atMs - 400])).toEqual([-1])
    }
  })

  it('ne se gagne pas en martelant', () => {
    const drum = (every: number) =>
      average(200, (seed) => {
        const plan = planOf('karaoke', seed)
        const taps = Array.from({ length: 40 }, (_, i) => 1_200 + i * every).filter((t) => t <= plan.durationMs)
        return miniPoints(plan, { id: 'karaoke', taps })
      })
    for (const every of [170, 250, 330]) expect(drum(every)).toBeLessThan(60)
  })
})

describe('Le videur', () => {
  it('mélange autant de chapeaux que de têtes nues, jamais quatre pareils de suite', () => {
    for (let seed = 0; seed < 400; seed += 1) {
      const { queue } = planOf('videur', seed)
      expect(queue).toHaveLength(12)
      const hats = queue.filter((hat) => hat > 0).length
      expect(hats).toBeGreaterThanOrEqual(5)
      expect(hats).toBeLessThanOrEqual(7)
      expect(queue.some((_, i) => i > 2 && [1, 2, 3].every((back) => queue[i] > 0 === queue[i - back] > 0))).toBe(false)
    }
  })

  it('ne se gagne pas en tapant toujours du même côté', () => {
    const lazy = average(200, (seed) => {
      const plan = planOf('videur', seed)
      return miniPoints(plan, { id: 'videur', picks: plan.queue.map((_, i) => [200 * (i + 1), 1] as const) })
    })
    expect(lazy).toBeLessThan(50)
    const plan = planOf('videur', 7)
    const slip = { id: 'videur' as const, picks: plan.queue.map((_, i) => [390 * (i + 1), i === 5 ? (letsIn(plan, i) === 1 ? -1 : 1) : letsIn(plan, i)] as const) }
    expect(miniPoints(plan, slip)).toBe(90)
    expect(miniLabel(plan, slip)).toMatchObject({ t: 'seconds', misses: 1 })
  })
})

/** Un toucher tous les `step` ms, du début à la fin : le jeu de celui qui ne regarde pas. */
const drum = (step: number, untilMs: number, most = 60) =>
  Array.from({ length: Math.min(most, Math.floor(untilMs / step)) }, (_, i) => (i + 1) * step)
/** La moyenne, sur deux cents plans, de cette façon de jouer. */
const lazily = <K extends RafaleMiniId>(id: K, play: (plan: MiniPlanOf<K>, seed: number) => MiniMeasure) =>
  average(200, (seed) => {
    const plan = planOf(id, seed)
    const measure = play(plan, seed)
    expect(parseMini(plan as MiniPlan, travel(measure))).toEqual(measure)
    return miniPoints(plan as MiniPlan, measure)
  })
const closest = (spots: readonly Spot[]) => Math.min(...spots.flatMap((a, i) => spots.slice(i + 1).map((b) => Math.hypot(a[0] - b[0], a[1] - b[1]))))

describe('des plans toujours jouables', () => {
  it('La chenille et Mes clés ! : personne ni rien l’un sur l’autre, ni sous les pieds du pion', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      expect(closest([CHENILLE_START, ...planOf('chenille', seed).friends])).toBeGreaterThan(50)
      expect(closest([CLES_START, ...planOf('cles', seed).spots])).toBeGreaterThan(100)
    }
  })

  it('Sol en lave : la dalle du milieu rougit toujours, et aucune ne reste froide deux fois de suite', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const plan = planOf('lave', seed)
      expect(plan.waves.map(({ cool }) => cool.length)).toEqual([4, 3, 2, 2, 1, 1])
      for (const [i, { atMs, sinkMs, cool }] of plan.waves.entries()) {
        expect(cool).not.toContain(LAVE_START)
        expect(cool.some((tile) => plan.waves[i - 1]?.cool.includes(tile))).toBe(false)
        expect(sinkMs - atMs).toBeGreaterThan(700)
      }
    }
  })

  it('Sol en lave : sauter dans la lave juste après brûle aussi', () => {
    const plan = planOf('lave', 2)
    const [{ atMs, sinkMs, cool }] = plan.waves
    expect(laveBurns(plan, [[atMs + 300, cool[0]]])[0]).toBeNull()
    expect(laveBurns(plan, [[atMs + 300, cool[0]], [sinkMs + 200, LAVE_START]])[0]).toBe(sinkMs + 200)
    expect(laveBurns(plan, [[sinkMs + 40, cool[0]]])[0]).toBeNull()
  })

  it('Salade de fruits : treize fruits, trois fois le pion, et rien ne sort de l’écran', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const { flights, airMs } = planOf('sabre', seed)
      expect(flights.filter(({ kind }) => kind > 0)).toHaveLength(13)
      expect(flights.filter(({ kind }) => kind === 0)).toHaveLength(3)
      expect(airMs).toBeGreaterThan(1_400)
      expect(flights.every(({ x, drift }) => Math.min(x, x + drift) >= 30 && Math.max(x, x + drift) <= 330)).toBe(true)
    }
  })

  it('La crêpe : chaque poêle chauffe à sa façon, jamais comme la précédente', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const { goldens } = planOf('crepe', seed)
      expect(goldens.every((ms, i) => i === 0 || Math.abs(ms - goldens[i - 1]) > 200)).toBe(true)
    }
  })

  it('Chaises musicales : même la dernière chaise attend un pion qui a de bons réflexes', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      for (const round of planOf('chaises', seed).rounds) {
        const best = round.takenMs.indexOf(Math.max(...round.takenMs))
        expect(chaisesFree(round, best, 580)).toBe(true)
        expect(chaisesFree(round, best, round.takenMs[best] - CHAISES_HOP_MS + 1)).toBe(false)
      }
    }
  })

  it('La queue de l’âne : la bête entière tient dans la scène', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const { donkeys } = planOf('ane', seed)
      expect(donkeys.every(({ x, way }) => (way === 1 ? x <= 150 : x >= 210))).toBe(true)
      expect(donkeys.every(({ way }, i) => way !== donkeys[i - 1]?.way)).toBe(true)
    }
  })

  it('Feu d’artifice : deux fusées de suite ne partent jamais du même endroit', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const { rockets } = planOf('artifice', seed)
      expect(rockets.every(({ x }, i) => x >= 46 && x <= 314 && (i === 0 || Math.abs(x - rockets[i - 1].x) > 40))).toBe(true)
    }
  })

  it('Slalom : chaque porte garde ses deux fanions sur la piste', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const { gates, half } = planOf('slalom', seed)
      expect(gates.every(({ x }) => x - half > 26 && x + half < 334)).toBe(true)
    }
  })

  it('Limbo : le premier obstacle est court, les trois longs laissent le temps de se relever', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const { bars } = planOf('limbo', seed)
      expect(bars[0]).toMatchObject({ wideMs: 60, need: 0.6 })
      expect(bars.filter(({ wideMs }) => wideMs > 100)).toHaveLength(3)
      expect(bars.every(({ atMs, wideMs }, i) => i === 0 || atMs - wideMs / 2 - (bars[i - 1].atMs + bars[i - 1].wideMs / 2) > 680)).toBe(true)
    }
  })

  it('Pailles emmêlées : la sienne n’arrive jamais tout droit, et chaque verre a la sienne', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const { knots } = planOf('pailles', seed)
      for (const [i, knot] of knots.entries()) {
        const ends = knot.levels[0].map((_, column) => strawEnd(knot, column))
        expect([...ends].sort()).toEqual(Array.from({ length: i + 3 }, (_, glass) => glass))
        expect(ends[knot.mine]).not.toBe(knot.mine)
      }
    }
  })

  it('Papier bulle : vingt-deux bulles différentes sur les vingt-sept de la feuille', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const { full } = planOf('bulles', seed)
      expect(new Set(full).size).toBe(22)
      expect(full.every((cell) => cell >= 0 && cell < 27)).toBe(true)
    }
  })

  it('Pas de danse : on ne sort jamais de la piste, et on ne revient jamais sur ses pas', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const { steps } = planOf('danse', seed)
      let [x, y]: readonly number[] = DANSE_START
      for (const [i, way] of steps.entries()) {
        x += DANSE_WAYS[way][0]
        y += DANSE_WAYS[way][1]
        expect(x >= 0 && x < DANSE_SIDE && y >= 0 && y < DANSE_SIDE).toBe(true)
        expect(i > 0 && way === (steps[i - 1] + 2) % 4).toBe(false)
      }
    }
  })

  it('Traverse la salle : les serveurs laissent toujours passer, bien avant la fin', () => {
    for (let seed = 0; seed < 300; seed += 1) {
      const plan = planOf('traverse', seed)
      const best = perfectMini(plan)
      if (best.id !== 'traverse') throw new Error('traverse attendu')
      const run = traverseRun(plan, best.steps)
      expect(run).toMatchObject({ row: TRAVERSE_GOAL, arrivedAt: plan.parMs, hits: [] })
      expect(plan.parMs).toBeLessThan(plan.durationMs * 0.55)
    }
  })
})

describe('jouer sans regarder ne suffit pas', () => {
  it('Passe-muraille : ni en martelant, ni sans rien toucher', () => {
    expect(lazily('mur', () => ({ id: 'mur', taps: [] }))).toBe(0)
    for (const step of [150, 250, 400, 700, 1_000]) expect(lazily('mur', ({ durationMs }) => ({ id: 'mur', taps: drum(step, durationMs) }))).toBeLessThan(45)
  })

  it('Salade de fruits : qui tranche tout tranche aussi son pion', () => {
    expect(lazily('sabre', ({ flights }) => ({ id: 'sabre', cuts: flights.map(() => 900) }))).toBe(55)
  })

  it('La crêpe : le même temps pour chacune en rate toujours', () => {
    for (const ms of [900, 1_100, 1_300]) expect(lazily('crepe', ({ goldens }) => ({ id: 'crepe', flips: goldens.map((golden) => Math.min(Math.round(golden * 1.5), ms)) }))).toBeLessThan(75)
  })

  it('Jackpot, Feu d’artifice et La queue de l’âne : il faut viser', () => {
    for (const step of [150, 500, 900, 1_500]) expect(lazily('jackpot', () => ({ id: 'jackpot', stops: [step, 2 * step, 3 * step] }))).toBeLessThan(40)
    expect(lazily('artifice', ({ rockets }) => ({ id: 'artifice', lit: rockets.map(() => ARTIFICE_FUSE_MS) }))).toBe(30)
    expect(lazily('ane', ({ donkeys }) => ({ id: 'ane', pins: donkeys.map(() => [180, 266, 500] as const) }))).toBeLessThan(30)
  })

  it('Salto et Limbo : ni toujours tenu, ni jamais', () => {
    expect(lazily('salto', ({ durationMs }) => ({ id: 'salto', holds: [[0, durationMs]] }))).toBeLessThan(40)
    expect(lazily('salto', ({ durationMs }) => ({ id: 'salto', holds: drum(300, durationMs - 200).map((t) => [t, t + 150] as const) }))).toBeLessThan(60)
    expect(lazily('limbo', ({ durationMs }) => ({ id: 'limbo', holds: [[0, durationMs]] }))).toBeLessThan(25)
    expect(lazily('limbo', ({ durationMs }) => ({ id: 'limbo', holds: drum(1_000, durationMs - 500).map((t) => [t, t + 500] as const) }))).toBeLessThan(35)
  })

  it('Limbo : penché trop longtemps, il tombe à la renverse et n’évite plus rien', () => {
    const plan = planOf('limbo', 5)
    const run = limboRun(plan, [[0, plan.durationMs]])
    expect(run.falls.length).toBeGreaterThan(1)
    expect(run.bumps.some((bump) => bump !== null)).toBe(true)
  })

  it('Slalom, Tarte à la crème et Traverse la salle : marteler ne mène nulle part', () => {
    for (const step of [200, 400, 700, 1_100]) expect(lazily('slalom', ({ durationMs }) => ({ id: 'slalom', turns: drum(step, durationMs) }))).toBeLessThan(55)
    for (const step of [200, 400]) expect(lazily('tartes', ({ durationMs }) => ({ id: 'tartes', moves: drum(step, durationMs).map((t, i) => [t, i % 2 ? 1 : -1] as const) }))).toBeLessThan(35)
    for (const step of [160, 230, 400]) expect(lazily('traverse', ({ durationMs }) => ({ id: 'traverse', steps: drum(step, durationMs) }))).toBeLessThan(50)
  })

  it('Tarte à la crème : la tarte vise la place du pion, rester ou se coller au mur ne sauve jamais', () => {
    const plan = planOf('tartes', 3)
    expect(plan.volleys.every((_, volley) => tartesHits(plan, [], volley))).toBe(true)
    expect(lazily('tartes', ({ durationMs }) => ({ id: 'tartes', moves: drum(200, durationMs).map((t) => [t, 1] as const) }))).toBeLessThan(5)
  })

  it('Pailles emmêlées et Pas de danse : le hasard ne paie pas', () => {
    expect(lazily('pailles', ({ knots }) => ({ id: 'pailles', picks: knots.map(({ mine }, i) => [1_000 * (i + 1), mine] as const) }))).toBe(0)
    expect(lazily('danse', ({ durationMs }) => ({ id: 'danse', moves: drum(300, durationMs, 16).map((t, i) => [t, (i * 3 + 1) % 4] as const) }))).toBeLessThan(20)
  })

  it('Houla-hoop : s’arrêter fait tomber le cerceau', () => {
    const plan = planOf('houla', 0)
    const laps = [400, 800, 1_200, 1_600, 2_000]
    const clean = miniPoints(plan, { id: 'houla', laps })
    // Quatre secondes sans tourner, puis un tour de plus.
    expect(miniPoints(plan, { id: 'houla', laps: [...laps, 6_000] })).toBeLessThanOrEqual(clean + Math.ceil(100 / plan.goal))
    expect(miniLabel(plan, { id: 'houla', laps })).toMatchObject({ t: 'of', n: 5, goal: plan.goal, misses: 1 })
  })
})

describe('À ras bord', () => {
  const [left, right] = RASBORD_ENDS
  /** Un aller, le doigt où `finger` le dit à chaque instant. */
  const trip = (finger: (ms: number) => number, ms: number) => {
    let glass = fullGlass(left)
    for (let t = 0; t < ms; t += RASBORD_STEP_MS) glass = carry(glass, finger(t))
    return glass
  }
  const gliding = (ms: number) =>
    trip((t) => {
      const k = Math.min(1, t / ms)
      return left + (right - left) * k * k * (3 - 2 * k)
    }, ms + 700)

  it('garde tout à qui glisse doucement, et presque rien à qui arrache le verre', () => {
    expect(gliding(1_000).level).toBeGreaterThan(97)
    expect(gliding(850).level).toBeGreaterThan(88)
    expect(gliding(500).level).toBeLessThan(65)
    expect(trip(() => right, 1_500).level).toBeLessThan(10)
    expect(gliding(1_000).x).toBeCloseTo(right, 0)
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
    taupes: [{ hits: [300] }, { hits: Array(17).fill(99_999) }, { hits: Array(17).fill(-1) }, { hits: Array(17).fill(20) }, {}],
    verres: [{ taps: [[300, 4]] }, { taps: [[300, -1]] }, { taps: [[900, 0], [300, 0]] }, { taps: Array(9).fill([300, 0]) }, { taps: [[99_999, 0]] }, {}],
    poupees: [{ times: [500, 300], misses: 0 }, { times: Array(9).fill(500), misses: 0 }, { times: [500], misses: -1 }, { times: [500] }, { misses: 0 }],
    cible: [{ throws: [300, 350] }, { throws: [99_999] }, { throws: Array.from({ length: 9 }, (_, i) => 300 * (i + 1)) }, {}],
    torchon: [
      { rubbed: [100, 100, 100, 100, 100], ms: null },
      { rubbed: [100, 100, 100, 100, 99], ms: 3_000 },
      { rubbed: [100, 100, 100, 100, 100], ms: 200 },
      { rubbed: [100], ms: 3_000 },
      { rubbed: [0, 0, 0, 0, 101], ms: null },
      {},
    ],
    couloir: [{ ms: 3_000, rows: 4, knocked: 0 }, { ms: 100, rows: 5, knocked: 0 }, { ms: null, rows: 6, knocked: 0 }, { ms: null, rows: 2, knocked: 400 }, {}],
    fusee: [{ holds: [[10, 5]] }, { holds: [[0, 500], [400, 600]] }, { holds: [[0, 99_999]] }, { holds: [[0, null]] }, {}],
    pont: [{ holds: [10] }, { holds: [99_999] }, { holds: Array(6).fill(300) }, { holds: '300' }, {}],
    karaoke: [{ taps: [400, 300] }, { taps: [-5] }, { taps: [99_999] }, { taps: Array(41).fill(500) }, {}],
    videur: [{ picks: [[400, 0]] }, { picks: [[400, 1], [450, 1]] }, { picks: [[99_999, 1]] }, { picks: Array.from({ length: 13 }, (_, i) => [400 * (i + 1), 1]) }, {}],
    chenille: [{ ms: 500, joined: 7, cuts: 0 }, { ms: 4_000, joined: 6, cuts: 0 }, { ms: null, joined: 8, cuts: 0 }, { ms: null, joined: 3, cuts: 400 }, {}],
    lave: [{ hops: [[300, 9]] }, { hops: [[300, -1]] }, { hops: [[500, 1], [400, 2]] }, { hops: [[99_999, 1]] }, { hops: Array(61).fill([300, 1]) }, {}],
    mur: [{ taps: [400, 300] }, { taps: [-5] }, { taps: [99_999] }, { taps: Array(81).fill(500) }, {}],
    sabre: [{ cuts: [300] }, { cuts: Array(16).fill(99_999) }, { cuts: Array(16).fill(-1) }, { cuts: Array(16).fill('300') }, {}],
    crepe: [{ flips: [900] }, { flips: Array(4).fill(20) }, { flips: Array(4).fill(99_999) }, {}],
    chaises: [
      { sits: [[0, 300]], early: 0 },
      { sits: [[3, 300], null, null], early: 0 },
      { sits: [[0, 20], null, null], early: 0 },
      { sits: [[0, 5_000], null, null], early: 0 },
      { sits: [null, null, null], early: -1 },
      { sits: [null, null, null] },
    ],
    ane: [{ pins: [[100, 100, 400]] }, { pins: [[100, 100, 9_999], null, null] }, { pins: [[9_999, 100, 400], null, null] }, { pins: [[100.5, 100, 400], null, null] }, {}],
    jackpot: [{ stops: [300, 350] }, { stops: [99_999] }, { stops: [300, 600, 900, 1_200] }, {}],
    artifice: [{ lit: [300] }, { lit: Array(9).fill(99_999) }, { lit: Array(9).fill(20) }, {}],
    salto: [{ holds: [[10, 5]] }, { holds: [[0, 500], [400, 600]] }, { holds: [[0, 99_999]] }, { holds: [[0, null]] }, {}],
    slalom: [{ turns: [400, 300] }, { turns: [-5] }, { turns: [99_999] }, { turns: Array(81).fill(500) }, {}],
    rasbord: [{ served: [100, 101], ms: 4_000 }, { served: Array(5).fill(100), ms: 4_000 }, { served: [100, 100], ms: 200 }, { served: [100], ms: 99_999 }, { served: [100] }, {}],
    limbo: [{ holds: [[10, 5]] }, { holds: [[0, 500], [400, 600]] }, { holds: [[0, 99_999]] }, { holds: Array(61).fill([0, 1]) }, {}],
    cles: [{ found: [100] }, { found: [900, 950] }, { found: [900, 1_800, 2_700, 3_600] }, { found: [99_999] }, {}],
    pailles: [{ picks: [[900, 3]] }, { picks: [[900, 1], [1_000, 1]] }, { picks: [[900, -1]] }, { picks: [[99_999, 1]] }, {}],
    bulles: [{ popped: 21, ms: 4_000 }, { popped: 22, ms: 200 }, { popped: 22, ms: null }, { popped: 23, ms: 4_000 }, { popped: 4 }],
    tartes: [{ moves: [[300, 0]] }, { moves: [[300, 2]] }, { moves: [[500, 1], [400, 1]] }, { moves: [[99_999, 1]] }, { moves: Array(81).fill([300, 1]) }, {}],
    houla: [{ laps: [50] }, { laps: [400, 450] }, { laps: [99_999] }, { laps: Array.from({ length: 30 }, (_, i) => 200 * (i + 1)) }, {}],
    danse: [{ moves: [[300, 4]] }, { moves: [[300, 1], [330, 1]] }, { moves: [[99_999, 1]] }, { moves: Array.from({ length: 61 }, (_, i) => [100 * (i + 1), 1]) }, {}],
    traverse: [{ steps: [300, 400] }, { steps: [-5] }, { steps: [99_999] }, { steps: Array.from({ length: 61 }, (_, i) => 150 * (i + 1)) }, {}],
  }

  it.each(RAFALE_MINI_IDS)('%s : la mesure est refusée', (id) => {
    const plan: MiniPlan = planOf(id, 3, 0)
    for (const raw of refused[id]) expect(parseMini(plan, raw as Record<string, unknown>)).toBeNull()
  })
})
