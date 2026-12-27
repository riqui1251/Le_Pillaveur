import { describe, expect, it } from 'vitest'
import {
  ambientLiveGames,
  ambientPlayers,
  ambientRecentLaunches,
  ambientTables,
  mergeLiveGames,
  mergeRecentLaunches,
  type AmbientGame,
  type AmbientLevel,
  type AmbientTable,
} from './ambient-tables'

/**
 * Tables simulées — module pur : pas de base, pas d'horloge, tout instant est
 * passé en clair. Les jours choisis sont en heure d'hiver (Paris = UTC + 1).
 */

const MIN = 60_000

const GAMES: AmbientGame[] = [
  { id: 'loup-garou', minPlayers: 4, maxPlayers: 12 },
  { id: 'president', minPlayers: 4, maxPlayers: 8 },
  { id: 'quiz', minPlayers: 2, maxPlayers: 16 },
  { id: 'blackjack', minPlayers: 1, maxPlayers: 7 },
  { id: 'petit-buveur', minPlayers: 2, maxPlayers: 99 },
  { id: 'jeu-sans-profil', minPlayers: 6, maxPlayers: 6 },
]

/** Mardi 17 novembre 2026, 5 h à Paris : le creux de la nuit. */
const NIGHT = Date.parse('2026-11-17T04:00:00Z')
/** Samedi 21 novembre 2026, 22 h à Paris : le plein de la soirée. */
const PRIME = Date.parse('2026-11-21T21:00:00Z')

const liveAt = (now: number, level: AmbientLevel, games: readonly AmbientGame[] = GAMES) =>
  ambientLiveGames(ambientTables(now, { level, games }, 0), now)

describe('ambientTables — une table au moins, à toute heure', () => {
  it.each<AmbientLevel>(['calm', 'lively'])('niveau %s : jamais zéro partie en cours sur trois jours', (level) => {
    for (let now = NIGHT; now < NIGHT + 3 * 24 * 60 * MIN; now += MIN / 2) {
      if (liveAt(now, level).length === 0) throw new Error(`aucune table à ${new Date(now).toISOString()}`)
    }
  })

  it('au creux de la nuit, niveau discret : une table, deux le temps d’un relais', () => {
    const counts = new Set<number>()
    for (let now = NIGHT; now < NIGHT + 3 * 60 * MIN; now += MIN) counts.add(liveAt(now, 'calm').length)

    expect([...counts].sort()).toEqual([1, 2])
  })

  it('le soir il y a plus de monde que la nuit, et « animé » plus que « discret »', () => {
    const mean = (from: number, level: AmbientLevel) => {
      let sum = 0
      for (let i = 0; i < 180; i++) sum += liveAt(from + i * MIN, level).length
      return sum / 180
    }

    expect(mean(PRIME, 'calm')).toBeGreaterThan(mean(NIGHT, 'calm') + 0.5)
    expect(mean(PRIME, 'lively')).toBeGreaterThan(mean(PRIME, 'calm') + 0.5)
  })
})

describe('ambientTables — déterminisme', () => {
  it('même instant, même niveau, mêmes jeux : mêmes tables', () => {
    expect(ambientTables(PRIME, { level: 'lively', games: GAMES })).toEqual(
      ambientTables(PRIME, { level: 'lively', games: GAMES })
    )
  })

  it('passer à « animé » ajoute des tables sans toucher à celles du niveau discret', () => {
    for (let now = PRIME; now < PRIME + 120 * MIN; now += 7 * MIN) {
      const calm = ambientTables(now, { level: 'calm', games: GAMES })
      const lively = ambientTables(now, { level: 'lively', games: GAMES })

      for (const table of calm) expect(lively).toContainEqual(table)
    }
  })

  it('cacher un autre jeu ne change pas le jeu d’une table affichée', () => {
    const shown = liveAt(PRIME, 'lively')
    const kept = new Set(shown.map((table) => table.gameId))
    const without = GAMES.filter((game) => kept.has(game.id))

    expect(without.length).toBeLessThan(GAMES.length)
    expect(liveAt(PRIME, 'lively', without)).toEqual(shown)
  })

  it('sans aucun jeu proposé : aucune table', () => {
    expect(ambientTables(PRIME, { level: 'lively', games: [] })).toEqual([])
  })
})

describe('ambientTables — des tables plausibles', () => {
  const tables = Array.from({ length: 24 }, (_, hour) =>
    ambientTables(NIGHT + hour * 60 * MIN, { level: 'lively', games: GAMES })
  ).flat()

  it('assez de tables pour que les contrôles suivants aient un sens', () => {
    expect(tables.length).toBeGreaterThan(100)
    expect(new Set(tables.map((table) => table.gameId)).size).toBe(GAMES.length)
  })

  it('effectif dans les bornes du jeu, jamais une table d’un seul joueur', () => {
    for (const table of tables) {
      const game = GAMES.find((g) => g.id === table.gameId)!

      expect(table.playerCount).toBeGreaterThanOrEqual(Math.max(2, game.minPlayers))
      expect(table.playerCount).toBeLessThanOrEqual(game.maxPlayers)
      expect(Number.isInteger(table.playerCount)).toBe(true)
    }
  })

  it('ouverte, puis lancée, puis relancée, puis fermée : dans cet ordre', () => {
    for (const table of tables) {
      expect(table.launches.length).toBeGreaterThanOrEqual(1)
      expect(table.launches[0]).toBeGreaterThan(table.openedAt)
      expect(table.launches.at(-1)!).toBeLessThan(table.closesAt)
      expect([...table.launches].sort((a, b) => a - b)).toEqual(table.launches)
      // Une tablée ne dure pas des heures : au plus un bloc de voie.
      expect(table.closesAt - table.openedAt).toBeLessThan(61 * MIN)
    }
  })

  it('des tables fermées et des tables ouvertes à tous', () => {
    const closed = tables.filter((table) => table.isPrivate).length

    expect(closed).toBeGreaterThan(tables.length * 0.4)
    expect(closed).toBeLessThan(tables.length * 0.8)
  })
})

describe('ce que le guichet reçoit', () => {
  const tables = ambientTables(PRIME, { level: 'lively', games: GAMES })

  it('parties en cours : identifiants de la forme de ceux de la base, tous différents', () => {
    const live = ambientLiveGames(tables, PRIME)

    expect(live.length).toBeGreaterThan(0)
    for (const item of live) expect(item.id).toMatch(/^c[0-9a-z]{24}$/)
    expect(new Set(live.map((item) => item.id)).size).toBe(live.length)
  })

  it('parties en cours : la plus fraîche en tête', () => {
    const ages = ambientLiveGames(tables, PRIME).map((item) => item.openedAgoMinutes)

    expect(ages.length).toBeGreaterThan(1)
    expect(ages).toEqual([...ages].sort((a, b) => a - b))
  })

  it('parties en cours : l’âge se compte depuis l’ouverture de la table', () => {
    const [table] = tables.filter((t) => t.launches[0] <= PRIME && PRIME < t.closesAt)
    const item = ambientLiveGames([table], PRIME)[0]

    expect(item).toMatchObject({
      gameId: table.gameId,
      playerCount: table.playerCount,
      isPrivate: table.isPrivate,
      openedAgoMinutes: Math.floor((PRIME - table.openedAt) / MIN),
    })
  })

  it('une table ouverte mais pas encore lancée n’est pas une partie en cours', () => {
    const [table] = tables
    const beforeLaunch = (table.openedAt + table.launches[0]) / 2

    expect(ambientLiveGames([table], beforeLaunch)).toEqual([])
    expect(ambientLiveGames([table], table.closesAt)).toEqual([])
  })

  it('derniers lancements : deux au plus par table, le plus frais en tête, rien du futur', () => {
    const launches = ambientRecentLaunches(tables, PRIME)
    const expected = tables
      .map((table) => table.launches.filter((at) => at <= PRIME).length)
      .reduce((sum, done) => sum + Math.min(2, done), 0)

    expect(launches).toHaveLength(expected)
    expect(expected).toBeGreaterThan(tables.length)
    expect(launches.map((l) => l.startedAgoMinutes)).toEqual(
      [...launches.map((l) => l.startedAgoMinutes)].sort((a, b) => a - b)
    )
    expect(new Set(launches.map((l) => l.id)).size).toBe(launches.length)
  })

  it('derniers lancements : une tablée qui enchaîne les revanches ne montre que ses deux dernières', () => {
    const table: AmbientTable = {
      seed: 42,
      gameId: 'quiz',
      playerCount: 4,
      isPrivate: false,
      openedAt: PRIME,
      launches: [2, 9, 17, 25].map((minutes) => PRIME + minutes * MIN),
      closesAt: PRIME + 33 * MIN,
    }
    const at = table.launches[3]
    const [latest, previous, ...rest] = ambientRecentLaunches([table], at)

    expect(rest).toEqual([])
    expect(latest.startedAgoMinutes).toBe(0)
    expect(previous.startedAgoMinutes).toBe(Math.floor((at - table.launches[2]) / MIN))
    // Un lancement garde sa clé tant qu'il est affiché.
    expect(ambientRecentLaunches([table], at + MIN / 2).map((l) => l.id)).toEqual([latest.id, previous.id])
  })

  it('derniers lancements : une table fermée ne livre pas son effectif', () => {
    const launches = ambientRecentLaunches(tables, PRIME)

    expect(launches.some((l) => l.isPrivate)).toBe(true)
    for (const launch of launches) {
      if (launch.isPrivate) expect(launch.playerCount).toBeNull()
      else expect(launch.playerCount).toBeGreaterThanOrEqual(2)
    }
  })

  it('joueurs en ligne : les assis, plus quelques visiteurs qui regardent', () => {
    const seated = tables
      .filter((table) => table.openedAt <= PRIME && PRIME < table.closesAt)
      .reduce((sum, table) => sum + table.playerCount, 0)

    const players = ambientPlayers(tables, PRIME, 'lively')
    expect(players).toBeGreaterThanOrEqual(seated + 1)
    expect(players).toBeLessThanOrEqual(seated + 4)

    const calm = ambientPlayers(tables, PRIME, 'calm')
    expect(calm).toBeGreaterThanOrEqual(seated)
    expect(calm).toBeLessThanOrEqual(seated + 2)
  })
})

describe('mergeLiveGames', () => {
  const real = {
    liveGames: [
      { id: 'room-pub', gameId: 'quiz', isPrivate: false, playerCount: 3, openedAgoMinutes: 4 },
      { id: 'private-1', gameId: 'president', isPrivate: true, playerCount: 5, openedAgoMinutes: 9 },
    ],
    liveGamesTotal: 7,
  }

  it('rien de simulé : le réel ressort tel quel', () => {
    expect(mergeLiveGames(real, [])).toBe(real)
  })

  it('la plus fraîche en tête, une vraie avant une simulée du même âge, total additionné', () => {
    const merged = mergeLiveGames(real, [
      { id: 'sim-a', gameId: 'blackjack', isPrivate: false, playerCount: 2, openedAgoMinutes: 4 },
      { id: 'sim-b', gameId: 'loup-garou', isPrivate: false, playerCount: 6, openedAgoMinutes: 1 },
    ])

    expect(merged.liveGames.map((item) => item.id)).toEqual(['sim-b', 'room-pub', 'sim-a', 'private-3'])
    expect(merged.liveGamesTotal).toBe(9)
  })

  it('les tables fermées reçoivent une clé unique sur la liste entière', () => {
    const merged = mergeLiveGames(real, [
      { id: 'sim-x', gameId: 'quiz', isPrivate: true, playerCount: 4, openedAgoMinutes: 2 },
      { id: 'sim-y', gameId: 'quiz', isPrivate: true, playerCount: 4, openedAgoMinutes: 30 },
    ])
    const ids = merged.liveGames.map((item) => item.id)

    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.filter((id) => id.startsWith('private-'))).toHaveLength(3)
    expect(ids).not.toContain('sim-x')
  })
})

describe('mergeRecentLaunches', () => {
  const launch = (id: string, startedAgoMinutes: number) => ({
    id,
    gameId: 'quiz',
    isPrivate: false,
    playerCount: 3,
    startedAgoMinutes,
  })

  it('le plus frais en tête, borné, le vrai devant à âge égal', () => {
    const merged = mergeRecentLaunches(
      [launch('real-1', 5), launch('real-2', 200)],
      [launch('sim-1', 1), launch('sim-2', 5), launch('sim-3', 40)],
      4
    )

    expect(merged.map((l) => l.id)).toEqual(['sim-1', 'real-1', 'sim-2', 'sim-3'])
  })

  it('rien de simulé : la liste réelle, recopiée', () => {
    const real = [launch('real-1', 5)]

    expect(mergeRecentLaunches(real, [], 10)).toEqual(real)
  })
})
