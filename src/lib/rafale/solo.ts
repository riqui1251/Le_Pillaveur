/**
 * Score de La Rafale : huit manches notées sur cent, seul ou à plusieurs en ligne (`rafaleRoundPoints`).
 *
 * Le téléphone n'envoie jamais de points, seulement ce qu'il a MESURÉ (temps de réaction, coups
 * comptés…). Le serveur retire les mêmes plans depuis la graine qu'il a fournie, bots compris, et
 * refait le calcul avec les fonctions de ce fichier : le score affiché et le score classé sont le même.
 */

import { isMiniMeasure, isMiniPlan, miniMinMs, miniPoints, parseMini, type MiniMeasure } from './mini'
import {
  COMPTE_ANSWER_MS,
  COUPS_WINDOW_MS,
  HILO_REVEAL_MS,
  PILE_AFTER_MS,
  PILE_GRACE_MS,
  RAFALE_ROUNDS,
  RIEN_LAST_MS,
  SIGNAL_ANTICIPATION_MS,
  SIGNAL_WINDOW_MS,
  type PatatePlan,
  type RafalePlan,
} from './rounds'
import { RAFALE_BEATS, RAFALE_BEAT_MS, RAFALE_VERDICT_MS, rafaleBriefMs, rafaleSettleMs } from './timing'

export type RafaleMeasure =
  /** Réaction en ms après le signal ; null : trop tôt, ou jamais (`late`, qui ne change que l'étiquette). */
  | { id: 'degaine' | 'trois'; rt: number | null; late?: true }
  /** Chrono arrêté, en ms ; null : jamais touché. */
  | { id: 'pile'; at: number | null }
  /** Temps gardé à chaque passage de la patate, en ms ; touchers trop tôt ; explosion chez le joueur. */
  | { id: 'patate'; holds: readonly number[]; early: number; boom: boolean }
  /** Coups de pompe du joueur ; `popped` : le ballon a éclaté sur l'un d'eux. */
  | { id: 'ballon'; pumps: number; popped: boolean }
  | { id: 'hilo'; up: boolean }
  | { id: 'rien'; touched: boolean }
  | { id: 'compte'; taps: number }
  /** `ms` : temps mis pour finir ; null tant que l'objectif n'est pas atteint. */
  | { id: 'coups'; taps: number; ms: number | null }
  | MiniMeasure

/** Ce que coûte un bot passé devant, ou une patate touchée trop tôt. */
export const RAFALE_PENALTY = 10
/** Une manche est réussie à partir de là : le pion saute, le son est bon. */
export const RAFALE_GOOD_POINTS = 60

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

/** 150 ms valent 100 points, 250 ms 80, 400 ms 50 ; un bon signal rapporte toujours au moins 5 points. */
export function reactionPoints(rt: number): number {
  return Math.round(clamp(130 - rt / 5, 5, 100))
}

/** Un temps s'affiche et se compare au centième : à temps affiché égal, le joueur est devant. */
export const rafaleHundredths = (ms: number): number => Math.round(ms / 10)

const quicker = (bot: number, mine: number) => rafaleHundredths(bot) < rafaleHundredths(mine)

/** Places des bots passés devant le joueur ; vide pour les manches qui ne sont pas une course. */
export function rafaleBotsAhead(plan: RafalePlan, measure: RafaleMeasure): number[] {
  const places = <T,>(bots: readonly T[], ahead: (bot: T) => boolean) => bots.flatMap((bot, i) => (ahead(bot) ? [i + 1] : []))
  if (plan.id === 'degaine' && measure.id === 'degaine') {
    const mine = measure.rt ?? SIGNAL_WINDOW_MS
    return places(plan.bots, (bot) => bot.fooledAt === null && quicker(bot.rt, mine))
  }
  if (plan.id === 'coups' && measure.id === 'coups') {
    const mine = measure.ms ?? COUPS_WINDOW_MS
    return places(plan.bots, (ms) => quicker(ms, mine))
  }
  return []
}

/** Temps moyen gardé par passage. Le joueur a eu la patate au moins une fois, sauf si elle lui a sauté au nez. */
export function averageHold(holds: readonly number[]): number {
  return holds.length > 0 ? holds.reduce((sum, ms) => sum + ms, 0) / holds.length : 0
}

/** On voit la patate venir : 60 ms de moyenne valent 100 points, 150 ms 82, 300 ms 52. */
export function keptPoints(averageMs: number): number {
  return Math.round(clamp(112 - 0.2 * averageMs, 10, 100))
}

function measuredPoints(plan: RafalePlan, measure: RafaleMeasure): number {
  if (isMiniMeasure(measure)) return isMiniPlan(plan) ? miniPoints(plan, measure) : 0
  const lost = RAFALE_PENALTY * rafaleBotsAhead(plan, measure).length
  switch (measure.id) {
    case 'degaine':
    case 'trois':
      return measure.rt === null ? 0 : Math.max(5, reactionPoints(measure.rt) - lost)
    case 'pile':
      if (plan.id !== 'pile' || measure.at === null) return 0
      return Math.round(clamp(102 - 90 * Math.abs(measure.at / 1000 - plan.seconds), 0, 100))
    case 'patate':
      return measure.boom ? 0 : Math.max(0, keptPoints(averageHold(measure.holds)) - RAFALE_PENALTY * measure.early)
    case 'ballon': {
      if (plan.id !== 'ballon' || measure.popped) return 0
      // Les bots pompent aussi : sept coups sur dix suffisent. Seul devant son ballon, il faut aller le chercher au dernier coup.
      const full = plan.schedule.length > 0 ? 0.7 * plan.limit : plan.limit - 1
      return Math.min(100, Math.round((100 * measure.pumps) / full))
    }
    case 'hilo':
      return plan.id === 'hilo' && measure.up === plan.next.rank > plan.card.rank ? 100 : 0
    case 'rien':
      return measure.touched ? 0 : 100
    case 'compte':
      return plan.id === 'compte' ? clamp(100 - 35 * Math.abs(measure.taps - plan.glasses.length), 0, 100) : 0
    case 'coups':
      if (plan.id !== 'coups') return 0
      if (measure.ms === null) return Math.max(0, Math.round((measure.taps / plan.goal) * 40) - lost)
      return Math.max(5, Math.round(clamp(150 - 28 * (measure.ms / 1000), 5, 100)) - lost)
  }
}

export function rafaleRoundPoints(plan: RafalePlan, measure: RafaleMeasure): number {
  return plan.id === measure.id ? measuredPoints(plan, measure) : 0
}

export function soloTotal(plans: readonly RafalePlan[], measures: readonly RafaleMeasure[]): number {
  return plans.reduce((sum, plan, i) => sum + (measures[i] ? rafaleRoundPoints(plan, measures[i]) : 0), 0)
}

/** Vingt coups en moins d'une seconde : personne ne tape à cette cadence, même à deux mains. */
export const MIN_TAP_GAP_MS = 45
/** Personne ne compte jusqu'à soixante en moins de quatre secondes. */
export const MAX_COUNT_TAPS = 60
/** Au-delà, la mèche la plus longue est consumée. */
export const MAX_HOLD_MS = 9_500
/** La manche vaut déjà zéro bien avant. */
export const MAX_EARLY_TAPS = 99

const isInt = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max

const isCount = (list: unknown, max: number): list is unknown[] => Array.isArray(list) && list.length <= max

function parsePotato(plan: PatatePlan, m: Record<string, unknown>): RafaleMeasure | null {
  const { holds, early, boom } = m
  if (typeof boom !== 'boolean' || !isInt(early, 0, MAX_EARLY_TAPS)) return null
  if (!isCount(holds, plan.route.filter((seat) => seat === 0).length)) return null
  if (!holds.every((ms) => isInt(ms, 0, MAX_HOLD_MS)) || (!boom && holds.length === 0)) return null
  return { id: 'patate', holds: holds as number[], early, boom }
}

/** Mesure reçue d'un téléphone, ramenée à son type ; null si elle ne peut pas venir de cette manche. */
export function parseRafaleMeasure(plan: RafalePlan, raw: unknown): RafaleMeasure | null {
  if (typeof raw !== 'object' || raw === null) return null
  const m = raw as Record<string, unknown>
  if (m.id !== plan.id) return null
  if (isMiniPlan(plan)) return parseMini(plan, m)
  switch (plan.id) {
    case 'degaine':
    case 'trois':
      if (m.rt === null) return { id: plan.id, rt: null, ...(m.late === true ? { late: true } : {}) }
      return isInt(m.rt, SIGNAL_ANTICIPATION_MS, SIGNAL_WINDOW_MS) ? { id: plan.id, rt: m.rt } : null
    case 'pile':
      return m.at === null || isInt(m.at, PILE_GRACE_MS, plan.seconds * 1000 + PILE_AFTER_MS) ? { id: 'pile', at: m.at } : null
    case 'patate':
      return parsePotato(plan, m)
    case 'ballon': {
      if (typeof m.popped !== 'boolean') return null
      // Le coup qui fait éclater compte ; sans lui, il en restait au moins un pour un bot.
      return isInt(m.pumps, m.popped ? 1 : 0, m.popped ? plan.limit : plan.limit - 1) ? { id: 'ballon', pumps: m.pumps, popped: m.popped } : null
    }
    case 'hilo':
      return typeof m.up === 'boolean' ? { id: 'hilo', up: m.up } : null
    case 'rien':
      return typeof m.touched === 'boolean' ? { id: 'rien', touched: m.touched } : null
    case 'compte':
      return isInt(m.taps, 0, MAX_COUNT_TAPS) ? { id: 'compte', taps: m.taps } : null
    case 'coups':
      if (!isInt(m.taps, 0, plan.goal)) return null
      if (m.taps < plan.goal) return m.ms === null ? { id: 'coups', taps: m.taps, ms: null } : null
      return isInt(m.ms, plan.goal * MIN_TAP_GAP_MS, COUPS_WINDOW_MS) ? { id: 'coups', taps: m.taps, ms: m.ms } : null
  }
}

export function parseRafaleMeasures(plans: readonly RafalePlan[], raw: unknown): RafaleMeasure[] | null {
  if (!Array.isArray(raw) || raw.length !== RAFALE_ROUNDS || plans.length !== RAFALE_ROUNDS) return null
  const measures: RafaleMeasure[] = []
  for (let i = 0; i < plans.length; i += 1) {
    const measure = parseRafaleMeasure(plans[i], raw[i])
    if (!measure) return null
    measures.push(measure)
  }
  return measures
}

const sumMs = (cues: readonly { ms: number }[]) => cues.reduce((sum, cue) => sum + cue.ms, 0)

/** Durée minimale de l'épreuve elle-même pour obtenir cette mesure (0 quand elle a pu s'arrêter d'emblée). */
function minimumPlayMs(plan: RafalePlan, measure: RafaleMeasure): number {
  if (isMiniMeasure(measure)) return isMiniPlan(plan) ? miniMinMs(plan, measure) : 0
  switch (measure.id) {
    case 'degaine':
    case 'trois':
      return (plan.id === 'degaine' || plan.id === 'trois') && measure.rt !== null ? sumMs(plan.decoys) + measure.rt : 0
    case 'pile':
      return measure.at ?? (plan.id === 'pile' ? plan.seconds * 1000 + PILE_AFTER_MS : 0)
    case 'patate':
      return plan.id === 'patate' ? plan.fuseMs : 0
    case 'ballon':
      // Le ballon a éclaté sur un bot : tous leurs coups qui manquaient ont eu lieu.
      return plan.id === 'ballon' && !measure.popped ? plan.schedule[plan.limit - measure.pumps - 1].ms : 0
    case 'hilo':
      return plan.id === 'hilo' ? plan.durationMs + HILO_REVEAL_MS : 0
    case 'rien':
      return plan.id === 'rien' && !measure.touched ? plan.stepMs * plan.temptations.length + RIEN_LAST_MS : 0
    case 'compte':
      return plan.id === 'compte' ? plan.showMs + COMPTE_ANSWER_MS : 0
    case 'coups':
      return measure.ms ?? COUPS_WINDOW_MS
  }
}

/** Temps en dessous duquel cette série n'a pas pu être jouée : décompte, consignes, épreuves et points affichés. */
export function minimumSoloMs(plans: readonly RafalePlan[], measures: readonly RafaleMeasure[]): number {
  return plans.reduce(
    (sum, plan, i) =>
      sum + rafaleBriefMs(i, plan.id) + minimumPlayMs(plan, measures[i]) + rafaleSettleMs(plan.id) + (i < plans.length - 1 ? RAFALE_VERDICT_MS : 0),
    RAFALE_BEATS * RAFALE_BEAT_MS
  )
}
