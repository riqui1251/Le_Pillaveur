import { NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getCurrentUser } from '@/lib/auth-server'
import { DEFAULT_ONLINE_ICON, isCosmeticUnlocked, type UnlockContext } from '@/lib/online/cosmetics'
import { loadGrantedKeys } from '@/lib/online/progression-server'
import { sanitizeOnlinePreferences, type OnlinePreferences } from '@/lib/online-preferences'
import { gatePawnLook } from '@/lib/pawns/look'
import { apiError, readApiJson, withApiRoute } from '@/lib/api-route'

/**
 * Personnalisation du joueur en ligne (icône, effet de pseudo, cadre, pion).
 * Les valeurs sont validées contre les catalogues online PUIS contre la
 * progression : un cosmétique non débloqué (niveau/grant/rôle — voir
 * src/lib/online/cosmetics.ts) est ignoré et l'équipement existant conservé
 * (l'icône retombe sur le défaut plutôt que l'équipement précédent, car elle
 * n'a jamais pu être invalide avant équipement — toujours une valeur connue).
 *
 * Le site passe désormais par le coin du joueur (/api/online/corner) : celle-ci
 * reste pour les onglets ouverts avant lui.
 */
export const PATCH = withApiRoute('auth/online-preferences PATCH', async (request: Request) => {
  const user = await getCurrentUser()
  if (!user) return apiError('auth_required', 401)

  const parsed = await readApiJson<Partial<OnlinePreferences>>(request)
  if (!parsed.ok) return parsed.response
  if (!parsed.body || typeof parsed.body !== 'object' || Array.isArray(parsed.body)) return apiError('invalid_json', 400)
  const sanitized = sanitizeOnlinePreferences(parsed.body)

  const grantedKeys = await loadGrantedKeys(user.id)
  const ctx: UnlockContext = { xp: user.onlineXp, role: user.role, grantedKeys }

  const previous = user.onlinePreferences
  // Une clé absente du corps garde la valeur enregistrée : l'écran « Mon pion »
  // n'envoie que le pion, l'éditeur de profil n'envoie pas le pion.
  const sent = (key: keyof OnlinePreferences) => Object.prototype.hasOwnProperty.call(parsed.body, key)

  const iconAllowed =
    sanitized.icon === DEFAULT_ONLINE_ICON || isCosmeticUnlocked(ctx, 'icon', sanitized.icon ?? '')
  const effectAllowed =
    sanitized.specialEffect == null ||
    isCosmeticUnlocked(ctx, 'effect', sanitized.specialEffect)
  const frameAllowed =
    sanitized.iconFrame == null || isCosmeticUnlocked(ctx, 'frame', sanitized.iconFrame)
  // Pion envoyé à null : retour au pion par défaut. Pièce verrouillée : celle d'avant, sinon la gratuite.
  const pawn = !sent('pawn')
    ? previous.pawn
    : sanitized.pawn
      ? gatePawnLook(sanitized.pawn, ctx, previous.pawn)
      : undefined

  const next: OnlinePreferences = {
    color: sanitized.color,
    icon: !sent('icon')
      ? (previous.icon ?? DEFAULT_ONLINE_ICON)
      : iconAllowed
        ? sanitized.icon
        : (previous.icon ?? DEFAULT_ONLINE_ICON),
    specialEffect: !sent('specialEffect') || !effectAllowed ? (previous.specialEffect ?? null) : sanitized.specialEffect,
    iconFrame: !sent('iconFrame') || !frameAllowed ? (previous.iconFrame ?? null) : sanitized.iconFrame,
    ...(pawn ? { pawn } : {}),
    // Le caractère ne se règle que dans le coin.
    ...(previous.voice ? { voice: previous.voice } : {}),
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { onlinePreferencesJson: JSON.stringify(next) },
  })

  return NextResponse.json({ ok: true, onlinePreferences: next })
})
