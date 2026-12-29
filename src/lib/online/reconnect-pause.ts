import { prisma } from '@/lib/prisma'
import { getGameAdapter, type GameAdapter } from '@/lib/online/game-adapters'
import {
  clearTablePause,
  gameNow,
  setTablePause,
  tablePause,
  type AwaitedPlayer,
  type HeldAction,
  type TablePause,
} from '@/lib/online/pause-registry'
import {
  anySeat,
  beatSeat,
  expectReturn,
  forgetSeat,
  forgiveSilence,
  isSeatLost,
  lostSeats,
  openSeat,
  spendPause,
  sweepSeats,
  type SeatSignal,
} from '@/lib/online/presence'
import type { ReplaceablePlayer } from '@/lib/online/replacement'
import { applyRoomAction, isServiceAction } from '@/lib/online/room-actions'
import { publishRoomChanged } from '@/lib/online/room-bus'
import { armRoomTicker, armRoomTickerForState, cancelRoomTicker } from '@/lib/online/room-ticker'

/**
 * JOUEUR COUPÉ : la table l'attend 15 s au lieu de continuer sans lui.
 *
 *  1. Son siège se tait (presence.ts) : il est perdu.
 *  2. La partie se met en pause, tout de suite si elle bute sur lui, sinon
 *     juste avant la manche suivante : chaque jeu en décide (GameAdapter.pause).
 *     Plus aucun coup ne passe (409 `game_paused`), les échéances reculent.
 *  3. Il revient : on reprend après un court décompte. Il ne revient pas : il
 *     est marqué « parti » et la partie continue, avec les règles habituelles
 *     (replacement.ts, un bot au bout de 3 min). Il garde son siège : dès que
 *     son téléphone retrouve le réseau, sa place lui est rendue sans rien faire.
 *  4. Plus personne à table (seul contre des bots, box du salon qui redémarre) :
 *     personne ne s'impatiente, la partie reste figée jusqu'au premier retour,
 *     et les autres ont alors 15 s pour le rejoindre.
 *
 * INVARIANT : tant que la table est en pause, les échéances de l'état valent
 * pour une reprise à `pause.endsAt`. Déplacer la reprise, c'est décaler
 * l'horloge d'autant (rewrite + shiftClock).
 *
 * Chaque écriture change `stateVersion` : c'est ce qui réarme les minuteurs des
 * téléphones. Mono-instance, tout l'état vit sur globalThis : Next peut donner à
 * deux routes deux copies de ce module.
 */

/** Temps laissé à un joueur coupé pour revenir. */
export const RECONNECT_PAUSE_MS = 15_000
/** « On reprend » : le temps de reposer les yeux sur la partie. */
export const RESUME_MS = 3_000
/** D'autres coupures prolongent la pause, jamais au-delà. */
export const PAUSE_MAX_MS = 30_000
/** Table vide depuis ce délai : abandonnée (même seuil que SERVICE_ABANDONED_MS, room-ticker.ts). */
export const EMPTY_TABLE_MS = 10 * 60_000

const SWEEP_MS = 1_000
/** Balayage plus en retard que ça : le processus était figé, personne n'est coupé. */
const SWEEP_LATE_MS = 3_000
const WRITE_ATTEMPTS = 5

type Timer = ReturnType<typeof setTimeout>
type Shared = { tails: Map<string, Promise<void>>; timers: Map<string, Timer>; seq: number; sweep: Timer | null }

const holder = globalThis as unknown as { __lpReconnect?: Shared }
const shared = (holder.__lpReconnect ??= { tails: new Map(), timers: new Map(), seq: 0, sweep: null })

/** RGPD : la classe de l'erreur seulement, un message Prisma recopie la ligne. */
const report = (error: unknown) =>
  console.error('[reconnect-pause]', error instanceof Error ? error.name : typeof error)

/** Ne retient pas le processus à l'arrêt. */
const unref = (timer: Timer) => (timer as unknown as { unref?: () => void }).unref?.()

/** Un geste à la fois par table : une perte et un retour simultanés se suivent. */
function inTurn(roomId: string, task: () => Promise<void>): Promise<void> {
  const run = (shared.tails.get(roomId) ?? Promise.resolve()).then(task).catch(report)
  shared.tails.set(roomId, run)
  void run.then(() => {
    if (shared.tails.get(roomId) === run) shared.tails.delete(roomId)
  })
  return run
}

// ─── La partie en base ───────────────────────────────────────────────────────

type Table = { gameId: string | null; adapter: GameAdapter; state: unknown; stateVersion: number }

/** Partie en cours, ou null : finie, relance en train de se distribuer, salle fermée. */
async function readTable(roomId: string): Promise<Table | null> {
  const row = await prisma.onlineRoom.findUnique({
    where: { id: roomId },
    select: { status: true, gameId: true, gameStateJson: true, stateVersion: true },
  })
  if (!row || row.status !== 'playing' || row.stateVersion <= 0) return null
  const adapter = getGameAdapter(row.gameId)
  const state = adapter?.parse(row.gameStateJson)
  if (!adapter || !state || adapter.isFinished(state)) return null
  return { gameId: row.gameId, adapter, state, stateVersion: row.stateVersion }
}

/**
 * Réécrit la partie par compare-and-swap, comme /action : un coup passé entre
 * la lecture et l'écriture gagne, et `change` repart de l'état frais. Null si
 * rien n'a été écrit.
 */
async function rewrite(roomId: string, change: (table: Table) => unknown): Promise<Table | null> {
  for (let attempt = 0; attempt < WRITE_ATTEMPTS; attempt += 1) {
    const table = await readTable(roomId)
    const state = table && change(table)
    if (!table || !state) return null
    const { adapter } = table
    const stateVersion = table.stateVersion + 1
    const { count } = await prisma.onlineRoom.updateMany({
      where: { id: roomId, stateVersion: table.stateVersion },
      data: {
        gameStateJson: adapter.serialize(state),
        stateVersion,
        currentTurnUserId: adapter.isFinished(state) ? null : adapter.currentActorId(state),
      },
    })
    if (count > 0) return { ...table, state, stateVersion }
  }
  return null
}

const shiftClock = (roomId: string, ms: number) =>
  rewrite(roomId, ({ adapter, state }) => adapter.pause.shiftClock(state, ms, Date.now()))

/** Marque ces joueurs « partis », à l'heure de la partie. */
const markLeft = (roomId: string, players: AwaitedPlayer[]) =>
  rewrite(roomId, ({ adapter, state }) =>
    players.reduce((seen, { id }) => adapter.markLeft(seen, id, gameNow(roomId)) ?? seen, state)
  )

/** Joueur humain de la partie ; contrat `players[]` commun aux moteurs (replacement.ts). */
function humanIn(state: unknown, userId: string): (ReplaceablePlayer & { name?: string }) | undefined {
  const { players } = state as { players?: (ReplaceablePlayer & { name?: string })[] }
  return players?.find((p) => p.id === userId && !p.isBot)
}

/** Plus aucun joueur humain joignable dans la partie. */
function deserted(roomId: string, state: unknown): boolean {
  const { players } = state as { players?: ReplaceablePlayer[] }
  return !players?.some((p) => !p.isBot && !p.leftAt && !isSeatLost(roomId, p.id))
}

/** Joueurs perdus dont la partie tient encore compte (ni bot, ni déjà parti). */
function lostPlayers(roomId: string, state: unknown): AwaitedPlayer[] {
  return lostSeats(roomId).flatMap((id) => {
    const player = humanIn(state, id)
    return player && !player.leftAt ? [{ id, name: player.name ?? '' }] : []
  })
}

/**
 * Prévient les écrans et, hors pause, rend la main au minuteur de service. Sans
 * écriture (`null`), l'événement part sans version : les écrans relisent.
 */
function announce(roomId: string, written: Table | null): void {
  if (written && !tablePause(roomId)) armRoomTickerForState(roomId, written)
  publishRoomChanged(roomId, { type: 'changed', stateVersion: written?.stateVersion })
}

// ─── La pause ────────────────────────────────────────────────────────────────

/** Un seul rendez-vous par table : le nouveau remplace l'ancien. */
function wakeIn(roomId: string, ms: number, task: () => Promise<void>): void {
  clearTimeout(shared.timers.get(roomId))
  const timer = setTimeout(() => {
    shared.timers.delete(roomId)
    void inTurn(roomId, task)
  }, ms)
  unref(timer)
  shared.timers.set(roomId, timer)
}

/** Pose la pause et vise sa fin. */
function plan(roomId: string, pause: TablePause): void {
  setTablePause(roomId, pause)
  wakeIn(roomId, pause.endsAt - Date.now(), () => endPause(roomId))
}

/** Déplace la reprise, et l'horloge de la partie avec elle. */
async function replan(roomId: string, from: TablePause, to: TablePause): Promise<void> {
  plan(roomId, to)
  announce(roomId, to.endsAt === from.endsAt ? null : await shiftClock(roomId, to.endsAt - from.endsAt))
}

/**
 * Table vide : la pause dure jusqu'au premier retour. Passé EMPTY_TABLE_MS elle
 * s'efface sans rien écrire : la partie reste en base telle quelle, et un
 * revenant tardif l'y retrouve.
 */
function holdEmpty(roomId: string, pause: TablePause, players: AwaitedPlayer[]): void {
  setTablePause(roomId, { ...pause, players, resuming: false, untilReturn: true })
  wakeIn(roomId, EMPTY_TABLE_MS, async () => {
    clearTablePause(roomId)
    announce(roomId, null)
  })
  announce(roomId, null)
}

/**
 * Rejoue le coup mis de côté. Sans l'attendre : il peut ouvrir une autre pause,
 * qui passe par la même file. Une échéance est rejouée par le service, dont
 * l'appartenance à la table n'est pas vérifiée. Un refus est sans conséquence :
 * la partie a bougé autrement.
 */
function replay(roomId: string, held: HeldAction | null): void {
  if (!held) return
  const { expectedVersion: _stale, ...body } = held.body
  const actor = isServiceAction(body.action) ? null : held.actorUserId
  void applyRoomAction(roomId, actor, body).catch(report)
}

/**
 * Met la table en pause pour ces joueurs, ou prolonge la pause en cours.
 * `empty` : plus personne à table, une pause de plus ne coûte à personne.
 */
async function awaitPlayers(
  roomId: string,
  players: AwaitedPlayer[],
  { empty, held }: { empty: boolean; held: HeldAction | null }
): Promise<void> {
  const now = Date.now()
  const awaited = players.filter((p) => empty || spendPause(roomId, p.id, now))
  // Connexion trop capricieuse : la table a déjà assez attendu, elle continue.
  const skipped = players.filter((p) => !awaited.includes(p))
  if (skipped.length > 0) {
    for (const { id } of skipped) expectReturn(roomId, id)
    announce(roomId, await markLeft(roomId, skipped))
  }
  if (awaited.length === 0) return replay(roomId, held)

  const running = tablePause(roomId)
  const startedAt = running?.startedAt ?? now
  const from = running?.endsAt ?? now
  const endsAt = Math.min(Math.max(from, now + RECONNECT_PAUSE_MS), startedAt + PAUSE_MAX_MS)
  // Posée avant d'écrire : un coup lu entre-temps est déjà refusé.
  plan(roomId, {
    id: running?.id ?? ++shared.seq,
    players: [...(running?.players ?? []), ...awaited],
    startedAt,
    endsAt,
    resuming: false,
    untilReturn: false,
    held: running?.held ?? held,
  })
  const written = endsAt > from ? await shiftClock(roomId, endsAt - from) : null
  if (!written && !running) {
    // La partie vient de finir, ou n'a pas pu s'écrire : rien à mettre en pause.
    clearTablePause(roomId)
    return replay(roomId, held)
  }
  cancelRoomTicker(roomId)
  announce(roomId, written)
}

/** Ce joueur n'est plus attendu : revenu, ou parti de lui-même. */
async function stopAwaiting(roomId: string, userId: string): Promise<void> {
  const pause = tablePause(roomId)
  if (!pause?.players.some((p) => p.id === userId) || isSeatLost(roomId, userId)) return
  const players = pause.players.filter((p) => p.id !== userId)
  if (players.length > 0) {
    setTablePause(roomId, { ...pause, players })
    return announce(roomId, null)
  }
  // Le dernier attendu s'en va d'une table vide : personne ne reviendra.
  if (pause.untilReturn) {
    clearTablePause(roomId)
    return announce(roomId, null)
  }
  await replan(roomId, pause, {
    ...pause,
    players,
    endsAt: Math.min(pause.endsAt, Date.now() + RESUME_MS),
    resuming: true,
  })
}

/**
 * Le revoilà. Premier de retour à une table vide, attendu ou non, il réveille
 * la partie, et les autres ont 15 s pour le rejoindre.
 */
async function welcomeBack(roomId: string, userId: string): Promise<void> {
  const pause = tablePause(roomId)
  if (!pause?.untilReturn) return stopAwaiting(roomId, userId)
  const players = pause.players.filter((p) => isSeatLost(roomId, p.id))
  const resuming = players.length === 0
  const now = Date.now()
  await replan(roomId, pause, {
    ...pause,
    players,
    startedAt: now,
    endsAt: now + (resuming ? RESUME_MS : RECONNECT_PAUSE_MS),
    resuming,
    untilReturn: false,
  })
}

/** La pause est finie : la partie reprend, sans ceux qui manquent encore. */
async function endPause(roomId: string): Promise<void> {
  const pause = tablePause(roomId)
  if (!pause) return
  // Un minuteur de Node peut sonner une milliseconde trop tôt.
  if (Date.now() < pause.endsAt) return plan(roomId, pause)
  // Base injoignable : la pause doit finir quand même.
  const table = await readTable(roomId).catch(() => null)
  if (table && deserted(roomId, table.state)) return holdEmpty(roomId, pause, lostPlayers(roomId, table.state))
  const gone = pause.players.filter((p) => isSeatLost(roomId, p.id))
  for (const { id } of gone) expectReturn(roomId, id)
  let written: Table | null = null
  try {
    written = await markLeft(roomId, gone)
  } finally {
    clearTablePause(roomId)
  }
  announce(roomId, written)
  if (!written) await armRoomTicker(roomId)
  replay(roomId, pause.held)
}

/** Un joueur perdu bloque-t-il la partie, là, maintenant ? */
async function considerPause(roomId: string): Promise<void> {
  const table = await readTable(roomId)
  if (!table) return
  const { awaits, opensRound } = table.adapter.pause
  const running = tablePause(roomId)
  const lost = lostPlayers(roomId, table.state).filter((p) => !running?.players.some((q) => q.id === p.id))
  // Plus personne pour finir la manche : autant s'arrêter là où elle en est.
  const empty = deserted(roomId, table.state)
  const blocking = empty ? lost : lost.filter((p) => awaits(table.state, p.id))
  // Jeu à manches déjà arrêté : autant attendre tous les absents d'un coup, la
  // prochaine manche s'arrêterait pour eux.
  const players = opensRound ? lost : blocking
  if (blocking.length > 0 || (running && players.length > 0)) {
    await awaitPlayers(roomId, players, { empty, held: null })
  }
}

/**
 * Rend sa place à un joueur marqué « parti » pendant sa coupure. Seulement s'il
 * est encore membre : qui a quitté la table de lui-même ne l'est plus, et
 * revient par « Rejoindre la partie ».
 */
async function reclaimSeat(roomId: string, userId: string): Promise<void> {
  const member = await prisma.onlineRoomMember.findUnique({
    where: { roomId_userId: { roomId, userId } },
    select: { id: true },
  })
  if (!member) return
  const written = await rewrite(roomId, ({ adapter, state }) =>
    humanIn(state, userId)?.leftAt ? adapter.rejoin(state, userId) : null
  )
  if (written) announce(roomId, written)
}

function startSweeping(): void {
  if (shared.sweep) return
  let last = Date.now()
  const timer = setInterval(() => {
    const now = Date.now()
    const late = now - last - SWEEP_MS
    last = now
    if (late > SWEEP_LATE_MS) forgiveSilence(late)
    const rooms = new Set(sweepSeats(now).map((seat) => seat.roomId))
    for (const roomId of rooms) void inTurn(roomId, () => considerPause(roomId))
    if (anySeat()) return
    clearInterval(timer)
    shared.sweep = null
  }, SWEEP_MS)
  unref(timer)
  shared.sweep = timer
}

// ─── Ce qu'en appellent les routes ───────────────────────────────────────────

/** Flux de la salle ouvert : le siège est surveillé jusqu'à sa fermeture. */
export function watchSeat(roomId: string, userId: string): { token: string; release: () => void } {
  startSweeping()
  return openSeat(roomId, userId)
}

/** Battement d'une page ; faux si son jeton n'est plus celui d'un siège. */
export function hearSeat(roomId: string, token: string, signal: SeatSignal): boolean {
  const beat = beatSeat(roomId, token, signal)
  if (!beat) return false
  if (beat.returned || (signal === 'here' && tablePause(roomId)?.untilReturn)) {
    void inTurn(roomId, () => welcomeBack(roomId, beat.userId))
  }
  if (beat.check) void inTurn(roomId, () => reclaimSeat(roomId, beat.userId))
  return true
}

/** Il a quitté la table de lui-même (départ déjà écrit) : ne plus l'attendre. */
export function leaveSeat(roomId: string, userId: string): void {
  forgetSeat(roomId, userId)
  if (tablePause(roomId)) void inTurn(roomId, () => stopAwaiting(roomId, userId))
  else stateWritten(roomId)
}

/**
 * Le coup `held` mène de `state` à `next`. S'il ouvre une manche alors qu'un
 * joueur est perdu, il n'est pas écrit : la table attend, puis il est rejoué.
 */
export async function holdRound(
  roomId: string,
  { adapter, state, next, held }: { adapter: GameAdapter; state: unknown; next: unknown; held: HeldAction }
): Promise<boolean> {
  const lost = lostPlayers(roomId, state)
  if (lost.length === 0 || !adapter.pause.opensRound?.(state, next)) return false
  await inTurn(roomId, async () => {
    if (tablePause(roomId)) return
    const players = lost.filter((p) => isSeatLost(roomId, p.id))
    await awaitPlayers(roomId, players, { empty: deserted(roomId, state), held })
  })
  return true
}

/** Un coup vient d'être écrit : la main est peut-être passée à un joueur perdu. */
export function stateWritten(roomId: string): void {
  if (lostSeats(roomId).length > 0) void inTurn(roomId, () => considerPause(roomId))
}

/** Attend que tout ce qui est en file soit passé ; réservé aux tests. */
export async function reconnectIdle(roomId: string): Promise<void> {
  while (shared.tails.has(roomId)) await shared.tails.get(roomId)
}
