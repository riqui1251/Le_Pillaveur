import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Le décompte de La Rafale en ligne vit au serveur : la graine de la partie, les mesures des autres
 * et la mèche de la patate n'en sortent jamais. Les écrans (téléphone, TV, vignettes du tutoriel) ne
 * connaissent que la vue ; on suit donc tout ce que leurs imports emportent au navigateur (les
 * `import type` s'effacent à la compilation et ne comptent pas).
 */

const SRC = resolve(fileURLToPath(new URL('../../', import.meta.url)))
const ENTRIES = [
  'components/online/RafaleOnline.tsx',
  'components/tv/TvRafale.tsx',
  'components/online/rafale/tutorial-previews.tsx',
]
const SERVER_ONLY = [
  'lib/rafale/server-adapter.ts',
  'lib/rafale/online-adapter.ts',
  'lib/rafale/online-launch.ts',
  'lib/rafale/match-outcomes.ts',
  'lib/rafale/table-rounds.ts',
  'lib/rafale/run-server.ts',
  'lib/rafale/leaderboard-server.ts',
  'lib/online/game-adapters.ts',
  'lib/prisma.ts',
]

function resolveSpecifier(fromFile: string, spec: string): string | null {
  const base = spec.startsWith('@/') ? join(SRC, spec.slice(2)) : spec.startsWith('.') ? join(dirname(fromFile), spec) : null
  if (!base) return null
  const files = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((suffix) => base + suffix)
  return files.find((file) => /\.tsx?$/.test(file) && existsSync(file) && statSync(file).isFile()) ?? null
}

/** Ce qui part dans le morceau JavaScript : ni `import type`, ni des accolades toutes `type`. */
function valueSpecifiers(source: string): string[] {
  const specs: string[] = []
  const statement = /^[ \t]*(?:import|export)\s+(type\s+)?((?:(?!\n[ \t]*(?:import|export)\b)[^'"])*?)\s*from\s*['"]([^'"]+)['"]/gm
  for (const [, typeOnly, clause, spec] of source.matchAll(statement)) {
    const names = clause.trim().match(/^\{([\s\S]*)\}$/)?.[1].split(',').map((name) => name.trim()).filter(Boolean) ?? []
    const erased = typeOnly || (names.length > 0 && names.every((name) => name.startsWith('type ')))
    if (!erased) specs.push(spec)
  }
  for (const [, spec] of source.matchAll(/^[ \t]*import\s+['"]([^'"]+)['"]/gm)) specs.push(spec)
  for (const [, spec] of source.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)) specs.push(spec)
  return specs
}

function reachableFrom(entry: string): string[] {
  const seen = new Set<string>()
  const stack = [join(SRC, entry)]
  for (let file = stack.pop(); file; file = stack.pop()) {
    if (seen.has(file)) continue
    seen.add(file)
    for (const spec of valueSpecifiers(readFileSync(file, 'utf8'))) {
      const target = resolveSpecifier(file, spec)
      if (target) stack.push(target)
    }
  }
  return [...seen].map((file) => relative(SRC, file).split(sep).join('/'))
}

describe('La Rafale en ligne : le décompte reste au serveur', () => {
  it.each(ENTRIES)('%s', (entry) => {
    const reached = reachableFrom(entry)
    expect(reached.filter((file) => SERVER_ONLY.includes(file))).toEqual([])
    // Le relevé a bien suivi le graphe.
    expect(reached).toContain('components/pawns/PlayerPawn.tsx')
  })

  it('les fichiers gardés existent', () => {
    expect(SERVER_ONLY.filter((file) => !existsSync(join(SRC, file)))).toEqual([])
  })

  it('le relevé ignore les imports de type et suit les autres', () => {
    const source = [
      "import type { A } from './a'",
      "import { type B, type C } from './b'",
      "import { type D, e } from './c'",
      "export type { F } from './f'",
      "import g from '@/g'",
      "import './h'",
      "const i = () => import('./i')",
    ].join('\n')
    expect(valueSpecifiers(source)).toEqual(['./c', '@/g', './h', './i'])
  })
})
