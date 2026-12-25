/**
 * Une manche de La Rafale à plusieurs, vue du serveur : ce que jouent les bots, ce que chacun a fait
 * en clair, et qui boit. Les téléphones n'envoient que leur mesure (`solo.ts`).
 */

import type { SeededRng } from '@/lib/petit-buveur/rng'
import { personaForBotName } from '@/lib/online/bot-personas'
import { rafalePace, type RafalePace } from './bots'
import type { RafaleLabel } from './engine'
import { isMiniMeasure, isMiniPlan, miniBot, miniLabel } from './mini'
import { COUPS_WINDOW_MS, DRAW_MS, SPRINT_MS, between, within, type RafaleTablePlan } from './rounds'
import { MAX_COUNT_TAPS, averageHold, type RafaleMeasure } from './solo'

/** Vitesse d'un bot d'après son personnage ; un joueur parti, remplacé sous son pseudo, joue moyennement. */
export function rafaleSeatPace(name: string): RafalePace {
  const persona = personaForBotName(name)
  return persona ? rafalePace(persona.tempoMinMs) : 'medium'
}

/** Écart habituel d'un bot au chrono, en ms. */
const CLOCK_MISS_MS: Readonly<Record<RafalePace, number>> = { fast: 420, medium: 260, slow: 160 }

/** Ce qu'un bot fait de la manche. Aucun ne lit la réponse : ils jouent comme on joue, bien ou mal selon leur tempérament. */
export function rafaleBotMeasure(plan: RafaleTablePlan, pace: RafalePace, rng: SeededRng): RafaleMeasure {
  if (isMiniPlan(plan)) return miniBot(plan, pace, rng)
  switch (plan.id) {
    case 'degaine':
      return rng.chance(0.12) ? { id: 'degaine', rt: null } : { id: 'degaine', rt: within(rng, DRAW_MS[pace]) }
    case 'trois':
      // Lire deux dés prend un peu plus de temps qu'un mot rouge.
      return rng.chance(0.12) ? { id: 'trois', rt: null } : { id: 'trois', rt: within(rng, DRAW_MS[pace]) + rng.int(30, 90) }
    case 'pile':
      return { id: 'pile', at: Math.round(plan.seconds * 1000 + (between(rng, -1, 1) + between(rng, -1, 1)) * CLOCK_MISS_MS[pace]) }
    case 'ballon': {
      const pumps = rng.int(14, 27)
      return pumps >= plan.limit ? { id: 'ballon', pumps: plan.limit, popped: true } : { id: 'ballon', pumps, popped: false }
    }
    case 'hilo': {
      const sensible = plan.card.rank < 7 || (plan.card.rank === 7 && rng.chance(0.5))
      return { id: 'hilo', up: rng.chance(0.85) ? sensible : !sensible }
    }
    case 'rien':
      return { id: 'rien', touched: rng.chance(0.15) }
    case 'compte': {
      const miss = rng.chance(0.6) ? 0 : rng.chance(0.8) ? 1 : 2
      const taps = plan.glasses.length + (rng.chance(0.5) ? miss : -miss)
      return { id: 'compte', taps: Math.min(MAX_COUNT_TAPS, Math.max(0, taps)) }
    }
    case 'coups':
      return { id: 'coups', taps: plan.goal, ms: Math.min(COUPS_WINDOW_MS, within(rng, SPRINT_MS[pace])) }
  }
}

/** Ce qui s'écrit à côté du pion à la révélation. */
export function rafaleMeasureLabel(plan: RafaleTablePlan, measure: RafaleMeasure): RafaleLabel {
  if (isMiniMeasure(measure)) return isMiniPlan(plan) ? miniLabel(plan, measure) : { t: 'absent' }
  switch (measure.id) {
    case 'degaine':
    case 'trois':
      return measure.rt === null ? { t: measure.late ? 'late' : 'early' } : { t: 'seconds', ms: measure.rt }
    case 'pile':
      return measure.at === null ? { t: 'never' } : { t: 'seconds', ms: measure.at }
    case 'ballon':
      if (measure.popped) return { t: 'pop' }
      return measure.pumps === 0 ? { t: 'none' } : { t: 'count', n: measure.pumps }
    case 'hilo':
      return { t: plan.id === 'hilo' && measure.up === plan.next.rank > plan.card.rank ? 'right' : 'wrong' }
    case 'rien':
      return { t: measure.touched ? 'caved' : 'still' }
    case 'compte':
      return measure.taps === 0 ? { t: 'none' } : { t: 'count', n: measure.taps }
    case 'coups':
      if (measure.ms !== null) return { t: 'seconds', ms: measure.ms }
      return { t: 'of', n: measure.taps, goal: plan.id === 'coups' ? plan.goal : measure.taps }
    case 'patate':
      return measure.boom ? { t: 'boom' } : { t: 'seconds', ms: averageHold(measure.holds) }
  }
}

/**
 * Qui boit une gorgée : le ou les derniers de la manche. Personne si toute la table a fait pareil,
 * sauf si personne n'a rien marqué : là, tournée générale. `played` : les seuls joueurs qui ont
 * répondu, un téléphone muet perd ses points mais ne fait pas boire son propriétaire.
 */
export function rafaleDrinkers(played: readonly { id: string; points: number }[]): string[] {
  if (played.length < 2) return []
  const low = Math.min(...played.map((row) => row.points))
  const high = Math.max(...played.map((row) => row.points))
  return low === high && low > 0 ? [] : played.filter((row) => row.points === low).map((row) => row.id)
}
