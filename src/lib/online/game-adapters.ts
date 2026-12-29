import {
  parseEngineState,
  serializeEngineState,
  applyRoomAction,
  applyBotAction,
  applyTimeoutAction,
  convertPlayerToBot,
  deciderPlaysAuto,
  replaceExpiredWithBots,
  markPlayerLeft,
  rejoinPlayer,
  toClientView,
} from '@/lib/petit-buveur/server-adapter'
import {
  currentDeciderId,
  INVALID_CHOICE,
  INVALID_TARGET,
  type EngineState,
} from '@/lib/petit-buveur/engine'
import {
  parseTCState,
  serializeTCState,
  applyTCRoomAction,
  convertTCPlayerToBot,
  tcClientViewJson,
  tcSpectatorViewJson,
  type TCRoomActionInput,
} from '@/lib/toucher-coule/server-adapter'
import {
  currentTCPlayerId,
  reduceTC,
  tcActorPlaysAuto,
  toTCClientView,
  type TCState,
} from '@/lib/toucher-coule/engine'
import {
  parseMenteurState,
  serializeMenteurState,
  applyMenteurRoomAction,
  convertMenteurPlayerToBot,
  markMenteurPlayerLeft,
  rejoinMenteurPlayer,
  menteurClientViewJson,
  menteurSpectatorViewJson,
  type MenteurRoomActionInput,
} from '@/lib/menteur/server-adapter'
import {
  currentMenteurActorId,
  menteurHumanSeated,
  isMenteurAlive,
  menteurSipsTotal,
  toMenteurClientView,
  MENTEUR_MAX_PLAYERS,
  type MenteurState,
} from '@/lib/menteur/engine'
import { menteurBotTickDelayMs } from '@/lib/menteur/bot-tick'
import {
  parseImposteurState,
  serializeImposteurState,
  applyImposteurRoomAction,
  convertImposteurPlayerToBot,
  markImposteurPlayerLeft,
  rejoinImposteurPlayer,
  imposteurClientViewJson,
  imposteurSpectatorViewJson,
  type ImposteurRoomActionInput,
} from '@/lib/imposteur/server-adapter'
import {
  currentImposteurActorId,
  toImposteurClientView,
  IMPOSTEUR_MIN_PLAYERS,
  IMPOSTEUR_MAX_PLAYERS,
  type ImposteurState,
} from '@/lib/imposteur/engine'
import { imposteurBotTickDelayMs } from '@/lib/imposteur/bot-tick'
import {
  parseQuizState,
  serializeQuizState,
  applyQuizRoomAction,
  convertQuizPlayerToBot,
  markQuizPlayerLeft,
  rejoinQuizPlayer,
  quizClientViewJson,
  quizSpectatorViewJson,
  type QuizRoomActionInput,
} from '@/lib/quiz/server-adapter'
import {
  currentQuizActorId,
  toQuizClientView,
  QUIZ_MAX_PLAYERS,
  type QuizState,
} from '@/lib/quiz/engine'
import {
  parseLGState,
  serializeLGState,
  applyLGRoomAction,
  convertLGPlayerToBot,
  markLGPlayerLeft,
  rejoinLGPlayer,
  lgClientViewJson,
  lgSpectatorViewJson,
  LG_SPEAK_KINDS,
  type LGRoomActionInput,
  type LGSpeakKind,
} from '@/lib/loup-garou/server-adapter'
import {
  currentLGActorId,
  toLGClientView,
  LG_MIN_PLAYERS,
  LG_MAX_PLAYERS,
  type LGState,
} from '@/lib/loup-garou/engine'
import {
  parseGame1220State,
  serializeGame1220State,
  applyGame1220RoomAction,
  convertGame1220PlayerToBot,
  markGame1220PlayerLeft,
  rejoinGame1220Player,
  game1220ClientViewJson,
  game1220SpectatorViewJson,
  type Game1220RoomActionInput,
} from '@/lib/1220/server-adapter'
import {
  currentGame1220ActorId,
  toGame1220ClientView,
  GAME_1220_MIN_PLAYERS,
  GAME_1220_MAX_PLAYERS,
  type Game1220State,
} from '@/lib/1220/engine'
import type { Choices1220 } from '@/lib/game-1220'
import {
  parsePurpleState,
  serializePurpleState,
  applyPurpleRoomAction,
  convertPurplePlayerToBot,
  markPurplePlayerLeft,
  rejoinPurplePlayer,
  purpleClientViewJson,
  purpleSpectatorViewJson,
  type PurpleRoomActionInput,
} from '@/lib/purple/server-adapter'
import {
  currentPurpleActorId,
  toPurpleClientView,
  PURPLE_MIN_PLAYERS,
  PURPLE_MAX_PLAYERS,
  type PurpleState,
  type PurpleBet,
} from '@/lib/purple/engine'
import {
  parseBluffState,
  serializeBluffState,
  applyBluffRoomAction,
  convertBluffPlayerToBot,
  markBluffPlayerLeft,
  rejoinBluffPlayer,
  bluffClientViewJson,
  bluffSpectatorViewJson,
  type BluffRoomActionInput,
} from '@/lib/bluff/server-adapter'
import {
  currentBluffActorId,
  toBluffClientView,
  BLUFF_MIN_PLAYERS,
  BLUFF_MAX_PLAYERS,
  BLUFF_REVEAL_BOT_TICK_MS,
  type BluffState,
} from '@/lib/bluff/engine'
import {
  parseEspionState,
  serializeEspionState,
  applyEspionRoomAction,
  convertEspionPlayerToBot,
  markEspionPlayerLeft,
  rejoinEspionPlayer,
  espionClientViewJson,
  espionSpectatorViewJson,
  type EspionRoomActionInput,
} from '@/lib/espion/server-adapter'
import {
  currentEspionActorId,
  toEspionClientView,
  toEspionSpectatorView,
  ESPION_MIN_PLAYERS,
  ESPION_MAX_PLAYERS,
  type EspionState,
} from '@/lib/espion/engine'
import { espionBotTickDelayMs } from '@/lib/espion/bot-tick'
import {
  parseTabouState,
  serializeTabouState,
  applyTabouRoomAction,
  convertTabouPlayerToBot,
  markTabouPlayerLeft,
  rejoinTabouPlayer,
  tabouClientViewJson,
  tabouSpectatorViewJson,
  type TabouRoomActionInput,
} from '@/lib/tabou/server-adapter'
import {
  currentTabouActorId,
  toTabouClientView,
  TABOU_MIN_PLAYERS,
  TABOU_MAX_PLAYERS,
  type TabouState,
} from '@/lib/tabou/engine'
import {
  parseCrobardState,
  serializeCrobardState,
  applyCrobardRoomAction,
  convertCrobardPlayerToBot,
  markCrobardPlayerLeft,
  rejoinCrobardPlayer,
  crobardClientViewJson,
  crobardSpectatorViewJson,
  type CrobardRoomActionInput,
} from '@/lib/crobard/server-adapter'
import {
  currentCrobardActorId,
  toCrobardClientView,
  CROBARD_MIN_PLAYERS,
  CROBARD_MAX_PLAYERS,
  type CrobardState,
  type Stroke,
} from '@/lib/crobard/engine'
import {
  parseTelephoneState,
  serializeTelephoneState,
  applyTelephoneRoomAction,
  convertTelephonePlayerToBot,
  markTelephonePlayerLeft,
  rejoinTelephonePlayer,
  telephoneClientViewJson,
  telephoneSpectatorViewJson,
  type TelephoneRoomActionInput,
} from '@/lib/telephone-dessine/server-adapter'
import {
  currentTelephoneActorId,
  telephoneBotRevealDelayMs,
  toTelephoneClientView,
  TELEPHONE_MIN_PLAYERS,
  TELEPHONE_MAX_PLAYERS,
  type TelephoneState,
} from '@/lib/telephone-dessine/engine'
import {
  parseSFState,
  serializeSFState,
  applySFRoomAction,
  convertSFPlayerToBot,
  markSFPlayerLeft,
  rejoinSFPlayer,
  sfClientViewJson,
  sfSpectatorViewJson,
  type SFRoomActionInput,
} from '@/lib/sans-filtre/server-adapter'
import {
  currentSFActorId,
  toSFClientView,
  SF_MIN_PLAYERS,
  SF_MAX_PLAYERS,
  type SFState,
} from '@/lib/sans-filtre/engine'
import {
  parseMCState,
  serializeMCState,
  applyMCRoomAction,
  convertMCPlayerToBot,
  markMCPlayerLeft,
  rejoinMCPlayer,
  mcClientViewJson,
  mcSpectatorViewJson,
  type MCRoomActionInput,
} from '@/lib/mots-codes/server-adapter'
import {
  currentMCActorId,
  toMCClientView,
  MC_MIN_PLAYERS,
  MC_MAX_PLAYERS,
  type MCState,
} from '@/lib/mots-codes/engine'
import {
  parseDilState,
  serializeDilState,
  applyDilRoomAction,
  convertDilPlayerToBot,
  markDilPlayerLeft,
  rejoinDilPlayer,
  dilClientViewJson,
  dilSpectatorViewJson,
  type DilRoomActionInput,
} from '@/lib/dilemmes/server-adapter'
import {
  currentDilActorId,
  toDilClientView,
  DIL_MIN_PLAYERS,
  DIL_MAX_PLAYERS,
  type DilState,
} from '@/lib/dilemmes/engine'
import {
  parsePbcState,
  serializePbcState,
  applyPbcRoomAction,
  convertPbcPlayerToBot,
  markPbcPlayerLeft,
  rejoinPbcPlayer,
  pbcClientViewJson,
  pbcSpectatorViewJson,
  type PbcRoomActionInput,
} from '@/lib/petit-bac/server-adapter'
import {
  currentPbcActorId,
  toPbcClientView,
  PBC_MIN_PLAYERS,
  PBC_MAX_PLAYERS,
  type PbcState,
} from '@/lib/petit-bac/engine'
import {
  parsePreState,
  serializePreState,
  applyPreRoomAction,
  convertPrePlayerToBot,
  markPrePlayerLeft,
  rejoinPrePlayer,
  preClientViewJson,
  preSpectatorViewJson,
  type PreRoomActionInput,
} from '@/lib/president/server-adapter'
import {
  currentPreActorId,
  toPreClientView,
  PRE_MIN_PLAYERS,
  PRE_MAX_PLAYERS,
  type PreState,
} from '@/lib/president/engine'
import { chiffrePiegeAdapter } from '@/lib/chiffre-piege/online-adapter'
import { vueDeNezAdapter } from '@/lib/vue-de-nez/online-adapter'
import { patateChaudeAdapter } from '@/lib/patate-chaude/online-adapter'
import { rafaleAdapter } from '@/lib/rafale/online-adapter'
import {
  applyBjRoomAction,
  bjViewJson,
  convertBjPlayerToBot,
  markBjPlayerLeft,
  parseBjState,
  rejoinBjPlayer,
  serializeBjState,
} from '@/lib/blackjack/server-adapter'
import {
  BJ_MAX_PLAYERS,
  BJ_MIN_PLAYERS,
  currentBjActorId,
  currentBjHand,
  toBjClientView,
  type BjState,
} from '@/lib/blackjack/engine'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { phaseKey, type TimedPhaseState } from '@/lib/online/phase-clock'
import { botTickDelayMs } from '@/lib/online/bot-personas'
import { humanDrinkTally, type DrinkTally } from '@/lib/online/drink-tally'
import { opensPhase, phaseClockOnly, shiftAt, shiftPhaseClock, type GamePause } from '@/lib/online/game-pause'

/**
 * REGISTRE des jeux serveur-autoritaires.
 *
 * Un jeu en ligne = une entrée `GameAdapter` : la route `action`, les routes
 * leave/rejoin, les vues anti-triche (par joueur + spectateur TV) et les
 * bornes de lancement passent TOUTES par cette interface. Ajouter un jeu
 * n'exige plus de toucher aux routes — seulement d'enregistrer son adaptateur.
 *
 * Convention d'état minimale (contrat remplacement, voir replacement.ts) :
 * `players: [{ id, isBot?, leftAt? }]` + `phase` avec un état 'finished'.
 */

/**
 * `error` porte un CODE (jamais une phrase) : soit un code stable de
 * src/lib/online-errors.ts, soit un code majuscule de moteur (NOT_YOUR_TURN,
 * PHASE_CHANGED…). La route action le traduit avant de répondre — un joueur
 * EN/ES/IT ne doit jamais lire de français codé en dur ni d'identifiant
 * technique. Exception : les statuts < 400 (issue normale du jeu, ex.
 * GUESS_WRONG au Crobard) passent bruts, le client les interprète lui-même.
 */
export type AdapterActionResult =
  | { ok: true; state: unknown }
  | { ok: false; error: string; status: number }

export type GameAdapter = {
  /** Bornes de lancement (enforcement lobby ; TC garde sa logique par équipes). */
  minPlayers: number
  maxPlayers: number
  /**
   * Le jeu peut être lancé sous `minPlayers` humains quand l'hôte active
   * l'option « compléter avec des bots » (RoomSettings.botsFill) — le launch
   * comble alors les places jusqu'au minimum du moteur.
   */
  botsFillable?: boolean
  /** Parse l'état persisté. Null si absent/corrompu. */
  parse(json: string | null): unknown
  serialize(state: unknown): string
  /**
   * Dispatch COMPLET du body HTTP de la route action : actions du jeu +
   * ticks communs `bot` / `replace-left`. Le mapping body→input appartient
   * au jeu (statuts d'erreur inclus, pour préserver les contrats existants).
   */
  applyAction(state: unknown, userId: string, body: Record<string, unknown>): AdapterActionResult
  /** `replace-afk` : joueur au tour → bot (validation horloge côté route). Null si rien à faire. */
  convertToBot(state: unknown, userId: string): unknown
  isFinished(state: unknown): boolean
  /** Joueur « au tour » (null si aucun — partie finie, phase simultanée…). */
  currentActorId(state: unknown): string | null
  /** Vue par joueur (anti-triche asymétrique) — JSON prêt à envoyer. */
  clientViewJson(state: unknown, viewerId: string): string
  /** Vue spectateur NEUTRE (écran TV partagé) — JSON prêt à envoyer. */
  spectatorViewJson(state: unknown): string
  /** Fragment de réponse de la route action (compat des shapes client existants). */
  actionResponse(state: unknown, viewerId: string): Record<string, unknown>
  /** Quitter en cours de partie → marqué « parti » (3 min pour revenir). Null = no-op. */
  markLeft(state: unknown, userId: string, at: number): unknown
  /** Retour d'un joueur parti (tant qu'un bot ne l'a pas remplacé). Null = impossible. */
  rejoin(state: unknown, userId: string): unknown
  /** Joueur qui perd la connexion : quand la table l'attend (online/reconnect-pause.ts). */
  pause: GamePause
  /**
   * Tick de service que le SERVEUR s'applique lui-même si aucun client ne l'a
   * envoyé (src/lib/online/room-ticker.ts) : le coup d'un bot, ou l'`advance`
   * d'une phase échue. Recopie à l'identique ce que le composant client du
   * jeu passe à useBotReferee / useAdvanceTick (délais compris). Null = rien
   * à attendre. Optionnel : un jeu sans tick de service ne l'implémente pas.
   */
  serviceTick?(state: unknown, now: number, options?: ServiceTickOptions): ServiceTick | null
  /**
   * Relevé de la partie pour « Quel jeu fait le plus boire ? » et le
   * classement des comptes par jeu, lu sur l'état FINAL du moteur par la fin
   * de partie (room-actions.ts) : gorgées bues par les sièges humains, nombre
   * de ces sièges et le détail siège par siège (règles dans
   * src/lib/online/drink-tally.ts). Null = rien à compter (partie arrêtée
   * avant le premier coup, état lancé avant le compteur). Absent = le moteur
   * ne compte pas de gorgées.
   */
  drinkTally?(state: unknown): DrinkTally | null
}

// ─── Ticks de service (filet serveur) ────────────────────────────────────────

/**
 * Tick de service : le corps d'action — le même que celui qu'enverrait un
 * client (`bot` ou `advance`) — et l'instant, en horloge SERVEUR (epoch ms),
 * où il devient dû.
 */
export type ServiceTick = { body: Record<string, unknown>; dueAt: number }

export type ServiceTickOptions = {
  /**
   * Le tick `bot` de cette version d'état a déjà été refusé (tick « au cas
   * où » du Loup-Garou sans bot concerné, soutien au hasard de l'Espion…) :
   * seule l'échéance de phase reste à honorer. Le client, lui aussi, ne tente
   * le bot qu'une fois par version.
   */
  skipBot?: boolean
  /** Tirage des délais « au hasard » des bots (tests) — défaut : SERVICE_TEMPO. */
  rand?: () => number
}

/**
 * Le client tire le tempo d'un bot AU HASARD dans la fenêtre de son persona
 * (botTickDelayMs, 2,5-7 s au Quiz…). Le serveur lit la MÊME fenêtre mais en
 * prend la borne HAUTE : un client de rang 0 éveillé a donc toujours tiré
 * avant lui. Le serveur n'est qu'un filet, jamais un concurrent — s'il tirait
 * au hasard lui aussi, il devancerait le client une fois sur deux et
 * accélérerait les bots.
 */
const SERVICE_TEMPO = (): number => 1

/** Forme minimale d'un joueur pour les ticks (cf. contrat de replacement.ts). */
type ServicePlayer = { id: string; name?: string; isBot?: boolean; leftAt?: number | null }

/** Tick « advance » à l'échéance de la phase courante (null : phase sans chrono). */
function advanceAt(
  state: TimedPhaseState,
  dueAt: number | null = state.phaseEndsAt
): ServiceTick | null {
  return dueAt === null ? null : { body: { action: 'advance', phaseKey: phaseKey(state) }, dueAt }
}

/** Le joueur dont l'id est donné (acteur courant), s'il existe. */
function playerById<P extends ServicePlayer>(players: readonly P[], id: string | null): P | undefined {
  return id === null ? undefined : players.find((p) => p.id === id)
}

/**
 * Assemble le tick de service d'un jeu. Chez le client, useAdvanceTick
 * (échéance) et useBotReferee (coup de bot) tournent EN PARALLÈLE ; le
 * serveur n'a qu'un minuteur par salle et retient le PREMIER dû — l'autre est
 * recalculé après l'écriture que provoque le premier. À échéance égale, le
 * bot d'abord : il agit dans la phase avant qu'elle ne se ferme.
 *
 * Pas d'humain présent (tous partis) = pas d'arbitre côté client
 * (botRefereeRank), donc rien côté serveur non plus : une table désertée ne
 * se joue pas toute seule.
 */
function serviceTickOf(
  players: readonly ServicePlayer[],
  now: number,
  options: ServiceTickOptions | undefined,
  ticks: {
    advance?: ServiceTick | null
    /** Délai du coup de bot depuis l'écriture de l'état, ou null si aucun bot n'a la main. */
    botDelayMs?: (rand: () => number) => number | null
  }
): ServiceTick | null {
  if (!players.some((p) => !p.isBot && !p.leftAt)) return null
  const advance = ticks.advance ?? null
  const delayMs =
    options?.skipBot || !ticks.botDelayMs ? null : ticks.botDelayMs(options?.rand ?? SERVICE_TEMPO)
  const bot: ServiceTick | null =
    delayMs === null ? null : { body: { action: 'bot' }, dueAt: now + delayMs }
  if (!bot || !advance) return bot ?? advance
  return bot.dueAt <= advance.dueAt ? bot : advance
}

// ─── Petit Buveur ────────────────────────────────────────────────────────────

const petitBuveurAdapter: GameAdapter = {
  // 2 joueurs, bots compris : avec l'option bots du lobby, un joueur seul
  // peut lancer (buildPetitBuveurEngineState ajoute les bots de l'hôte).
  minPlayers: 2,
  // Pas de plafond historique pour le Petit Buveur — on n'introduit pas de
  // régression : borne haute purement théorique.
  maxPlayers: 99,
  botsFillable: true,
  parse: (json) => parseEngineState(json),
  serialize: (state) => serializeEngineState(state as EngineState),
  applyAction(rawState, userId, body) {
    const state = rawState as EngineState
    if (body.action === 'replace-left') {
      const replaced = replaceExpiredWithBots(state, Date.now(), ONLINE_REPLACE_GRACE_MS)
      if (!replaced) return { ok: false, error: 'NOTHING_TO_REPLACE', status: 409 }
      return { ok: true, state: replaced }
    }
    if (body.action === 'bot') {
      const result = applyBotAction(state)
      if (!result.ok) return { ok: false, error: result.error, status: 403 }
      return { ok: true, state: result.state }
    }
    // Échéance du choix pile ou face de la cible : côté tiré au hasard.
    if (body.action === 'advance') {
      const result = applyTimeoutAction(state, Date.now())
      if (!result.ok) return { ok: false, error: result.error, status: 409 }
      return { ok: true, state: result.state }
    }
    // Le moteur valide chaque champ du choix (cible, côté, verdict, option).
    const input =
      body.action === 'resolve'
        ? {
            type: 'resolve' as const,
            choice:
              body.choice && typeof body.choice === 'object'
                ? (body.choice as Record<string, unknown>)
                : undefined,
          }
        : { type: 'roll' as const }
    const result = applyRoomAction(state, userId, input)
    if (!result.ok) {
      if (result.error === INVALID_TARGET || result.error === INVALID_CHOICE) {
        return { ok: false, error: 'invalid_action', status: 400 }
      }
      return { ok: false, error: result.error, status: 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertPlayerToBot(state as EngineState, userId),
  isFinished: (state) => (state as EngineState).phase === 'finished',
  // `drinks` : cumul bu par chacun, miroir et chaîne compris (addDrinks).
  drinkTally: (state) => humanDrinkTally((state as EngineState).players, (p) => p.drinks),
  // Pendant l'étape pile ou face de la cible, c'est elle « au tour » (bots, AFK).
  currentActorId: (state) => currentDeciderId(state as EngineState),
  clientViewJson: (state) => JSON.stringify(toClientView(state as EngineState)),
  spectatorViewJson: (state) => JSON.stringify(toClientView(state as EngineState)),
  // `viewJson` en plus de `view` : c'est la chaîne (identique à
  // clientViewJson) que le client applique sans GET /state — sans elle le
  // Petit Buveur restait sur le chemin sondage. `view` reste pour ses écrans,
  // qui lisent l'objet directement.
  actionResponse: (state) => {
    const view = toClientView(state as EngineState)
    return { view, viewJson: JSON.stringify(view) }
  },
  markLeft: (state, userId, at) => markPlayerLeft(state as EngineState, userId, at),
  rejoin: (state, userId) => rejoinPlayer(state as EngineState, userId),
  pause: {
    awaits: () => true,
    // Seule échéance : le choix pile ou face de la cible.
    shiftClock(rawState, ms) {
      const state = rawState as EngineState
      const { pending } = state
      return pending ? { ...state, pending: { ...pending, deadlineAt: shiftAt(pending.deadlineAt, ms) } } : state
    },
  },
  // PetitBuveurOnline : décision d'un bot ou d'un joueur parti → un coup, au
  // tempo d'un bot ; cible humaine de pile ou face → tirage à l'échéance.
  serviceTick(rawState, now, options) {
    const state = rawState as EngineState
    if (state.phase === 'finished') return null
    const deciderId = currentDeciderId(state)
    const decider = state.players.find((p) => p.id === deciderId)
    const auto = deciderPlaysAuto(state)
    const deadlineAt = state.pending?.stage === 'side' ? state.pending.deadlineAt : undefined
    return serviceTickOf(state.players, now, options, {
      advance: deadlineAt != null ? { body: { action: 'advance' }, dueAt: deadlineAt } : null,
      botDelayMs: (rand) => (auto ? botTickDelayMs(decider?.name, rand) : null),
    })
  },
}

// ─── Toucher-Coulé ───────────────────────────────────────────────────────────

const toucherCouleAdapter: GameAdapter = {
  // Informatif : la capacité réelle dépend du format d'équipes (settings.tcMode),
  // gérée par les branches dédiées du lobby/join (bots de complément).
  minPlayers: 1,
  maxPlayers: 8,
  parse: (json) => parseTCState(json),
  serialize: (state) => serializeTCState(state as TCState),
  applyAction(rawState, userId, body) {
    const state = rawState as TCState
    let input: TCRoomActionInput
    if (body.action === 'place' && Array.isArray(body.ships)) {
      input = { type: 'place', ships: body.ships as number[][] }
    } else if (body.action === 'fire' && typeof body.cell === 'number') {
      input = { type: 'fire', cell: body.cell, bomb: body.bomb === true }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left' }
    } else if (body.action === 'advance') {
      input = { type: 'advance' }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyTCRoomAction(state, userId, input)
    // 409 sur l'échéance : useAdvanceTick reprend un tick parti avant l'horloge serveur.
    if (!result.ok) return { ok: false, error: result.error, status: input.type === 'advance' ? 409 : 403 }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertTCPlayerToBot(state as TCState, userId),
  isFinished: (state) => (state as TCState).phase === 'finished',
  // `drinks` : raté, navire touché ou coulé, flotte perdue — toujours bu par le joueur.
  drinkTally: (state) => humanDrinkTally((state as TCState).players, (p) => p.drinks),
  currentActorId: (state) => currentTCPlayerId(state as TCState),
  clientViewJson: (state, viewerId) => tcClientViewJson(state as TCState, viewerId),
  spectatorViewJson: (state) => tcSpectatorViewJson(state as TCState),
  actionResponse: (state, viewerId) => ({
    view: toTCClientView(state as TCState, viewerId),
    viewJson: tcClientViewJson(state as TCState, viewerId),
  }),
  markLeft(rawState, userId, at) {
    const state = rawState as TCState
    const player = state.players.find((p) => p.id === userId && !p.isBot)
    if (!player || state.phase === 'finished' || player.leftAt) return null
    return reduceTC(state, { type: 'LEAVE', playerId: userId, at })
  },
  rejoin(rawState, userId) {
    const state = rawState as TCState
    const player = state.players.find((p) => p.id === userId && !p.isBot && p.leftAt)
    if (!player) return null
    return reduceTC(state, { type: 'REJOIN', playerId: userId })
  },
  pause: {
    awaits: () => true,
    shiftClock(rawState, ms) {
      const state = rawState as TCState
      return { ...state, placementEndsAt: shiftAt(state.placementEndsAt, ms) }
    },
  },
  // ToucherCouleOnline : tir d'un bot ou d'un joueur parti au tour, au tempo
  // d'un bot (le placement des bots est immédiat côté moteur) ; échéance du
  // placement → navires des retardataires posés au hasard.
  serviceTick(rawState, now, options) {
    const state = rawState as TCState
    const actor = playerById(state.players, currentTCPlayerId(state))
    const placementDue = state.phase === 'placement' ? state.placementEndsAt ?? null : null
    return serviceTickOf(state.players, now, options, {
      advance: placementDue !== null ? { body: { action: 'advance' }, dueAt: placementDue } : null,
      botDelayMs: (rand) => (actor && tcActorPlaysAuto(state) ? botTickDelayMs(actor.name, rand) : null),
    })
  },
}

// ─── Le Menteur ──────────────────────────────────────────────────────────────

const menteurAdapter: GameAdapter = {
  // 2 humains par défaut ; avec l'option bots du lobby, un joueur seul peut
  // lancer (buildMenteurState comble jusqu'à 2).
  minPlayers: 2,
  maxPlayers: MENTEUR_MAX_PLAYERS,
  botsFillable: true,
  parse: (json) => parseMenteurState(json),
  serialize: (state) => serializeMenteurState(state as MenteurState),
  applyAction(rawState, userId, body) {
    const state = rawState as MenteurState
    let input: MenteurRoomActionInput
    if (
      body.action === 'bid' &&
      typeof body.qty === 'number' &&
      typeof body.face === 'number'
    ) {
      input = { type: 'bid', qty: body.qty, face: body.face }
    } else if (body.action === 'dudo') {
      input = { type: 'dudo' }
    } else if (body.action === 'calza') {
      // Mappé sans regarder la règle : désactivée, c'est le moteur qui refuse
      // (CALZA_DISABLED, 403), comme pour un coup interdit.
      input = { type: 'calza' }
    } else if (body.action === 'continue') {
      input = { type: 'continue' }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyMenteurRoomAction(state, userId, input)
    if (!result.ok) {
      // Tick bot d'un autre client déjà joué, rien à remplacer : conflits
      // attendus (409, useGameAction reste muet), pas des interdictions.
      const conflict = result.error === 'NOT_BOT_TURN' || result.error === 'NOTHING_TO_REPLACE'
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertMenteurPlayerToBot(state as MenteurState, userId),
  isFinished: (state) => (state as MenteurState).phase === 'finished',
  // L'addition grimpe d'un dé perdu à l'autre : le total bu se lit sur
  // menteurSipsTotal, jamais sur lostCount (F35). Le cul sec de l'éliminé
  // n'est pas un nombre de gorgées : il n'est pas compté.
  drinkTally: (state) =>
    humanDrinkTally((state as MenteurState).players, (p) => menteurSipsTotal(p.lostCount)),
  currentActorId: (state) => currentMenteurActorId(state as MenteurState),
  clientViewJson: (state, viewerId) => menteurClientViewJson(state as MenteurState, viewerId),
  spectatorViewJson: (state) => menteurSpectatorViewJson(state as MenteurState),
  actionResponse: (state, viewerId) => ({
    view: toMenteurClientView(state as MenteurState, viewerId),
    viewJson: menteurClientViewJson(state as MenteurState, viewerId),
  }),
  markLeft: (state, userId, at) => markMenteurPlayerLeft(state as MenteurState, userId, at),
  rejoin: (state, userId) => rejoinMenteurPlayer(state as MenteurState, userId),
  pause: {
    awaits: (state, userId) => (state as MenteurState).players.some((p) => p.id === userId && isMenteurAlive(p)),
    shiftClock(rawState, ms) {
      const state = rawState as MenteurState
      return { ...state, revealAt: shiftAt(state.revealAt, ms) }
    },
  },
  // MenteurOnline : bot au tour (enchère, ou « continuer » de la révélation
  // qu'il mène), délai calculé par la même fonction que le client
  // (menteurBotTickDelayMs) : 5 s de lecture dès qu'un humain est assis.
  serviceTick(rawState, now, options) {
    const state = rawState as MenteurState
    const actor = playerById(state.players, currentMenteurActorId(state))
    return serviceTickOf(state.players, now, options, {
      botDelayMs: (rand) =>
        menteurBotTickDelayMs(
          {
            phase: state.phase,
            actorIsBot: Boolean(actor?.isBot),
            actorName: actor?.name,
            humanSeated: menteurHumanSeated(state.players),
          },
          rand
        ),
    })
  },
}

// ─── L'Imposteur ─────────────────────────────────────────────────────────────

const imposteurAdapter: GameAdapter = {
  // 3 humains par défaut (déduction sociale) ; avec l'option bots du lobby,
  // un joueur seul peut lancer (buildImposteurState comble jusqu'à 3).
  minPlayers: IMPOSTEUR_MIN_PLAYERS,
  maxPlayers: IMPOSTEUR_MAX_PLAYERS,
  botsFillable: true,
  parse: (json) => parseImposteurState(json),
  serialize: (state) => serializeImposteurState(state as ImposteurState),
  applyAction(rawState, userId, body) {
    const state = rawState as ImposteurState
    let input: ImposteurRoomActionInput
    if (body.action === 'clue' && typeof body.text === 'string') {
      input = { type: 'clue', text: body.text }
    } else if (body.action === 'vote' && typeof body.targetId === 'string') {
      input = { type: 'vote', targetId: body.targetId }
    } else if (body.action === 'advance' && typeof body.phaseKey === 'string') {
      input = { type: 'advance', phaseKey: body.phaseKey }
    } else if (body.action === 'continue') {
      input = { type: 'continue' }
    } else if (
      body.action === 'speak' &&
      typeof body.kind === 'string' &&
      typeof body.targetId === 'string'
    ) {
      // Le kind est jugé par l'adaptateur du jeu : hors des boutons humains,
      // INVALID_KIND (403), pas une action mal formée.
      input = { type: 'speak', kind: body.kind, targetId: body.targetId }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyImposteurRoomAction(state, userId, input)
    if (!result.ok) {
      // Les erreurs de tick (déjà avancé / pas encore l'heure / tick bot « au
      // cas où » sans bot concerné) sont des 409 « conflits » attendus, pas
      // des interdictions.
      const conflict = ['NOTHING_TO_REPLACE', 'NOT_EXPIRED', 'PHASE_CHANGED', 'NOT_BOT_TURN'].includes(
        result.error
      )
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertImposteurPlayerToBot(state as ImposteurState, userId),
  isFinished: (state) => (state as ImposteurState).phase === 'finished',
  // Les gorgées de chaque révélation ne vivent que dans `lastReveal` : le
  // cumul est tenu par le moteur dans `drunk`. Partie lancée avant ce champ :
  // un compte partiel fausserait la moyenne, rien n'est relevé.
  drinkTally(rawState) {
    const state = rawState as ImposteurState
    const drunk = state.drunk
    return drunk ? humanDrinkTally(state.players, (p) => drunk[p.id]) : null
  },
  currentActorId: (state) => currentImposteurActorId(state as ImposteurState),
  clientViewJson: (state, viewerId) => imposteurClientViewJson(state as ImposteurState, viewerId),
  spectatorViewJson: (state) => imposteurSpectatorViewJson(state as ImposteurState),
  actionResponse: (state, viewerId) => ({
    view: toImposteurClientView(state as ImposteurState, viewerId),
    viewJson: imposteurClientViewJson(state as ImposteurState, viewerId),
  }),
  markLeft: (state, userId, at) => markImposteurPlayerLeft(state as ImposteurState, userId, at),
  rejoin: (state, userId) => rejoinImposteurPlayer(state as ImposteurState, userId),
  pause: {
    awaits: (state, userId) => (state as ImposteurState).players.some((p) => p.id === userId && !p.eliminated),
    shiftClock: phaseClockOnly,
  },
  // ImposteurOnline : échéance de phase + tick bot calculé par la même
  // fonction que le client (imposteurBotTickDelayMs) — indice du bot au tour,
  // « continuer » après 3,2 s de révélation, et tick « au cas où » dès qu'un
  // bot vivant est à table pendant les indices et le vote (paroles, vote
  // groupé). NOT_BOT_TURN fait retomber le minuteur sur l'échéance (skipBot).
  serviceTick(rawState, now, options) {
    const state = rawState as ImposteurState
    const actor = playerById(state.players, currentImposteurActorId(state))
    return serviceTickOf(state.players, now, options, {
      advance: advanceAt(state),
      botDelayMs: (rand) =>
        imposteurBotTickDelayMs(
          {
            phase: state.phase,
            actorIsBot: Boolean(actor?.isBot),
            actorName: actor?.name,
            hasAliveBot: state.players.some((p) => p.isBot && !p.eliminated),
          },
          rand
        ),
    })
  },
}

// ─── Le Grand Pillaveur (quiz) ───────────────────────────────────────────────

const quizAdapter: GameAdapter = {
  // 2 humains par défaut ; avec l'option bots du lobby, un joueur seul peut
  // lancer (buildQuizState comble jusqu'à 2).
  minPlayers: 2,
  maxPlayers: QUIZ_MAX_PLAYERS,
  botsFillable: true,
  parse: (json) => parseQuizState(json),
  serialize: (state) => serializeQuizState(state as QuizState),
  applyAction(rawState, userId, body) {
    const state = rawState as QuizState
    let input: QuizRoomActionInput
    if (body.action === 'answer' && typeof body.choice === 'number') {
      input = { type: 'answer', choice: body.choice }
    } else if (body.action === 'advance' && typeof body.phaseKey === 'string') {
      input = { type: 'advance', phaseKey: body.phaseKey }
    } else if (body.action === 'continue') {
      input = { type: 'continue' }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyQuizRoomAction(state, userId, input)
    if (!result.ok) {
      const conflict = ['NOTHING_TO_REPLACE', 'NOT_EXPIRED', 'PHASE_CHANGED'].includes(
        result.error
      )
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertQuizPlayerToBot(state as QuizState, userId),
  isFinished: (state) => (state as QuizState).phase === 'finished',
  drinkTally: (state) => humanDrinkTally((state as QuizState).players, (p) => p.sips),
  currentActorId: () => currentQuizActorId(),
  clientViewJson: (state, viewerId) => quizClientViewJson(state as QuizState, viewerId),
  spectatorViewJson: (state) => quizSpectatorViewJson(state as QuizState),
  actionResponse: (state, viewerId) => ({
    view: toQuizClientView(state as QuizState, viewerId),
    viewJson: quizClientViewJson(state as QuizState, viewerId),
  }),
  markLeft: (state, userId, at) => markQuizPlayerLeft(state as QuizState, userId, at),
  rejoin: (state, userId) => rejoinQuizPlayer(state as QuizState, userId),
  pause: {
    awaits: () => false,
    opensRound: opensPhase('question'),
    shiftClock(rawState, ms) {
      const state = rawState as QuizState
      const answers = Object.fromEntries(
        Object.entries(state.answers).map(([id, a]) => [id, { ...a, answeredAt: a.answeredAt + ms }])
      )
      return { ...shiftPhaseClock(state, ms), questionStartAt: state.questionStartAt + ms, answers }
    },
  },
  // QuizOnline : échéance de la question / du reveal + réponse de TOUS les
  // bots retardataires d'un coup, 2,5 à 7 s après la question.
  serviceTick(rawState, now, options) {
    const state = rawState as QuizState
    const botsPending =
      state.phase === 'question' &&
      state.players.some((p) => p.isBot && !p.leftAt && !state.answers[p.id])
    return serviceTickOf(state.players, now, options, {
      advance: advanceAt(state),
      botDelayMs: (rand) => (botsPending ? 2500 + rand() * 4500 : null),
    })
  },
}

// ─── Loup-Garou ──────────────────────────────────────────────────────────────

const loupGarouAdapter: GameAdapter = {
  // 3 humains par défaut (déduction sociale) ; avec l'option bots du lobby,
  // un joueur seul peut lancer (buildLGState comble jusqu'à 3).
  minPlayers: LG_MIN_PLAYERS,
  maxPlayers: LG_MAX_PLAYERS,
  botsFillable: true,
  parse: (json) => parseLGState(json),
  serialize: (state) => serializeLGState(state as LGState),
  applyAction(rawState, userId, body) {
    const state = rawState as LGState
    let input: LGRoomActionInput
    if (body.action === 'mayor-vote' && typeof body.targetId === 'string') {
      input = { type: 'mayor-vote', targetId: body.targetId }
    } else if (body.action === 'guard-protect' && typeof body.targetId === 'string') {
      input = { type: 'guard-protect', targetId: body.targetId }
    } else if (body.action === 'raven-mark' && typeof body.targetId === 'string') {
      input = { type: 'raven-mark', targetId: body.targetId }
    } else if (body.action === 'seer-peek' && typeof body.targetId === 'string') {
      input = { type: 'seer-peek', targetId: body.targetId }
    } else if (body.action === 'wolf-vote' && typeof body.targetId === 'string') {
      input = { type: 'wolf-vote', targetId: body.targetId }
    } else if (
      body.action === 'witch' &&
      (body.witchAction === 'save' || body.witchAction === 'kill' || body.witchAction === 'none')
    ) {
      input = {
        type: 'witch',
        witchAction: body.witchAction,
        targetId: typeof body.targetId === 'string' ? body.targetId : undefined,
      }
    } else if (body.action === 'hunter-shot' && typeof body.targetId === 'string') {
      input = { type: 'hunter-shot', targetId: body.targetId }
    } else if (
      body.action === 'debate-speak' &&
      typeof body.kind === 'string' &&
      (LG_SPEAK_KINDS as readonly string[]).includes(body.kind) &&
      typeof body.targetId === 'string'
    ) {
      input = { type: 'debate-speak', kind: body.kind as LGSpeakKind, targetId: body.targetId }
    } else if (body.action === 'debate-skip') {
      input = { type: 'debate-skip' }
    } else if (body.action === 'day-vote' && typeof body.targetId === 'string') {
      input = { type: 'day-vote', targetId: body.targetId }
    } else if (body.action === 'advance' && typeof body.phaseKey === 'string') {
      input = { type: 'advance', phaseKey: body.phaseKey }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyLGRoomAction(state, userId, input)
    if (!result.ok) {
      const conflict = ['NOTHING_TO_REPLACE', 'NOT_EXPIRED', 'PHASE_CHANGED', 'NOT_BOT_TURN'].includes(
        result.error
      )
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertLGPlayerToBot(state as LGState, userId),
  isFinished: (state) => (state as LGState).phase === 'finished',
  drinkTally: (state) => humanDrinkTally((state as LGState).players, (p) => p.sips),
  currentActorId: (state) => currentLGActorId(state as LGState),
  clientViewJson: (state, viewerId) => lgClientViewJson(state as LGState, viewerId),
  spectatorViewJson: (state) => lgSpectatorViewJson(state as LGState),
  actionResponse: (state, viewerId) => ({
    view: toLGClientView(state as LGState, viewerId),
    viewJson: lgClientViewJson(state as LGState, viewerId),
  }),
  markLeft: (state, userId, at) => markLGPlayerLeft(state as LGState, userId, at),
  rejoin: (state, userId) => rejoinLGPlayer(state as LGState, userId),
  pause: {
    // Un mort ne retient personne, sauf le chasseur à qui il reste un tir.
    awaits: (state, userId) =>
      currentLGActorId(state as LGState) === userId ||
      (state as LGState).players.some((p) => p.id === userId && p.alive),
    shiftClock: phaseClockOnly,
  },
  // LoupGarouOnline : échéance de phase (nuit, débat, votes) + tick bot « au
  // cas où » dès qu'un bot est à table, 2,5 à 5,5 s après l'état. Le moteur
  // répond NOT_BOT_TURN si aucun bot n'a rien à faire : le minuteur retombe
  // alors sur l'échéance (skipBot, room-ticker.ts).
  serviceTick(rawState, now, options) {
    const state = rawState as LGState
    const hasBot = state.players.some((p) => p.isBot)
    return serviceTickOf(state.players, now, options, {
      advance: advanceAt(state),
      botDelayMs: (rand) => (hasBot ? 2500 + rand() * 3000 : null),
    })
  },
}

// ─── 1220 ────────────────────────────────────────────────────────────────────

const game1220Adapter: GameAdapter = {
  // Jeu de paris simultané ; avec l'option bots du lobby, un joueur seul peut
  // lancer (buildGame1220State comble jusqu'à 2).
  minPlayers: GAME_1220_MIN_PLAYERS,
  maxPlayers: GAME_1220_MAX_PLAYERS,
  botsFillable: true,
  parse: (json) => parseGame1220State(json),
  serialize: (state) => serializeGame1220State(state as Game1220State),
  applyAction(rawState, userId, body) {
    const state = rawState as Game1220State
    let input: Game1220RoomActionInput
    if (body.action === 'set-draft' && body.choices && typeof body.choices === 'object') {
      input = { type: 'set-draft', choices: body.choices as Partial<Choices1220> }
    } else if (body.action === 'ready') {
      input = { type: 'ready' }
    } else if (body.action === 'advance' && typeof body.phaseKey === 'string') {
      input = { type: 'advance', phaseKey: body.phaseKey }
    } else if (body.action === 'roll') {
      input = { type: 'roll' }
    } else if (body.action === 'end') {
      input = { type: 'end' }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyGame1220RoomAction(state, userId, input)
    if (!result.ok) {
      const conflict = [
        'NOTHING_TO_REPLACE',
        'NOT_EXPIRED',
        'PHASE_CHANGED',
        'NO_DEADLINE',
        'NOTHING_TO_ADVANCE',
      ].includes(result.error)
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertGame1220PlayerToBot(state as Game1220State, userId),
  isFinished: (state) => (state as Game1220State).phase === 'finished',
  // `history` ne garde que les derniers lancers : le cumul bu est tenu par
  // le moteur dans `drunk`. « Terminer » avant le premier lancer n'est pas
  // une partie ; une partie lancée avant le champ n'est pas relevée.
  drinkTally(rawState) {
    const state = rawState as Game1220State
    const drunk = state.drunk
    if (!drunk || state.history.length === 0) return null
    return humanDrinkTally(state.players, (p) => drunk[p.id])
  },
  currentActorId: (state) => currentGame1220ActorId(state as Game1220State),
  clientViewJson: (state) => game1220ClientViewJson(state as Game1220State),
  spectatorViewJson: (state) => game1220SpectatorViewJson(state as Game1220State),
  actionResponse: (state) => ({
    view: toGame1220ClientView(state as Game1220State),
    viewJson: game1220ClientViewJson(state as Game1220State),
  }),
  markLeft: (state, userId, at) => markGame1220PlayerLeft(state as Game1220State, userId, at),
  rejoin: (state, userId) => rejoinGame1220Player(state as Game1220State, userId),
  pause: { awaits: () => true, shiftClock: phaseClockOnly },
  // Game1220Online : l'échéance de mise en place seule (les bots sont prêts
  // d'office, aucun tick bot). Le client la réarme toutes les 5 s faute de
  // mieux ; le serveur, dont l'horloge fait foi, n'a pas à insister.
  serviceTick(rawState, now, options) {
    const state = rawState as Game1220State
    return serviceTickOf(state.players, now, options, { advance: advanceAt(state) })
  },
}

// ─── Purple ──────────────────────────────────────────────────────────────────

const purpleAdapter: GameAdapter = {
  // Jeu de paris tour par tour ; avec l'option bots du lobby, un joueur seul
  // peut lancer (buildPurpleState comble jusqu'à 2).
  minPlayers: PURPLE_MIN_PLAYERS,
  maxPlayers: PURPLE_MAX_PLAYERS,
  botsFillable: true,
  parse: (json) => parsePurpleState(json),
  serialize: (state) => serializePurpleState(state as PurpleState),
  applyAction(rawState, userId, body) {
    const state = rawState as PurpleState
    let input: PurpleRoomActionInput
    if (body.action === 'bet' && typeof body.bet === 'string') {
      input = { type: 'bet', bet: body.bet as PurpleBet }
    } else if (body.action === 'continue') {
      input = { type: 'continue' }
    } else if (body.action === 'pass') {
      input = { type: 'pass' }
    } else if (body.action === 'close-reveal') {
      input = { type: 'close-reveal' }
    } else if (body.action === 'end') {
      input = { type: 'end' }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyPurpleRoomAction(state, userId, input)
    if (!result.ok) {
      return {
        ok: false,
        error: result.error,
        status: result.error === 'NOTHING_TO_REPLACE' ? 409 : 403,
      }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertPurplePlayerToBot(state as PurpleState, userId),
  isFinished: (state) => (state as PurpleState).phase === 'finished',
  // `gameResults` : cagnottes bues par chacun ; celle encore en jeu à la fin
  // n'a été bue par personne. « Terminer » avant la première carte n'est pas
  // une partie.
  drinkTally(rawState) {
    const state = rawState as PurpleState
    if (state.totalCardsDrawn === 0) return null
    return humanDrinkTally(state.players, (p) => state.gameResults[p.id])
  },
  currentActorId: (state) => currentPurpleActorId(state as PurpleState),
  clientViewJson: (state) => purpleClientViewJson(state as PurpleState),
  spectatorViewJson: (state) => purpleSpectatorViewJson(state as PurpleState),
  actionResponse: (state) => ({
    view: toPurpleClientView(state as PurpleState),
    viewJson: purpleClientViewJson(state as PurpleState),
  }),
  markLeft: (state, userId, at) => markPurplePlayerLeft(state as PurpleState, userId, at),
  rejoin: (state, userId) => rejoinPurplePlayer(state as PurpleState, userId),
  pause: { awaits: () => true, shiftClock: (state) => state },
  // PurpleOnline : bot au tour ; 1,6 s seulement quand il n'a qu'à prendre
  // acte (pioche ratée à accuser, bonne pioche à poursuivre ou passer).
  serviceTick(rawState, now, options) {
    const state = rawState as PurpleState
    const actor = state.players[state.currentPlayer]
    return serviceTickOf(state.players, now, options, {
      botDelayMs: (rand) =>
        !actor?.isBot
          ? null
          : state.pendingReveal || state.canContinue
            ? 1600
            : botTickDelayMs(actor.name, rand),
    })
  },
}

// ─── Black Jack ──────────────────────────────────────────────────────────────

const blackjackAdapter: GameAdapter = {
  // Chacun contre le croupier : un joueur seul a déjà une partie.
  minPlayers: BJ_MIN_PLAYERS,
  maxPlayers: BJ_MAX_PLAYERS,
  botsFillable: true,
  parse: (json) => parseBjState(json),
  serialize: (state) => serializeBjState(state as BjState),
  applyAction(rawState, userId, body) {
    const result = applyBjRoomAction(rawState as BjState, userId, body, ONLINE_REPLACE_GRACE_MS)
    if (!result.ok) {
      const status = result.error === 'invalid_action' ? 400 : result.error === 'NOTHING_TO_REPLACE' ? 409 : 403
      return { ok: false, error: result.error, status }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertBjPlayerToBot(state as BjState, userId),
  isFinished: (state) => (state as BjState).phase === 'finished',
  // Mises perdues (`drunk`) ; les gorgées distribuées (`given`) n'ont pas de
  // destinataire. « Terminer » avant la première main jouée n'est pas une partie.
  drinkTally(rawState) {
    const state = rawState as BjState
    if (!Object.values(state.totals).some((t) => t.hands > 0)) return null
    return humanDrinkTally(state.players, (p) => state.totals[p.id]?.drunk)
  },
  currentActorId: (state) => currentBjActorId(state as BjState),
  clientViewJson: (state) => bjViewJson(state as BjState),
  spectatorViewJson: (state) => bjViewJson(state as BjState),
  actionResponse: (state) => ({
    view: toBjClientView(state as BjState),
    viewJson: bjViewJson(state as BjState),
  }),
  markLeft: (state, userId, at) => markBjPlayerLeft(state as BjState, userId, at),
  rejoin: (state, userId) => rejoinBjPlayer(state as BjState, userId),
  pause: { awaits: () => true, shiftClock: (state) => state },
  // BlackjackOnline : main d'un bot au tour, au rythme de sa persona.
  serviceTick(rawState, now, options) {
    const state = rawState as BjState
    const actor = currentBjHand(state)?.player
    return serviceTickOf(state.players, now, options, {
      botDelayMs: (rand) => (actor?.isBot ? botTickDelayMs(actor.name, rand) : null),
    })
  },
}

// ─── Le Grand Bluff ──────────────────────────────────────────────────────────

const bluffAdapter: GameAdapter = {
  // 3 humains par défaut ; avec l'option bots du lobby, un joueur seul peut
  // lancer (buildBluffState comble jusqu'à 3).
  minPlayers: BLUFF_MIN_PLAYERS,
  maxPlayers: BLUFF_MAX_PLAYERS,
  botsFillable: true,
  parse: (json) => parseBluffState(json),
  serialize: (state) => serializeBluffState(state as BluffState),
  applyAction(rawState, userId, body) {
    const state = rawState as BluffState
    let input: BluffRoomActionInput
    if (body.action === 'submit-fake' && typeof body.text === 'string') {
      input = { type: 'submit-fake', text: body.text }
    } else if (body.action === 'vote' && typeof body.candidateId === 'string') {
      input = { type: 'vote', candidateId: body.candidateId }
    } else if (body.action === 'advance' && typeof body.phaseKey === 'string') {
      input = { type: 'advance', phaseKey: body.phaseKey }
    } else if (body.action === 'continue') {
      input = { type: 'continue' }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyBluffRoomAction(state, userId, input)
    if (!result.ok) {
      const conflict = ['NOTHING_TO_REPLACE', 'NOT_EXPIRED', 'PHASE_CHANGED'].includes(
        result.error
      )
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertBluffPlayerToBot(state as BluffState, userId),
  isFinished: (state) => (state as BluffState).phase === 'finished',
  currentActorId: (state) => currentBluffActorId(state as BluffState),
  clientViewJson: (state, viewerId) => bluffClientViewJson(state as BluffState, viewerId),
  spectatorViewJson: (state) => bluffSpectatorViewJson(state as BluffState),
  actionResponse: (state, viewerId) => ({
    view: toBluffClientView(state as BluffState, viewerId),
    viewJson: bluffClientViewJson(state as BluffState, viewerId),
  }),
  markLeft: (state, userId, at) => markBluffPlayerLeft(state as BluffState, userId, at),
  rejoin: (state, userId) => rejoinBluffPlayer(state as BluffState, userId),
  pause: {
    // Le bilan n'a pas de chrono : seul son meneur le ferme.
    awaits: (state, userId) => currentBluffActorId(state as BluffState) === userId,
    opensRound: opensPhase('submit'),
    shiftClock(rawState, ms) {
      const state = rawState as BluffState
      return { ...shiftPhaseClock(state, ms), revealAt: shiftAt(state.revealAt, ms) }
    },
  },
  // BluffOnline : échéance de phase + bots en attente (bluff, vote) ou bot
  // meneur du reveal (plancher de lecture + 1 s).
  serviceTick(rawState, now, options) {
    const state = rawState as BluffState
    const pendingBot =
      state.phase === 'submit'
        ? state.players.find((p) => p.isBot && !state.pendingFakes[p.id])
        : state.phase === 'vote'
          ? state.players.find((p) => p.isBot && !state.pendingVotes[p.id])
          : undefined
    const revealActorIsBot =
      state.phase === 'reveal' &&
      Boolean(playerById(state.players, currentBluffActorId(state))?.isBot)
    return serviceTickOf(state.players, now, options, {
      advance: advanceAt(state),
      botDelayMs: (rand) =>
        !pendingBot && !revealActorIsBot
          ? null
          : state.phase === 'reveal'
            ? BLUFF_REVEAL_BOT_TICK_MS
            : botTickDelayMs(pendingBot?.name, rand),
    })
  },
}

// ─── Qui est l'Espion ? ──────────────────────────────────────────────────────

const espionAdapter: GameAdapter = {
  // 3 humains par défaut ; avec l'option bots du lobby, un joueur seul peut
  // lancer (buildEspionState comble jusqu'à 3).
  minPlayers: ESPION_MIN_PLAYERS,
  maxPlayers: ESPION_MAX_PLAYERS,
  botsFillable: true,
  parse: (json) => parseEspionState(json),
  serialize: (state) => serializeEspionState(state as EspionState),
  applyAction(rawState, userId, body) {
    const state = rawState as EspionState
    let input: EspionRoomActionInput
    if (body.action === 'accuse' && typeof body.targetId === 'string') {
      input = { type: 'accuse', targetId: body.targetId }
    } else if (body.action === 'support') {
      input = { type: 'support' }
    } else if (body.action === 'decline') {
      input = { type: 'decline' }
    } else if (
      body.action === 'ask' &&
      typeof body.targetId === 'string' &&
      typeof body.questionId === 'string'
    ) {
      // Question inconnue : refusée par le moteur (UNKNOWN_QUESTION, 403).
      input = { type: 'ask', targetId: body.targetId, questionId: body.questionId }
    } else if (body.action === 'answer' && typeof body.value === 'string') {
      input = { type: 'answer', value: body.value }
    } else if (
      body.action === 'speak' &&
      typeof body.kind === 'string' &&
      typeof body.targetId === 'string'
    ) {
      // Le kind est jugé par l'adaptateur du jeu : hors des boutons humains,
      // INVALID_KIND (403), pas une action mal formée.
      input = { type: 'speak', kind: body.kind, targetId: body.targetId }
    } else if (
      body.action === 'guess-location' &&
      typeof body.locationId === 'string' &&
      /^[a-z0-9-]+$/.test(body.locationId)
    ) {
      input = { type: 'guess-location', locationId: body.locationId }
    } else if (body.action === 'guess-location' && typeof body.location === 'string') {
      // Client ouvert avant le passage aux identifiants : devinette par nom.
      input = { type: 'guess-location', location: body.location }
    } else if (body.action === 'advance' && typeof body.phaseKey === 'string') {
      input = { type: 'advance', phaseKey: body.phaseKey }
    } else if (body.action === 'continue') {
      input = { type: 'continue' }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyEspionRoomAction(state, userId, input)
    if (!result.ok) {
      // Courses entre joueurs (deux questions, deux accusations, une réponse
      // après l'expiration, un soutien ou un refus arrivé après la clôture de
      // l'accusation, par majorité, rejet anticipé ou fin de fenêtre) et ticks
      // déjà joués : des conflits attendus (409, useGameAction reste muet), pas
      // des interdictions.
      const conflict = [
        'NOTHING_TO_REPLACE',
        'NOT_EXPIRED',
        'PHASE_CHANGED',
        'NOT_BOT_TURN',
        'QUESTION_PENDING',
        'ACCUSATION_IN_PROGRESS',
        'NO_PENDING_QUESTION',
        'NO_ACTIVE_ACCUSATION',
        'ACCUSATION_EXPIRED',
      ].includes(result.error)
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertEspionPlayerToBot(state as EspionState, userId),
  isFinished: (state) => (state as EspionState).phase === 'finished',
  currentActorId: (state) => currentEspionActorId(state as EspionState),
  clientViewJson: (state, viewerId) => espionClientViewJson(state as EspionState, viewerId),
  spectatorViewJson: (state) => espionSpectatorViewJson(state as EspionState),
  actionResponse: (state, viewerId) => ({
    view: toEspionClientView(state as EspionState, viewerId),
    viewJson: espionClientViewJson(state as EspionState, viewerId),
  }),
  markLeft: (state, userId, at) => markEspionPlayerLeft(state as EspionState, userId, at),
  rejoin: (state, userId) => rejoinEspionPlayer(state as EspionState, userId),
  pause: {
    awaits: () => true,
    // Le fil aussi : la question en attente et le tempo des bots se comptent depuis ses entrées.
    shiftClock(rawState, ms) {
      const state = rawState as EspionState
      const accusation = state.activeAccusation
      return {
        ...shiftPhaseClock(state, ms),
        activeAccusation: accusation && { ...accusation, endsAt: accusation.endsAt + ms },
        speech: state.speech?.map((entry) => ({ ...entry, at: entry.at + ms })),
      }
    },
  },
  // EspionOnline : `advance` à la PLUS PROCHE des deux échéances (accusation
  // en cours ou chrono principal) + tick bot calculé par la même fonction que
  // le client (espionBotTickDelayMs), sur la vue publique : la prochaine
  // échéance d'un bot (décision, réponse, question, dernier appel) ou le
  // reveal qu'il mène. Toute échéance listée écrit.
  serviceTick(rawState, now, options) {
    const state = rawState as EspionState
    const accusation = state.activeAccusation
    const dueAt =
      state.phaseEndsAt === null
        ? null
        : accusation
          ? Math.min(accusation.endsAt, state.phaseEndsAt)
          : state.phaseEndsAt
    return serviceTickOf(state.players, now, options, {
      advance: advanceAt(state, dueAt),
      botDelayMs: (rand) => espionBotTickDelayMs(toEspionSpectatorView(state), now, rand),
    })
  },
}

// ─── Tabou Vocal ─────────────────────────────────────────────────────────────

const tabouAdapter: GameAdapter = {
  // Pas de complément par bots au lancement (botsFillable absent) : un bot
  // ne décrit pas un mot à voix haute, ses manches de décrivant tourneraient
  // à vide. Le lancement exige 2 joueurs HUMAINS par équipe (launch/route.ts,
  // team_min_players) ; les bots ne viennent qu'en REMPLACEMENT d'un joueur
  // parti (replace-left / replace-afk, indépendants de botsFillable).
  minPlayers: TABOU_MIN_PLAYERS,
  maxPlayers: TABOU_MAX_PLAYERS,
  parse: (json) => parseTabouState(json),
  serialize: (state) => serializeTabouState(state as TabouState),
  applyAction(rawState, userId, body) {
    const state = rawState as TabouState
    let input: TabouRoomActionInput
    if (body.action === 'found') {
      input = { type: 'found' }
    } else if (body.action === 'pass') {
      input = { type: 'pass' }
    } else if (body.action === 'taboo-called') {
      input = { type: 'taboo-called' }
    } else if (body.action === 'advance' && typeof body.phaseKey === 'string') {
      input = { type: 'advance', phaseKey: body.phaseKey }
    } else if (body.action === 'continue') {
      input = { type: 'continue' }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyTabouRoomAction(state, userId, input)
    if (!result.ok) {
      const conflict = ['NOTHING_TO_REPLACE', 'NOT_EXPIRED', 'PHASE_CHANGED'].includes(
        result.error
      )
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertTabouPlayerToBot(state as TabouState, userId),
  isFinished: (state) => (state as TabouState).phase === 'finished',
  currentActorId: (state) => currentTabouActorId(state as TabouState),
  clientViewJson: (state, viewerId) => tabouClientViewJson(state as TabouState, viewerId),
  spectatorViewJson: (state) => tabouSpectatorViewJson(state as TabouState),
  actionResponse: (state, viewerId) => ({
    view: toTabouClientView(state as TabouState, viewerId),
    viewJson: tabouClientViewJson(state as TabouState, viewerId),
  }),
  markLeft: (state, userId, at) => markTabouPlayerLeft(state as TabouState, userId, at),
  rejoin: (state, userId) => rejoinTabouPlayer(state as TabouState, userId),
  pause: {
    awaits: (state, userId) => currentTabouActorId(state as TabouState) === userId,
    opensRound: opensPhase('describing'),
    shiftClock: phaseClockOnly,
  },
  // TabouOnline : échéance de phase + bot meneur du bilan de manche.
  serviceTick(rawState, now, options) {
    const state = rawState as TabouState
    const roundEndActor =
      state.phase === 'roundEnd' ? playerById(state.players, currentTabouActorId(state)) : undefined
    return serviceTickOf(state.players, now, options, {
      advance: advanceAt(state),
      botDelayMs: (rand) =>
        roundEndActor?.isBot ? botTickDelayMs(roundEndActor.name, rand) : null,
    })
  },
}

// ─── Crobard ─────────────────────────────────────────────────────────────────

const crobardAdapter: GameAdapter = {
  // 1 humain suffit pour lancer : buildCrobardState comble jusqu'au minimum
  // avec des bots choisis par l'hôte.
  minPlayers: CROBARD_MIN_PLAYERS,
  maxPlayers: CROBARD_MAX_PLAYERS,
  botsFillable: true,
  parse: (json) => parseCrobardState(json),
  serialize: (state) => serializeCrobardState(state as CrobardState),
  applyAction(rawState, userId, body) {
    const state = rawState as CrobardState
    let input: CrobardRoomActionInput
    if (body.action === 'choose-word' && typeof body.index === 'number') {
      input = { type: 'choose-word', index: body.index }
    } else if (
      body.action === 'draw-stroke' &&
      body.stroke &&
      typeof body.stroke === 'object' &&
      Array.isArray((body.stroke as { points?: unknown }).points)
    ) {
      input = { type: 'draw-stroke', stroke: body.stroke as Stroke }
    } else if (body.action === 'clear') {
      input = { type: 'clear' }
    } else if (body.action === 'undo-stroke') {
      input = { type: 'undo-stroke' }
    } else if (body.action === 'guess' && typeof body.text === 'string') {
      input = { type: 'guess', text: body.text }
    } else if (body.action === 'advance' && typeof body.phaseKey === 'string') {
      input = { type: 'advance', phaseKey: body.phaseKey }
    } else if (body.action === 'continue') {
      input = { type: 'continue' }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyCrobardRoomAction(state, userId, input)
    if (!result.ok) {
      // Une réponse fausse/proche n'est PAS une erreur de validation — c'est
      // une issue normale du jeu, jamais persistée dans l'état partagé.
      if (result.error === 'GUESS_WRONG' || result.error === 'GUESS_CLOSE') {
        return { ok: false, error: result.error, status: 200 }
      }
      const conflict = ['NOTHING_TO_REPLACE', 'NOT_EXPIRED', 'PHASE_CHANGED'].includes(
        result.error
      )
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertCrobardPlayerToBot(state as CrobardState, userId),
  isFinished: (state) => (state as CrobardState).phase === 'finished',
  currentActorId: (state) => currentCrobardActorId(state as CrobardState),
  clientViewJson: (state, viewerId) => crobardClientViewJson(state as CrobardState, viewerId),
  spectatorViewJson: (state) => crobardSpectatorViewJson(state as CrobardState),
  actionResponse: (state, viewerId) => ({
    view: toCrobardClientView(state as CrobardState, viewerId),
    viewJson: crobardClientViewJson(state as CrobardState, viewerId),
  }),
  markLeft: (state, userId, at) => markCrobardPlayerLeft(state as CrobardState, userId, at),
  rejoin: (state, userId) => rejoinCrobardPlayer(state as CrobardState, userId),
  pause: {
    // Personne n'est « au tour » pendant le dessin, mais tout le monde regarde le dessinateur.
    awaits(rawState, userId) {
      const state = rawState as CrobardState
      return (state.phase === 'drawing' ? state.drawerId : currentCrobardActorId(state)) === userId
    },
    opensRound: opensPhase('choosing'),
    shiftClock: phaseClockOnly,
  },
  // CrobardOnline : échéance de phase (choix du mot, dessin, bilan) + bot
  // meneur du bilan de manche. Un dessinateur bot n'a pas de tick : sa manche
  // s'écourte d'elle-même côté moteur.
  serviceTick(rawState, now, options) {
    const state = rawState as CrobardState
    const roundEndActor =
      state.phase === 'roundEnd'
        ? playerById(state.players, currentCrobardActorId(state))
        : undefined
    return serviceTickOf(state.players, now, options, {
      advance: advanceAt(state),
      botDelayMs: (rand) =>
        roundEndActor?.isBot ? botTickDelayMs(roundEndActor.name, rand) : null,
    })
  },
}

// ─── Téléphone Dessiné ───────────────────────────────────────────────────────

const telephoneAdapter: GameAdapter = {
  // Pas de complément par bots au lancement (botsFillable: false) : un
  // maillon tenu par un bot dès le départ casserait l'effet de surprise
  // final. Le remplacement en cours de partie reste possible.
  minPlayers: TELEPHONE_MIN_PLAYERS,
  maxPlayers: TELEPHONE_MAX_PLAYERS,
  parse: (json) => parseTelephoneState(json),
  serialize: (state) => serializeTelephoneState(state as TelephoneState),
  applyAction(rawState, userId, body) {
    const state = rawState as TelephoneState
    let input: TelephoneRoomActionInput
    if (body.action === 'write' && typeof body.text === 'string') {
      input = { type: 'write', text: body.text }
    } else if (
      body.action === 'draw-stroke' &&
      body.stroke &&
      typeof body.stroke === 'object' &&
      Array.isArray((body.stroke as { points?: unknown }).points)
    ) {
      input = { type: 'draw-stroke', stroke: body.stroke as Stroke }
    } else if (body.action === 'clear') {
      input = { type: 'clear' }
    } else if (body.action === 'submit') {
      // Le dessin COMPLET voyage avec le submit (sanitisé par le moteur).
      input = {
        type: 'submit',
        strokes: Array.isArray(body.strokes) ? (body.strokes as Stroke[]) : undefined,
      }
    } else if (body.action === 'advance' && typeof body.phaseKey === 'string') {
      input = { type: 'advance', phaseKey: body.phaseKey }
    } else if (body.action === 'continue' || body.action === 'previous') {
      // Clé du cran vu par le meneur : un geste qui croise l'échéance devient PHASE_CHANGED (409).
      input = {
        type: body.action,
        phaseKey: typeof body.phaseKey === 'string' ? body.phaseKey : undefined,
      }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyTelephoneRoomAction(state, userId, input)
    if (!result.ok) {
      const conflict = ['NOTHING_TO_REPLACE', 'NOT_EXPIRED', 'PHASE_CHANGED'].includes(
        result.error
      )
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertTelephonePlayerToBot(state as TelephoneState, userId),
  isFinished: (state) => (state as TelephoneState).phase === 'finished',
  currentActorId: (state) => currentTelephoneActorId(state as TelephoneState),
  clientViewJson: (state, viewerId) => telephoneClientViewJson(state as TelephoneState, viewerId),
  spectatorViewJson: (state) => telephoneSpectatorViewJson(state as TelephoneState),
  actionResponse: (state, viewerId) => ({
    view: toTelephoneClientView(state as TelephoneState, viewerId),
    viewJson: telephoneClientViewJson(state as TelephoneState, viewerId),
  }),
  markLeft: (state, userId, at) => markTelephonePlayerLeft(state as TelephoneState, userId, at),
  rejoin: (state, userId) => rejoinTelephonePlayer(state as TelephoneState, userId),
  // Chaque maillon est une manche : un carnet sans son joueur casse la chaîne.
  pause: { awaits: () => false, opensRound: opensPhase('contributing'), shiftClock: phaseClockOnly },
  // TelephoneDessineOnline : échéance de phase + maillons des bots (tous d'un
  // coup) ou bot meneur du reveal (un maillon toutes les 4 s, 8 s une fois la
  // chaîne complète : le temps de la regarder). Seule adaptation : le client ne
  // demande le coup des bots que tant que SON propre maillon n'est pas parti
  // (`haveISubmitted`), une notion de « moi » que le serveur n'a pas — il le
  // demande tant qu'un bot n'a pas rendu le sien, ce que le moteur exige de
  // toute façon pour clore la manche. Le dépôt automatique des brouillons
  // humains à T-2 s reste au client : le serveur n'a pas leurs brouillons.
  serviceTick(rawState, now, options) {
    const state = rawState as TelephoneState
    const pendingBot =
      state.phase === 'contributing'
        ? state.players.find((p) => p.isBot && !p.leftAt && !state.submittedIds.includes(p.id))
        : undefined
    const revealActorIsBot =
      state.phase === 'reveal' &&
      Boolean(playerById(state.players, currentTelephoneActorId(state))?.isBot)
    return serviceTickOf(state.players, now, options, {
      advance: advanceAt(state),
      botDelayMs: (rand) =>
        !pendingBot && !revealActorIsBot
          ? null
          : state.phase === 'reveal'
            ? telephoneBotRevealDelayMs(state)
            : botTickDelayMs(pendingBot?.name, rand),
    })
  },
}

// ─── Sans Filtre ─────────────────────────────────────────────────────────────

const sansFiltreAdapter: GameAdapter = {
  // 4 joueurs minimum (le juge + trois cartes à départager) ; avec l'option
  // bots du lobby, un joueur seul peut lancer (buildSFState comble jusqu'à 4).
  minPlayers: SF_MIN_PLAYERS,
  maxPlayers: SF_MAX_PLAYERS,
  botsFillable: true,
  parse: (json) => parseSFState(json),
  serialize: (state) => serializeSFState(state as SFState),
  applyAction(rawState, userId, body) {
    const state = rawState as SFState
    let input: SFRoomActionInput
    if (body.action === 'play-card' && typeof body.card === 'number') {
      input = { type: 'play-card', card: body.card }
    } else if (body.action === 'judge-pick' && typeof body.card === 'number') {
      input = { type: 'judge-pick', card: body.card }
    } else if (body.action === 'advance' && typeof body.phaseKey === 'string') {
      input = { type: 'advance', phaseKey: body.phaseKey }
    } else if (body.action === 'continue') {
      input = { type: 'continue' }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applySFRoomAction(state, userId, input)
    if (!result.ok) {
      const conflict = ['NOTHING_TO_REPLACE', 'NOT_EXPIRED', 'PHASE_CHANGED'].includes(
        result.error
      )
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertSFPlayerToBot(state as SFState, userId),
  isFinished: (state) => (state as SFState).phase === 'finished',
  currentActorId: (state) => currentSFActorId(state as SFState),
  clientViewJson: (state, viewerId) => sfClientViewJson(state as SFState, viewerId),
  spectatorViewJson: (state) => sfSpectatorViewJson(state as SFState),
  actionResponse: (state, viewerId) => ({
    view: toSFClientView(state as SFState, viewerId),
    viewJson: sfClientViewJson(state as SFState, viewerId),
  }),
  markLeft: (state, userId, at) => markSFPlayerLeft(state as SFState, userId, at),
  rejoin: (state, userId) => rejoinSFPlayer(state as SFState, userId),
  pause: {
    awaits: (state, userId) => currentSFActorId(state as SFState) === userId,
    opensRound: opensPhase('submit'),
    shiftClock: phaseClockOnly,
  },
  // SansFiltreOnline : échéance de phase + prochain bot à agir — le PREMIER
  // en attente en submit (un par tick), le juge bot, le meneur bot du reveal.
  serviceTick(rawState, now, options) {
    const state = rawState as SFState
    const pendingBot =
      state.phase === 'submit'
        ? state.players.find(
            (p) =>
              p.isBot &&
              p.id !== state.judgeId &&
              !state.submissions.some((s) => s.playerId === p.id) &&
              p.hand.length > 0 &&
              !p.leftAt
          )
        : state.phase === 'judging'
          ? state.players.find((p) => p.id === state.judgeId && p.isBot)
          : state.phase === 'reveal'
            ? state.players.find((p) => p.id === currentSFActorId(state) && p.isBot)
            : undefined
    return serviceTickOf(state.players, now, options, {
      advance: advanceAt(state),
      botDelayMs: (rand) => (pendingBot ? botTickDelayMs(pendingBot.name, rand) : null),
    })
  },
}

// ─── Mots Codés ──────────────────────────────────────────────────────────────

const motsCodesAdapter: GameAdapter = {
  // 2 humains minimum PAR ÉQUIPE (un maître-mot + un devineur) — pas de bots
  // au lancement : un bot ne peut ni donner d'indice ni deviner utilement.
  minPlayers: MC_MIN_PLAYERS,
  maxPlayers: MC_MAX_PLAYERS,
  parse: (json) => parseMCState(json),
  serialize: (state) => serializeMCState(state as MCState),
  applyAction(rawState, userId, body) {
    const state = rawState as MCState
    let input: MCRoomActionInput
    if (body.action === 'clue' && typeof body.word === 'string' && typeof body.count === 'number') {
      input = { type: 'clue', word: body.word, count: body.count }
    } else if (body.action === 'guess' && typeof body.tile === 'number') {
      input = { type: 'guess', tile: body.tile }
    } else if (body.action === 'pass') {
      input = { type: 'pass' }
    } else if (body.action === 'advance' && typeof body.phaseKey === 'string') {
      input = { type: 'advance', phaseKey: body.phaseKey }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyMCRoomAction(state, userId, input)
    if (!result.ok) {
      const conflict = ['NOTHING_TO_REPLACE', 'NOT_EXPIRED', 'PHASE_CHANGED'].includes(
        result.error
      )
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertMCPlayerToBot(state as MCState, userId),
  isFinished: (state) => (state as MCState).phase === 'finished',
  currentActorId: (state) => currentMCActorId(state as MCState),
  clientViewJson: (state, viewerId) => mcClientViewJson(state as MCState, viewerId),
  spectatorViewJson: (state) => mcSpectatorViewJson(state as MCState),
  actionResponse: (state, viewerId) => ({
    view: toMCClientView(state as MCState, viewerId),
    viewJson: mcClientViewJson(state as MCState, viewerId),
  }),
  markLeft: (state, userId, at) => markMCPlayerLeft(state as MCState, userId, at),
  rejoin: (state, userId) => rejoinMCPlayer(state as MCState, userId),
  pause: { awaits: () => true, shiftClock: phaseClockOnly },
  // MotsCodesOnline : échéance de phase + maître-mot devenu bot, ou équipe
  // dont tous les devineurs présents sont des bots. Comme chez le client,
  // une équipe SANS devineur présent compte comme « tous bots » (`every`
  // d'une liste vide) : le bot prend la main plutôt que de figer la manche.
  serviceTick(rawState, now, options) {
    const state = rawState as MCState
    const clueMaster =
      state.phase === 'clue'
        ? state.players.find((p) => p.team === state.activeTeam && p.isSpymaster)
        : undefined
    const activeGuessers =
      state.phase === 'guess'
        ? state.players.filter((p) => p.team === state.activeTeam && !p.isSpymaster && !p.leftAt)
        : null
    const masterIsBot = Boolean(clueMaster?.isBot)
    const guessersAllBots = activeGuessers !== null && activeGuessers.every((p) => p.isBot)
    return serviceTickOf(state.players, now, options, {
      advance: advanceAt(state),
      botDelayMs: (rand) =>
        masterIsBot || guessersAllBots
          ? botTickDelayMs(masterIsBot ? clueMaster?.name : activeGuessers?.[0]?.name, rand)
          : null,
    })
  },
}

// ─── Dilemmes ────────────────────────────────────────────────────────────────

const dilemmesAdapter: GameAdapter = {
  // 3 humains par défaut ; avec l'option bots du lobby, un joueur seul peut
  // lancer (buildDilState comble jusqu'à 3). Pas de classement (aucun skill).
  minPlayers: DIL_MIN_PLAYERS,
  maxPlayers: DIL_MAX_PLAYERS,
  botsFillable: true,
  parse: (json) => parseDilState(json),
  serialize: (state) => serializeDilState(state as DilState),
  applyAction(rawState, userId, body) {
    const state = rawState as DilState
    let input: DilRoomActionInput
    if (body.action === 'vote' && typeof body.choice === 'string') {
      input = { type: 'vote', choice: body.choice }
    } else if (body.action === 'advance' && typeof body.phaseKey === 'string') {
      input = { type: 'advance', phaseKey: body.phaseKey }
    } else if (body.action === 'continue') {
      input = { type: 'continue' }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyDilRoomAction(state, userId, input)
    if (!result.ok) {
      const conflict = ['NOTHING_TO_REPLACE', 'NOT_EXPIRED', 'PHASE_CHANGED'].includes(
        result.error
      )
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertDilPlayerToBot(state as DilState, userId),
  isFinished: (state) => (state as DilState).phase === 'finished',
  currentActorId: (state) => currentDilActorId(state as DilState),
  clientViewJson: (state, viewerId) => dilClientViewJson(state as DilState, viewerId),
  spectatorViewJson: (state) => dilSpectatorViewJson(state as DilState),
  actionResponse: (state, viewerId) => ({
    view: toDilClientView(state as DilState, viewerId),
    viewJson: dilClientViewJson(state as DilState, viewerId),
  }),
  markLeft: (state, userId, at) => markDilPlayerLeft(state as DilState, userId, at),
  rejoin: (state, userId) => rejoinDilPlayer(state as DilState, userId),
  pause: {
    // Comme au Grand Bluff : le meneur ferme le bilan, et lui seul.
    awaits: (state, userId) => currentDilActorId(state as DilState) === userId,
    opensRound: opensPhase('vote'),
    shiftClock: phaseClockOnly,
  },
  // DilemmesOnline : échéance de phase + votes des bots au tempo de leur
  // persona, ou bot meneur du reveal (au moins 3,5 s de lecture).
  serviceTick(rawState, now, options) {
    const state = rawState as DilState
    const pendingBot =
      state.phase === 'vote'
        ? state.players.find((p) => p.isBot && !state.votes[p.id] && !p.leftAt)
        : undefined
    const revealActor =
      state.phase === 'reveal' ? playerById(state.players, currentDilActorId(state)) : undefined
    return serviceTickOf(state.players, now, options, {
      advance: advanceAt(state),
      botDelayMs: (rand) =>
        pendingBot
          ? botTickDelayMs(pendingBot.name, rand)
          : revealActor?.isBot
            ? Math.max(3500, botTickDelayMs(revealActor.name, rand))
            : null,
    })
  },
}

// ─── Petit Bac ───────────────────────────────────────────────────────────────

const petitBacAdapter: GameAdapter = {
  // PAS de bots de complément : les réponses sont tapées par des humains
  // (les bots n'existent qu'en remplacement de déserteurs, copie blanche).
  minPlayers: PBC_MIN_PLAYERS,
  maxPlayers: PBC_MAX_PLAYERS,
  parse: (json) => parsePbcState(json),
  serialize: (state) => serializePbcState(state as PbcState),
  applyAction(rawState, userId, body) {
    const state = rawState as PbcState
    let input: PbcRoomActionInput
    if (body.action === 'stop' && Array.isArray(body.answers)) {
      input = { type: 'stop', answers: body.answers as string[] }
    } else if (body.action === 'submit' && Array.isArray(body.answers)) {
      input = { type: 'submit', answers: body.answers as string[] }
    } else if (
      body.action === 'contest' &&
      typeof body.targetId === 'string' &&
      typeof body.category === 'number'
    ) {
      input = { type: 'contest', targetId: body.targetId, category: body.category }
    } else if (body.action === 'advance' && typeof body.phaseKey === 'string') {
      input = { type: 'advance', phaseKey: body.phaseKey }
    } else if (body.action === 'continue') {
      input = { type: 'continue' }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyPbcRoomAction(state, userId, input)
    if (!result.ok) {
      const conflict = ['NOTHING_TO_REPLACE', 'NOT_EXPIRED', 'PHASE_CHANGED'].includes(
        result.error
      )
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertPbcPlayerToBot(state as PbcState, userId),
  isFinished: (state) => (state as PbcState).phase === 'finished',
  currentActorId: (state) => currentPbcActorId(state as PbcState),
  clientViewJson: (state, viewerId) => pbcClientViewJson(state as PbcState, viewerId),
  spectatorViewJson: (state) => pbcSpectatorViewJson(state as PbcState),
  actionResponse: (state, viewerId) => ({
    view: toPbcClientView(state as PbcState, viewerId),
    viewJson: pbcClientViewJson(state as PbcState, viewerId),
  }),
  markLeft: (state, userId, at) => markPbcPlayerLeft(state as PbcState, userId, at),
  rejoin: (state, userId) => rejoinPbcPlayer(state as PbcState, userId),
  pause: { awaits: () => false, opensRound: opensPhase('write'), shiftClock: phaseClockOnly },
  // PetitBacOnline : échéance de phase + bot meneur du reveal (5 s). Le
  // dépôt des brouillons humains au flush reste au client : le serveur n'a
  // pas leurs grilles.
  serviceTick(rawState, now, options) {
    const state = rawState as PbcState
    const revealActorIsBot =
      state.phase === 'reveal' &&
      Boolean(playerById(state.players, currentPbcActorId(state))?.isBot)
    return serviceTickOf(state.players, now, options, {
      advance: advanceAt(state),
      botDelayMs: () => (revealActorIsBot ? 5000 : null),
    })
  },
}

// ─── Président ───────────────────────────────────────────────────────────────

const presidentAdapter: GameAdapter = {
  // 4 joueurs minimum ; les bots (plus petit combo valide) complètent la table.
  minPlayers: PRE_MIN_PLAYERS,
  maxPlayers: PRE_MAX_PLAYERS,
  botsFillable: true,
  parse: (json) => parsePreState(json),
  serialize: (state) => serializePreState(state as PreState),
  applyAction(rawState, userId, body) {
    const state = rawState as PreState
    let input: PreRoomActionInput
    if (body.action === 'play' && Array.isArray(body.cards)) {
      input = { type: 'play', cards: body.cards as number[] }
    } else if (body.action === 'close' && Array.isArray(body.cards)) {
      // Fermeture de carré (hors tour) — ne pas oublier de transmettre cards.
      input = { type: 'close', cards: body.cards as number[] }
    } else if (body.action === 'pass') {
      input = { type: 'pass' }
    } else if (body.action === 'continue') {
      input = { type: 'continue' }
    } else if (body.action === 'advance' && typeof body.phaseKey === 'string') {
      input = { type: 'advance', phaseKey: body.phaseKey }
    } else if (body.action === 'bot') {
      input = { type: 'bot' }
    } else if (body.action === 'replace-left') {
      input = { type: 'replace-left', graceMs: ONLINE_REPLACE_GRACE_MS }
    } else {
      return { ok: false, error: 'invalid_action', status: 400 }
    }
    const result = applyPreRoomAction(state, userId, input)
    if (!result.ok) {
      const conflict = ['NOTHING_TO_REPLACE', 'NOT_EXPIRED', 'PHASE_CHANGED'].includes(
        result.error
      )
      return { ok: false, error: result.error, status: conflict ? 409 : 403 }
    }
    return { ok: true, state: result.state }
  },
  convertToBot: (state, userId) => convertPrePlayerToBot(state as PreState, userId),
  isFinished: (state) => (state as PreState).phase === 'finished',
  currentActorId: (state) => currentPreActorId(state as PreState),
  clientViewJson: (state, viewerId) => preClientViewJson(state as PreState, viewerId),
  spectatorViewJson: (state) => preSpectatorViewJson(state as PreState),
  actionResponse: (state, viewerId) => ({
    view: toPreClientView(state as PreState, viewerId),
    viewJson: preClientViewJson(state as PreState, viewerId),
  }),
  markLeft: (state, userId, at) => markPrePlayerLeft(state as PreState, userId, at),
  rejoin: (state, userId) => rejoinPrePlayer(state as PreState, userId),
  pause: {
    // Main vidée : la donne se finit sans lui, il n'est attendu qu'à la suivante.
    awaits(rawState, userId) {
      const state = rawState as PreState
      return state.phase !== 'playing' || state.players.some((p) => p.id === userId && p.hand.length > 0)
    },
    shiftClock: phaseClockOnly,
  },
  // PresidentOnline : échéance de phase + bot au tour (pose, ou « continuer »
  // de l'interlude après 5 s) ; sinon tick spéculatif de fermeture de carré
  // hors tour, 0,9 à 2,1 s après la pose — NOT_BOT_TURN si aucun bot ne tient
  // le complément, et le minuteur retombe sur l'échéance.
  serviceTick(rawState, now, options) {
    const state = rawState as PreState
    const actor = playerById(state.players, currentPreActorId(state))
    const run = state.trickRun ?? null
    const closeChance =
      state.phase === 'playing' &&
      state.lastPlay !== null &&
      run !== null &&
      run.count >= 2 &&
      run.count < 4 &&
      4 - run.count === state.lastPlay.cards.length &&
      state.players.some((p) => p.isBot && !p.leftAt)
    return serviceTickOf(state.players, now, options, {
      advance: advanceAt(state),
      botDelayMs: (rand) =>
        actor?.isBot && (state.phase === 'playing' || state.phase === 'interlude')
          ? state.phase === 'interlude'
            ? 5000
            : botTickDelayMs(actor.name, rand)
          : closeChance
            ? 900 + rand() * 1200
            : null,
    })
  },
}

// ─── Registre ────────────────────────────────────────────────────────────────

export const GAME_ADAPTERS: Record<string, GameAdapter> = {
  'petit-buveur': petitBuveurAdapter,
  'toucher-coule': toucherCouleAdapter,
  menteur: menteurAdapter,
  imposteur: imposteurAdapter,
  quiz: quizAdapter,
  'loup-garou': loupGarouAdapter,
  '1220': game1220Adapter,
  purple: purpleAdapter,
  blackjack: blackjackAdapter,
  bluff: bluffAdapter,
  espion: espionAdapter,
  tabou: tabouAdapter,
  crobard: crobardAdapter,
  'telephone-dessine': telephoneAdapter,
  'sans-filtre': sansFiltreAdapter,
  'mots-codes': motsCodesAdapter,
  dilemmes: dilemmesAdapter,
  'petit-bac': petitBacAdapter,
  president: presidentAdapter,
  'chiffre-piege': chiffrePiegeAdapter,
  'vue-de-nez': vueDeNezAdapter,
  'patate-chaude': patateChaudeAdapter,
  rafale: rafaleAdapter,
}

export function getGameAdapter(gameId: string | null | undefined): GameAdapter | null {
  return gameId ? GAME_ADAPTERS[gameId] ?? null : null
}

/** Jeux dont l'état vit côté serveur (liste dérivée du registre). */
export const SERVER_AUTHORITATIVE_GAMES = Object.keys(GAME_ADAPTERS)
