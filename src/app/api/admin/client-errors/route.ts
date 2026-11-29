import { NextResponse } from 'next/server'
import { apiError, withApiRoute } from '@/lib/api-route'
import { canAccessSupervision, canAcknowledgeClientErrors } from '@/lib/roles'
import {
  acknowledgeClientError,
  parseClientErrorAction,
  summarizeClientErrors,
  undoClientErrorAcknowledgement,
} from '@/lib/client-errors-server'
import { readJsonBodyLimited } from '@/lib/rate-limit'
import { adminErrorResponse, FORBIDDEN, requireRole } from '../_guard'

/** Nom, message (300), page (200) et une date : 4 Ko est déjà très large. */
const MAX_BODY_BYTES = 4 * 1024

/**
 * Plantages côté joueur pour la Supervision : les 20 groupes non acquittés
 * les plus récents et le total des 24 dernières heures. Panneau AUTONOME,
 * hors de la boucle de 15 s de la vue d'ensemble (F40) — il se charge à
 * l'ouverture de l'onglet.
 *
 * Garde : tout grade staff (modérateur+, canAccessSupervision). Ces lignes ne
 * portent aucune donnée personnelle et ne donnent aucun pouvoir ; ce sont les
 * modérateurs qui entendent les joueurs dire « ça plante », autant qu'ils
 * voient la même chose que nous. `canAcknowledge` dit si le compte peut aussi
 * acquitter (admin+).
 */
export async function GET() {
  try {
    const user = await requireRole(canAccessSupervision)
    return NextResponse.json({
      ...(await summarizeClientErrors()),
      canAcknowledge: canAcknowledgeClientErrors(user.role),
    })
  } catch (error) {
    return adminErrorResponse(error, 'client-errors GET')
  }
}

/**
 * Acquitte un défaut corrigé (`action: 'acknowledge'`, clé nom + message +
 * page) ou annule cet acquittement (`action: 'undo'`, avec la date rendue par
 * l'acquittement). Admin+. Renvoie le résumé à jour, plus la date
 * d'acquittement qui sert à « Annuler ».
 */
export const POST = withApiRoute('admin/client-errors POST', async (request: Request) => {
  try {
    await requireRole(canAcknowledgeClientErrors)
  } catch (error) {
    if (error instanceof Error && error.message === FORBIDDEN) return apiError('forbidden', 403)
    throw error
  }

  const parsed = await readJsonBodyLimited<unknown>(request, MAX_BODY_BYTES)
  if (!parsed.ok) {
    return parsed.reason === 'too_large' ? apiError('payload_too_large', 413) : apiError('invalid_json', 400)
  }
  const action = parseClientErrorAction(parsed.body)
  if (!action) return apiError('invalid_action', 400)

  if (action.action === 'acknowledge') {
    const acknowledgedAt = new Date()
    const acknowledged = await acknowledgeClientError(action.key, acknowledgedAt)
    return NextResponse.json({
      ...(await summarizeClientErrors()),
      canAcknowledge: true,
      acknowledged,
      acknowledgedAt: acknowledgedAt.toISOString(),
    })
  }

  const reopened = await undoClientErrorAcknowledgement(action.key, action.acknowledgedAt)
  return NextResponse.json({ ...(await summarizeClientErrors()), canAcknowledge: true, reopened })
})
