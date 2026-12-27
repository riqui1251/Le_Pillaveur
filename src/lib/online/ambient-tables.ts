import { createSeededRng } from '@/lib/online-rng'
import { PARIS_TIME_ZONE } from '@/lib/paris-time'
import type { LiveGameItem } from '@/lib/online-room'
import type { RecentLaunchItem } from '@/lib/online/game-sessions'

/**
 * TABLES SIMULÉES — ce que le guichet montre quand aucun vrai joueur n'est là.
 *
 * Demande de l'exploitant (27/12/2026) : un nouveau venu ne doit jamais trouver
 * le site vide. Aucune partie de bots ne tourne pour autant : une vraie salle
 * coûterait du CPU et des écritures, et entrerait dans le journal des parties,
 * les classements, la purge et la Supervision — autant de façons de gêner les
 * vraies tables. Ici tout se CALCULE à partir de l'heure : ni salle, ni ligne
 * en base, donc rien qu'une vraie partie puisse croiser.
 *
 * RÈGLE : une table simulée ne compte nulle part. Statistiques, journal,
 * classements et XP ne comptent que les vraies parties des vrais joueurs ;
 * ces tables ne sortent que par des routes d'affichage (guichet, compteur
 * « en ligne », panneau de la Supervision). Gardé par ambient-isolation.test.ts.
 *
 * Module PUR et déterministe : même instant, même niveau, mêmes jeux → mêmes
 * tables, d'une requête à l'autre comme après un redémarrage. Le guichet, la
 * barre et la vitrine racontent donc la même chose sans rien se dire.
 *
 * Le temps est découpé en VOIES, chacune en blocs de durée fixe ; un bloc
 * porte au plus une table, entièrement contenue dans son bloc :
 *  - deux voies « ancres », décalées d'un demi-bloc, dont les tables se
 *    recouvrent toujours (voir ANCHOR_*) : il y a à tout instant au moins une
 *    table en jeu, de nuit comme de jour ;
 *  - des voies libres, dont la densité suit l'heure de Paris et le niveau
 *    choisi en Supervision — c'est le soir qu'il y a du monde.
 * Une table enchaîne plusieurs lancements (les revanches) du même jeu, comme
 * une vraie tablée : c'est ce qui nourrit « dernières parties lancées ».
 */

export type AmbientLevel = 'calm' | 'lively'

/** Un jeu en ligne proposé aux joueurs, avec ses bornes d'effectif. */
export type AmbientGame = { id: string; minPlayers: number; maxPlayers: number }

export type AmbientTable = {
  /** Graine de la table : voie + bloc. Stable sur toute sa durée. */
  seed: number
  gameId: string
  playerCount: number
  isPrivate: boolean
  /** Ouverture de la table (son `createdAt`). */
  openedAt: number
  /** Lancements successifs, premier compris, croissants. */
  launches: number[]
  closesAt: number
}

const MIN = 60_000

type Lane = { anchor: boolean; blockMs: number; phaseMs: number }

const ANCHOR_BLOCK_MS = 50 * MIN
/**
 * Recouvrement des ancres, en parts de bloc : chacune est en jeu au plus tard
 * à 6 % de son bloc et au moins jusqu'à 58 %. L'autre voie, décalée de 50 %,
 * commence donc (≤ 56 %) avant que la première ne ferme (≥ 58 %), et
 * réciproquement d'un bloc au suivant (≥ 108 % contre ≤ 106 %).
 */
const ANCHOR_START_MAX = 0.06
const ANCHOR_END_MIN = 0.58
const ANCHOR_END_MAX = 0.7

/** Durées premières entre elles : les voies libres ne retombent jamais en phase. */
const LANES: readonly Lane[] = [
  { anchor: true, blockMs: ANCHOR_BLOCK_MS, phaseMs: 0 },
  { anchor: true, blockMs: ANCHOR_BLOCK_MS, phaseMs: ANCHOR_BLOCK_MS / 2 },
  { anchor: false, blockMs: 43 * MIN, phaseMs: 7 * MIN },
  { anchor: false, blockMs: 57 * MIN, phaseMs: 19 * MIN },
  { anchor: false, blockMs: 47 * MIN, phaseMs: 31 * MIN },
  { anchor: false, blockMs: 61 * MIN, phaseMs: 11 * MIN },
  { anchor: false, blockMs: 41 * MIN, phaseMs: 23 * MIN },
  { anchor: false, blockMs: 53 * MIN, phaseMs: 37 * MIN },
  { anchor: false, blockMs: 59 * MIN, phaseMs: 3 * MIN },
  { anchor: false, blockMs: 49 * MIN, phaseMs: 29 * MIN },
]

/** Voies libres ouvertes par niveau : le niveau « animé » en double le nombre. */
const FREE_LANES: Record<AmbientLevel, number> = { calm: 4, lively: 8 }

type DaySlot = 'night' | 'morning' | 'noon' | 'afternoon' | 'evening' | 'prime' | 'late'

/**
 * Chance qu'un bloc de voie libre porte une table, selon l'heure de Paris.
 * Niveau « discret » : une à deux tables le jour, deux à quatre le soir ;
 * « animé » : deux à trois le jour, quatre à six le soir.
 */
const DENSITY: Record<AmbientLevel, Record<DaySlot, number>> = {
  calm: { night: 0, morning: 0.05, noon: 0.15, afternoon: 0.12, evening: 0.4, prime: 0.65, late: 0.3 },
  lively: { night: 0.08, morning: 0.15, noon: 0.3, afternoon: 0.25, evening: 0.5, prime: 0.7, late: 0.4 },
}

/** Vendredi et samedi soir, jusqu'à 2 h : la soirée déborde sur le lendemain. */
const PARTY_BOOST = 1.25

const PARIS_CLOCK = new Intl.DateTimeFormat('en-GB', {
  timeZone: PARIS_TIME_ZONE,
  weekday: 'short',
  hour: '2-digit',
  hourCycle: 'h23',
})

function parisClock(ms: number): { hour: number; weekday: string } {
  let hour = 0
  let weekday = ''
  for (const part of PARIS_CLOCK.formatToParts(ms)) {
    if (part.type === 'hour') hour = Number(part.value) % 24
    else if (part.type === 'weekday') weekday = part.value
  }
  return { hour, weekday }
}

function daySlot(hour: number): DaySlot {
  if (hour < 2) return 'late'
  if (hour < 9) return 'night'
  if (hour < 12) return 'morning'
  if (hour < 14) return 'noon'
  if (hour < 18) return 'afternoon'
  if (hour < 21) return 'evening'
  return 'prime'
}

function density(level: AmbientLevel, ms: number): number {
  const { hour, weekday } = parisClock(ms)
  const party =
    ((weekday === 'Fri' || weekday === 'Sat') && hour >= 18) ||
    ((weekday === 'Sat' || weekday === 'Sun') && hour < 2)
  const base = DENSITY[level][daySlot(hour)]
  return Math.min(1, party ? base * PARTY_BOOST : base)
}

type GameProfile = {
  /** Poids au tirage : les jeux qu'on voit le plus souvent tourner. */
  weight: number
  /** Effectif habituel d'une tablée, borné ensuite par le jeu lui-même. */
  players: readonly [number, number]
  /** Durée d'une partie, en minutes. */
  round: readonly [number, number]
}

const DEFAULT_PROFILE: GameProfile = { weight: 1, players: [3, 6], round: [7, 13] }

const PROFILES: Record<string, GameProfile> = {
  'loup-garou': { weight: 3, players: [5, 9], round: [12, 22] },
  president: { weight: 3, players: [4, 6], round: [8, 16] },
  'petit-buveur': { weight: 3, players: [3, 7], round: [12, 22] },
  imposteur: { weight: 2.5, players: [4, 7], round: [6, 11] },
  quiz: { weight: 2.5, players: [3, 8], round: [6, 10] },
  menteur: { weight: 2, players: [3, 5], round: [7, 13] },
  blackjack: { weight: 2, players: [2, 5], round: [8, 15] },
  espion: { weight: 1.5, players: [4, 7], round: [6, 10] },
  bluff: { weight: 1.5, players: [3, 6], round: [8, 14] },
  crobard: { weight: 1.5, players: [3, 7], round: [8, 14] },
  'sans-filtre': { weight: 1.5, players: [4, 7], round: [10, 16] },
  'petit-bac': { weight: 1.2, players: [3, 6], round: [8, 13] },
  dilemmes: { weight: 1.2, players: [3, 7], round: [8, 14] },
  purple: { weight: 1.2, players: [3, 6], round: [5, 10] },
  'mots-codes': { weight: 1, players: [4, 8], round: [10, 18] },
  tabou: { weight: 1, players: [4, 8], round: [9, 15] },
  'telephone-dessine': { weight: 1, players: [4, 7], round: [8, 14] },
  'toucher-coule': { weight: 1, players: [2, 4], round: [8, 14] },
  '1220': { weight: 1, players: [2, 5], round: [5, 10] },
  rafale: { weight: 1, players: [2, 6], round: [5, 9] },
  'chiffre-piege': { weight: 0.8, players: [3, 6], round: [4, 8] },
  'vue-de-nez': { weight: 0.8, players: [3, 6], round: [5, 9] },
  'patate-chaude': { weight: 0.8, players: [3, 7], round: [4, 8] },
}

/** Six tables sur dix sont fermées, comme les vraies (privées par défaut à la création). */
const PRIVATE_SHARE = 0.6

function mix32(a: number, b: number, c = 0): number {
  let h = 0x9e3779b9 ^ Math.imul(a | 0, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35) ^ Math.imul(b | 0, 0x27d4eb2f)
  h = Math.imul(h ^ (h >>> 13), 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1)
  return (h ^ (h >>> 16)) >>> 0
}

function hashText(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h >>> 0
}

/**
 * Tirage pondéré dont la clé de chaque jeu ne dépend que de la table et du jeu
 * lui-même : cacher un AUTRE jeu en Supervision ne change pas celui d'une
 * table déjà affichée.
 */
function pickGame(seed: number, games: readonly AmbientGame[]): AmbientGame | null {
  let best: AmbientGame | null = null
  let bestKey = -1
  for (const game of games) {
    const u = (mix32(seed, hashText(game.id)) + 1) / 4294967297
    const key = Math.pow(u, 1 / (PROFILES[game.id] ?? DEFAULT_PROFILE).weight)
    if (key > bestKey) {
      bestKey = key
      best = game
    }
  }
  return best
}

const between = (rng: () => number, min: number, max: number) => min + rng() * (max - min)

function blockIndexAt(lane: Lane, ms: number): number {
  return Math.floor((ms - lane.phaseMs) / lane.blockMs)
}

/**
 * La table du bloc `block` de la voie `laneIndex`, ou null s'il n'en porte
 * pas. Les tirages se font TOUS, dans le même ordre, avant de décider : passer
 * de « discret » à « animé » ajoute des tables sans changer celles qu'on voit.
 */
function tableOf(
  laneIndex: number,
  block: number,
  level: AmbientLevel,
  games: readonly AmbientGame[]
): AmbientTable | null {
  const lane = LANES[laneIndex]
  const seed = mix32(laneIndex + 1, block)
  const rng = createSeededRng(seed)
  const blockStart = block * lane.blockMs + lane.phaseMs
  const presence = rng()

  let openedAt: number
  let firstLaunch: number
  let closesAt: number
  if (lane.anchor) {
    const startBudget = ANCHOR_START_MAX * lane.blockMs
    openedAt = blockStart + rng() * startBudget * 0.4
    firstLaunch = openedAt + between(rng, 0.3, 0.6) * startBudget
    closesAt = blockStart + between(rng, ANCHOR_END_MIN, ANCHOR_END_MAX) * lane.blockMs
  } else {
    const lobbyWait = between(rng, 1, 4) * MIN
    const playSpan = between(rng, 12 * MIN, 0.75 * lane.blockMs)
    openedAt = blockStart + rng() * (lane.blockMs - lobbyWait - playSpan)
    firstLaunch = openedAt + lobbyWait
    closesAt = firstLaunch + playSpan
  }

  const sizeRoll = (rng() + rng()) / 2
  const privateRoll = rng()
  const game = pickGame(seed, games)
  if (!game) return null

  const profile = PROFILES[game.id] ?? DEFAULT_PROFILE
  const launches = [firstLaunch]
  for (let at = firstLaunch; launches.length < 8; ) {
    at += (between(rng, profile.round[0], profile.round[1]) + between(rng, 0.4, 1.5)) * MIN
    if (at > closesAt - profile.round[0] * 0.6 * MIN) break
    launches.push(at)
  }

  if (!lane.anchor) {
    const freeIndex = laneIndex - LANES.findIndex((l) => !l.anchor)
    if (freeIndex >= FREE_LANES[level] || presence >= density(level, blockStart)) return null
  }

  const low = Math.max(2, game.minPlayers, Math.min(profile.players[0], game.maxPlayers))
  const high = Math.max(low, Math.min(profile.players[1], game.maxPlayers))
  return {
    seed,
    gameId: game.id,
    playerCount: Math.round(low + sizeRoll * (high - low)),
    isPrivate: privateRoll < PRIVATE_SHARE,
    openedAt,
    launches,
    closesAt,
  }
}

/** Fenêtre lue en arrière : de quoi remplir « dernières parties lancées » même au creux de la nuit. */
export const AMBIENT_LOOKBACK_MS = 3 * 60 * MIN

/**
 * Toutes les tables ouvertes entre `now - lookbackMs` et `now`, celles encore
 * en jeu comprises. Sans jeu proposé (catalogue entièrement caché) : aucune.
 */
export function ambientTables(
  now: number,
  options: { level: AmbientLevel; games: readonly AmbientGame[] },
  lookbackMs: number = AMBIENT_LOOKBACK_MS
): AmbientTable[] {
  if (options.games.length === 0) return []
  const tables: AmbientTable[] = []
  LANES.forEach((lane, laneIndex) => {
    const last = blockIndexAt(lane, now)
    for (let block = blockIndexAt(lane, now - lookbackMs); block <= last; block++) {
      const table = tableOf(laneIndex, block, options.level, options.games)
      if (table && table.openedAt <= now) tables.push(table)
    }
  })
  return tables
}

/** Identifiant de même forme que ceux de la base (cuid) : `c`, l'instant en base 36, puis seize caractères. */
function tableId(seed: number, atMs: number): string {
  const rng = createSeededRng(seed)
  let tail = ''
  while (tail.length < 16) tail += Math.floor(rng() * 36 ** 6).toString(36).padStart(6, '0')
  return `c${Math.floor(atMs).toString(36)}${tail.slice(0, 16)}`
}

const minutesSince = (now: number, at: number) => Math.max(0, Math.floor((now - at) / MIN))

/** Les tables en jeu à l'instant `now`, au format des parties en cours du guichet, la plus fraîche en tête. */
export function ambientLiveGames(tables: readonly AmbientTable[], now: number): LiveGameItem[] {
  return tables
    .filter((table) => table.launches[0] <= now && now < table.closesAt)
    .map((table) => ({
      id: tableId(table.seed, table.openedAt),
      gameId: table.gameId,
      isPrivate: table.isPrivate,
      playerCount: table.playerCount,
      openedAgoMinutes: minutesSince(now, table.openedAt),
    }))
    .sort((a, b) => a.openedAgoMinutes - b.openedAgoMinutes)
}

/** Une tablée qui enchaîne les revanches ne doit pas remplir à elle seule « dernières parties lancées ». */
const LAUNCHES_SHOWN_PER_TABLE = 2

/**
 * Les lancements déjà faits, le plus frais en tête, deux au plus par table :
 * l'effectif d'une table fermée ne sort pas, comme pour une vraie.
 */
export function ambientRecentLaunches(tables: readonly AmbientTable[], now: number): RecentLaunchItem[] {
  const items: RecentLaunchItem[] = []
  for (const table of tables) {
    const done = table.launches.filter((at) => at <= now).length
    table.launches.forEach((at, index) => {
      if (index >= done || index < done - LAUNCHES_SHOWN_PER_TABLE) return
      items.push({
        id: tableId(mix32(table.seed, index + 1), at),
        gameId: table.gameId,
        isPrivate: table.isPrivate,
        playerCount: table.isPrivate ? null : table.playerCount,
        startedAgoMinutes: minutesSince(now, at),
      })
    })
  }
  return items.sort((a, b) => a.startedAgoMinutes - b.startedAgoMinutes)
}

const LURKER_BUCKET_MS = 7 * MIN

/**
 * Joueurs « en ligne » du fait des tables simulées : ceux qui sont assis
 * (table ouverte, en attente ou en jeu) et quelques visiteurs qui regardent
 * sans jouer — sans eux, le compteur vaudrait toujours pile la somme des
 * tablées affichées juste à côté.
 */
export function ambientPlayers(tables: readonly AmbientTable[], now: number, level: AmbientLevel): number {
  const seated = tables
    .filter((table) => table.openedAt <= now && now < table.closesAt)
    .reduce((sum, table) => sum + table.playerCount, 0)
  const roll = mix32(0x51ed, Math.floor(now / LURKER_BUCKET_MS)) / 4294967296
  const lurkers = level === 'lively' ? 1 + Math.floor(roll * 4) : Math.floor(roll * 3)
  return seated + lurkers
}

/**
 * Parties en cours, vraies et simulées ensemble : la plus fraîche en tête
 * (une vraie avant une simulée du même âge), et les clés des tables fermées
 * renumérotées sur la liste entière — deux `private-0` casseraient la liste
 * à l'écran.
 */
export function mergeLiveGames(
  real: { liveGames: LiveGameItem[]; liveGamesTotal: number },
  simulated: readonly LiveGameItem[]
): { liveGames: LiveGameItem[]; liveGamesTotal: number } {
  if (simulated.length === 0) return real
  const liveGames = [...real.liveGames, ...simulated]
    .sort((a, b) => a.openedAgoMinutes - b.openedAgoMinutes)
    .map((item, index) => (item.isPrivate ? { ...item, id: `private-${index}` } : item))
  return { liveGames, liveGamesTotal: real.liveGamesTotal + simulated.length }
}

/** Derniers lancements, vrais et simulés ensemble, bornés à `limit`. */
export function mergeRecentLaunches(
  real: readonly RecentLaunchItem[],
  simulated: readonly RecentLaunchItem[],
  limit: number
): RecentLaunchItem[] {
  if (simulated.length === 0) return [...real]
  return [...real, ...simulated].sort((a, b) => a.startedAgoMinutes - b.startedAgoMinutes).slice(0, limit)
}
