import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { PAWN_CATALOG } from '../catalog'
import { PAWN_FACES, PAWN_GESTURES } from '../expressions'
import { DEFAULT_PAWN_LOOK, type PawnLook } from '../look'
import { pieceArt, shapeArt, type PawnStyle } from './art'
import { CODED_BASES } from './bases'
import { faceSpot, outlineOf, withoutFace } from './face-spots'
import { FINISHES } from './finishes'
import { hasOwnFace, loadPawnArt, pawnArtKey, pawnArtState, pawnDataUri, pawnSvg, pawnTop } from './index'
import { fitScale, placeHat } from './pose'

const ids = (slot: keyof typeof PAWN_CATALOG) => PAWN_CATALOG[slot].map((p) => p.id)
const STYLES = ids('style') as PawnStyle[]
const SHAPES = ids('shape')
const DRESSED: Pick<PawnLook, 'hat' | 'acc'> = { hat: 'melon', acc: 'noeud' }

/* Seul fichier de test qui charge les dessins : les autres voient des pions en attente. */
beforeAll(async () => {
  await Promise.all(STYLES.flatMap((style) => SHAPES.map((shape) => loadPawnArt(pawnArtKey({ ...DEFAULT_PAWN_LOOK, ...DRESSED, style, shape })))))
})

const expectWellFormed = (svg: string, label: string, viewBox = '0 -12 100 142') => {
  expect(svg.startsWith('<svg'), label).toBe(true)
  expect(svg.endsWith('</svg>'), label).toBe(true)
  expect(svg, label).toContain(`viewBox="${viewBox}"`)
  for (const bad of ['NaN', 'undefined', 'Infinity', '[object']) expect(svg.includes(bad), `${label} contient ${bad}`).toBe(false)
  const open: string[] = []
  for (const [, close, name, self] of svg.matchAll(/<(\/?)([a-zA-Z]+)[^>]*?(\/?)>/g)) {
    if (close) expect(open.pop(), label).toBe(name)
    else if (!self) open.push(name)
  }
  expect(open, label).toEqual([])
  const defined = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])
  expect(new Set(defined).size, `${label} : identifiant en double`).toBe(defined.length)
  for (const [, a, b] of svg.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)) expect(defined, label).toContain(a ?? b)
}

describe('couverture du rendu', () => {
  it('chaque pièce rendue du catalogue a son dessin dans les trois styles', () => {
    for (const style of STYLES) {
      for (const id of SHAPES) expect(shapeArt(style, id), `${style} ${id}`).not.toBeNull()
      for (const id of ids('hat')) if (id !== 'none') expect(pieceArt(style, 'coiffes', id), `${style} ${id}`).not.toBeNull()
      for (const id of ids('acc')) if (id !== 'none') expect(pieceArt(style, 'accessoires', id === 'lei' ? 'fleur1' : id), `${style} ${id}`).not.toBeNull()
      expect(pieceArt(style, 'accessoires', 'coussin')).not.toBeNull()
    }
    expect(Object.keys(FINISHES)).toEqual(ids('finish'))
    expect([...CODED_BASES, 'coussin'].sort()).toEqual([...ids('base')].sort())
  })
})

describe('pawnSvg', () => {
  it.each(STYLES)('%s : chaque forme avec chaque finition, coiffe, accessoire et socle, SVG bien formé', (style) => {
    for (const shape of SHAPES) {
      const look: PawnLook = { ...DEFAULT_PAWN_LOOK, style, shape }
      ids('finish').forEach((finish, i) => {
        const hat = ids('hat')[i % 12]
        const base = ids('base')[i % 9]
        expectWellFormed(pawnSvg({ ...look, finish, hat, base }, { counter: 12 }), `${style} ${shape} ${finish} ${hat} ${base}`)
      })
      for (const hat of ids('hat')) expectWellFormed(pawnSvg({ ...look, hat }), `${style} ${shape} ${hat}`)
      for (const acc of ids('acc')) expectWellFormed(pawnSvg({ ...look, acc, hat: 'hautforme' }), `${style} ${shape} ${acc}`)
    }
  })

  it('les trois styles donnent trois dessins', () => {
    for (const shape of SHAPES) {
      expect(new Set(STYLES.map((style) => pawnSvg({ ...DEFAULT_PAWN_LOOK, style, shape }))).size, shape).toBe(3)
    }
  })

  it('ids inconnus, ou pion enregistré avant les styles : repli sans planter', () => {
    const inconnus = { style: 'constructor', shape: 'toString', finish: 'x', hat: '__proto__', acc: 'hasOwnProperty', base: 'x', trail: 'x', win: 'x' }
    expect(pawnSvg(inconnus)).toBe(pawnSvg(DEFAULT_PAWN_LOOK))
    const { style: _, ...ancien } = { ...DEFAULT_PAWN_LOOK, shape: 'loup' }
    expect(pawnSvg(ancien as PawnLook)).toBe(pawnSvg({ ...DEFAULT_PAWN_LOOK, shape: 'loup' }))
  })

  it('un pion coiffé tient dans le cadre', () => {
    for (const style of STYLES) {
      for (const shape of SHAPES) {
        const { b: box, p: anchors } = shapeArt(style, shape)!
        for (const id of ids('hat').filter((hat) => hat !== 'none')) {
          const hat = placeHat(id, pieceArt(style, 'coiffes', id)!, anchors)
          const k = fitScale(box, [hat])
          const top = 113.6 - (113.6 - hat.y + hat.art.h * hat.k) * k
          expect(k, `${style} ${shape} ${id}`).toBeGreaterThan(0.7)
          expect(top, `${style} ${shape} ${id}`).toBeGreaterThan(-12)
        }
      }
    }
  })

  it('socle certifié : compteur gravé, 0 par défaut', () => {
    const look = { ...DEFAULT_PAWN_LOOK, base: 'certifie' }
    expect(pawnSvg(look)).toContain('>0 VICTOIRE<')
    expect(pawnSvg(look, { counter: 1 })).toContain('>1 VICTOIRE<')
    expect(pawnSvg(look, { counter: 42 })).toContain('>42 VICTOIRES<')
    expect(pawnSvg(look, { counter: Number.NaN })).toContain('>0 VICTOIRE<')
  })

  it('reducedMotion coupe l’animation de la finition holographique', () => {
    for (const style of STYLES) {
      const look = { ...DEFAULT_PAWN_LOOK, style, finish: 'holo' }
      expect(pawnSvg(look)).toContain('<animateTransform')
      expect(pawnSvg(look, { reducedMotion: true })).not.toContain('<animateTransform')
    }
  })

  it('dessin en route : le socle seul ; dessin manqué : une silhouette à la bonne couleur', () => {
    const look = { ...DEFAULT_PAWN_LOOK, ...DRESSED, finish: 'rouge' }
    const waiting = pawnSvg(look, { state: 'waiting' })
    const failed = pawnSvg(look, { state: 'failed' })
    expectWellFormed(waiting, 'waiting')
    expectWellFormed(failed, 'failed')
    expect(waiting).not.toContain('#c8323c')
    expect(failed).toContain('#c8323c')
    expect(failed.length).toBeLessThan(pawnSvg(look).length / 2)
  })
})

describe('têtes et gestes', () => {
  const bare = (style: PawnStyle, shape: string): PawnLook => ({ ...DEFAULT_PAWN_LOOK, style, shape })

  it('chaque forme a la place d’un visage et des épaules, dans les trois styles', () => {
    for (const style of STYLES) {
      for (const id of SHAPES) {
        const spot = faceSpot(style, id)!
        const [left, top, right, bottom] = shapeArt(style, id)!.b
        const [x, y] = spot.at
        const [shoulder, from, to] = spot.arms
        expect(x > left && x < right && y > top && y < bottom, `${style} ${id} : yeux sur le corps`).toBe(true)
        expect(from < to && from > left - 2 && to < right + 2 && shoulder > top && shoulder < bottom, `${style} ${id} : épaules`).toBe(true)
      }
    }
    expect(faceSpot('bois', 'toString')).toBeNull()
  })

  it.each(STYLES)('%s : chaque forme avec chaque tête et chaque geste, SVG bien formé', (style) => {
    for (const shape of SHAPES) {
      const drawn = PAWN_FACES.map((face, i) => {
        const gesture = PAWN_GESTURES[i % PAWN_GESTURES.length]
        expectWellFormed(pawnSvg({ ...bare(style, shape), ...DRESSED }, { face, gesture, frame: 'pose' }), `${style} ${shape} ${face} ${gesture}`, '-40 -46 180 176')
        return pawnSvg(bare(style, shape), { face })
      })
      expect(new Set([pawnSvg(bare(style, shape)), ...drawn]).size, `${style} ${shape}`).toBe(PAWN_FACES.length + 1)
    }
  })

  it('au dessin animé, l’ancien visage s’en va vraiment', () => {
    for (const id of SHAPES) {
      const shape = shapeArt('dessin', id)!
      const spot = faceSpot('dessin', id)!
      const parts = shape.t!.split(/(?=M)/)
      expect(spot.ink!.every((i) => i < parts.length), id).toBe(true)
      expect(outlineOf(shape, spot.skin!), id).toMatch(/^M/)
      const blank = withoutFace(shape, spot)
      expect(blank.t!.split(/(?=M)/)).toHaveLength(parts.length - spot.ink!.length)
      expect(blank.a).toHaveLength(shape.a.length + 1)
      expect(shapeArt('dessin', id), `${id} : le dessin d’origine reste intact`).toBe(shape)
    }
  })

  it('en émail et en bois, seuls quatre pions ont un visage quand ils se taisent', () => {
    for (const style of ['email', 'bois'] as const) expect(SHAPES.filter((id) => hasOwnFace(style, id)).sort(), style).toEqual(style === 'email' ? ['alien', 'joker', 'loup', 'valet'] : ['loup', 'valet'])
    expect(SHAPES.every((id) => hasOwnFace('dessin', id))).toBe(true)
  })

  it('le cadre « tete » est un carré autour des yeux', () => {
    for (const style of STYLES) {
      for (const id of SHAPES) {
        const [x, y, width, height] = /viewBox="([^"]+)"/.exec(pawnSvg(bare(style, id), { face: 'clin', frame: 'tete' }))![1].split(' ').map(Number)
        const [ex, ey] = faceSpot(style, id)!.at
        expect(width).toBe(height)
        expect(ex > x && ex < x + width && ey > y && ey < y + height, `${style} ${id}`).toBe(true)
      }
    }
  })

  it('le haut du pion monte avec sa coiffe, sans sortir du cadre', () => {
    for (const style of STYLES) {
      for (const id of SHAPES) {
        const bareTop = pawnTop(bare(style, id))
        const hatTop = pawnTop({ ...bare(style, id), hat: 'melon' })
        // La lune du loup dépasse son chapeau.
        expect(hatTop, `${style} ${id}`).toBeLessThanOrEqual(bareTop)
        expect(hatTop, `${style} ${id}`).toBeGreaterThan(-12)
      }
    }
  })
})

describe('chargement des dessins', () => {
  afterEach(() => {
    vi.doUnmock('./art/dessin/coiffes.json')
    vi.doUnmock('./art/dessin/loup.json')
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  /** Un module neuf, sans aucun dessin en mémoire. */
  const fresh = async () => {
    vi.resetModules()
    return import('./art')
  }

  it('un look ne demande que ses propres fichiers', () => {
    expect(pawnArtKey(DEFAULT_PAWN_LOOK)).toBe('dessin/pion')
    expect(pawnArtKey({ ...DEFAULT_PAWN_LOOK, style: 'bois', shape: 'roi', ...DRESSED })).toBe('bois/roi bois/coiffes bois/accessoires')
    expect(pawnArtKey({ ...DEFAULT_PAWN_LOOK, style: 'email', base: 'coussin' })).toBe('email/pion email/accessoires')
  })

  it('en attente, puis prêt ; chaque arrivée prévient les écouteurs', async () => {
    vi.stubGlobal('window', { addEventListener: vi.fn(), removeEventListener: vi.fn() })
    const art = await fresh()
    const key = pawnArtKey({ ...DEFAULT_PAWN_LOOK, hat: 'melon' })
    const listener = vi.fn()
    const unsubscribe = art.subscribePawnArt(listener)
    expect(art.pawnArtState(key)).toBe('waiting')
    await art.loadPawnArt(key)
    expect(art.pawnArtState(key)).toBe('ready')
    expect(listener).toHaveBeenCalledTimes(2)
    await art.loadPawnArt(key)
    expect(listener).toHaveBeenCalledTimes(2)
    unsubscribe()
    expect(window.removeEventListener).toHaveBeenCalledTimes(1)
  })

  it('forme manquée : retentée au retour du réseau, sans repasser par « en attente »', async () => {
    let online = () => {}
    vi.stubGlobal('window', { addEventListener: (_: string, retry: () => void) => (online = retry), removeEventListener: vi.fn() })
    const art = await fresh()
    let broken = true
    vi.doMock('./art/dessin/loup.json', () => {
      if (broken) throw new Error('Loading chunk failed')
      return { default: { s: 'M0 0z' } }
    })
    const key = pawnArtKey({ ...DEFAULT_PAWN_LOOK, shape: 'loup' })
    art.subscribePawnArt(() => {})
    await art.loadPawnArt(key)
    expect(art.pawnArtState(key)).toBe('failed')
    broken = false
    online()
    expect(art.pawnArtState(key)).toBe('failed')
    await art.loadPawnArt(key)
    expect(art.pawnArtState(key)).toBe('ready')
  })

  it('coiffe manquée : le pion s’affiche sans elle', async () => {
    const art = await fresh()
    vi.doMock('./art/dessin/coiffes.json', () => {
      throw new Error('Loading chunk failed')
    })
    const key = pawnArtKey({ ...DEFAULT_PAWN_LOOK, hat: 'melon' })
    await art.loadPawnArt(key)
    expect(art.pawnArtState(key)).toBe('partial')
  })
})

describe('pawnDataUri', () => {
  it('data URI encodé, même chaîne pour le même look', () => {
    const look: PawnLook = { ...DEFAULT_PAWN_LOOK, shape: 'loup', finish: 'or', hat: 'beret' }
    const a = pawnDataUri(look)
    expect(a.startsWith('data:image/svg+xml;charset=utf-8,%3Csvg')).toBe(true)
    expect(a).not.toMatch(/[#<>"]/)
    expect(decodeURIComponent(a.slice(a.indexOf(',') + 1))).toBe(pawnSvg(look))
    expect(pawnDataUri({ ...look })).toBe(a)
  })

  it('les emplacements non dessinés (traînée, victoire) partagent l’image', () => {
    expect(pawnDataUri({ ...DEFAULT_PAWN_LOOK, trail: 'bulles', win: 'toupie' })).toBe(pawnDataUri(DEFAULT_PAWN_LOOK))
  })

  it('le style, l’état, le compteur et reducedMotion sont dans la clé du cache', () => {
    const look = { ...DEFAULT_PAWN_LOOK, base: 'certifie', finish: 'holo' }
    expect(pawnArtState(pawnArtKey(look))).toBe('ready')
    expect(pawnDataUri(look, { state: 'waiting' })).not.toBe(pawnDataUri(look))
    expect(pawnDataUri({ ...look, style: 'bois' })).not.toBe(pawnDataUri(look))
    expect(pawnDataUri(look, { counter: 3 })).not.toBe(pawnDataUri(look, { counter: 4 }))
    expect(pawnDataUri(look, { reducedMotion: true })).not.toBe(pawnDataUri(look))
  })

  it('la tête, le geste et le cadre aussi', () => {
    const uris = [{}, { face: 'rire' }, { face: 'fier' }, { face: 'rire', gesture: 'hourra' }, { face: 'rire', gesture: 'hourra', frame: 'pose' }, { face: 'rire', frame: 'tete' }] as const
    expect(new Set(uris.map((opts) => pawnDataUri(DEFAULT_PAWN_LOOK, opts))).size).toBe(uris.length)
  })

  it('cache borné : un look évincé est recalculé à l’identique', () => {
    const look = { ...DEFAULT_PAWN_LOOK, base: 'certifie' }
    const uri = pawnDataUri(look, { counter: 100000 })
    for (let i = 0; i < 450; i++) pawnDataUri(look, { counter: i })
    expect(pawnDataUri(look, { counter: 100000 })).toBe(uri)
  })
})
