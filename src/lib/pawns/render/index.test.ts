import { describe, expect, it } from 'vitest'
import { PAWN_CATALOG } from '../catalog'
import { DEFAULT_PAWN_LOOK, type PawnLook } from '../look'
import { FINISH_COLORS, HATS, FACES } from './engine'
import { PAWN_SHAPES } from './shapes'
import { pawnDataUri, pawnSvg } from './index'

const FINISHES = ['ivoire', 'encre', 'bois', 'argent', 'neon', 'verre', 'marbre', 'velours', 'holo', 'feutre', 'maison']
const HAT_SAMPLE = ['none', 'pointu', 'aureole', 'couronne', 'melon', 'hautforme']
const ACC_SAMPLE = ['none', 'noeud', 'lunettes', 'moustache', 'lei', 'medaille', 'masque', 'monocle']
const BASE_SAMPLE = ['bois', 'jeton', 'marbre', 'certifie', 'coussin', 'staff']

const expectWellFormed = (svg: string, label: string) => {
  expect(svg.startsWith('<svg'), label).toBe(true)
  expect(svg.endsWith('</svg>'), label).toBe(true)
  expect(svg, label).toContain('viewBox="0 -12 100 142"')
  for (const bad of ['NaN', 'undefined', 'Infinity', '[object']) expect(svg.includes(bad), `${label} contient ${bad}`).toBe(false)
}

describe('couverture du rendu', () => {
  it('chaque pièce rendue du catalogue a son dessin', () => {
    for (const p of PAWN_CATALOG.shape) expect(PAWN_SHAPES[p.id], p.id).toBeDefined()
    for (const p of PAWN_CATALOG.finish) expect(FINISH_COLORS[p.id], p.id).toBeDefined()
    for (const p of PAWN_CATALOG.hat) if (p.id !== 'none') expect(HATS[p.id], p.id).toBeDefined()
    for (const p of PAWN_CATALOG.acc) {
      if (p.id === 'none' || p.id === 'noeud' || p.id === 'lei' || p.id === 'medaille') continue
      expect(FACES[p.id], p.id).toBeDefined()
    }
  })
})

describe('pawnSvg', () => {
  it('chaque forme × échantillon de finitions, coiffes, accessoires et socles : SVG bien formé', () => {
    let n = 0
    for (const shape of PAWN_CATALOG.shape.map((p) => p.id)) {
      FINISHES.forEach((finish, i) => {
        for (const [j, hat] of HAT_SAMPLE.entries()) {
          const acc = ACC_SAMPLE[(i + j) % ACC_SAMPLE.length]
          const base = BASE_SAMPLE[(i * 2 + j) % BASE_SAMPLE.length]
          const look: PawnLook = { ...DEFAULT_PAWN_LOOK, shape, finish, hat, acc, base }
          expectWellFormed(pawnSvg(look, { counter: 12 }), JSON.stringify(look))
          n++
        }
      })
      for (const acc of PAWN_CATALOG.acc) expectWellFormed(pawnSvg({ ...DEFAULT_PAWN_LOOK, shape, acc: acc.id }), `${shape} ${acc.id}`)
      for (const base of PAWN_CATALOG.base) expectWellFormed(pawnSvg({ ...DEFAULT_PAWN_LOOK, shape, base: base.id }), `${shape} ${base.id}`)
    }
    expect(n).toBe(22 * FINISHES.length * HAT_SAMPLE.length)
  })

  it('ids inconnus : repli sans planter (pion, ivoire, sans coiffe ni accessoire)', () => {
    const svg = pawnSvg({ shape: 'constructor', finish: 'toString', hat: '__proto__', acc: 'hasOwnProperty', base: 'x', trail: 'x', win: 'x' })
    expectWellFormed(svg, 'inconnus')
    expect(svg.replace(/pw[0-9a-z]+-/g, '')).toBe(pawnSvg(DEFAULT_PAWN_LOOK).replace(/pw[0-9a-z]+-/g, ''))
  })

  it('deux appels n’ont pas les mêmes identifiants internes', () => {
    const ids = (svg: string) => [...svg.matchAll(/id="([^"]+)"/g)].map((m) => m[1])
    const a = ids(pawnSvg(DEFAULT_PAWN_LOOK))
    const b = ids(pawnSvg(DEFAULT_PAWN_LOOK))
    expect(a.length).toBeGreaterThan(5)
    expect(a.filter((id) => b.includes(id))).toEqual([])
    expect(new Set(a).size).toBe(a.length)
  })

  it('toute référence url(#…) pointe vers un id défini dans le même SVG', () => {
    for (const shape of PAWN_CATALOG.shape.map((p) => p.id)) {
      for (const look of [
        { ...DEFAULT_PAWN_LOOK, shape, finish: 'maison', hat: 'pointu', acc: 'masque', base: 'marbre' },
        { ...DEFAULT_PAWN_LOOK, shape, finish: 'neon', hat: 'cornes', acc: 'noeud', base: 'plateau' },
        { ...DEFAULT_PAWN_LOOK, shape, finish: 'holo', hat: 'melon', acc: 'lei', base: 'coussin' },
      ]) {
        const svg = pawnSvg(look)
        const defined = new Set([...svg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]))
        for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) expect(defined.has(m[1]), `${shape} ${m[1]}`).toBe(true)
      }
    }
  })

  it('socle certifié : compteur gravé, 0 par défaut', () => {
    const look = { ...DEFAULT_PAWN_LOOK, base: 'certifie' }
    expect(pawnSvg(look)).toContain('>0 VICTOIRES<')
    expect(pawnSvg(look, { counter: 42 })).toContain('>42 VICTOIRES<')
    expect(pawnSvg(look, { counter: Number.NaN })).toContain('>0 VICTOIRES<')
  })

  it('reducedMotion coupe l’animation de la finition holographique', () => {
    for (const shape of ['pion', 'cavalier']) {
      const look = { ...DEFAULT_PAWN_LOOK, shape, finish: 'holo' }
      expect(pawnSvg(look)).toContain('<animateTransform')
      expect(pawnSvg(look, { reducedMotion: true })).not.toContain('<animateTransform')
    }
  })

  it('silhouette fusionnée (clipPath + masque + dégradé userSpaceOnUse) pour les pions redessinés', () => {
    for (const shape of ['cavalier', 'loup', 'valet', 'dealer', 'as']) {
      const svg = pawnSvg({ ...DEFAULT_PAWN_LOOK, shape })
      expect(svg, shape).toMatch(/<clipPath id="[^"]+cp">/)
      expect(svg, shape).toMatch(/<mask id="[^"]+mo"/)
      expect(svg, shape).toMatch(/<linearGradient id="[^"]+fm" gradientUnits="userSpaceOnUse"/)
    }
    expect(pawnSvg(DEFAULT_PAWN_LOOK)).not.toContain('<mask')
  })
})

describe('pawnDataUri', () => {
  it('data URI encodé, même chaîne pour le même look', () => {
    const look: PawnLook = { ...DEFAULT_PAWN_LOOK, shape: 'loup', finish: 'or', hat: 'beret' }
    const a = pawnDataUri(look)
    expect(a.startsWith('data:image/svg+xml;charset=utf-8,%3Csvg')).toBe(true)
    expect(decodeURIComponent(a.slice(a.indexOf(',') + 1)).endsWith('</svg>')).toBe(true)
    expect(pawnDataUri({ ...look })).toBe(a)
  })

  it('les emplacements non dessinés (traînée, victoire) partagent l’image', () => {
    expect(pawnDataUri({ ...DEFAULT_PAWN_LOOK, trail: 'bulles', win: 'toupie' })).toBe(pawnDataUri(DEFAULT_PAWN_LOOK))
  })

  it('le compteur et reducedMotion sont dans la clé du cache', () => {
    const look = { ...DEFAULT_PAWN_LOOK, base: 'certifie', finish: 'holo' }
    expect(pawnDataUri(look, { counter: 3 })).not.toBe(pawnDataUri(look, { counter: 4 }))
    expect(pawnDataUri(look, { reducedMotion: true })).not.toBe(pawnDataUri(look))
  })

  it('cache borné : un look évincé est recalculé, sans planter', () => {
    const first = { ...DEFAULT_PAWN_LOOK, base: 'certifie' }
    const uri = pawnDataUri(first, { counter: 100000 })
    for (let i = 0; i < 450; i++) pawnDataUri(first, { counter: i })
    const again = pawnDataUri(first, { counter: 100000 })
    expect(again).not.toBe(uri)
    expect(again.replace(/pw[0-9a-z]+-/g, '')).toBe(uri.replace(/pw[0-9a-z]+-/g, ''))
  })
})
