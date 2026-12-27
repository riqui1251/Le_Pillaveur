import { NextResponse } from 'next/server'
import { apiError, withApiRoute } from '@/lib/api-route'
import {
  isAmbientSetting,
  readAmbientSnapshot,
  setAmbientSetting,
  getAmbientSetting,
  type AmbientSetting,
} from '@/lib/online/ambient-server'
import { invalidateLobbiesCache } from '@/lib/online/lobbies-cache'
import { readOnlinePlayersCount } from '@/lib/presence-count-server'
import { readJsonBodyLimited } from '@/lib/rate-limit'
import { canManageSiteSettings, canViewSupervisionAnalytics } from '@/lib/roles'
import { logStaffAction } from '@/lib/supervision-overview-server'
import { FORBIDDEN, requireRole } from '../_guard'

export const dynamic = 'force-dynamic'

/** { setting } : une vingtaine d'octets. */
const MAX_BODY_BYTES = 1024

/** Le journal de l'équipe est en français : pas de clé de traduction ici. */
const SETTING_LABELS: Record<AmbientSetting, string> = { off: 'éteintes', calm: 'discrètes', lively: 'animées' }

export type AdminAmbientTablesResponse = {
  canEdit: boolean
  setting: AmbientSetting
  /** Vrais joueurs en ligne, sans ceux des tables simulées. */
  realPlayers: number
  /** Ce que les tables simulées ajoutent au guichet et au compteur à cet instant. */
  simulated: {
    players: number
    liveGames: { id: string; gameId: string; playerCount: number; isPrivate: boolean; openedAgoMinutes: number }[]
    launchesLastHour: number
  }
}

async function buildResponse(role: string): Promise<AdminAmbientTablesResponse> {
  const now = Date.now()
  const [ambient, realPlayers] = await Promise.all([readAmbientSnapshot(now), readOnlinePlayersCount(now)])
  return {
    canEdit: canManageSiteSettings(role),
    setting: ambient.setting,
    realPlayers,
    simulated: {
      players: ambient.players,
      liveGames: ambient.liveGames,
      launchesLastHour: ambient.recentLaunches.filter((launch) => launch.startedAgoMinutes < 60).length,
    },
  }
}

/**
 * Tables simulées du guichet, pour la Supervision : le niveau réglé, ce
 * qu'elles affichent en ce moment, et le vrai nombre de joueurs en ligne à
 * côté. Lecture : admin et au-dessus (comme les stats) ; `canEdit` dit si le
 * compte peut changer le niveau (super admin). Jamais sur une route lisible
 * par tout compte connecté : le réglage dirait aux joueurs ce qui est simulé.
 */
export const GET = withApiRoute('admin/ambient-tables GET', async () => {
  let actor
  try {
    actor = await requireRole(canViewSupervisionAnalytics)
  } catch (error) {
    if (error instanceof Error && error.message === FORBIDDEN) return apiError('forbidden', 403)
    throw error
  }
  return NextResponse.json(await buildResponse(actor.role))
})

/** Règle le niveau : `off`, `calm` ou `lively`. Super admin, et journalisé si ça change. */
export const PATCH = withApiRoute('admin/ambient-tables PATCH', async (request: Request) => {
  let actor
  try {
    actor = await requireRole(canManageSiteSettings)
  } catch (error) {
    if (error instanceof Error && error.message === FORBIDDEN) return apiError('forbidden', 403)
    throw error
  }

  const parsed = await readJsonBodyLimited<Record<string, unknown> | null>(request, MAX_BODY_BYTES)
  if (!parsed.ok) {
    return parsed.reason === 'too_large' ? apiError('payload_too_large', 413) : apiError('invalid_json', 400)
  }
  const setting = parsed.body?.setting
  if (!isAmbientSetting(setting)) return apiError('invalid_action', 400)

  const previous = await getAmbientSetting()
  await setAmbientSetting(setting)
  if (previous !== setting) {
    // Le guichet en cache (3 s) porte encore l'ancien niveau.
    invalidateLobbiesCache()
    await logStaffAction({
      actorId: actor.id,
      action: 'site-setting',
      detail: `Tables simulées : ${SETTING_LABELS[setting]}`,
    })
  }

  return NextResponse.json(await buildResponse(actor.role))
})
