import { prisma } from '@/lib/prisma'
import { errorTrace } from '@/lib/error-trace'
import { GAMES } from '@/lib/games'
import { isGameInCatalog } from '@/lib/game-catalog'
import { getStaffHiddenGameIds } from '@/lib/game-catalog-server'
import type { LiveGameItem } from '@/lib/online-room'
import type { RecentLaunchItem } from '@/lib/online/game-sessions'
import {
  ambientLiveGames,
  ambientPlayers,
  ambientRecentLaunches,
  ambientTables,
  type AmbientGame,
  type AmbientLevel,
} from '@/lib/online/ambient-tables'

/**
 * Côté serveur des tables simulées (calcul pur : ambient-tables.ts).
 *
 * Le niveau vit dans SiteSetting (clé `ambient.level`), réglé depuis la
 * Supervision : éteint, discret ou animé. Sans réglage : discret. Lu en cache
 * mémoire (30 s, sur globalThis comme les autres réglages) puisque le guichet
 * et le compteur de joueurs le demandent à chaque sondage.
 *
 * Rien ici ne lève : ces tables sont un décor, leur panne ne doit priver
 * personne du guichet ni du compteur. Base illisible → dernier réglage connu,
 * et ÉTEINT si l'on n'en a jamais lu : on ne montre pas de tables simulées
 * sans savoir si l'équipe les veut.
 */

export const AMBIENT_SETTING_KEY = 'ambient.level'

export type AmbientSetting = 'off' | AmbientLevel

export const AMBIENT_SETTINGS: readonly AmbientSetting[] = ['off', 'calm', 'lively']

export const DEFAULT_AMBIENT_SETTING: AmbientSetting = 'calm'

export const AMBIENT_SETTING_TTL_MS = 30_000

export function isAmbientSetting(value: unknown): value is AmbientSetting {
  return typeof value === 'string' && (AMBIENT_SETTINGS as readonly string[]).includes(value)
}

/** Valeur stockée → réglage : absente ou illisible, le défaut. */
export function parseAmbientSetting(value: string | null | undefined): AmbientSetting {
  return isAmbientSetting(value) ? value : DEFAULT_AMBIENT_SETTING
}

type SettingCache = { value: AmbientSetting | null; freshUntil: number; inFlight: Promise<AmbientSetting> | null }

const globalForCache = globalThis as unknown as { __lpAmbientSetting?: SettingCache }

const cache: SettingCache = globalForCache.__lpAmbientSetting ?? { value: null, freshUntil: 0, inFlight: null }
if (!globalForCache.__lpAmbientSetting) globalForCache.__lpAmbientSetting = cache

export function getAmbientSetting(): Promise<AmbientSetting> {
  if (cache.value !== null && Date.now() < cache.freshUntil) return Promise.resolve(cache.value)
  if (cache.inFlight) return cache.inFlight

  const pending: Promise<AmbientSetting> = prisma.siteSetting
    .findUnique({ where: { key: AMBIENT_SETTING_KEY } })
    .then(
      (row) => {
        cache.value = parseAmbientSetting(row?.value)
        return cache.value
      },
      (error) => {
        console.error('tables simulées : réglage illisible :', errorTrace(error))
        // Retenu aussi en échec : une base en panne ne doit pas être relue à chaque sondage.
        cache.value = cache.value ?? 'off'
        return cache.value
      }
    )
    .finally(() => {
      cache.freshUntil = Date.now() + AMBIENT_SETTING_TTL_MS
      if (cache.inFlight === pending) cache.inFlight = null
    })
  cache.inFlight = pending
  return pending
}

/** Écrit le réglage ; les erreurs de base remontent, l'équipe doit savoir que ça n'a pas pris. */
export async function setAmbientSetting(setting: AmbientSetting): Promise<void> {
  await prisma.siteSetting.upsert({
    where: { key: AMBIENT_SETTING_KEY },
    create: { key: AMBIENT_SETTING_KEY, value: setting },
    update: { value: setting },
  })
  cache.value = setting
  cache.freshUntil = Date.now() + AMBIENT_SETTING_TTL_MS
  cache.inFlight = null
}

/** Oublie le réglage en mémoire (tests). */
export function forgetAmbientSetting(): void {
  cache.value = null
  cache.freshUntil = 0
  cache.inFlight = null
}

/** Les jeux qu'une table simulée peut afficher : ceux qu'un joueur peut vraiment ouvrir en ligne. */
export function ambientGamePool(hiddenIds: readonly string[]): AmbientGame[] {
  return GAMES.filter((game) => game.onlineReady && isGameInCatalog(game, hiddenIds)).map((game) => ({
    id: game.id,
    minPlayers: game.minPlayers ?? 2,
    maxPlayers: game.maxPlayers ?? 8,
  }))
}

export type AmbientSnapshot = {
  setting: AmbientSetting
  liveGames: LiveGameItem[]
  recentLaunches: RecentLaunchItem[]
  /** Joueurs à ajouter au compteur « en ligne ». */
  players: number
}

/** Ce que les tables simulées ajoutent à l'instant `now` — vide quand elles sont éteintes. */
export async function readAmbientSnapshot(now: number = Date.now()): Promise<AmbientSnapshot> {
  const setting = await getAmbientSetting()
  const empty: AmbientSnapshot = { setting, liveGames: [], recentLaunches: [], players: 0 }
  if (setting === 'off') return empty
  try {
    const games = ambientGamePool(await getStaffHiddenGameIds())
    const tables = ambientTables(now, { level: setting, games })
    if (tables.length === 0) return empty
    return {
      setting,
      liveGames: ambientLiveGames(tables, now),
      recentLaunches: ambientRecentLaunches(tables, now),
      players: ambientPlayers(tables, now, setting),
    }
  } catch (error) {
    console.error('tables simulées : calcul en échec :', errorTrace(error))
    return empty
  }
}
