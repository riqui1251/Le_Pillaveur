import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, posix, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { mergeLiveGames, mergeRecentLaunches } from './ambient-tables'

/**
 * RÈGLE DU SITE : une table simulée ne compte nulle part. Statistiques,
 * journal des parties, classements, XP : seulement les vraies parties des
 * vrais joueurs.
 *
 * Elle tient par construction, et ce fichier en garde les deux moitiés :
 *  - la simulation n'écrit rien en base hors son propre réglage — tout ce qui
 *    compte lit la base, donc ne peut pas la voir ;
 *  - seules des routes d'AFFICHAGE la lisent (guichet, compteur « en ligne »,
 *    panneau de la Supervision), et personne ne relit ces routes pour compter.
 *
 * Un nouveau lecteur fait échouer ce test. Ne l'ajouter aux listes que s'il
 * AFFICHE ; s'il compte, classe ou enregistre, il doit lire la base.
 */

const SRC = resolve(fileURLToPath(new URL('../../', import.meta.url)))

const ENGINE = 'lib/online/ambient-tables'
const SERVER = 'lib/online/ambient-server'

/** Les trois sorties du simulé : guichet, compteur public, panneau de la Supervision. */
const LOBBIES_ROUTE = 'app/api/online/lobbies/route'
const COUNT_ROUTE = 'app/api/presence/count/route'
const ADMIN_ROUTE = 'app/api/admin/ambient-tables/route'
const DISPLAY_ROUTES = [LOBBIES_ROUTE, COUNT_ROUTE, ADMIN_ROUTE]

const LOBBIES_CACHE = 'lib/online/lobbies-cache'

type Source = { path: string; code: string; imports: string[] }

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) return sourceFiles(full)
    return /\.tsx?$/.test(name) && !name.includes('.test.') ? [full] : []
  })
}

const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g

/** `@/lib/x`, `./x` ou `../x.ts` → `lib/x`, compté depuis src ; un paquet npm → null. */
function resolveSpecifier(specifier: string, from: string): string | null {
  const target = specifier.startsWith('@/')
    ? specifier.slice(2)
    : specifier.startsWith('.')
      ? posix.join(posix.dirname(from), specifier)
      : null
  return target === null ? null : target.replace(/\.(?:tsx?|js)$/, '')
}

// Les imports se cherchent dans le source BRUT : un import mis en commentaire
// fait échouer le test à tort, ce qui vaut mieux qu'un vrai lecteur manqué.
const SOURCES: Source[] = sourceFiles(SRC).map((file) => {
  const path = relative(SRC, file).split(sep).join('/')
  const code = readFileSync(file, 'utf8')
  const imports = [...code.matchAll(SPECIFIER)].flatMap((match) => resolveSpecifier(match[1], path) ?? [])
  return { path, code, imports }
})

const importersOf = (...targets: string[]) =>
  SOURCES.filter((source) => source.imports.some((target) => targets.includes(target)))
    .map((source) => source.path)
    .sort()

function codeOf(module: string): string {
  const source = SOURCES.find((candidate) => candidate.path.replace(/\.tsx?$/, '') === module)
  if (!source) throw new Error(`module introuvable : ${module}`)
  // Sans les commentaires : ces fichiers nomment la base pour dire qu'ils n'y touchent pas.
  return source.code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
}

/** Gèle en profondeur : la moindre écriture lève (les modules sont en mode strict). */
function frozen<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    Object.values(value).forEach(frozen)
    Object.freeze(value)
  }
  return value
}

describe('une table simulée ne compte nulle part', () => {
  it('le parcours des sources voit bien les fichiers et leurs imports', () => {
    expect(SOURCES.length).toBeGreaterThan(500)
    expect(importersOf('lib/prisma').length).toBeGreaterThan(50)
  })

  it('le moteur est pur : aucun accès à la base, ni direct ni par un module importé', () => {
    const valueImports = [...codeOf(ENGINE).matchAll(/^import\s+(?!type\b)[^;]*?from\s*['"]([^'"]+)['"]/gm)].map(
      (match) => match[1]
    )

    expect(valueImports.sort()).toEqual(['@/lib/online-rng', '@/lib/paris-time'])
    expect(codeOf(ENGINE)).not.toMatch(/\bprisma\b/)
  })

  it('côté serveur, la simulation ne touche qu’à son réglage', () => {
    const touched = [...codeOf(SERVER).matchAll(/\bprisma\s*\.\s*(\w+)\s*\.\s*(\w+)/g)].map(
      (match) => `${match[1]}.${match[2]}`
    )

    expect(touched.sort()).toEqual(['siteSetting.findUnique', 'siteSetting.upsert'])
  })

  it.each(DISPLAY_ROUTES)('%s n’écrit rien elle-même en base', (route) => {
    expect(codeOf(route)).not.toMatch(/\bprisma\b/)
  })

  it('seules les routes d’affichage lisent la simulation', () => {
    expect(importersOf(ENGINE, SERVER)).toEqual([
      'app/api/admin/ambient-tables/route.ts',
      'app/api/online/lobbies/route.ts',
      'app/api/presence/count/route.ts',
      // Types du réglage, pour dessiner le panneau.
      'components/supervision/AmbientTablesPanel.tsx',
      'lib/online/ambient-server.ts',
    ])
  })

  it('personne ne relit ces routes pour en tirer un compte', () => {
    expect(importersOf(...DISPLAY_ROUTES)).toEqual([
      // Barre du site et vitrine : le compteur « en ligne », affiché tel quel.
      'app/api/me/nav/route.ts',
      'components/landing/LandingPage.tsx',
      // Type de la réponse du panneau.
      'components/supervision/AmbientTablesPanel.tsx',
    ])
  })

  it('le guichet fusionné, gardé en cache, ne ressort que par sa route', () => {
    const readers = SOURCES.filter(
      (source) => source.imports.includes(LOBBIES_CACHE) && /\breadLobbiesCached\b/.test(source.code)
    ).map((source) => source.path)

    expect(readers).toEqual([`${LOBBIES_ROUTE}.ts`])
  })

  it('les fusions laissent les vraies listes telles que la base les a rendues', () => {
    const live = frozen({
      liveGames: [
        { id: 'room-a', gameId: 'quiz', isPrivate: false, playerCount: 3, openedAgoMinutes: 12 },
        { id: 'private-0', gameId: 'president', isPrivate: true, playerCount: 5, openedAgoMinutes: 3 },
      ],
      liveGamesTotal: 2,
    })
    const launches = frozen([
      { id: 'session-a', gameId: 'quiz', isPrivate: false, playerCount: 3, startedAgoMinutes: 8 },
      { id: 'session-b', gameId: 'blackjack', isPrivate: true, playerCount: null, startedAgoMinutes: 30 },
    ])
    const liveBefore = structuredClone(live)
    const launchesBefore = structuredClone(launches)

    const mergedLive = mergeLiveGames(live, [
      { id: 'sim-a', gameId: 'loup-garou', isPrivate: true, playerCount: 6, openedAgoMinutes: 1 },
    ])
    const mergedLaunches = mergeRecentLaunches(
      launches,
      [{ id: 'sim-b', gameId: 'quiz', isPrivate: false, playerCount: 4, startedAgoMinutes: 1 }],
      10
    )

    expect(mergedLive.liveGamesTotal).toBe(3)
    expect(mergedLaunches).toHaveLength(3)
    expect(live).toEqual(liveBefore)
    expect(launches).toEqual(launchesBefore)
  })
})
