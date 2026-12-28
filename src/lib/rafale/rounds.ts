/**
 * Les manches de La Rafale : neuf jeux du site ramenés à six secondes, et quarante-deux mini-jeux dessinés
 * pour elle (`mini/`). En local, un joueur seul (contre trois bots quand la manche en demande) ; en
 * ligne, toute une table, chacun son téléphone.
 *
 * Ce module ne fait que TIRER une manche (son « plan » : leurres, cartes, limite du ballon, gestes
 * des bots…) à partir d'une graine. Le serveur retire les mêmes plans pour recalculer un score, donc
 * l'ordre des tirages fait partie du contrat : le changer invalide les séries en cours, rien de plus
 * (aucun plan n'est enregistré).
 */

import { createRng, type SeededRng } from '@/lib/petit-buveur/rng'
import { RAFALE_BOTS, rafaleBots, type RafalePace } from './bots'
import { RAFALE_MINI_IDS, drawMini, isMiniId, isMiniPlan, miniPlayMs, type MiniPlan } from './mini'
import { MINI_GESTURES, MINI_OPENERS, type RafaleMiniId } from './mini/ids'
import { between } from './mini/kit'
import { rafaleWeekDate } from './week'

/** Les jeux du site : un seul geste, toucher son pion. */
const CLASSIC_ROUND_IDS = ['degaine', 'trois', 'pile', 'patate', 'ballon', 'hilo', 'rien', 'compte', 'coups'] as const
export const RAFALE_ROUND_IDS = [...CLASSIC_ROUND_IDS, ...RAFALE_MINI_IDS] as const
export type RafaleRoundId = (typeof RAFALE_ROUND_IDS)[number]

export const RAFALE_ROUNDS = 8
export const RAFALE_ROUND_POINTS = 100
export const RAFALE_MAX_POINTS = RAFALE_ROUNDS * RAFALE_ROUND_POINTS

/** Les manches qui n'ont pas de sens sans adversaire : trois bots s'y assoient en face du joueur. */
const BOT_ROUNDS: readonly RafaleRoundId[] = ['degaine', 'patate', 'ballon', 'coups']

export function rafaleHasBots(id: RafaleRoundId): boolean {
  return BOT_ROUNDS.includes(id)
}

/** Où tombent les trois jeux du site dans une série : jamais en ouverture, jamais deux de suite. */
const CLASSIC_SLOTS: readonly (readonly number[])[] = [1, 2, 3].flatMap((a) =>
  [3, 4, 5].flatMap((b) => [5, 6, 7].flatMap((c) => (b - a > 1 && c - b > 1 ? [[a, b, c]] : [])))
)
const CLASSICS_PER_SERIES = 3

/** Identifiants neutres : chaque langue a ses propres mots (games.rafale.decoys.*, games.rafale.temptations.*). */
export const RAFALE_DECOY_IDS = ['decoy1', 'decoy2', 'decoy3', 'decoy4', 'decoy5', 'decoy6', 'decoy7', 'decoy8'] as const
export type RafaleDecoyId = (typeof RAFALE_DECOY_IDS)[number]
export const RAFALE_TEMPTATION_IDS = ['hurry', 'free', 'press', 'won', 'here', 'fire'] as const
export type RafaleTemptationId = (typeof RAFALE_TEMPTATION_IDS)[number]

/** Fenêtre pour réagir au signal (Dégaine, Monsieur 3). */
export const SIGNAL_WINDOW_MS = 1_700
/** Sous 100 ms après le signal, personne n'a pu le voir : toucher trop tôt (même règle que Dégaine). */
export const SIGNAL_ANTICIPATION_MS = 100
/** Pile Poil : le chrono se cache, et la manche se ferme un peu après la cible. */
export const PILE_VISIBLE_MS = 1_900
export const PILE_AFTER_MS = 2_100
/** Un doigt qui rebondit au départ du chrono n'arrête pas le temps. */
export const PILE_GRACE_MS = 600
export const PATATE_FIRST_FLIGHT_MS = 420
export const PATATE_PASS_FLIGHT_MS = 280
/** Le doigt qui vient de relancer la patate peut rebondir : ce n'est pas « trop tôt ». */
export const PATATE_BOUNCE_MS = 160
/** Toucher à peine avant qu'elle se pose : elle repart aussitôt, sans pénalité. */
export const PATATE_SLACK_MS = 90
/** Elle n'explose jamais au nez d'un joueur qui vient de la recevoir : le temps d'un bon réflexe. */
export const PATATE_GRACE_MS = 380
/** Plus de patates que la mèche la plus longue n'en laisse passer. */
const PATATE_LANDINGS = 40
/** Sans le joueur, les bots font éclater le ballon à cet instant-là ; chacun son ballon, on s'arrête là. */
export const BALLON_LAST_MS = 7_000
export const HILO_REVEAL_MS = 520
export const RIEN_LAST_MS = 1_000
export const COMPTE_ANSWER_MS = 3_900
export const COUPS_GOAL = 20
export const COUPS_WINDOW_MS = 5_600

export type RafaleDieFace = 1 | 2 | 3 | 4 | 5 | 6
export type RafaleThrow = { dice: readonly [RafaleDieFace, RafaleDieFace]; tilt: readonly [number, number] }
export type RafaleSuit = 'heart' | 'spade' | 'diamond' | 'club'
export type RafaleCard = { rank: number; suit: RafaleSuit }
/** Un verre sur la nappe : centre en %, inclinaison en degrés. */
export type RafaleGlass = { x: number; y: number; tilt: number }
/** Un bot à Dégaine : sa réaction au signal, ou l'instant (depuis le départ) où un leurre l'a eu. */
export type RafaleDrawer = { rt: number; fooledAt: number | null }

/* Places : le joueur est la 0, les bots les 1 à 3. */
export type DegainePlan = {
  id: 'degaine'
  decoys: readonly { word: RafaleDecoyId; ms: number }[]
  bots: readonly RafaleDrawer[]
}
export type TroisPlan = { id: 'trois'; decoys: readonly { roll: RafaleThrow; ms: number }[]; target: RafaleThrow }
export type PilePlan = { id: 'pile'; seconds: number }
export type PatatePlan = {
  id: 'patate'
  fuseMs: number
  /** Chez qui la patate se pose, vol après vol. */
  route: readonly number[]
  /** Temps qu'elle reste chez un bot, au même rang que `route` ; 0 chez le joueur, qui décide. */
  botHolds: readonly number[]
}
export type BallonPlan = {
  id: 'ballon'
  limit: number
  /** Les coups de pompe des bots, dans l'ordre : à eux seuls, ils font éclater le ballon. Vide en ligne : chacun gonfle le sien. */
  schedule: readonly { seat: number; ms: number }[]
}
export type HiloPlan = { id: 'hilo'; card: RafaleCard; next: RafaleCard; durationMs: number }
export type RienPlan = { id: 'rien'; temptations: readonly RafaleTemptationId[]; stepMs: number }
export type ComptePlan = { id: 'compte'; glasses: readonly RafaleGlass[]; showMs: number }
export type CoupsPlan = {
  id: 'coups'
  goal: number
  /** Temps mis par chaque bot pour finir. */
  bots: readonly number[]
}

export type RafalePlan =
  | DegainePlan
  | TroisPlan
  | PilePlan
  | PatatePlan
  | BallonPlan
  | HiloPlan
  | RienPlan
  | ComptePlan
  | CoupsPlan
  | MiniPlan

/** En ligne, la patate passe pour de vrai d'un téléphone à l'autre (relay.ts) : elle n'a pas de plan écrit d'avance. */
export type RafaleTableRoundId = Exclude<RafaleRoundId, 'patate'>
export type RafaleTablePlan = Exclude<RafalePlan, PatatePlan>

/** Tout se resserre de 30 % entre la première et la dernière manche. */
export function rafaleSpeed(index: number): number {
  return 1 - 0.3 * (index / (RAFALE_ROUNDS - 1))
}

const sameGesture = (a: RafaleRoundId, b: RafaleRoundId) => isMiniId(a) && isMiniId(b) && MINI_GESTURES[a] === MINI_GESTURES[b]

/**
 * Huit manches : cinq mini-jeux dessinés pour La Rafale et trois jeux du site, dont un au moins contre
 * les bots. La première se comprend sans lire ; deux mini-jeux de suite n'ont jamais le même geste.
 */
export function rafaleOrder(rng: SeededRng, deck: readonly RafaleMiniId[] = RAFALE_MINI_IDS): RafaleRoundId[] {
  const versus = rng.pick(BOT_ROUNDS)
  const others = rng.shuffle(CLASSIC_ROUND_IDS.filter((id) => id !== versus)).slice(0, CLASSICS_PER_SERIES - 1)
  const classics = rng.shuffle([versus, ...others])
  const opener = rng.pick(deck.filter((id) => MINI_OPENERS.includes(id)))
  for (let attempt = 0; ; attempt += 1) {
    const minis = [opener, ...rng.shuffle(deck.filter((id) => id !== opener))]
    const slots = rng.pick(CLASSIC_SLOTS)
    let next = 0
    const order = Array.from({ length: RAFALE_ROUNDS }, (_, i): RafaleRoundId => {
      const slot = slots.indexOf(i)
      return slot === -1 ? minis[next++] : classics[slot]
    })
    if (attempt >= 100 || order.every((id, i) => i === 0 || !sameGesture(id, order[i - 1]))) return order
  }
}

const MINIS_PER_SERIES = RAFALE_ROUNDS - CLASSICS_PER_SERIES
/** Le nombre de jeudis qu'il faut pour voir passer tous les mini-jeux. */
export const RAFALE_DECK_WEEKS = Math.ceil(RAFALE_MINI_IDS.length / MINIS_PER_SERIES)
const FIRST_DECK = Date.UTC(2026, 11, 31, 12)
const WEEK_MS = 7 * 86_400_000
/**
 * Le numéro du paquet : celui-ci ouvre la série du 31/12/2026 par Tape-taupes et montre en sept jeudis les
 * trente mini-jeux arrivés ensemble.
 */
const WEEK_DRAW = 105_570_961

/**
 * Les cinq mini-jeux d'une semaine. Au hasard, certains manqueraient des mois : ils forment un paquet,
 * distribué en entier avant d'être rebattu, avec chaque jeudi un jeu qui se comprend sans lire.
 */
function weekMinis(weekKey: string): RafaleMiniId[] {
  const week = Math.round(((rafaleWeekDate(weekKey)?.getTime() ?? FIRST_DECK) - FIRST_DECK) / WEEK_MS)
  const deck = Math.floor(week / RAFALE_DECK_WEEKS)
  const at = week - deck * RAFALE_DECK_WEEKS
  const rng = createRng(`rafale-${WEEK_DRAW}:${deck}`)
  const openers = rng.shuffle(MINI_OPENERS).slice(0, RAFALE_DECK_WEEKS)
  const others = rng.shuffle(RAFALE_MINI_IDS.filter((id) => !openers.includes(id)))
  const size = MINIS_PER_SERIES - 1
  const hand = others.slice(at * size, (at + 1) * size)
  // Le compte ne tombe pas juste : le dernier jeudi reprend les cartes du premier.
  return [openers[at % openers.length], ...hand, ...others.slice(0, size - hand.length)]
}

/** Ordre des manches de la semaine : le même pour tout le monde, calculable hors ligne. */
export function rafaleWeekOrder(weekKey: string): RafaleRoundId[] {
  return rafaleOrder(createRng(`rafale-${WEEK_DRAW}:${weekKey}`), weekMinis(weekKey))
}

/** Ordre des manches d'une partie en ligne. */
export function rafaleTableOrder(seed: string): RafaleRoundId[] {
  return rafaleOrder(createRng(`${seed}:order`))
}

export { between }
type Range = readonly [min: number, max: number]
export const within = (rng: SeededRng, [min, max]: Range) => Math.round(between(rng, min, max))

const NOT_THREE: readonly RafaleDieFace[] = [1, 2, 4, 5, 6]
const SUITS: readonly RafaleSuit[] = ['heart', 'spade', 'diamond', 'club']

/** Écart minimal entre deux verres, en % de la nappe : ils se touchent à peine, sinon le compte devient injuste. */
const GLASS_GAP = { x: 20, y: 26 } as const
/** Milieu laissé libre : le total s'y pose à la fin sans cacher un verre, chacun peut recompter. */
const GLASS_HOLE = { x: 18, y: 22 } as const

function drawGlasses(rng: SeededRng, count: number): RafaleGlass[] {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const glasses: RafaleGlass[] = []
    for (let tries = 0; tries < 240 && glasses.length < count; tries += 1) {
      const x = Math.round(between(rng, 12, 88) * 10) / 10
      const y = Math.round(between(rng, 15, 85) * 10) / 10
      const clear = Math.abs(x - 50) >= GLASS_HOLE.x || Math.abs(y - 50) >= GLASS_HOLE.y
      if (clear && glasses.every((g) => Math.abs(g.x - x) >= GLASS_GAP.x || Math.abs(g.y - y) >= GLASS_GAP.y)) {
        glasses.push({ x, y, tilt: rng.int(-18, 18) })
      }
    }
    if (glasses.length === count) return glasses
  }
  // Tirage malchanceux quarante fois de suite : le tour d'une grille de neuf tient toujours huit verres.
  return [0, 1, 2, 3, 5, 6, 7, 8].slice(0, count).map((i) => ({ x: 20 + (i % 3) * 30, y: 20 + Math.floor(i / 3) * 30, tilt: 0 }))
}

/* ── Les gestes des bots ── */

export const DRAW_MS: Readonly<Record<RafalePace, Range>> = { fast: [250, 330], medium: [330, 450], slow: [450, 620] }
export const HOLD_MS: Readonly<Record<RafalePace, Range>> = { fast: [320, 420], medium: [400, 540], slow: [520, 700] }
export const SPRINT_MS: Readonly<Record<RafalePace, Range>> = { fast: [2_800, 3_400], medium: [3_600, 4_400], slow: [4_400, 5_400] }
const PUMP_WEIGHT: Readonly<Record<RafalePace, number>> = { fast: 3, medium: 2, slow: 1 }
/** En dessous, on ne voit plus la patate se poser chez le bot. */
const SHORTEST_HOLD_MS = 190

/** Une fois sur trois, un leurre fait dégainer un bot : lui aussi peut se faire avoir. */
function drawDrawers(rng: SeededRng, decoys: DegainePlan['decoys'], paces: readonly RafalePace[]): RafaleDrawer[] {
  const drawers = paces.map((pace): RafaleDrawer => ({ rt: within(rng, DRAW_MS[pace]), fooledAt: null }))
  if (drawers.length === 0 || !rng.chance(0.35)) return drawers
  const at = rng.pickIndex(decoys.length)
  const shown = decoys.slice(0, at).reduce((sum, decoy) => sum + decoy.ms, 0)
  drawers[rng.pickIndex(drawers.length)].fooledAt = shown + within(rng, [250, decoys[at].ms - 40])
  return drawers
}

/** Un bot entre deux passages chez le joueur, parfois deux mais jamais deux fois de suite : il n'a pas le temps de s'endormir. */
function drawRoute(rng: SeededRng): number[] {
  const bots = Array.from({ length: RAFALE_BOTS }, (_, i) => i + 1)
  const route: number[] = []
  let detour = false
  while (route.length < PATATE_LANDINGS) {
    const first = rng.pick(bots)
    detour = !detour && rng.chance(0.45)
    route.push(first, ...(detour ? [rng.pick(bots.filter((seat) => seat !== first))] : []), 0)
  }
  return route
}

function drawPotato(rng: SeededRng, paces: readonly RafalePace[], speed: number): PatatePlan {
  const route = drawRoute(rng)
  const botHolds = route.map((seat, i) => {
    if (seat === 0) return 0
    const tighter = speed * Math.max(0.55, 1 - 0.035 * i)
    return Math.max(SHORTEST_HOLD_MS, Math.round(within(rng, HOLD_MS[paces[seat - 1]]) * tighter))
  })
  return { id: 'patate', fuseMs: within(rng, [6_500, 9_000]), route, botHolds }
}

/** Les bots pompent de plus en plus vite : le temps joue contre celui qui attend. */
function drawBalloon(rng: SeededRng, paces: readonly RafalePace[]): BallonPlan {
  const limit = rng.int(22, 34)
  if (paces.length === 0) return { id: 'ballon', limit, schedule: [] }
  const pumpers = paces.map((pace, i) => ({ seat: i + 1, weight: PUMP_WEIGHT[pace] }))
  const schedule = Array.from({ length: limit }, (_, k) => ({
    seat: rng.weightedPick(pumpers).seat,
    ms: Math.round(BALLON_LAST_MS * Math.sqrt((k + 1) / limit) + between(rng, -60, 0)),
  }))
  return { id: 'ballon', limit, schedule: schedule.sort((a, b) => a.ms - b.ms) }
}

function drawRound(id: RafaleRoundId, index: number, paces: readonly RafalePace[], rng: SeededRng): RafalePlan {
  const speed = rafaleSpeed(index)
  if (isMiniId(id)) return drawMini(id, rng, speed)
  const tilt = () => rng.int(-24, 24)
  switch (id) {
    case 'degaine': {
      const decoys = rng
        .shuffle(RAFALE_DECOY_IDS)
        .slice(0, rng.int(1, 3))
        .map((word) => ({ word, ms: Math.round(between(rng, 680, 1_080) * speed) }))
      return { id, decoys, bots: drawDrawers(rng, decoys, paces) }
    }
    case 'trois': {
      const decoys = Array.from({ length: rng.int(2, 4) }, () => ({
        roll: { dice: [rng.pick(NOT_THREE), rng.pick(NOT_THREE)] as const, tilt: [tilt(), tilt()] as const },
        ms: Math.round(between(rng, 640, 820) * speed),
      }))
      const other = rng.pick(NOT_THREE)
      return {
        id,
        decoys,
        target: { dice: rng.chance(0.5) ? [3, other] : [other, 3], tilt: [tilt(), tilt()] },
      }
    }
    case 'pile':
      return { id, seconds: rng.int(4, 6) }
    case 'patate':
      return drawPotato(rng, paces, speed)
    case 'ballon':
      return drawBalloon(rng, paces)
    case 'hilo': {
      const rank = rng.int(4, 11)
      let next = rng.int(1, 13)
      if (next === rank) next += rng.chance(0.5) ? 1 : -1
      return {
        id,
        card: { rank, suit: rng.pick(SUITS) },
        next: { rank: next, suit: rng.pick(SUITS) },
        durationMs: Math.round(3_600 * speed),
      }
    }
    case 'rien':
      return {
        id,
        temptations: rng.shuffle(RAFALE_TEMPTATION_IDS).slice(0, 4),
        stepMs: Math.round(1_150 * (0.6 + 0.4 * speed)),
      }
    case 'compte':
      return { id, glasses: drawGlasses(rng, rng.int(4, 8)), showMs: Math.round(1_500 * (0.55 + 0.45 * speed)) }
    case 'coups':
      return { id, goal: COUPS_GOAL, bots: paces.map((pace) => within(rng, SPRINT_MS[pace])) }
  }
}

/**
 * Plan d'une manche. Chaque manche a sa propre graine : une manche ratée ne décale pas les
 * suivantes, et le serveur retrouve chacune sans rejouer la série.
 */
export function drawSoloRound(id: RafaleRoundId, index: number, seed: string): RafalePlan {
  const paces = rafaleBots(seed).map((bot) => bot.pace)
  return drawRound(id, index, paces, createRng(`${seed}:${index}`))
}

/** La même manche pour toute une table en ligne, sans bots dans le plan : leurs mesures se tirent au serveur (table-rounds.ts). */
export function drawTableRound(id: RafaleTableRoundId, index: number, seed: string): RafaleTablePlan {
  return drawRound(id, index, [], createRng(`${seed}:${index}`)) as RafaleTablePlan
}

const sumMs = (cues: readonly { ms: number }[]) => cues.reduce((sum, cue) => sum + cue.ms, 0)

/** Durée de l'épreuve quand le joueur va au bout, ou ne touche à rien. */
export function rafalePlayMs(plan: RafaleTablePlan): number {
  if (isMiniPlan(plan)) return miniPlayMs(plan)
  switch (plan.id) {
    case 'degaine':
    case 'trois':
      return sumMs(plan.decoys) + SIGNAL_WINDOW_MS
    case 'pile':
      return plan.seconds * 1000 + PILE_AFTER_MS
    case 'ballon':
      return BALLON_LAST_MS
    case 'hilo':
      return plan.durationMs + HILO_REVEAL_MS
    case 'rien':
      return plan.stepMs * plan.temptations.length + RIEN_LAST_MS
    case 'compte':
      return plan.showMs + COMPTE_ANSWER_MS
    case 'coups':
      return COUPS_WINDOW_MS
  }
}

/** Les huit plans d'une série : l'ordre vient de la semaine, les détails de la graine. */
export function soloPlans(weekKey: string, seed: string): RafalePlan[] {
  return rafaleWeekOrder(weekKey).map((id, index) => drawSoloRound(id, index, seed))
}
