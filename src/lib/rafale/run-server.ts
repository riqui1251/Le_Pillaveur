import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

/**
 * Départ et arrivée d'une série solo classée.
 *
 * Le téléphone joue seul : le serveur ne voit pas la partie. Il garde trois prises sur le score :
 * - il choisit la graine, donc les huit manches, et refait lui-même le calcul des points ;
 * - il signe l'heure de départ : une série rendue plus vite qu'elle ne se joue est refusée ;
 * - un jeton ne compte qu'une fois, et pour un seul compte.
 * Un tricheur outillé reste possible (il invente des mesures plausibles) : l'enjeu est un
 * classement d'amis remis à zéro chaque jeudi, pas davantage.
 *
 * Secret et jetons déjà rendus vivent sur globalThis, comme le reste de l'état mono-instance
 * (departures.ts, lobbies-cache.ts). Un redémarrage du serveur invalide les séries en cours : le
 * joueur garde son score sur l'appareil et rejoue.
 */

/** Une série dure une minute et quart ; le reste laisse le temps de choisir un pseudo avant d'envoyer. */
export const RUN_LIFE_MS = 30 * 60 * 1000
/** Séries rendues gardées en mémoire : borne de sûreté, une par envoi accepté et pendant RUN_LIFE_MS. */
const MAX_SPENT = 20_000

type RunState = { secret: Buffer; spent: Map<string, { userId: string; expiresAt: number }> }

const globalForRuns = globalThis as unknown as { __lpRafaleRuns?: RunState }
const runs = (globalForRuns.__lpRafaleRuns ??= { secret: randomBytes(32), spent: new Map() })

export type RunTicket = { week: string; seed: string; startedAt: number; nonce: string }

const sign = (payload: string) => createHmac('sha256', runs.secret).update(payload).digest('base64url')

export function issueRun(week: string, now: number): { seed: string; token: string } {
  const seed = randomBytes(8).toString('hex')
  const ticket: RunTicket = { week, seed, startedAt: now, nonce: randomBytes(9).toString('base64url') }
  const payload = Buffer.from(JSON.stringify(ticket)).toString('base64url')
  return { seed, token: `${payload}.${sign(payload)}` }
}

/** Série signée par ce serveur et encore valable ; null sinon. */
export function openRun(token: unknown, now: number): RunTicket | null {
  if (typeof token !== 'string' || token.length > 400) return null
  const [payload, signature, extra] = token.split('.')
  if (!payload || !signature || extra !== undefined) return null
  const expected = Buffer.from(sign(payload))
  const received = Buffer.from(signature)
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null
  const ticket = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as RunTicket
  const age = now - ticket.startedAt
  return age >= 0 && age <= RUN_LIFE_MS ? ticket : null
}

/**
 * Réserve la série pour ce compte. 'again' : le même compte la renvoie (réponse perdue en route),
 * on peut lui répondre la même chose ; 'taken' : un autre compte l'a déjà rendue.
 */
export function claimRun(ticket: RunTicket, userId: string, now: number): 'new' | 'again' | 'taken' {
  const known = runs.spent.get(ticket.nonce)
  if (known) return known.userId === userId ? 'again' : 'taken'
  // Ordre d'insertion = ordre d'expiration : on s'arrête à la première série encore valable.
  for (const [nonce, spent] of runs.spent) {
    if (spent.expiresAt > now && runs.spent.size < MAX_SPENT) break
    runs.spent.delete(nonce)
  }
  runs.spent.set(ticket.nonce, { userId, expiresAt: now + RUN_LIFE_MS })
  return 'new'
}
