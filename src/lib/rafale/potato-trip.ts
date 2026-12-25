/**
 * La patate vue d'UN écran, téléphone ou télé : le serveur envoie son trajet jusqu'au prochain
 * humain, l'écran le déroule à sa propre horloge. Celui qui la tient mesure le temps qu'il la garde
 * et la fait partir sans attendre la réponse du serveur.
 */

import type { RafalePotatoView } from './online-view'
import { relayTravelMs, type RelayHop } from './relay'
import { PATATE_BOUNCE_MS, PATATE_FIRST_FLIGHT_MS, PATATE_PASS_FLIGHT_MS, PATATE_SLACK_MS } from './rounds'

export type PotatoTrip = {
  seq: number
  /** Départ du trajet, à l'horloge de l'écran. */
  startedAt: number
  from: string | null
  hops: readonly RelayHop[]
  boomed: string | null
  /** Elle arrive chez le joueur de ce téléphone : le temps qu'il a, et vers qui elle partira. */
  hand: RafalePotatoView['hand']
  /** Touché juste avant qu'elle se pose : elle repart aussitôt. */
  queued: boolean
  /** Déjà renvoyée d'ici : ce trajet-ci attend la réponse du serveur. */
  sent: boolean
}

export type PotatoSpot =
  | { t: 'waiting' }
  /** `leg` : rang de l'étape dans `hops` ; `at` : instant où elle a quitté la précédente. */
  | { t: 'flying'; from: string | null; to: string; leg: number; at: number; ms: number }
  | { t: 'held'; by: string; leg: number }
  | { t: 'boom'; by: string }

/** Chez qui elle est, ou vers qui elle vole. */
export function spotOwner(spot: PotatoSpot): string | null {
  switch (spot.t) {
    case 'waiting':
      return null
    case 'flying':
      return spot.to
    default:
      return spot.by
  }
}

const legOf = (spot: PotatoSpot) => ('leg' in spot ? spot.leg : null)
/** Rien n'a bougé : inutile de redessiner. */
export const sameSpot = (a: PotatoSpot, b: PotatoSpot) => a.t === b.t && legOf(a) === legOf(b) && spotOwner(a) === spotOwner(b)

/** Ce que le téléphone du porteur envoie. */
export type PotatoPass = { seq: number; ms: number; boom: boolean }
export type TripStep = { trip: PotatoTrip; pass: PotatoPass | null; early: boolean }

const still = (trip: PotatoTrip): TripStep => ({ trip, pass: null, early: false })

/** Où elle est à l'instant `now`. */
export function potatoAt(trip: PotatoTrip, now: number): PotatoSpot {
  let at = trip.startedAt
  let { from } = trip
  if (now < at) return { t: 'waiting' }
  for (const [leg, { to, holdMs }] of trip.hops.entries()) {
    const ms = from === null ? PATATE_FIRST_FLIGHT_MS : PATATE_PASS_FLIGHT_MS
    if (now < at + ms) return { t: 'flying', from, to, leg, at, ms }
    at += ms + holdMs
    const stays = leg === trip.hops.length - 1 && trip.boomed === null
    if (stays || now < at) return { t: 'held', by: to, leg }
    from = to
  }
  return trip.boomed === null ? { t: 'waiting' } : { t: 'boom', by: trip.boomed }
}

/** Instant où elle se pose chez le joueur de ce téléphone (son étape est la dernière, sans attente). */
const landsAt = (trip: PotatoTrip) => trip.startedAt + relayTravelMs(trip)

/** Elle quitte les mains du joueur, ou lui saute dedans s'il l'a gardée trop longtemps. */
function release(trip: PotatoTrip, hand: NonNullable<PotatoTrip['hand']>, me: string, at: number): TripStep {
  const ms = Math.min(hand.leftMs, Math.max(0, Math.round(at - landsAt(trip))))
  const boom = ms === hand.leftMs
  return {
    trip: {
      ...trip,
      startedAt: at,
      from: me,
      hops: boom || hand.next === null ? [] : [{ to: hand.next, holdMs: 0 }],
      boomed: boom ? me : null,
      hand: null,
      queued: false,
      sent: true,
    },
    pass: { seq: trip.seq, ms, boom },
    early: false,
  }
}

/** Une vue du serveur : un nouveau trajet commence à son arrivée, sauf s'il confirme celui qui est déjà parti d'ici. */
export function syncTrip(trip: PotatoTrip | null, view: RafalePotatoView, now: number, opensAt: number): PotatoTrip {
  if (trip && view.seq <= trip.seq) return trip
  const { seq, from, hops, boomed, hand } = view
  const confirmed =
    trip !== null && trip.sent && seq === trip.seq + 1 && from === trip.from && hops[0]?.to === trip.hops[0]?.to
  const startedAt = confirmed ? trip.startedAt : seq === 0 ? opensAt : now
  return { seq, startedAt, from, hops, boomed, hand, queued: false, sent: false }
}

/** Le temps passe : la patate touchée d'avance repart en se posant, celle qu'on oublie explose. */
export function tickTrip(trip: PotatoTrip, me: string, now: number): TripStep {
  const { hand } = trip
  if (!hand) return still(trip)
  const landed = landsAt(trip)
  if (trip.queued) return now >= landed ? release(trip, hand, me, landed) : still(trip)
  return now >= landed + hand.leftMs ? release(trip, hand, me, landed + hand.leftMs) : still(trip)
}

/** Le doigt du joueur. `early` : elle n'est pas chez lui, il a tapé pour rien. */
export function tapTrip(trip: PotatoTrip, me: string, at: number): TripStep {
  const spot = potatoAt(trip, at)
  if (spot.t === 'waiting' || spot.t === 'boom') return still(trip)
  // Le doigt rebondit sur sa propre relance : rien à lui reprocher.
  if (trip.from === me && at - trip.startedAt < PATATE_BOUNCE_MS) return still(trip)
  const { hand } = trip
  const inMs = hand ? landsAt(trip) - at : Infinity
  if (hand && inMs <= 0) return release(trip, hand, me, at)
  if (hand && inMs <= PATATE_SLACK_MS) return still({ ...trip, queued: true })
  // Elle part à peine, personne ne l'a encore eue.
  if (spot.t === 'flying' && spot.from === null) return still(trip)
  return { ...still(trip), early: true }
}
