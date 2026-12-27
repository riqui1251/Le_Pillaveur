import { prisma } from '@/lib/prisma'
import { onlineSince } from '@/lib/presence'

/** Cache mémoire : la navbar de chaque visiteur poll — on ne compte qu'une fois par 15 s. */
const CACHE_MS = 15 * 1000

type CountCache = { count: number; at: number }

// Sur globalThis : la route publique, /api/me/nav et la vitrine lisent ce
// compte depuis des bundles distincts, qui doivent partager le même cache.
const globalForCache = globalThis as unknown as { __lpOnlinePlayersCount?: CountCache | null }

/**
 * Nombre de VRAIS joueurs actifs sur le site. Deux sources combinées, sur la
 * fenêtre « en ligne » partagée (presence.ts) :
 *  - comptes connectés via User.lastSeenAt (mis à jour au ping même SANS
 *    consentement analytics — intérêt légitime) ;
 *  - navigateurs actifs dont le dernier compte vu (SitePresence.userId) n'est
 *    pas lui-même dans la fenêtre (SitePresence, écrite seulement avec
 *    consentement — les non-consentants anonymes ne sont pas comptés, RGPD).
 * Chaque navigateur actif est compté UNE fois : par son compte s'il est en
 * ligne, sinon comme anonyme. Un navigateur resté ouvert après la perte de sa
 * session redevient anonyme dès que son compte sort de la fenêtre (il n'était
 * compté nulle part), et un onglet déconnecté d'un compte actif ailleurs ne
 * compte pas une deuxième fois ce joueur. Borne basse assumée : un tiers sur
 * ce navigateur partagé n'est pas compté pendant ce temps.
 *
 * Ne lève jamais. Les joueurs des tables simulées n'entrent PAS ici : la route
 * publique les ajoute par-dessus, la Supervision lit ce compte tel quel.
 */
export async function readOnlinePlayersCount(now: number = Date.now()): Promise<number> {
  const cached = globalForCache.__lpOnlinePlayersCount
  if (cached && now - cached.at < CACHE_MS) return cached.count
  try {
    const cutoff = onlineSince(now)
    const [onlineAccounts, recentBrowsers] = await Promise.all([
      prisma.user.findMany({ where: { lastSeenAt: { gte: cutoff } }, select: { id: true } }),
      // Rapprochement fait en JS, sur les seuls navigateurs de la fenêtre
      // (quelques lignes).
      prisma.sitePresence.findMany({
        where: { lastSeen: { gte: cutoff } },
        select: { userId: true },
      }),
    ])
    const onlineIds = new Set(onlineAccounts.map((u) => u.id))
    const anonymous = recentBrowsers.filter((p) => !(p.userId && onlineIds.has(p.userId))).length
    const count = onlineIds.size + anonymous
    globalForCache.__lpOnlinePlayersCount = { count, at: now }
    return count
  } catch {
    // Le cache est alimenté MÊME en échec : la vitrine rend ce compteur à
    // chaque visite, et sans ça une base indisponible ferait retenter deux
    // requêtes à chaque rendu — le pic de trafic qui accompagne une panne.
    const count = cached?.count ?? 0
    globalForCache.__lpOnlinePlayersCount = { count, at: now }
    return count
  }
}

/** Oublie le compte en mémoire (tests). */
export function forgetOnlinePlayersCount(): void {
  globalForCache.__lpOnlinePlayersCount = null
}
