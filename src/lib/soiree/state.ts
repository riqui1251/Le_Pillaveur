import { isSoireeCandidate } from './catalog'
import { SOIREE_MAX_ROUNDS, type SoireeLength, type SoireeVibe } from './program'

export type SoireeTally = { drinks: number; wins: number; played: number }

export type SoireeRoundStatus = 'pending' | 'playing' | 'done' | 'skipped'

export type SoireeRound = {
  gameId: string
  status: SoireeRoundStatus
  /** Joueurs de la manche, fixés à son lancement. */
  playerIds: string[]
  results: Record<string, SoireeTally>
  /** Corrigée à la main à l'entracte (gorgées dites à voix haute, jeu sans compteur). */
  edited?: boolean
  startedAt?: number
  endedAt?: number
  /** « Ce jeu vous a plu ? » : le vote de la table à l'entracte (1..5), déjà envoyé. */
  vote?: number
}

/** 'programme' : on compose ; 'playing' : une manche est lancée ; 'entracte' : entre deux ; 'finished' : l'addition. */
export type SoireePhase = 'programme' | 'playing' | 'entracte' | 'finished'

export type Soiree = {
  version: 1
  id: string
  createdAt: number
  bandeId: string | null
  bandeName: string
  playerIds: string[]
  /** Partis en cours de route : ils gardent leur ligne sur l'ardoise, mais ne jouent plus les manches suivantes. */
  awayIds?: string[]
  /** Prénoms au lancement : l'addition reste lisible si un joueur est renommé ou supprimé. */
  playerNames: Record<string, string>
  vibe: SoireeVibe
  soft: boolean
  /** 'carte' : programme composé à la main. */
  length: SoireeLength | 'carte'
  rounds: SoireeRound[]
  /** Index de la manche en cours ou de la prochaine. */
  current: number
  phase: SoireePhase
  finishedAt?: number
  /** « La soirée vous a plu ? » : le vote de la table sur l'addition (1..5), déjà envoyé. */
  vote?: number
}

/** Ce que l'ardoise classe : les gorgées avec alcool, les manches gagnées sans. */
export type SoireeMetric = 'drinks' | 'wins'

export const SOIREE_STATE_VERSION = 1

const EMPTY_TALLY: SoireeTally = { drinks: 0, wins: 0, played: 0 }

export function soireeMetric(soiree: Pick<Soiree, 'soft'>): SoireeMetric {
  return soiree.soft ? 'wins' : 'drinks'
}

export function newRound(gameId: string): SoireeRound {
  return { gameId, status: 'pending', playerIds: [], results: {} }
}

export function createSoiree(input: {
  id: string
  now: number
  bandeId: string | null
  bandeName: string
  players: readonly { id: string; name: string }[]
  vibe: SoireeVibe
  soft: boolean
  length: SoireeLength | 'carte'
  program: readonly string[]
}): Soiree {
  return {
    version: SOIREE_STATE_VERSION,
    id: input.id,
    createdAt: input.now,
    bandeId: input.bandeId,
    bandeName: input.bandeName,
    playerIds: input.players.map((p) => p.id),
    playerNames: Object.fromEntries(input.players.map((p) => [p.id, p.name])),
    vibe: input.vibe,
    soft: input.soft,
    length: input.length,
    rounds: input.program.map(newRound),
    current: 0,
    phase: 'programme',
  }
}

/** Ceux qui jouent la prochaine manche : la bande, moins les partis. */
export function seatedIds(soiree: Pick<Soiree, 'playerIds' | 'awayIds'>): string[] {
  const away = soiree.awayIds ?? []
  return soiree.playerIds.filter((id) => !away.includes(id))
}

function tallyOf(round: SoireeRound, playerId: string): SoireeTally {
  return round.results[playerId] ?? EMPTY_TALLY
}

function replaceAt(soiree: Soiree, index: number, round: SoireeRound): SoireeRound[] {
  return soiree.rounds.map((r, i) => (i === index ? round : r))
}

/** Totaux de chacun sur les manches terminées. */
export function soireeTotals(soiree: Soiree): Record<string, SoireeTally> {
  const totals: Record<string, SoireeTally> = {}
  for (const id of soiree.playerIds) totals[id] = { ...EMPTY_TALLY }
  for (const round of soiree.rounds) {
    if (round.status !== 'done') continue
    for (const [id, tally] of Object.entries(round.results)) {
      const t = totals[id] ?? (totals[id] = { ...EMPTY_TALLY })
      t.drinks += tally.drinks
      t.wins += tally.wins
      t.played += tally.played
    }
  }
  return totals
}

export type SoireeStanding = SoireeTally & { playerId: string }

/** L'ardoise, du plus chargé au plus sobre (sans alcool : du plus de victoires au moins). */
export function soireeStandings(soiree: Soiree): SoireeStanding[] {
  const totals = soireeTotals(soiree)
  const metric = soireeMetric(soiree)
  const other: SoireeMetric = metric === 'drinks' ? 'wins' : 'drinks'
  return soiree.playerIds
    .map((playerId, order) => ({ playerId, order, ...(totals[playerId] ?? EMPTY_TALLY) }))
    .sort((a, b) => b[metric] - a[metric] || b[other] - a[other] || a.order - b.order)
    .map(({ order: _order, ...standing }) => {
      void _order
      return standing
    })
}

/** Lance (ou relance) la manche courante avec toute la bande : son ardoise repart de zéro. */
export function startRound(soiree: Soiree, now: number): Soiree {
  const round = soiree.rounds[soiree.current]
  if (!round) return soiree
  const started: SoireeRound = {
    ...round,
    status: 'playing',
    playerIds: seatedIds(soiree),
    results: {},
    edited: false,
    startedAt: now,
  }
  return { ...soiree, rounds: replaceAt(soiree, soiree.current, started), phase: 'playing' }
}

/**
 * Ce qu'un jeu local remonte à updatePlayerStats, compté dans la manche en
 * cours s'il s'agit de son jeu et d'un de ses joueurs. Null sinon : la
 * soirée ne change pas.
 */
export function recordRoundStats(
  soiree: Soiree,
  gameId: string,
  playerId: string,
  stats: { gamesPlayed?: number; wins?: number; totalDrinks?: number }
): Soiree | null {
  if (soiree.phase !== 'playing') return null
  const round = soiree.rounds[soiree.current]
  if (!round || round.status !== 'playing' || round.gameId !== gameId) return null
  if (!round.playerIds.includes(playerId)) return null
  const before = tallyOf(round, playerId)
  const tally: SoireeTally = {
    drinks: before.drinks + Math.max(0, Math.round(stats.totalDrinks ?? 0)),
    wins: before.wins + Math.max(0, Math.round(stats.wins ?? 0)),
    played: before.played + Math.max(0, Math.round(stats.gamesPlayed ?? 0)),
  }
  const next: SoireeRound = { ...round, results: { ...round.results, [playerId]: tally } }
  return { ...soiree, rounds: replaceAt(soiree, soiree.current, next) }
}

const hasTally = (tally: SoireeTally | undefined): boolean =>
  tally !== undefined && (tally.played > 0 || tally.drinks > 0 || tally.wins > 0)

/**
 * La table changée sur la page du jeu (« Modifier ») pendant une manche : la
 * bande suit. Les arrivants entrent dans la manche en cours et les suivantes ;
 * les partants gardent ce qu'ils ont déjà marqué. Sous deux joueurs, ou sans
 * changement, la soirée est rendue telle quelle.
 */
export function withTable(soiree: Soiree, table: readonly { id: string; name: string }[]): Soiree {
  const round = soiree.rounds[soiree.current]
  if (soiree.phase !== 'playing' || round?.status !== 'playing' || table.length < 2) return soiree
  const here = new Set(table.map((p) => p.id))
  const seated = seatedIds(soiree)
  if (seated.length === here.size && seated.every((id) => here.has(id))) return soiree

  const keptInRound = round.playerIds.filter((id) => here.has(id) || hasTally(round.results[id]))
  const results = { ...round.results }
  // Parti après avoir marqué : sa manche est finie, elle n'attend plus de lui une fin de partie.
  for (const id of keptInRound) if (!here.has(id)) results[id] = { ...tallyOf(round, id), played: Math.max(1, tallyOf(round, id).played) }
  const nextRound: SoireeRound = {
    ...round,
    results,
    playerIds: [...keptInRound, ...table.map((p) => p.id).filter((id) => !keptInRound.includes(id))],
  }
  const rounds = replaceAt(soiree, soiree.current, nextRound)
  const kept = soiree.playerIds.filter((id) => here.has(id) || rounds.some((r) => hasTally(r.results[id])))
  return {
    ...soiree,
    rounds,
    playerIds: [...kept, ...table.map((p) => p.id).filter((id) => !kept.includes(id))],
    awayIds: kept.filter((id) => !here.has(id)),
    playerNames: { ...soiree.playerNames, ...Object.fromEntries(table.map((p) => [p.id, p.name])) },
  }
}

/** La manche qui se joue en ce moment sur ce jeu, ou null (pas de soirée, entracte, autre jeu). */
export function playingRoundOf(soiree: Soiree | null, gameId: string): SoireeRound | null {
  if (!soiree || soiree.phase !== 'playing') return null
  const round = soiree.rounds[soiree.current]
  return round && round.gameId === gameId && round.status === 'playing' ? round : null
}

/** Chaque joueur de la manche a fini au moins une partie. */
export function isRoundComplete(round: SoireeRound): boolean {
  return round.playerIds.length > 0 && round.playerIds.every((id) => tallyOf(round, id).played > 0)
}

export function roundHasData(round: SoireeRound): boolean {
  return Object.values(round.results).some((t) => t.played > 0 || t.drinks > 0 || t.wins > 0)
}

/** Clôt la manche courante et ouvre l'entracte (même après la dernière : l'ardoise s'y corrige). */
export function closeRound(soiree: Soiree, now: number): Soiree {
  const round = soiree.rounds[soiree.current]
  if (!round) return soiree
  const done: SoireeRound = { ...round, status: 'done', endedAt: now }
  return { ...soiree, rounds: replaceAt(soiree, soiree.current, done), current: soiree.current + 1, phase: 'entracte' }
}

export function skipRound(soiree: Soiree): Soiree {
  const round = soiree.rounds[soiree.current]
  if (!round) return soiree
  const skipped: SoireeRound = { ...round, status: 'skipped', results: {} }
  return { ...soiree, rounds: replaceAt(soiree, soiree.current, skipped), current: soiree.current + 1, phase: 'entracte' }
}

/** Une manche lancée et laissée là compte si elle a remonté quelque chose. */
export function finishSoiree(soiree: Soiree, now: number): Soiree {
  const rounds = soiree.rounds.map((round): SoireeRound => {
    if (round.status !== 'playing') return round
    return roundHasData(round) ? { ...round, status: 'done', endedAt: now } : { ...round, status: 'skipped' }
  })
  return { ...soiree, rounds, phase: 'finished', finishedAt: now }
}

/** Correction à la main d'une manche terminée (gorgées en alcool, victoires sans). */
export function setRoundTally(
  soiree: Soiree,
  index: number,
  playerId: string,
  metric: SoireeMetric,
  value: number
): Soiree {
  const round = soiree.rounds[index]
  if (!round || round.status !== 'done' || !round.playerIds.includes(playerId)) return soiree
  const before = tallyOf(round, playerId)
  const tally: SoireeTally = { ...before, [metric]: Math.max(0, Math.min(99, Math.round(value))) }
  return { ...soiree, rounds: replaceAt(soiree, index, { ...round, results: { ...round.results, [playerId]: tally }, edited: true }) }
}

function voteValue(rating: number): number {
  return Math.max(1, Math.min(5, Math.round(rating)))
}

/** Retient le vote de la table sur une manche jouée : l'entracte ne le redemande pas. */
export function setRoundVote(soiree: Soiree, index: number, rating: number): Soiree {
  const round = soiree.rounds[index]
  if (!round || round.status !== 'done') return soiree
  return { ...soiree, rounds: replaceAt(soiree, index, { ...round, vote: voteValue(rating) }) }
}

/** Retient le vote de la table sur la soirée entière : l'addition ne le redemande pas. */
export function setSoireeVote(soiree: Soiree, rating: number): Soiree {
  return { ...soiree, vote: voteValue(rating) }
}

/** Manches qu'on peut encore programmer : SOIREE_MAX_ROUNDS moins celles déjà jouées ou passées. */
export function upcomingRoom(soiree: Pick<Soiree, 'current'>): number {
  return Math.max(0, SOIREE_MAX_ROUNDS - soiree.current)
}

/** Remplace les manches pas encore jouées par `program` (programme modifié à l'entracte), dans la limite de la soirée. */
export function replaceUpcoming(soiree: Soiree, program: readonly string[]): Soiree {
  const kept = program.slice(0, upcomingRoom(soiree))
  return { ...soiree, rounds: [...soiree.rounds.slice(0, soiree.current), ...kept.map(newRound)] }
}

export function upcomingProgram(soiree: Soiree): string[] {
  return soiree.rounds.slice(soiree.current).map((r) => r.gameId)
}

/** Retire les manches pas encore lancées dont le jeu ne passe pas `keep` ; la manche en cours, les jouées et leurs stats restent. */
function withoutPendingGames(soiree: Soiree, keep: (gameId: string) => boolean): Soiree {
  const rounds = soiree.rounds.filter((round, index) => index < soiree.current || round.status !== 'pending' || keep(round.gameId))
  return rounds.length === soiree.rounds.length ? soiree : { ...soiree, rounds }
}

/**
 * Une soirée enregistrée avant qu'un jeu sorte du catalogue (Dégaine, le
 * 22/11/2026) : ses manches de ce jeu pas encore lancées tombent du
 * programme ; celles jouées restent sur l'ardoise. Les jeux que l'équipe peut
 * ajouter à la soirée (candidats) restent : cette lecture se fait sans le
 * catalogue du serveur, elle ne doit pas effacer un jeu ajouté depuis.
 */
export function withoutRetiredGames(soiree: Soiree): Soiree {
  return withoutPendingGames(soiree, isSoireeCandidate)
}

/**
 * Les manches pas encore lancées d'un jeu que l'équipe a caché depuis la Supervision : on
 * ne lance plus une manche d'un jeu retiré du catalogue. Une soirée finie
 * garde son programme tel quel (l'addition le raconte).
 */
export function withoutHiddenGames(soiree: Soiree, hiddenIds: readonly string[]): Soiree {
  if (hiddenIds.length === 0 || soiree.phase === 'finished') return soiree
  return withoutPendingGames(soiree, (gameId) => !hiddenIds.includes(gameId))
}

/**
 * Une soirée enregistrée avant que le plafond compte toute la soirée (le
 * 23/11/2026) a pu être rallongée à chaque entracte : ses manches à venir
 * au-delà de SOIREE_MAX_ROUNDS tombent ; celles jouées ou lancées restent.
 */
export function withinRoundCap(soiree: Soiree): Soiree {
  const cap = Math.max(SOIREE_MAX_ROUNDS, soiree.current)
  if (soiree.rounds.length <= cap) return soiree
  const rounds = soiree.rounds.filter((round, index) => index < cap || round.status !== 'pending')
  return rounds.length === soiree.rounds.length ? soiree : { ...soiree, rounds }
}
