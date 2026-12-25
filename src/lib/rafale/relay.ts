/**
 * La Patate Chaude à plusieurs téléphones : une seule patate pour toute la table. Le serveur décide
 * chez qui elle va et quand elle explose ; le téléphone qui la tient mesure combien de temps il l'a
 * gardée, et c'est tout ce qu'il envoie.
 *
 * La mèche se compte en « temps de patate » : les vols et les temps gardés. Le trajet des messages
 * entre deux téléphones n'y entre jamais, une mauvaise connexion ne fait donc exploser personne.
 */

import { createRng, type SeededRng } from '@/lib/petit-buveur/rng'
import type { RafalePace } from './bots'
import { HOLD_MS, PATATE_FIRST_FLIGHT_MS, PATATE_GRACE_MS, PATATE_PASS_FLIGHT_MS, between, within } from './rounds'

/** Gardée plus longtemps, elle explose dans les mains : la table n'attend pas un distrait. */
export const RELAY_HOLD_MS = 3_000
/** Un passage moyen, vol compris : la mèche se règle sur la taille de la table. */
const RELAY_HOP_MS = 530
const RELAY_MAX_FUSE_MS = 12_000
/** Un bot pris par la fin de la mèche la garde au moins le temps qu'on la voie se poser. */
const RELAY_BLAST_MS = 200
/** Mèche brûlée, chaque renvoi réussi raccourcit d'autant le répit du suivant : une table de réflexes finit quand même. */
const RELAY_SQUEEZE_MS = 60

/** Un joueur encore à table ; `pace` null : un humain, qui décide avec son doigt. */
export type RelaySeat = { id: string; pace: RafalePace | null }
/** Une étape du trajet. 0 ms chez un humain : la suite dépend de lui. */
export type RelayHop = { to: string; holdMs: number }

export type RafaleRelay = {
  fuseMs: number
  burntMs: number
  /** Renvois réussis alors que la mèche était déjà brûlée. */
  saves: number
  /** +1 à chaque départ : un téléphone en retard ne relance pas la patate d'un autre. */
  seq: number
  /** D'où elle part ; null au tout premier vol. */
  from: string | null
  /** Le trajet jusqu'au prochain humain, bots compris, ou jusqu'à l'explosion. */
  hops: RelayHop[]
  /** L'humain qui la tient, ou qui va la recevoir. */
  holder: string | null
  boomed: string | null
  /** Les prochains à servir : tout le monde y passe avant de la revoir. */
  queue: string[]
  holds: Record<string, number[]>
}

const rngAt = (seed: string, seq: number): SeededRng => createRng(`${seed}:relay:${seq}`)

function lap(seats: readonly RelaySeat[], last: string | null, rng: SeededRng): string[] {
  const ids = rng.shuffle(seats.map((seat) => seat.id))
  // D'un tour à l'autre, personne ne se la renvoie à lui-même.
  if (ids[0] === last) ids.push(...ids.splice(0, 1))
  return ids
}

/** Du départ jusqu'au prochain humain : les bots la passent d'eux-mêmes, dans la même écriture. */
function travel(relay: RafaleRelay, seats: readonly RelaySeat[], seed: string): RafaleRelay {
  const rng = rngAt(seed, relay.seq)
  const known = new Map(seats.map((seat) => [seat.id, seat]))
  const hops: RelayHop[] = []
  let { burntMs, from: at } = relay
  let queue = relay.queue.filter((id) => known.has(id))
  if (seats.length < 2) return { ...relay, hops, queue, holder: null }
  for (;;) {
    if (queue.length === 0 || queue[0] === at) queue = [...queue.slice(1), ...lap(seats, at, rng)]
    const to = queue[0]
    queue = queue.slice(1)
    // Toujours un suivant connu : le téléphone qui la tient la fait partir vers lui sans attendre le serveur.
    if (queue.length === 0) queue = lap(seats, to, rng)
    burntMs += at === null ? PATATE_FIRST_FLIGHT_MS : PATATE_PASS_FLIGHT_MS
    const pace = known.get(to)?.pace ?? null
    if (pace === null) return { ...relay, burntMs, queue, hops: [...hops, { to, holdMs: 0 }], holder: to }
    const holdMs = within(rng, HOLD_MS[pace])
    if (burntMs + holdMs >= relay.fuseMs) {
      const last = { to, holdMs: Math.max(RELAY_BLAST_MS, relay.fuseMs - burntMs) }
      return { ...relay, burntMs: relay.fuseMs, queue, hops: [...hops, last], holder: null, boomed: to }
    }
    burntMs += holdMs
    hops.push({ to, holdMs })
    at = to
  }
}

/** Mèche de la manche : de quoi servir tout le monde au moins une fois quand la table est grande, trois ou quatre fois quand elle est petite. */
function drawFuse(seats: number, rng: SeededRng): number {
  const shortest = between(rng, 5_000, 8_000)
  return Math.round(Math.min(RELAY_MAX_FUSE_MS, Math.max(shortest, seats * RELAY_HOP_MS * between(rng, 1.25, 1.9))))
}

export function openRelay(seats: readonly RelaySeat[], seed: string): RafaleRelay {
  const fuseMs = drawFuse(seats.length, createRng(`${seed}:relay`))
  return travel({ fuseMs, burntMs: 0, saves: 0, seq: 0, from: null, hops: [], holder: null, boomed: null, queue: [], holds: {} }, seats, seed)
}

/** Ce que l'humain qui la reçoit a devant lui : le reste de la mèche, ou un répit d'un bon réflexe quand elle est déjà brûlée. */
export function relayLeftMs(relay: RafaleRelay): number {
  const grace = Math.max(0, PATATE_GRACE_MS - RELAY_SQUEEZE_MS * relay.saves)
  return Math.min(RELAY_HOLD_MS, Math.max(grace, relay.fuseMs - relay.burntMs))
}

/** Durée du trajet affiché, de son départ à la dernière étape. */
export function relayTravelMs(relay: { from: string | null; hops: readonly RelayHop[] }): number {
  return relay.hops.reduce(
    (sum, hop, i) => sum + (i === 0 && relay.from === null ? PATATE_FIRST_FLIGHT_MS : PATATE_PASS_FLIGHT_MS) + hop.holdMs,
    0
  )
}

/** Le porteur l'a relancée après `ms`, ou elle lui a sauté dans les mains. */
export function passRelay(relay: RafaleRelay, seats: readonly RelaySeat[], hand: { ms: number; boom: boolean }, seed: string): RafaleRelay {
  const { holder } = relay
  if (holder === null) return relay
  const next = { ...relay, seq: relay.seq + 1, from: holder }
  if (hand.boom || hand.ms >= relayLeftMs(relay)) {
    return { ...next, burntMs: relay.fuseMs, hops: [], holder: null, boomed: holder }
  }
  const holds = { ...relay.holds, [holder]: [...(relay.holds[holder] ?? []), hand.ms] }
  const burntMs = relay.burntMs + hand.ms
  return travel({ ...next, burntMs, saves: relay.saves + (burntMs >= relay.fuseMs ? 1 : 0), holds }, seats, seed)
}

/** Le porteur a quitté la table : elle repart sans lui, `seats` ne le compte déjà plus. */
export function skipHolder(relay: RafaleRelay, seats: readonly RelaySeat[], seed: string): RafaleRelay {
  if (relay.holder === null) return relay
  return travel({ ...relay, seq: relay.seq + 1, from: relay.holder }, seats, seed)
}
