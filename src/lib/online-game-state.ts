import type { BjClientView } from '@/lib/blackjack/engine'

/** Paramètres du lobby (choisis par l'hôte avant le lancement) */

export type RoomSettings = {

  difficulty?: 'facile' | 'normal' | 'difficile' | 'extreme'

  /** Langue de la salle (contenu localisé serveur — ex. mots de l'Imposteur). */
  lang?: 'fr' | 'en' | 'es' | 'it'

  /** Quiz : nombre de questions de la partie (10/15/20). */
  quizCount?: number

  /** Loup-Garou : durée du débat en minutes (1-5). */
  lgDebateMin?: number

  /** Loup-Garou : loup supplémentaire sur les petites tables (appliqué à 5 joueurs). */
  lgExtraWolf?: boolean

  /** Nombre de bots ajoutés par l'hôte (0 = aucun ; permet de lancer sous le minimum d'humains). */
  botsCount?: number

  plinkoDifficulty?: 'easy' | 'medium' | 'hard'

  hiLoMode?: 'standard' | 'traversee'

  /** Toucher-Coulé : format des équipes. */
  tcMode?: '1v1' | '2v2' | '3v3'

  /** Toucher-Coulé : choix d'équipe par membre (userId → équipe). */
  tcTeams?: Record<string, 'A' | 'B'>

  /** Toucher-Coulé : power-up "Bombe" (tir 2×2, un usage par joueur). */
  tcPowerups?: boolean

  /** L'Imposteur : nombre d'imposteurs choisi par l'hôte (défaut : dérivé du nombre de joueurs). */
  imposteurCount?: number

  /** Sans Filtre : nombre de manches de la partie (5/8/12). */
  sfRounds?: number

  /** Mots Codés : choix d'équipe par membre (A = Or, B = Rouge). */
  mcTeams?: Record<string, 'A' | 'B'>

  /** Dilemmes : nombre de cartes de la partie (10/15/20). */
  dilRounds?: number

  /** Dilemmes : mode coquin — ajoute les cartes 🌶️ (sous-entendu, jamais frontal). */
  dilCoquin?: boolean

  /** Petit Bac : nombre de manches/lettres (3/5/8). */
  pbcRounds?: number

  /** Président : nombre de manches (1/3/5). */
  preManches?: number

  /** Le Menteur : variante Palifico (1 dé → les 1 perdent leur statut de joker, face verrouillée). */
  menteurPalifico?: boolean

  /** Le Menteur : variante Calza (parier « pile la quantité » pour regagner un dé). */
  menteurCalza?: boolean

  /** Le Grand Bluff : nombre de manches choisi par l'hôte (6/8/10). */
  bluffRounds?: number

  /** Qui est l'Espion ? : durée de discussion en minutes choisie par l'hôte (3/5/7). */
  espionDiscussionMin?: number

  /** Qui est l'Espion ? : nombre de manches à gagner choisi par l'hôte (3/5/7). */
  espionRoundsToWin?: number

  /** Tabou Vocal : choix d'équipe par membre (userId → équipe). */
  tabouTeams?: Record<string, 'A' | 'B'>

  /** Tabou Vocal : score cible choisi par l'hôte (15/20/25). */
  tabouTargetScore?: number

  /** Crobard : nombre de manches choisi par l'hôte (6/8/10). */
  crobardRounds?: number

  /** Le Chiffre Piégé : plage du piège, de 1 à 50, 100 ou 200 (défaut 100, comme en local). */
  cpMax?: number

  /** Le Chiffre Piégé : nombre de manches, 3, 5 ou 10 (défaut 5, comme en local). */
  cpRounds?: number

  /** À Vue de Nez : nombre de questions (5/10/15, défaut 10 comme en local). */
  vdnCount?: number

  /** À Vue de Nez : thèmes retenus (ids de VDN_THEMES) ; absent = tout mélanger. */
  vdnThemes?: string[]

  /** Patate Chaude : sorte de défis (mix = thèmes, lettres et syllabes au hasard). */
  pcChallenge?: 'mix' | 'theme' | 'letter' | 'syllable'

  /** Patate Chaude : plage de la mèche (courte 10-25 s, normale 15-45 s, longue 30-75 s). */
  pcFuse?: 'short' | 'normal' | 'long'

  /** Patate Chaude : nombre de manches (5 ou 10 ; 0 = illimité, un joueur actif termine). */
  pcRounds?: number

}



export type SyncedWheelSegment = {

  id: string

  label: string

  value: number

}



/** Paramètres d'une rotation de roue — rejouée à l'identique chez tous les clients */

export type SyncedWheelSpinPlan = {

  nonce: number

  segmentIndex: number

  duration: number

  targetAngle: number

  overshootAngle: number

  accelAngle: number

}



export type SyncedCase = {

  type: string

  description: string

  effect: number

}



/** UI partagée — tous les joueurs voient la même chose */

export type SyncedViewState = {

  diceResult: number | null

  diceValue: number | null

  animatedDiceValue: number | null

  animatingPlayerId: string | null

  currentCase: SyncedCase | null

  pendingCase: SyncedCase | null

  pendingPosition: number | null

  pendingDuelNote: string | null

  showNotification: boolean

  showNextButton: boolean

  showTargetDialog: boolean

  showWheel: boolean

  wheelMode: 'drinks' | 'defis'

  wheelSegments: SyncedWheelSegment[]

  wheelSpinning: boolean

  wheelSpinPlan: SyncedWheelSpinPlan | null

  wheelResult: SyncedWheelSegment | null

  showDuelDialog: boolean

  duelPhase: 'pick' | 'wheel'

  duelBoardPosition: number | null

  duelOpponentId: string | null

  duelWheelSegments: SyncedWheelSegment[]

  duelWheelSpinning: boolean

  duelWheelSpinPlan: SyncedWheelSpinPlan | null

  duelWheelResult: SyncedWheelSegment | null

  showChanceDialog: boolean

  showExchangeDialog: boolean

  showChainDialog: boolean

  showTeleportDialog: boolean

  showVoteDialog: boolean

  showDeHonteDialog: boolean

  deHonteResult: number | null

  deHonteRolling: boolean

  deHonteDisplayValue: number

  showPileFaceDialog: boolean

  pileFaceTargetId: string | null

  showVictoryScreen: boolean

  isProcessingTurn: boolean

  isDiceRolling: boolean

}



export function emptySyncedView(): SyncedViewState {

  return {

    diceResult: null,

    diceValue: null,

    animatedDiceValue: null,

    animatingPlayerId: null,

    currentCase: null,

    pendingCase: null,

    pendingPosition: null,

    pendingDuelNote: null,

    showNotification: false,

    showNextButton: false,

    showTargetDialog: false,

    showWheel: false,

    wheelMode: 'drinks',

    wheelSegments: [],

    wheelSpinning: false,

    wheelSpinPlan: null,

    wheelResult: null,

    showDuelDialog: false,

    duelPhase: 'pick',

    duelBoardPosition: null,

    duelOpponentId: null,

    duelWheelSegments: [],

    duelWheelSpinning: false,

    duelWheelSpinPlan: null,

    duelWheelResult: null,

    showChanceDialog: false,

    showExchangeDialog: false,

    showChainDialog: false,

    showTeleportDialog: false,

    showVoteDialog: false,

    showDeHonteDialog: false,

    deHonteResult: null,

    deHonteRolling: false,

    deHonteDisplayValue: 1,

    showPileFaceDialog: false,

    pileFaceTargetId: null,

    showVictoryScreen: false,

    isProcessingTurn: false,

    isDiceRolling: false,

  }

}



/** État synchronisé — Petit Buveur */

export type PetitBuveurSyncedState = {

  version: number

  memberUserIds: string[]

  players: unknown[]

  currentPlayer: number

  turnCount: number

  gameDifficulty: string

  lastCase: unknown | null

  gameStarted: boolean

  winner: unknown | null

  /** userIds ayant voté « Rejouer » en fin de partie */
  rematchVotes?: string[]

  view: SyncedViewState

}



// ─── Lecture défensive ───────────────────────────────────────────────────────
// Un état lu en base ou reçu du serveur peut être absent, tronqué ou d'une autre
// forme (autre jeu, ancienne version). Les parseurs ne LÈVENT JAMAIS : ils
// rendent null, et l'écran affiche « rien » au lieu de planter sur un champ
// manquant. Seul le SOCLE de chaque jeu est exigé (version, table, phase ou
// tour) : il existe dans l'état complet (serveur) comme dans les vues joueur
// et spectateur (client) — vérifié sur les états des moteurs dans
// online-game-state.test.ts. Le reste de l'état n'est pas revalidé ici.

type RawState = Record<string, unknown>

type FieldKind = 'number' | 'string' | 'array'

const FIELD_CHECKS: Record<FieldKind, (value: unknown) => boolean> = {
  number: (value) => typeof value === 'number' && Number.isFinite(value),
  string: (value) => typeof value === 'string',
  array: (value) => Array.isArray(value),
}

function isPlainObject(value: unknown): value is RawState {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** JSON → objet simple, ou null (absent, illisible, tableau, scalaire, `null`). */
function readJsonObject(json: string | null | undefined): RawState | null {
  if (!json) return null
  try {
    const raw: unknown = JSON.parse(json)
    return isPlainObject(raw) ? raw : null
  } catch {
    return null
  }
}

/** Objet JSON portant chaque champ obligatoire avec le bon type, sinon null. */
function readSyncedState(json: string | null | undefined, required: Record<string, FieldKind>): RawState | null {
  const raw = readJsonObject(json)
  if (!raw) return null
  for (const [field, kind] of Object.entries(required)) {
    if (!FIELD_CHECKS[kind](raw[field])) return null
  }
  return raw
}

/** Votes « Rejouer » : un tableau, sinon aucun vote (jamais un champ d'une autre forme). */
function rematchVotesOf(raw: RawState): string[] {
  return Array.isArray(raw.rematchVotes) ? (raw.rematchVotes as string[]) : []
}

/**
 * Socle des jeux à phases : `version` et `phase`, présents dans l'état complet
 * comme dans chaque vue, et seuls lus ici (isOnlineGameFinished, vote
 * « Rejouer »). La table (`players`) n'est exigée que là où un écran la
 * dessine à partir de ce parseur (Purple).
 */
const PHASED_STATE: Record<string, FieldKind> = { version: 'number', phase: 'string' }

/** Parseur minimal d'un jeu à phases : socle vérifié, votes « Rejouer » normalisés. */
function parsePhasedState<T>(json: string | null | undefined): T | null {
  const raw = readSyncedState(json, PHASED_STATE)
  return raw ? ({ ...raw, rematchVotes: rematchVotesOf(raw) } as T) : null
}



/**
 * Réglages du lobby : JAMAIS null (les appelants lisent `settings.x` sans
 * garde). Absents ou illisibles → réglages par défaut ; `difficulty` vaut
 * toujours quelque chose.
 */
export function parseRoomSettings(json: string | null | undefined): RoomSettings {

  const p = readJsonObject(json)

  if (!p) return { difficulty: 'normal' }

  const settings = p as RoomSettings

  return { ...settings, difficulty: settings.difficulty ?? 'normal' }

}



/**
 * Petit Buveur : l'état réel est celui du moteur (src/lib/petit-buveur/engine.ts),
 * le type ci-dessus en est la forme historique ; `players` et `version` sont
 * communs aux deux. Lu aussi par la route DELETE d'une salle, quel qu'en soit
 * le jeu (`winner`).
 */
export function parsePetitBuveurState(json: string | null | undefined): PetitBuveurSyncedState | null {

  const raw = readSyncedState(json, { version: 'number', players: 'array' })

  if (!raw) return null

  return {

    ...(raw as unknown as PetitBuveurSyncedState),

    view: isPlainObject(raw.view) ? (raw.view as unknown as SyncedViewState) : emptySyncedView(),

    rematchVotes: rematchVotesOf(raw),

  }

}



// ─── Types partagés cartes ───────────────────────────────────────────────────

export type SerializedCard = {
  value: string
  suit: string
  color: 'red' | 'black'
}



// ─── Purple ──────────────────────────────────────────────────────────────────
// ⚠️ Fichier CLIENT (useOnlineRoom) : forme jumelle (pas d'import) de
// `src/lib/purple/engine.ts`, seule source de vérité côté serveur.

export type PurplePlayer = { id: string; name: string; isBot: boolean; leftAt: number | null }

export type PurpleSyncedState = {
  version: number
  players: PurplePlayer[]
  currentPlayer: number
  phase: 'playing' | 'finished'
  drinkCounter: number
  deck: SerializedCard[]
  gameResults: Record<string, number>
  drawnCards: SerializedCard[]
  lastBet: string | null
  isCorrect: boolean | null
  canContinue: boolean
  pendingReveal: boolean
  amountToDrink: number
  cardHistory: SerializedCard[]
  totalCardsDrawn: number
  rematchVotes?: string[]
}

export function parsePurpleState(json: string | null | undefined): PurpleSyncedState | null {
  // PurpleOnline dessine directement joueurs, tour et phase : ils sont exigés.
  const raw = readSyncedState(json, { ...PHASED_STATE, players: 'array', currentPlayer: 'number' })
  return raw ? ({ ...raw, rematchVotes: rematchVotesOf(raw) } as unknown as PurpleSyncedState) : null
}



// ─── 1220 ────────────────────────────────────────────────────────────────────
// ⚠️ Fichier CLIENT (useOnlineRoom) : forme jumelle (pas d'import) de
// `src/lib/1220/engine.ts`, seule source de vérité côté serveur.

export type Serialized1220Choices = {
  parity: 'pair' | 'impair'
  band: '2-10' | '11-20' | '21-30'
  drinkNumber: number
  giveNumber: number
}

export type Serialized1220Config = Serialized1220Choices & { playerId: string; name: string }

export type Serialized1220RollResult = {
  playerId: string
  name: string
  drinkSips: number
  giveEffective: number
  /** Identifiants structurels ('band' | 'parity' | 'giveNum') — texte traduit côté client. */
  giveReasons: string[]
  partialHit: boolean
  partialNumbers: number[]
}

export type Serialized1220History = {
  d12: number
  d20: number
  results: Serialized1220RollResult[]
}

export type Game1220Player = { id: string; name: string; isBot: boolean; leftAt: number | null }

export type Game1220SyncedState = {
  version: number
  players: Game1220Player[]
  phase: 'setup' | 'play' | 'finished'
  draft: Record<string, Serialized1220Choices>
  setupReady: string[]
  configs: Serialized1220Config[] | null
  lastRoll: Serialized1220History | null
  history: Serialized1220History[]
  rematchVotes?: string[]
}

export function parse1220State(json: string | null | undefined): Game1220SyncedState | null {
  const raw = readSyncedState(json, PHASED_STATE)
  if (!raw) return null
  return {
    ...(raw as unknown as Game1220SyncedState),
    rematchVotes: rematchVotesOf(raw),
    setupReady: Array.isArray(raw.setupReady) ? (raw.setupReady as string[]) : [],
  }
}



// ─── Hi-Lo ─────────────────────────────────────────────────────────────────

export type HiLoSyncedState = {
  version: number
  memberUserIds: string[]
  gameStarted: boolean
  currentPlayer: number
  gameMode: 'standard' | 'traversee'
  deck: SerializedCard[]
  currentCard: SerializedCard | null
  nextCard: SerializedCard | null
  drinkCounter: number
  gameOver: boolean
  showResult: boolean
  lastGuess: 'higher' | 'lower' | 'equal' | null
  isCorrect: boolean | null
  gameResults: Record<string, number>
  showGameOver: boolean
  showIncorrectDialog: boolean
  isFlipping: boolean
  isProcessing: boolean
  isUnguessedEqual: boolean
  activePlayerIds: string[]
  correctGuessesInRow: number
  targetGuesses: number
  rematchVotes?: string[]
  pushedByUserId?: string
}

/**
 * Formes historiques (Hi-Lo, Monsieur 3, PMU, Plinko) : états synchronisés
 * poussés par un client, sans moteur serveur. Socle commun : la table
 * (`memberUserIds`) et la version.
 */
const CLIENT_SYNCED_STATE: Record<string, FieldKind> = { version: 'number', memberUserIds: 'array' }

export function parseHiLoState(json: string | null | undefined): HiLoSyncedState | null {
  const raw = readSyncedState(json, { ...CLIENT_SYNCED_STATE, currentPlayer: 'number' })
  return raw ? ({ ...raw, rematchVotes: rematchVotesOf(raw) } as unknown as HiLoSyncedState) : null
}



// ─── Monsieur 3 ──────────────────────────────────────────────────────────────

export type Monsieur3PlayerState = {
  id: string
  name: string
  isMonsieur3: boolean
  score: number
}

export type Monsieur3DiceRoll = { dice1: number; dice2: number }

export type Monsieur3SyncedState = {
  version: number
  memberUserIds: string[]
  gameStarted: boolean
  currentPlayer: number
  gamePhase: 'setup' | 'play' | 'end'
  players: Monsieur3PlayerState[]
  dice: Monsieur3DiceRoll
  rolling: boolean
  message: string
  rollHistory: { player: string; dice: Monsieur3DiceRoll; message: string }[]
  specialMessage: string | null
  canRoll: boolean
  setupRolls: { playerName: string; roll: number }[]
  monsieur3Found: boolean
  gameEnded: boolean
  monsieur3Index: number
  victoryScreen: boolean
  rematchVotes?: string[]
  pushedByUserId?: string
}

export function parseMonsieur3State(json: string | null | undefined): Monsieur3SyncedState | null {
  const raw = readSyncedState(json, { ...CLIENT_SYNCED_STATE, gamePhase: 'string', players: 'array' })
  return raw ? ({ ...raw, rematchVotes: rematchVotesOf(raw) } as unknown as Monsieur3SyncedState) : null
}



// ─── PMU ─────────────────────────────────────────────────────────────────────

export type PmuHorseState = {
  name: string
  emoji: string
  position: number
  colorFrom: string
  colorTo: string
  playerIds: string[]
}

export type PmuSyncedState = {
  version: number
  memberUserIds: string[]
  gameStarted: boolean
  currentPlayer: number
  phase: 'mode-select' | 'setup' | 'betting' | 'racing' | 'payout' | 'results'
  mode: 'libre' | 'paris'
  horses: PmuHorseState[]
  bets: Record<string, number>
  payoutTargets: Record<string, string>
  distSips: number
  winnerIndex: number | null
  raceSeed: number | null
  rematchVotes?: string[]
  pushedByUserId?: string
}

export function parsePmuState(json: string | null | undefined): PmuSyncedState | null {
  const raw = readSyncedState(json, { ...CLIENT_SYNCED_STATE, phase: 'string', horses: 'array' })
  return raw ? ({ ...raw, rematchVotes: rematchVotesOf(raw) } as unknown as PmuSyncedState) : null
}



// ─── Plinko ──────────────────────────────────────────────────────────────────

export type PlinkoPinState = { x: number; y: number; row: number; type?: string; value?: number }

export type PlinkoTurnResult = {
  redSips: number
  greenSips: number
  extraSips: number | null
}

export type PlinkoSyncedState = {
  version: number
  memberUserIds: string[]
  gameStarted: boolean
  currentPlayer: number
  difficulty: 'easy' | 'medium' | 'hard'
  isCumulativeMode: boolean
  pinPositions: PlinkoPinState[]
  slotSipValues: number[]
  specialPins: PlinkoPinState[]
  currentPlayerIndex: number
  isAnimating: boolean
  turnResult: PlinkoTurnResult | null
  playerResults: Record<string, { drinks: number; given: number }>
  roundDrinksCount: number
  gameOver: boolean
  resultDisplayPhase: 'tournees' | 'details' | 'final' | null
  boardSeed: number | null
  rematchVotes?: string[]
  pushedByUserId?: string
}

export function parsePlinkoState(json: string | null | undefined): PlinkoSyncedState | null {
  const raw = readSyncedState(json, { ...CLIENT_SYNCED_STATE, currentPlayer: 'number' })
  if (!raw) return null
  return {
    ...(raw as unknown as PlinkoSyncedState),
    rematchVotes: rematchVotesOf(raw),
    playerResults: isPlainObject(raw.playerResults)
      ? (raw.playerResults as PlinkoSyncedState['playerResults'])
      : {},
  }
}



// ─── Toucher-Coulé ───────────────────────────────────────────────────────────

/** État minimal côté parsing générique (l'état complet vit dans lib/toucher-coule). */
export type ToucherCouleSyncedState = {
  version: number
  phase: 'placement' | 'battle' | 'finished'
  winner: 'A' | 'B' | null
  rematchVotes?: string[]
}

export function parseToucherCouleState(json: string | null | undefined): ToucherCouleSyncedState | null {
  return parsePhasedState<ToucherCouleSyncedState>(json)
}

// ─── Le Menteur ──────────────────────────────────────────────────────────────

/** État minimal côté parsing générique (l'état complet vit dans lib/menteur). */
export type MenteurSyncedState = {
  version: number
  phase: 'bidding' | 'reveal' | 'finished'
  winnerId: string | null
  rematchVotes?: string[]
}

export function parseMenteurSyncedState(json: string | null | undefined): MenteurSyncedState | null {
  return parsePhasedState<MenteurSyncedState>(json)
}

// ─── L'Imposteur ─────────────────────────────────────────────────────────────

/** État minimal côté parsing générique (l'état complet vit dans lib/imposteur). */
export type ImposteurSyncedState = {
  version: number
  phase: 'countdown' | 'clue' | 'vote' | 'reveal' | 'finished'
  winnerTeam: 'civil' | 'imposteur' | null
  rematchVotes?: string[]
}

export function parseImposteurSyncedState(
  json: string | null | undefined
): ImposteurSyncedState | null {
  return parsePhasedState<ImposteurSyncedState>(json)
}

// ─── Le Grand Pillaveur (quiz) ───────────────────────────────────────────────

/** État minimal côté parsing générique (l'état complet vit dans lib/quiz). */
export type QuizSyncedState = {
  version: number
  phase: 'countdown' | 'question' | 'reveal' | 'finished'
  rematchVotes?: string[]
}

export function parseQuizSyncedState(json: string | null | undefined): QuizSyncedState | null {
  return parsePhasedState<QuizSyncedState>(json)
}

// ─── Loup-Garou ──────────────────────────────────────────────────────────────

/** État minimal côté parsing générique (l'état complet vit dans lib/loup-garou). */
export type LoupGarouSyncedState = {
  version: number
  phase: string
  winnerTeam: 'village' | 'loups' | null
  rematchVotes?: string[]
}

export function parseLoupGarouSyncedState(
  json: string | null | undefined
): LoupGarouSyncedState | null {
  return parsePhasedState<LoupGarouSyncedState>(json)
}

// ─── Le Grand Bluff ──────────────────────────────────────────────────────────

/** État minimal côté parsing générique (l'état complet vit dans lib/bluff). */
export type BluffSyncedState = {
  version: number
  phase: 'countdown' | 'submit' | 'vote' | 'reveal' | 'finished'
  winnerId: string | null
  rematchVotes?: string[]
}

export function parseBluffSyncedState(json: string | null | undefined): BluffSyncedState | null {
  return parsePhasedState<BluffSyncedState>(json)
}

// ─── Qui est l'Espion ? ──────────────────────────────────────────────────────

/** État minimal côté parsing générique (l'état complet vit dans lib/espion). */
export type EspionSyncedState = {
  version: number
  phase: 'countdown' | 'discussion' | 'reveal' | 'finished'
  winnerTeam: 'spy' | 'crew' | null
  rematchVotes?: string[]
}

export function parseEspionSyncedState(json: string | null | undefined): EspionSyncedState | null {
  return parsePhasedState<EspionSyncedState>(json)
}

// ─── Tabou Vocal ─────────────────────────────────────────────────────────────

/** État minimal côté parsing générique (l'état complet vit dans lib/tabou). */
export type TabouSyncedState = {
  version: number
  phase: 'countdown' | 'describing' | 'roundEnd' | 'finished'
  winnerTeam: 'A' | 'B' | null
  rematchVotes?: string[]
}

export function parseTabouSyncedState(json: string | null | undefined): TabouSyncedState | null {
  return parsePhasedState<TabouSyncedState>(json)
}

// ─── Crobard ─────────────────────────────────────────────────────────────────

/** État minimal côté parsing générique (l'état complet vit dans lib/crobard). */
export type CrobardSyncedState = {
  version: number
  phase: 'countdown' | 'choosing' | 'drawing' | 'roundEnd' | 'finished'
  winnerId: string | null
  rematchVotes?: string[]
}

export function parseCrobardSyncedState(json: string | null | undefined): CrobardSyncedState | null {
  return parsePhasedState<CrobardSyncedState>(json)
}

// ─── Téléphone Dessiné ───────────────────────────────────────────────────────

/** État minimal côté parsing générique (l'état complet vit dans lib/telephone-dessine). */
export type TelephoneSyncedState = {
  version: number
  phase: 'countdown' | 'contributing' | 'reveal' | 'finished'
  rematchVotes?: string[]
}

export function parseTelephoneSyncedState(json: string | null | undefined): TelephoneSyncedState | null {
  return parsePhasedState<TelephoneSyncedState>(json)
}

// ─── Sans Filtre / Mots Codés / Dilemmes / Petit Bac / Président ─────────────

// ─── Black Jack ──────────────────────────────────────────────────────────────
// Import de TYPE seulement (effacé au build) : la vue client du moteur.

export type BlackjackSyncedState = BjClientView

export function parseBlackjackState(json: string | null | undefined): BlackjackSyncedState | null {
  // BlackjackOnline dessine joueurs, croupier et phase : ils sont exigés.
  const raw = readSyncedState(json, { ...PHASED_STATE, players: 'array', dealer: 'array' })
  return raw ? ({ ...raw, rematchVotes: rematchVotesOf(raw) } as unknown as BlackjackSyncedState) : null
}



/** État minimal partagé par les 5 jeux du lot 2026-07 (moteurs à phases). */
export type SimplePhaseSyncedState = {
  version: number
  phase: string
  rematchVotes?: string[]
}

export function parseSimplePhaseSyncedState(
  json: string | null | undefined
): SimplePhaseSyncedState | null {
  return parsePhasedState<SimplePhaseSyncedState>(json)
}

// ─── Parseur & fin de partie génériques ──────────────────────────────────────

export type AnyOnlineGameState =
  | SimplePhaseSyncedState
  | PetitBuveurSyncedState
  | PurpleSyncedState
  | BlackjackSyncedState
  | Game1220SyncedState
  | HiLoSyncedState
  | Monsieur3SyncedState
  | PmuSyncedState
  | PlinkoSyncedState
  | ToucherCouleSyncedState
  | MenteurSyncedState
  | ImposteurSyncedState
  | QuizSyncedState
  | LoupGarouSyncedState
  | BluffSyncedState
  | EspionSyncedState
  | TabouSyncedState
  | CrobardSyncedState
  | TelephoneSyncedState

export function parseOnlineGameState<T = AnyOnlineGameState>(
  gameId: string,
  json: string | null | undefined
): T | null {
  switch (gameId) {
    case 'petit-buveur':
      return parsePetitBuveurState(json) as T | null
    case 'purple':
      return parsePurpleState(json) as T | null
    case 'blackjack':
      return parseBlackjackState(json) as T | null
    case '1220':
      return parse1220State(json) as T | null
    case 'hi-lo':
      return parseHiLoState(json) as T | null
    case 'monsieur-3':
      return parseMonsieur3State(json) as T | null
    case 'pmu':
      return parsePmuState(json) as T | null
    case 'plinko':
      return parsePlinkoState(json) as T | null
    case 'toucher-coule':
      return parseToucherCouleState(json) as T | null
    case 'menteur':
      return parseMenteurSyncedState(json) as T | null
    case 'imposteur':
      return parseImposteurSyncedState(json) as T | null
    case 'quiz':
      return parseQuizSyncedState(json) as T | null
    case 'loup-garou':
      return parseLoupGarouSyncedState(json) as T | null
    case 'bluff':
      return parseBluffSyncedState(json) as T | null
    case 'espion':
      return parseEspionSyncedState(json) as T | null
    case 'tabou':
      return parseTabouSyncedState(json) as T | null
    case 'crobard':
      return parseCrobardSyncedState(json) as T | null
    case 'telephone-dessine':
      return parseTelephoneSyncedState(json) as T | null
    case 'sans-filtre':
    case 'mots-codes':
    case 'dilemmes':
    case 'petit-bac':
    case 'president':
    case 'chiffre-piege':
    case 'vue-de-nez':
    case 'patate-chaude':
    case 'rafale':
      return parseSimplePhaseSyncedState(json) as T | null
    // ⚠️ Fichier importé côté CLIENT (useOnlineRoom) : ne PAS déléguer au
    // registre d'adaptateurs ici (il embarquerait les moteurs serveur dans
    // les bundles). Nouveau jeu → ajouter un mini-parseur minimal ci-dessus.
    default:
      return null
  }
}

export function isOnlineGameFinished(gameId: string, state: AnyOnlineGameState): boolean {
  switch (gameId) {
    case 'petit-buveur':
      return Boolean((state as PetitBuveurSyncedState).winner)
    case 'purple':
      return (state as PurpleSyncedState).phase === 'finished'
    case 'blackjack':
      return (state as BlackjackSyncedState).phase === 'finished'
    case '1220':
      return (state as Game1220SyncedState).phase === 'finished'
    case 'hi-lo':
      return Boolean((state as HiLoSyncedState).gameOver)
    case 'monsieur-3':
      return (state as Monsieur3SyncedState).gamePhase === 'end' || (state as Monsieur3SyncedState).victoryScreen
    case 'pmu':
      return (state as PmuSyncedState).phase === 'results'
    case 'plinko':
      return Boolean((state as PlinkoSyncedState).gameOver)
    case 'toucher-coule':
      return Boolean((state as ToucherCouleSyncedState).winner)
    case 'menteur':
      return (state as MenteurSyncedState).phase === 'finished'
    case 'imposteur':
      return (state as ImposteurSyncedState).phase === 'finished'
    case 'quiz':
      return (state as QuizSyncedState).phase === 'finished'
    case 'loup-garou':
      return (state as LoupGarouSyncedState).phase === 'finished'
    case 'bluff':
      return (state as BluffSyncedState).phase === 'finished'
    case 'espion':
      return (state as EspionSyncedState).phase === 'finished'
    case 'tabou':
      return (state as TabouSyncedState).phase === 'finished'
    case 'crobard':
      return (state as CrobardSyncedState).phase === 'finished'
    case 'telephone-dessine':
      return (state as TelephoneSyncedState).phase === 'finished'
    case 'sans-filtre':
    case 'mots-codes':
    case 'dilemmes':
    case 'petit-bac':
    case 'president':
    case 'chiffre-piege':
    case 'vue-de-nez':
    case 'patate-chaude':
    case 'rafale':
      return (state as SimplePhaseSyncedState).phase === 'finished'
    default:
      return false
  }
}


