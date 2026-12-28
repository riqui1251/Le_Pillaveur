import type { MiniMeasure, MiniPlan } from './index'
import { nutCaught } from './cacahuetes'
import { DARTS, DART_GAP_MS, dartsThrown } from './cible'
import { clubSwing } from './club'
import { stoolAt, type StoolPush } from './debout'
import { fuseePilot } from './fusee'
import { SLIDE_START } from './glisse'
import { reelFace } from './jackpot'
import { karaokeNotes } from './karaoke'
import { limboPilot } from './limbo'
import { PAILLES_COUNTS, strawEnd } from './pailles'
import { pourLevel } from './pression'
import { rondTrace } from './rond'
import { slalomPilot } from './slalom'
import { tartesEscape, tartesLane, type TartesMove } from './tartes'
import { traverseCalmly } from './traverse'
import { letsIn } from './videur'

/** Le coup parfait, calculé depuis le plan : celui d'un joueur qui saurait tout d'avance. */
export function perfectMini(plan: MiniPlan): MiniMeasure {
  switch (plan.id) {
    case 'rond':
      return {
        id: 'rond',
        trace: rondTrace(
          Array.from({ length: 90 }, (_, i): [number, number] => {
            const a = (i / 89) * 2 * Math.PI
            return [100 * Math.cos(a), 100 * Math.sin(a)]
          })
        ),
        splash: false,
      }
    case 'zinc': {
      const starts = [0, ...plan.looks.map((look) => look.toMs)]
      const ends = [...plan.looks.map((look) => look.fromMs), plan.durationMs]
      return { id: 'zinc', holds: starts.map((from, i) => [from, ends[i]] as const).filter(([from, to]) => from < to) }
    }
    case 'photo':
      return { id: 'photo', at: Math.round((plan.windows[0][0] + plan.windows[0][1]) / 2) }
    case 'toc':
      return { id: 'toc', knocks: plan.knocks }
    case 'glisse':
      return {
        id: 'glisse',
        pulls: [[Number(((SLIDE_START[0] - plan.target[0]) / 3.3).toFixed(1)), Number(((SLIDE_START[1] - plan.target[1]) / 3.3).toFixed(1))]],
      }
    case 'club':
      return {
        id: 'club',
        drops: plan.slices.map((slice) => {
          let t = 200
          while (Math.abs(clubSwing(slice, t) - 180) > 1) t += 1
          return t
        }),
      }
    case 'gobelets':
      return { id: 'gobelets', cup: plan.end, ms: 500 }
    case 'foule':
      return { id: 'foule', ms: 800, misses: 0 }
    case 'cacahuetes':
      return {
        id: 'cacahuetes',
        xs: plan.drops.map((drop) => {
          if (!drop.ice) return drop.x
          return [drop.x - 60, drop.x + 60].find((x) => x >= 34 && x <= 326 && !nutCaught(drop.x, x)) ?? 180
        }),
      }
    case 'saute':
      return { id: 'saute', jumps: plan.hurdles.map((hurdle) => Math.round(hurdle.atMs - plan.jumpMs / 2)) }
    case 'debout': {
      const pushes: StoolPush[] = []
      let free = 0
      for (let t = 100; t < plan.durationMs; t += 10) {
        const now = stoolAt(plan, pushes, t)
        const soon = stoolAt(plan, pushes, t + 60)
        if (now.fellAt !== null) break
        if (t < free || Math.abs(soon.angle) <= 6 || Math.abs(soon.angle) <= Math.abs(now.angle)) continue
        pushes.push([t, soon.angle > 0 ? 1 : -1])
        free = t + 150
      }
      return { id: 'debout', pushes }
    }
    case 'pression': {
      let ms = 90
      while (pourLevel(plan, ms) < plan.mark) ms += 1
      return { id: 'pression', ms }
    }
    case 'taupes':
      return { id: 'taupes', hits: plan.pops.map(([, , who]) => (who === 0 ? 300 : null)) }
    case 'verres':
      return { id: 'verres', taps: plan.notes.map((glass, i) => [300 * (i + 1), glass] as const) }
    case 'poupees':
      return { id: 'poupees', times: plan.spots.map((_, i) => 600 + 300 * i), misses: 0 }
    case 'cible': {
      const throws: number[] = []
      for (let t = 200; throws.length < DARTS && t <= plan.durationMs; t += 10) {
        const last = throws[throws.length - 1] ?? -DART_GAP_MS
        if (t - last >= DART_GAP_MS && dartsThrown(plan, [...throws, t])[throws.length].fate === 'stuck') throws.push(t)
      }
      return { id: 'cible', throws }
    }
    case 'torchon':
      return { id: 'torchon', rubbed: plan.stains.map(() => 100), ms: 2_800 }
    case 'couloir':
      return { id: 'couloir', ms: 2_600, rows: plan.gaps.length, knocked: 0 }
    case 'fusee':
      return { id: 'fusee', holds: fuseePilot(plan, { lateMs: 10, stepMs: 60, aim: () => 0 }) }
    case 'pont':
      return { id: 'pont', holds: plan.spans.map(([gap, wide]) => Math.round((gap + wide / 2) / plan.grow)) }
    case 'karaoke':
      return { id: 'karaoke', taps: karaokeNotes(plan).map(({ atMs }) => atMs) }
    case 'videur':
      return { id: 'videur', picks: plan.queue.map((_, i) => [380 * (i + 1), letsIn(plan, i)] as const) }
    case 'chenille':
      return { id: 'chenille', ms: 3_400, joined: plan.friends.length, cuts: 0 }
    case 'lave':
      return { id: 'lave', hops: plan.waves.map(({ atMs, cool }) => [atMs + 300, cool[0]] as const) }
    case 'mur': {
      const taps: number[] = []
      plan.walls.forEach(({ turn }, i) => {
        const from = i === 0 ? 200 : plan.walls[i - 1].atMs + 100
        const need = (turn - (taps.length % 4) + 4) % 4
        for (let step = 0; step < need; step += 1) taps.push(from + 160 * step)
      })
      return { id: 'mur', taps }
    }
    case 'sabre':
      return { id: 'sabre', cuts: plan.flights.map(({ kind }) => (kind === 0 ? null : Math.round(plan.airMs / 2))) }
    case 'crepe':
      return { id: 'crepe', flips: plan.goldens }
    case 'chaises':
      return { id: 'chaises', sits: plan.rounds.map(({ takenMs }) => [takenMs.indexOf(Math.max(...takenMs)), 330] as const), early: 0 }
    case 'ane':
      return { id: 'ane', pins: plan.donkeys.map(({ x, y }) => [x, y, 600] as const) }
    case 'jackpot': {
      let t = 200
      const stops = plan.reels.map((reel) => {
        while (reelFace(reel, t) === 0) t += 1
        while (reelFace(reel, t) !== 0) t += 1
        const at = Math.round(t + reel.stepMs / 2)
        t = at + 200
        return at
      })
      return { id: 'jackpot', stops }
    }
    case 'artifice':
      return { id: 'artifice', lit: plan.rockets.map(() => plan.riseMs) }
    case 'salto':
      return { id: 'salto', holds: plan.leaps.map(({ atMs, turnMs }) => [atMs + 60, atMs + 60 + turnMs] as const) }
    case 'slalom':
      return { id: 'slalom', turns: slalomPilot(plan, () => 0) }
    case 'rasbord':
      return { id: 'rasbord', served: [100, 100, 100, 100], ms: 6_800 }
    case 'limbo':
      return { id: 'limbo', holds: limboPilot(plan, 90, () => 0) }
    case 'cles':
      return { id: 'cles', found: [900, 1_900, 2_900] }
    case 'pailles':
      return { id: 'pailles', picks: plan.knots.map((knot, i) => [1_200 + 1_500 * i, strawEnd(knot, knot.mine)] as const).slice(0, PAILLES_COUNTS.length) }
    case 'bulles':
      return { id: 'bulles', popped: plan.full.length, ms: 4_000 }
    case 'tartes': {
      const moves: TartesMove[] = []
      plan.volleys.forEach(({ atMs }, volley) => {
        const from = tartesLane(moves, atMs - plan.flyMs)
        const to = tartesEscape(plan, moves, volley)
        for (let step = 0; step < Math.abs(to - from); step += 1) moves.push([atMs - plan.flyMs + 200 + 160 * step, Math.sign(to - from)])
      })
      return { id: 'tartes', moves }
    }
    case 'houla':
      return { id: 'houla', laps: Array.from({ length: plan.goal }, (_, i) => 400 * (i + 1)) }
    case 'danse':
      return { id: 'danse', moves: plan.steps.map((way, i) => [360 * (i + 1), way] as const) }
    case 'traverse':
      return { id: 'traverse', steps: traverseCalmly(plan) }
  }
}
