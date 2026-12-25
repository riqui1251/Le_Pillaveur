import type { MiniMeasure, MiniPlan } from './index'
import { nutCaught } from './cacahuetes'
import { clubSwing } from './club'
import { stoolAt, type StoolPush } from './debout'
import { SLIDE_START } from './glisse'
import { pourLevel } from './pression'
import { rondTrace } from './rond'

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
  }
}
