import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth-server'
import { apiError, readApiJson, withApiRoute } from '@/lib/api-route'
import { checkRateLimit, userRateLimitKey } from '@/lib/rate-limit'
import type { UnlockContext } from '@/lib/online/cosmetics'
import { loadGrantedKeys } from '@/lib/online/progression-server'
import { gateCorner, gateCornerLook, parseCorner, preferencesOf, sanitizeCorner, sanitizeCornerLook } from '@/lib/corner/corner'
import { canVisit, listEarned, readCornerFor, readOwnCorner, wornLook } from '@/lib/corner/server'

export const dynamic = 'force-dynamic'

/** Un joueur qui essaie tout en enregistre une trentaine par minute (l'écran attend la fin d'une rafale). */
const SAVE_LIMIT = 90
const SAVE_WINDOW_MS = 60_000

/** Une visite relit jusqu'à trois mille résultats : assez pour passer de coin en coin, pas pour les aspirer tous. */
const VISIT_LIMIT = 60
const VISIT_WINDOW_MS = 60_000

/** Son propre coin, ou celui d'un autre joueur (`?user=`). */
export const GET = withApiRoute('online/corner GET', async (request: Request) => {
  const user = await getCurrentUser()
  if (!user) return apiError('auth_required', 401)

  const ownerId = new URL(request.url).searchParams.get('user')
  if (!ownerId || ownerId === user.id) {
    const corner = await readOwnCorner(user.id)
    return corner ? NextResponse.json({ corner }) : apiError('not_found', 404)
  }

  const rate = checkRateLimit(userRateLimitKey('corner-visit', user.id), VISIT_LIMIT, VISIT_WINDOW_MS)
  if (!rate.ok) return apiError('rate_limited', 429, { retryAfterSec: rate.retryAfterSec })

  // Inconnu ou bloqué : même réponse, elle n'apprend rien.
  if (!(await canVisit(user.id, ownerId))) return apiError('not_found', 404)
  const corner = await readCornerFor(user.id, ownerId)
  return corner ? NextResponse.json({ corner }) : apiError('not_found', 404)
})

/**
 * Enregistre ce que le joueur porte (`look`, son caractère compris) et comment son coin est rangé
 * (`corner`). Tout est raboté à ce que le compte a débloqué : une pièce fermée
 * retombe sur celle d'avant, sans refuser le reste.
 */
export const PATCH = withApiRoute('online/corner PATCH', async (request: Request) => {
  const user = await getCurrentUser()
  if (!user) return apiError('auth_required', 401)

  const rate = checkRateLimit(userRateLimitKey('corner-save', user.id), SAVE_LIMIT, SAVE_WINDOW_MS)
  if (!rate.ok) return apiError('rate_limited', 429, { retryAfterSec: rate.retryAfterSec })

  // Dix-neuf tenues et caractères retouchés tiennent dans 10 Ko : le plafond des routes auth (8 Ko) est trop juste.
  const parsed = await readApiJson<{ look?: unknown; corner?: unknown }>(request, 16 * 1024)
  if (!parsed.ok) return parsed.response
  const body = parsed.body
  if (!body || typeof body !== 'object' || Array.isArray(body)) return apiError('invalid_json', 400)
  const askedLook = sanitizeCornerLook(body.look)
  if (!askedLook || !body.corner || typeof body.corner !== 'object') return apiError('invalid_json', 400)

  const [stored, grantedKeys, earned] = await Promise.all([
    prisma.user.findUnique({
      where: { id: user.id },
      select: { id: true, displayName: true, onlinePreferencesJson: true, cornerJson: true },
    }),
    loadGrantedKeys(user.id),
    listEarned(user.id),
  ])
  if (!stored) return apiError('not_found', 404)

  const ctx: UnlockContext = { xp: user.onlineXp, role: user.role, grantedKeys }
  const before = parseCorner(stored.cornerJson)
  const corner = gateCorner(sanitizeCorner(body.corner), ctx, new Set(earned), before)
  const look = gateCornerLook(askedLook, ctx, corner.who, wornLook(stored, before.who))

  await prisma.user.update({
    where: { id: user.id },
    data: { onlinePreferencesJson: JSON.stringify(preferencesOf(look)), cornerJson: JSON.stringify(corner) },
  })
  return NextResponse.json({ ok: true, look, corner })
})
