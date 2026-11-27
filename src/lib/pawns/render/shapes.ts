import { HEART, PROF, rAt, sampleProfile, type Profile, type Pt } from './geometry'
import {
  INK, L2, X, Y, cyl, dot, ell, lath, line, poly, pth, rr, shape, shine, streak, txt,
  type Anchors, type ShapeDraw,
} from './engine'

/**
 * Les 22 silhouettes, une variante chacune : celle que l'utilisateur a
 * retenue dans la maquette. Les cinq dernières (cavalier, loup, valet,
 * dealer, as) viennent du second tour, dessinées d'un seul tenant pour le
 * rendu en silhouette fusionnée.
 */

/** Contexte de dessin : identifiants des dégradés communs (url(#…)) et état du look. */
export type DrawCtx = {
  u: string
  /** Le pion porte une coiffe : les ornements de tête propres à la silhouette s'effacent. */
  hat: boolean
  fid: string
  /** Couleur des détails posés sur la finition (points du dé, rayures des jetons). */
  dc: string
  F: string
  G2: string
  M: string
  W: string
  GL: string
  SK: string
  WD: string
  CR: string
  MK: string
}

export type PawnVariant = {
  anch: Anchors
  draw: (c: DrawCtx) => ShapeDraw
}

const RED = '#C0392B'
const CARREAU = '#B3382E'
const CREAM = '#F3EAD3'
const GOLDC = '#E9C46A'
const GOLD = '#D9A441'
const BLUE = '#274B8F'

const REDISH = ['rouge', 'velours', 'rose']
const LIGHT = ['ivoire', 'argent', 'nacre', 'marbre', 'verre', 'holo', 'rose']
const GOLDISH = ['ambre', 'or', 'maison', 'cuivre']
const redish = (fid: string): boolean => REDISH.includes(fid)
const tone = (fid: string): 'gold' | 'light' | 'dark' => (GOLDISH.includes(fid) ? 'gold' : LIGHT.includes(fid) ? 'light' : 'dark')

const sym = (s: string, x: number, y: number, size: number, col: string): string =>
  txt(x, y, s, size, col, { font: 'Arial, \'Segoe UI Symbol\', sans-serif', w: 400 })
const pt = (x: number, y: number): string => `${X(x)},${Y(y)}`
const ov = (d: string, col: string, op: number): string => `<path d="${d}" fill="${col}" opacity="${op}"/>`
const rim = (y: number, rx: number, ry = .045): string =>
  `<ellipse cx="${X(0)}" cy="${Y(y)}" rx="${L2(rx)}" ry="${L2(ry)}" fill="#fff" fill-opacity=".18" stroke="${INK}" stroke-width="1.2"/>`
const fillE = (x: number, y: number, rx: number, ry: number, fill: string, extra = ''): string =>
  `<ellipse cx="${X(x)}" cy="${Y(y)}" rx="${L2(rx)}" ry="${L2(ry)}" fill="${fill}"${extra}/>`
const bandOn = (pts: readonly Pt[], y0: number, y1: number, fill: string, op = 1): string => {
  const r0 = rAt(pts, y0), r1 = rAt(pts, y1)
  return `<path d="${poly([[-r0, y0], [r0, y0], [r1, y1], [-r1, y1]])}" fill="${fill}" opacity="${op}"/>`
}
const sparkle = (x: number, y: number, s = 1, col = '#fff'): string =>
  `<path d="M${X(x)},${Y(y) - 4.6 * s}l${1.3 * s},${3.3 * s}l${3.3 * s},${1.3 * s}l${-3.3 * s},${1.3 * s}l${-1.3 * s},${3.3 * s}l${-1.3 * s},${-3.3 * s}l${-3.3 * s},${-1.3 * s}l${3.3 * s},${-1.3 * s}z" fill="${col}" opacity=".95"/>`
const strap = (d: string, col: string, w = 2.4): string =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 1.5}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`
const goldBase = (c: DrawCtx, w = .29, h = .12): string =>
  shape(poly([[-w, 0], [-w + .025, h], [w - .025, h], [w, 0]]), c.G2, 1.1)
  + line(`M${X(-w + .04)},${Y(h - .012)}L${X(w - .04)},${Y(h - .012)}`, '#fff6cf', 1, ' opacity=".7"')
  + line(`M${X(-w + .05)},${Y(.035)}L${X(w - .05)},${Y(.035)}`, '#6a4710', .8, ' opacity=".55"')

/* ---------- Courbes de Bézier cubiques (crinière, lauriers) ---------- */

type Bezier = readonly [Pt, Pt, Pt, Pt]
const bz = (b: Bezier, t: number): [number, number] => {
  const u = 1 - t
  const at = (i: 0 | 1): number => u * u * u * b[0][i] + 3 * u * u * t * b[1][i] + 3 * u * t * t * b[2][i] + t * t * t * b[3][i]
  return [at(0), at(1)]
}
const bzd = (b: Bezier, t: number): [number, number] => {
  const u = 1 - t
  const at = (i: 0 | 1): number => 3 * u * u * (b[1][i] - b[0][i]) + 6 * u * t * (b[2][i] - b[1][i]) + 3 * t * t * (b[3][i] - b[2][i])
  return [at(0), at(1)]
}
const off = (b: Bezier, t: number, o: number): [number, number] => {
  const [x, y] = bz(b, t), [dx, dy] = bzd(b, t), l = Math.hypot(dx, dy) || 1
  return [x + (-dy / l) * o, y + (dx / l) * o]
}
/** Ruban festonné qui suit une courbe : bord extérieur en `n` bosses, bord intérieur lisse. */
function festoon(b: Bezier, n: number, wIn: number, wOut: number, bump: number): string {
  let d = `M${pt(...off(b, 0, wOut))}`
  for (let i = 0; i < n; i++) {
    const ta = i / n, tb = (i + 1) / n, tm = (ta + tb) / 2
    d += `Q${pt(...off(b, tm, wOut + bump * 2))} ${pt(...off(b, tb, wOut))}`
  }
  for (let i = 24; i >= 0; i--) d += `L${pt(...off(b, i / 24, -wIn))}`
  return d + 'Z'
}
const strands = (b: Bezier, n: number, wIn: number, wOut: number, col: string): string => {
  let d = ''
  for (let i = 0; i < n; i++) {
    const tm = (i + .5) / n
    d += `M${pt(...off(b, tm, -wIn * .4))}L${pt(...off(b, tm, wOut * .9))}`
  }
  return line(d, col, .8, ' opacity=".45"')
}

/* =================== Pions de base =================== */

const pion: PawnVariant = {
  anch: { hat: { y: .955, w: .15 }, face: { y: .8, w: .075 }, bow: { y: .585, s: 1 }, lei: { y: .6, w: .2 }, med: { y: .42 } },
  draw: () => ({ parts: [lath(PROF.pion)], circles: [[0, .8, .175]] }),
}

const bouchon: PawnVariant = {
  anch: { hat: { y: .635, w: .19 }, face: { y: .4, w: .075 }, bow: { y: .15, s: .9 }, lei: { y: .58, w: .22 }, med: { y: .26 } },
  draw: () => {
    const sp: readonly Pt[] = [[-.12, .15], [.08, .24], [-.05, .38], [.14, .45], [-.15, .52], [.02, .08], [.11, .1], [-.09, .3], [.05, .55], [.15, .28]]
    return {
      parts: [cyl(0, .205, 0, .6)],
      inner: sp.map(([x, y]) => fillE(x, y, .013, .009, '#3a2414', ' opacity=".35"')).join('') + streak(-.15, .05, -.15, .55, 2, .3),
      extras: fillE(0, .6, .205, .055, '#7a1e3a', ` stroke="${INK}" stroke-width="1.2"`) + fillE(0, .6, .12, .03, '#a23656', ' opacity=".8"'),
    }
  },
}

const de: PawnVariant = {
  anch: { hat: { y: .64, w: .24 }, face: { y: .36, w: .085 }, bow: { y: .1, s: .9 }, lei: { y: .64, w: .3 }, med: { y: .17 } },
  draw: (c) => {
    const pip = (x: number, y: number): string => dot(x, y, .052, c.dc, 0)
    return { parts: [rr(-.32, 0, .32, .64, .085)], inner: pip(-.17, .53) + pip(.17, .53) + pip(-.17, .19) + pip(.17, .19) + streak(-.22, .615, .22, .615, 1.5, .45) }
  },
}

const jeton: PawnVariant = {
  anch: { hat: { y: .455, w: .24 }, face: { y: .27, w: .085 }, bow: { y: .08, s: .9 }, lei: { y: .455, w: .32 }, med: { y: .17 } },
  draw: (c) => {
    const dxs = [0, .02, -.017, .013, -.008], parts: string[] = [], per: string[] = []
    for (let i = 0; i < 5; i++) {
      const y0 = i * .091, y1 = y0 + .085, dx = dxs[i]
      parts.push(cyl(dx, .32, y0, y1))
      let s = ''
      for (const a of [-1.2, -.6, 0, .6, 1.2]) {
        const x = X(dx) + L2(.32) * Math.sin(a), w = 3.4 * Math.cos(a), dy = L2(.32 * .27) * Math.cos(a)
        s += `<rect x="${(x - w / 2).toFixed(2)}" y="${(Y(y1) + dy).toFixed(2)}" width="${w.toFixed(2)}" height="${L2(.085)}" fill="${c.dc}" opacity=".92"/>`
      }
      per.push(s)
      if (i === 4) {
        parts.push(ell(dx, y1, .32, .32 * .27))
        per.push(`<ellipse cx="${X(dx)}" cy="${Y(y1)}" rx="${L2(.23)}" ry="${L2(.062)}" fill="none" stroke="${c.dc}" stroke-width="1.7" stroke-dasharray="3.2 2.4"/><ellipse cx="${X(dx)}" cy="${Y(y1)}" rx="${L2(.14)}" ry="${L2(.038)}" fill="none" stroke="${c.dc}" stroke-width=".9" opacity=".8"/>`)
      }
    }
    return { parts, per, ordered: true }
  },
}

const shooter: PawnVariant = {
  anch: { hat: { y: .635, w: .2 }, face: { y: .31, w: .07 }, bow: { y: .06, s: .8 }, lei: { y: .6, w: .25 }, med: { y: .2 } },
  draw: (c) => {
    const liq = poly([[-.172, .12], [-.212, .5], [.212, .5], [.172, .12]])
    return {
      parts: [poly([[-.19, 0], [-.24, .62], [.24, .62], [.19, 0]])],
      fills: [c.GL],
      inner: `<path d="${liq}" fill="${c.F}"/>` + fillE(0, .5, .212, .045, c.F) + fillE(0, .5, .212, .045, '#fff', ' opacity=".25"') + streak(-.16, .08, -.2, .56, 2.2, .55) + streak(.17, .2, .2, .5, 1.2, .35),
      extras: rim(.62, .24, .055),
    }
  },
}

const boule: PawnVariant = {
  anch: { hat: { y: .655, w: .16 }, face: { y: .33, w: .08 }, bow: { y: .13, s: .75 }, lei: { y: .16, w: .25 }, med: { x: -.13, y: .24 } },
  draw: (c) => ({
    behind: shape(cyl(0, .15, 0, .06), c.WD, 1.1),
    circles: [[0, .36, .3]],
    extras: `<circle cx="${X(.05)}" cy="${Y(.53)}" r="${L2(.092)}" fill="#F8F1DF" stroke="${INK}" stroke-width="1"/>` + txt(.05, .495, '8', .11, '#24201A'),
  }),
}

/* =================== Pions de niveau =================== */

const chope: PawnVariant = {
  anch: { hat: { y: .8, w: .2 }, face: { y: .36, w: .085 }, bow: { y: .57, s: 1 }, lei: { y: .6, w: .29 }, med: { y: .2 } },
  draw: (c) => {
    const foam = pth([['M', -.3, .6], ['Q', -.35, .7, -.23, .72], ['Q', -.19, .82, -.06, .78], ['Q', .02, .865, .11, .785], ['Q', .22, .82, .25, .715], ['Q', .35, .69, .3, .6], ['Q', .16, .56, .13, .6], ['Q', .12, .48, .07, .6]])
    const x0 = .262, y0 = .53, y1 = .15, out = .24
    const d = `M${X(x0)},${Y(y0)}C${X(x0 + out)},${Y(y0 + .02)} ${X(x0 + out)},${Y(y1 - .01)} ${X(x0)},${Y(y1)}`
    const handle = `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${L2(.105)}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${c.F}" stroke-width="${L2(.068)}" stroke-linecap="round"/>`
    return {
      parts: [lath(PROF.chope)],
      behind: handle,
      extras: shape(foam, '#F8F1DF', 1.4) + line(`M${X(-.18)},${Y(.74)}Q${X(-.1)},${Y(.79)} ${X(-.02)},${Y(.76)}`, '#fff', 1.4, ' opacity=".9"'),
    }
  },
}

const bouteille: PawnVariant = {
  anch: { hat: { y: .975, w: .085 }, face: { y: .38, w: .065 }, bow: { y: .63, s: .6 }, lei: { y: .6, w: .12 }, med: { y: .2 } },
  draw: (c) => {
    const prof: Profile = [['M', 0, 0], ['L', .15, 0], ['Q', .165, 0, .165, .025], ['L', .165, .45], ['Q', .165, .56, .072, .625], ['L', .058, .66], ['L', .058, .92], ['L', .068, .93], ['L', .068, .955], ['L', 0, .955]]
    const cap = poly([[-.072, .975], [.072, .975], [.072, .94], [.06, .93], [.048, .94], [.036, .93], [.024, .94], [.012, .93], [0, .94], [-.012, .93], [-.024, .94], [-.036, .93], [-.048, .94], [-.06, .93], [-.072, .94]])
    return {
      parts: [lath(prof)],
      inner: shape(rr(-.166, .1, .166, .3, .01), c.CR, 1) + sym('♠', 0, .165, .09, '#24201A') + shape(rr(-.06, .74, .06, .8, .008), c.CR, .9) + streak(-.11, .06, -.11, .42, 2.4, .45) + streak(-.035, .66, -.035, .88, 1.4, .4),
      extras: shape(cap, c.G2, 1),
    }
  },
}

/* Cheval-bâton : tête de cheval en tissu, crinière de laine et bride, sur son bâton rayé. */
const HORSE_HEAD: Profile = [
  ['M', -.095, .5], ['C', -.1, .58, -.105, .62, -.13, .665], ['C', -.17, .64, -.23, .615, -.29, .615], ['C', -.35, .615, -.39, .64, -.39, .685],
  ['C', -.395, .73, -.37, .765, -.33, .78], ['C', -.28, .8, -.23, .85, -.18, .895], ['C', -.155, .92, -.13, .94, -.115, .955],
  ['Q', -.13, 1.03, -.1, 1.075], ['Q', -.06, 1.02, -.05, .965], ['Q', -.05, 1.03, -.02, 1.06], ['Q', .005, 1.0, 0, .955], ['C', .1, .915, .15, .7, .095, .5],
]
const CREST: Bezier = [[0, .955], [.1, .915], [.15, .7], [.095, .5]]

const cavalier: PawnVariant = {
  anch: { hat: { x: -.06, y: .965, w: .1, rot: -12 }, face: { x: -.19, y: .845, w: .062, profile: true }, nose: { x: -.335, y: .675 }, bow: { x: -.105, y: .585, s: .6 }, lei: { x: 0, y: .58, w: .13 }, med: { x: -.02, y: .66 } },
  draw: (c) => {
    const t = tone(c.fid)
    const mane = t === 'light' ? CARREAU : t === 'gold' ? '#7A1A2E' : CREAM
    const maneLine = mane === CREAM ? '#8a7a5a' : '#2a0a0a'
    const sc = redish(c.fid) ? GOLD : CARREAU
    const inner = line(`M${pt(-.13, .665)}C${pt(-.12, .74)} ${pt(-.17, .785)} ${pt(-.245, .77)}`, INK, 1, ' opacity=".3"')
      + `<ellipse cx="${X(-.17)}" cy="${Y(.6)}" rx="${L2(.16)}" ry="${L2(.05)}" fill="#000" opacity=".1"/>`
      + shine(-.27, .805, .065, .016, -32, .38)
      + `<ellipse cx="${X(-.352)}" cy="${Y(.71)}" rx="${L2(.017)}" ry="${L2(.011)}" fill="${INK}" opacity=".75" transform="rotate(-28 ${X(-.352)} ${Y(.71)})"/>`
      + line(`M${pt(-.385, .66)}Q${pt(-.35, .632)} ${pt(-.31, .64)}`, INK, 1, ' opacity=".7"')
    const fore = `M${pt(-.03, .985)}Q${pt(-.1, 1.0)} ${pt(-.14, .92)}Q${pt(-.11, .935)} ${pt(-.1, .895)}Q${pt(-.08, .93)} ${pt(-.06, .9)}Q${pt(-.04, .945)} ${pt(-.01, .955)}Z`
    let ex = `<path d="${festoon(CREST, 7, .035, .035, .028)}" fill="${mane}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>` + strands(CREST, 7, .035, .06, maneLine)
      + `<path d="${fore}" fill="${mane}" stroke="${INK}" stroke-width="1" stroke-linejoin="round"/>`
    ex += strap(`M${pt(-.318, .79)}Q${pt(-.29, .7)} ${pt(-.285, .612)}`, sc) + strap(`M${pt(-.3, .7)}Q${pt(-.17, .72)} ${pt(-.11, .932)}`, sc)
    ex += `<circle cx="${X(-.3)}" cy="${Y(.64)}" r="${L2(.02)}" fill="none" stroke="${INK}" stroke-width="2.4"/><circle cx="${X(-.3)}" cy="${Y(.64)}" r="${L2(.02)}" fill="none" stroke="${GOLD}" stroke-width="1.3"/>`
    ex += dot(-.11, .932, .03, c.G2, 1) + dot(-.11, .932, .014, CARREAU, .6)
    const ey = .845, exx = -.19
    ex += `<ellipse cx="${X(exx)}" cy="${Y(ey)}" rx="${L2(.036)}" ry="${L2(.043)}" fill="#FBF6EA" stroke="${INK}" stroke-width="1"/>` + `<ellipse cx="${X(exx - .009)}" cy="${Y(ey - .004)}" rx="${L2(.024)}" ry="${L2(.031)}" fill="${INK}"/>` + dot(exx - .017, ey + .012, .009, '#fff', 0)
      + line(`M${X(exx - .012)},${Y(ey + .041)}l-1.4,-2.6M${X(exx + .008)},${Y(ey + .042)}l.2,-2.9M${X(exx + .025)},${Y(ey + .034)}l1.6,-2.4`, INK, .9)
    const ferrule = shape(rr(-.12, .462, .12, .535, .018), c.G2, 1.1) + line(`M${pt(-.105, .482)}L${pt(.105, .482)}M${pt(-.105, .516)}L${pt(.105, .516)}`, '#6a4710', .7, ' opacity=".6"') + line(`M${pt(-.09, .525)}L${pt(-.02, .525)}`, '#fff6cf', 1, ' opacity=".8"')
    return {
      merge: true, span: [-.4, .17], top: 1.08, bot: .5,
      defs: `<pattern id="${c.u}st" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><rect width="6" height="6" fill="${CREAM}"/><rect width="2.6" height="6" fill="${CARREAU}"/></pattern>`,
      behind: shape(rr(-.024, .04, .024, .49, .012), `url(#${c.u}st)`, 1.1) + shape(ell(0, .03, .075, .034), c.G2, 1.1) + shine(-.03, .045, .03, .01, 0, .6),
      parts: [pth(HORSE_HEAD)], inner, extras: ex + ferrule,
    }
  },
}

/* Pleine lune : le loup de face, masque clair et regard ambré, devant la lune et deux étoiles. */
const WOLF: Profile = [
  ['M', 0, 0], ['L', .33, 0], ['K'], ['L', .33, .035], ['Q', .33, .075, .28, .095], ['Q', .21, .115, .19, .17],
  ['C', .15, .22, .13, .26, .14, .31], ['L', .2, .345], ['L', .17, .37], ['L', .235, .405], ['L', .2, .435],
  ['L', .3, .49], ['L', .245, .51], ['L', .325, .575], ['L', .265, .595], ['C', .285, .65, .275, .71, .26, .765],
  ['L', .235, 1.0], ['L', .115, .84], ['Q', .06, .866, 0, .866],
]
const WOLF_FACE_MASK: Profile = [['M', 0, .37], ['Q', .08, .375, .13, .43], ['L', .27, .49], ['L', .23, .52], ['L', .34, .585], ['L', .25, .605], ['C', .2, .625, .16, .64, .14, .648], ['C', .1, .63, .07, .66, .055, .7], ['Q', .035, .75, 0, .77]]
const WOLF_BIB: Profile = [['M', 0, .2], ['L', .055, .26], ['L', .095, .24], ['L', .125, .305], ['L', .175, .295], ['L', .21, .37], ['L', .12, .4], ['Q', .06, .385, 0, .385]]
const almond = (x: number, y: number, a: number, b: number, rot: number, fill: string): string =>
  `<path d="M${X(x - a)},${Y(y)}Q${X(x)},${Y(y + 2 * b)} ${X(x + a)},${Y(y)}Q${X(x)},${Y(y - 2 * b)} ${X(x - a)},${Y(y)}Z" fill="${fill}" stroke="${INK}" stroke-width="1" transform="rotate(${rot} ${X(x)} ${Y(y)})"/>`

const loup: PawnVariant = {
  anch: { hat: { y: .87, w: .15 }, face: { y: .655, w: .085 }, bow: { y: .3, s: .8 }, lei: { y: .35, w: .2 }, med: { y: .3 } },
  draw: (c) => {
    const light = tone(c.fid) === 'light'
    const earIn = (s: number): string => poly([[.13 * s, .845], [.225 * s, .975], [.24 * s, .79]])
    const inner = `<path d="${lath(WOLF_FACE_MASK)}" fill="${CREAM}" opacity="${light ? .55 : .9}"/>` + `<path d="${lath(WOLF_BIB)}" fill="${CREAM}" opacity="${light ? .5 : .85}"/>`
      + ov(earIn(1), INK, .3) + ov(earIn(-1), INK, .3)
      + `<ellipse cx="${X(-.1)}" cy="${Y(.712)}" rx="${L2(.036)}" ry="${L2(.014)}" fill="${CREAM}" opacity=".8" transform="rotate(-12 ${X(-.1)} ${Y(.712)})"/><ellipse cx="${X(.1)}" cy="${Y(.712)}" rx="${L2(.036)}" ry="${L2(.014)}" fill="${CREAM}" opacity=".8" transform="rotate(12 ${X(.1)} ${Y(.712)})"/>`
      + line(`M${pt(-.03, .82)}L${pt(0, .79)}L${pt(.03, .82)}M${pt(-.06, .78)}L${pt(-.035, .755)}M${pt(.06, .78)}L${pt(.035, .755)}`, INK, .9, ' opacity=".35"')
      + shine(-.05, .84, .05, .012, 0, .22)
    let ex = ''
    for (const s of [-1, 1]) {
      ex += almond(.1 * s, .655, .048, .022, -16 * s, '#F2C14E')
      ex += `<ellipse cx="${X(.1 * s)}" cy="${Y(.655)}" rx="${L2(.013)}" ry="${L2(.02)}" fill="${INK}"/>` + dot(.1 * s - .013, .666, .008, '#fff', 0)
    }
    ex += line(`M${pt(-.15, .705)}Q${pt(-.1, .728)} ${pt(-.055, .7)}M${pt(.15, .705)}Q${pt(.1, .728)} ${pt(.055, .7)}`, INK, 1.1, ' opacity=".55"')
    ex += `<path d="M${X(-.052)},${Y(.548)}Q${X(0)},${Y(.572)} ${X(.052)},${Y(.548)}Q${X(.05)},${Y(.51)} ${X(0)},${Y(.49)}Q${X(-.05)},${Y(.51)} ${X(-.052)},${Y(.548)}Z" fill="${INK}"/>` + `<ellipse cx="${X(-.016)}" cy="${Y(.548)}" rx="${L2(.016)}" ry="${L2(.008)}" fill="#fff" opacity=".55"/>`
    ex += line(`M${pt(0, .49)}L${pt(0, .462)}M${pt(-.066, .448)}Q${pt(-.03, .432)} ${pt(0, .462)}Q${pt(.03, .432)} ${pt(.066, .448)}`, INK, 1.1)
    const moon = `<circle cx="${X(.2)}" cy="${Y(.95)}" r="${L2(.215)}" fill="#F3E3A6" opacity=".22"/><circle cx="${X(.2)}" cy="${Y(.95)}" r="${L2(.165)}" fill="#F6E7B4" stroke="${INK}" stroke-width=".9"/>`
      + dot(.15, .99, .03, '#e5d08e', 0) + dot(.25, .91, .022, '#e5d08e', 0) + dot(.23, 1.04, .016, '#e5d08e', 0) + dot(.29, 1.0, .012, '#e5d08e', 0)
    return {
      merge: true, span: [-.34, .34], top: 1.0,
      behind: moon + sparkle(-.3, 1.02, .8, '#F6E7B4') + sparkle(-.37, .87, .55, '#F6E7B4'),
      parts: [lath(WOLF)], inner, extras: ex,
    }
  },
}

const cocktail: PawnVariant = {
  anch: { hat: { y: .665, w: .13 }, face: { y: .53, w: .075 }, bow: { y: .26, s: .55 }, lei: { y: .64, w: .31 }, med: { y: .16 } },
  draw: (c) => {
    let salt = ''
    for (let i = 0; i <= 12; i++) {
      const t = -1 + (2 * i) / 12
      salt += dot(t * .31, .64 - .04 * Math.sqrt(1 - t * t), .012, '#ffffff', 0)
    }
    return {
      parts: [pth([['M', -.32, .64], ['Q', -.3, .42, 0, .37], ['Q', .3, .42, .32, .64]]), rr(-.02, .03, .02, .37, .008), ell(0, .025, .19, .035)],
      fills: [c.GL, c.GL, c.GL],
      inner: `<path d="${pth([['M', -.29, .6], ['Q', -.27, .44, 0, .4], ['Q', .27, .44, .29, .6]])}" fill="${c.F}"/>` + streak(-.24, .58, -.1, .44, 1.6, .5),
      extras: rim(.64, .32, .045) + salt + `<g transform="rotate(20 ${X(-.26)} ${Y(.66)})"><path d="M${X(-.34)},${Y(.66)}A${L2(.08)},${L2(.08)} 0 0 1 ${X(-.18)},${Y(.66)}Z" fill="#7cb342" stroke="${INK}" stroke-width="1"/></g>`
        + line(`M${X(.13)},${Y(.5)}L${X(.25)},${Y(.92)}`, '#8a6a3a', 1.4) + shape(pth([['M', .12, .87], ['Q', .25, 1.01, .38, .87], ['Q', .25, .91, .12, .87]]), '#F06BA8', 1.1) + line(`M${X(.25)},${Y(.95)}L${X(.2)},${Y(.885)}M${X(.25)},${Y(.95)}L${X(.3)},${Y(.885)}`, '#fff', .9, ' opacity=".7"'),
    }
  },
}

const quille: PawnVariant = {
  anch: { hat: { y: .985, w: .12 }, face: { y: .86, w: .06 }, bow: { y: .64, s: .6 }, lei: { y: .65, w: .11 }, med: { y: .4 } },
  draw: (c) => {
    const pts = sampleProfile(PROF.quille, 10), sc = redish(c.fid) ? CREAM : '#C8352B'
    return { parts: [lath(pts)], inner: bandOn(pts, .6, .625, sc) + bandOn(pts, .655, .68, sc) + streak(-.15, .2, -.17, .45, 2, .35) }
  },
}

const tonneau: PawnVariant = {
  anch: { hat: { y: .665, w: .22 }, face: { y: .32, w: .08 }, bow: { y: .1, s: .9 }, lei: { y: .64, w: .27 }, med: { y: .25 } },
  draw: (c) => {
    const pts = sampleProfile([['M', 0, 0], ['L', .24, 0], ['Q', .335, .32, .24, .64], ['L', 0, .64]], 16)
    const hoop = (y0: number, y1: number): string => shape(poly([[-rAt(pts, y0) - .006, y0], [rAt(pts, y0) + .006, y0], [rAt(pts, y1) + .006, y1], [-rAt(pts, y1) - .006, y1]]), c.MK, .8)
    let staves = ''
    for (const f of [-.66, -.33, 0, .33, .66]) {
      const ps: string[] = []
      for (let y = 0; y <= .64; y += .04) ps.push(`${X(f * rAt(pts, y))},${Y(y)}`)
      staves += `<polyline points="${ps.join(' ')}" fill="none" stroke="${INK}" stroke-width=".8" opacity=".3"/>`
    }
    return {
      parts: [lath(pts)],
      inner: staves + hoop(.04, .09) + hoop(.15, .19) + hoop(.45, .49) + hoop(.55, .6),
      extras: fillE(0, .64, .24, .06, c.F, ` stroke="${INK}" stroke-width="1.2"`) + fillE(0, .64, .24, .06, '#000', ' opacity=".25"') + fillE(.07, .64, .025, .012, INK),
    }
  },
}

/* Double tête : la carte du valet, figure à deux têtes coupée en diagonale, comme les vraies cartes. */
function jack(c: DrawCtx, x: number, y: number, s: number): string {
  const T = (a: number, b: number): [number, number] => [x + a * s, y + b * s]
  const P = (a: number, b: number): string => pt(...T(a, b))
  const R = (v: number): number => L2(v * s)
  const tunic = `M${P(-.14, -.32)}L${P(-.135, -.14)}Q${P(-.125, -.085)} ${P(-.05, -.075)}L${P(.05, -.075)}Q${P(.125, -.085)} ${P(.135, -.14)}L${P(.14, -.32)}Z`
  let g = `<path d="${tunic}" fill="${BLUE}" stroke="${INK}" stroke-width=".9" stroke-linejoin="round"/>`
  g += `<path d="M${P(-.135, -.14)}Q${P(-.125, -.085)} ${P(-.05, -.075)}L${P(-.06, -.32)}L${P(-.14, -.32)}Z" fill="${CARREAU}" opacity=".9"/><path d="M${P(.135, -.14)}Q${P(.125, -.085)} ${P(.05, -.075)}L${P(.06, -.32)}L${P(.14, -.32)}Z" fill="${CARREAU}" opacity=".9"/>`
  g += `<path d="M${P(-.06, -.08)}L${P(-.06, -.32)}M${P(.06, -.08)}L${P(.06, -.32)}" stroke="${GOLD}" stroke-width="${(1.3 * s).toFixed(2)}" fill="none"/>`
  const [ex, ey] = T(0, -.2)
  g += `<circle cx="${X(ex)}" cy="${Y(ey)}" r="${R(.042)}" fill="${CREAM}" stroke="${GOLD}" stroke-width="1"/>` + sym('♣', ex, ey - .022 * s, .062 * s, INK)
  g += `<rect x="${X(T(-.022, 0)[0])}" y="${Y(T(0, -.03)[1])}" width="${R(.044)}" height="${R(.05)}" fill="${c.SK}"/>`
  for (let i = 0; i < 5; i++) {
    const [cx, cy] = T(-.064 + i * .032, -.075)
    g += `<circle cx="${X(cx)}" cy="${Y(cy)}" r="${R(.021)}" fill="#FBF6EA" stroke="${INK}" stroke-width=".6"/>`
  }
  const [hx, hy] = T(0, 0)
  g += `<path d="M${P(-.07, -.005)}Q${P(-.085, -.06)} ${P(-.05, -.07)}L${P(-.05, -.02)}Z" fill="#6b4423" stroke="${INK}" stroke-width=".6"/><path d="M${P(.07, -.005)}Q${P(.085, -.06)} ${P(.05, -.07)}L${P(.05, -.02)}Z" fill="#6b4423" stroke="${INK}" stroke-width=".6"/>`
  g += `<circle cx="${X(hx)}" cy="${Y(hy)}" r="${R(.062)}" fill="${c.SK}" stroke="${INK}" stroke-width=".9"/>`
  const [lx, ly] = T(-.022, .006), [rx, ry] = T(.022, .006)
  g += dot(lx, ly, .008 * s, INK, 0) + dot(rx, ry, .008 * s, INK, 0) + `<path d="M${P(0, -.022)}Q${P(-.02, -.012)} ${P(-.036, -.03)}M${P(0, -.022)}Q${P(.02, -.012)} ${P(.036, -.03)}" stroke="#6b4423" stroke-width="${(1.3 * s).toFixed(2)}" fill="none" stroke-linecap="round"/>`
  g += `<ellipse cx="${X(hx)}" cy="${Y(T(0, .068)[1])}" rx="${R(.068)}" ry="${R(.04)}" fill="${CARREAU}" stroke="${INK}" stroke-width=".8"/>`
  g += `<ellipse cx="${X(hx)}" cy="${Y(T(0, .043)[1])}" rx="${R(.082)}" ry="${R(.018)}" fill="#7A1A2E" stroke="${INK}" stroke-width=".8"/>`
  const [fx, fy] = T(.07, .1)
  g += `<ellipse cx="${X(fx)}" cy="${Y(fy)}" rx="${R(.02)}" ry="${R(.07)}" fill="#FBF6EA" stroke="${INK}" stroke-width=".7" transform="rotate(34 ${X(fx)} ${Y(fy)})"/>` + `<path d="M${P(.035, .055)}Q${P(.07, .1)} ${P(.11, .155)}" stroke="#b8a888" stroke-width=".7" fill="none"/>`
  return g
}
const cardIndex = (rank: string, suit: string, x: number, y: number): string =>
  txt(x, y, rank, .088, '#24201A') + sym(suit, x, y - .075, .072, '#24201A')
const CW = .255, CB = .1, CT = 1.0

const valet: PawnVariant = {
  anch: { hat: { y: 1.005, w: .19 }, face: { y: .755, w: .04 }, bow: { y: .68, s: .5 }, lei: { y: .99, w: .22 }, med: { x: .165, y: .72 } },
  draw: (c) => {
    const frame = rr(-.13, .26, .13, .9, .016), cx = 0, cy = .58
    const half = poly([[-.2, .52], [.2, .64], [.2, 1], [-.2, 1]])
    const j = jack(c, 0, .755, .82)
    const portrait = `<g clip-path="url(#${c.u}pf)"><g clip-path="url(#${c.u}ph)">${j}</g><g transform="rotate(180 ${X(cx)} ${Y(cy)})"><g clip-path="url(#${c.u}ph)">${j}</g></g></g>`
      + line(`M${pt(-.13, .541)}L${pt(.13, .619)}`, INK, 1.6) + line(`M${pt(-.13, .541)}L${pt(.13, .619)}`, GOLD, .8) + `<path d="${frame}" fill="none" stroke="${GOLD}" stroke-width="1.1"/>`
    const face = shape(rr(-CW + .032, CB + .032, CW - .032, CT - .032, .022), c.CR, .9)
      + cardIndex('V', '♣', -.188, .875) + `<g transform="rotate(180 ${X(.188)} ${Y(.305)})">${cardIndex('V', '♣', .188, .305)}</g>` + portrait
    return {
      merge: true, span: [-.27, .27], top: 1.0,
      defs: `<clipPath id="${c.u}pf"><path d="${frame}"/></clipPath><clipPath id="${c.u}ph"><path d="${half}"/></clipPath>`,
      parts: [rr(-CW, CB, CW, CT, .035)], inner: face, extras: goldBase(c),
    }
  },
}

const dame: PawnVariant = {
  anch: { hat: { y: .9, w: .2 }, face: { y: .76, w: .065 }, bow: { y: .595, s: .9 }, lei: { y: .61, w: .2 }, med: { y: .4 } },
  draw: (c) => {
    const pts = sampleProfile([['M', 0, 0], ['L', .34, 0], ['K'], ['L', .34, .035], ['Q', .34, .078, .28, .097], ['Q', .2, .12, .18, .2], ['Q', .14, .4, .14, .52], ['Q', .14, .56, .2, .58], ['Q', .22, .595, .2, .612], ['Q', .15, .625, .13, .65], ['Q', .12, .76, .21, .88], ['L', .21, .9], ['K'], ['L', 0, .9]], 8)
    let ex = ''
    if (!c.hat) {
      for (const x of [-.18, -.12, -.06, 0, .06, .12, .18]) ex += shape(poly([[x - .018, .9], [x, .955], [x + .018, .9]]), c.G2, .7) + dot(x, .965, .018, c.G2, .7)
      ex += shape(poly([[0, 1.12], [.05, 1.035], [0, .96], [-.05, 1.035]]), RED, 1.1)
    }
    return { parts: [lath(pts)], inner: bandOn(pts, .855, .885, c.G2), extras: ex }
  },
}

const roi: PawnVariant = {
  anch: { hat: { y: .9, w: .19 }, face: { y: .74, w: .068 }, bow: { y: .587, s: 1 }, lei: { y: .6, w: .22 }, med: { y: .4 } },
  draw: (c) => {
    const pts = sampleProfile(PROF.roi, 8)
    let ex = ''
    if (!c.hat) {
      for (const x of [-.17, -.085, 0, .085, .17]) ex += shape(poly([[x - .032, .9], [x, .975], [x + .032, .9]]), c.G2, .9) + dot(x, .985, .018, c.G2, .7)
      ex += shape(rr(-.022, .97, .022, 1.04, .006), c.G2, .8) + shape(pth(HEART, .13, .13, 0, 1.03), RED, 1.2)
    }
    return { parts: [lath(pts)], inner: bandOn(pts, .845, .878, c.G2), extras: ex }
  },
}

const alien: PawnVariant = {
  anch: { hat: { y: .65, w: .12 }, face: { y: .545, w: .04 }, bow: { y: .38, s: .7 }, lei: { y: .42, w: .35 }, med: { y: .2 } },
  draw: (c) => {
    let lights = ''
    const cols = ['#ffe066', '#7fe3ff', '#ff7ab0']
    for (let i = 0; i < 7; i++) {
      const t = -.9 + (1.8 * i) / 6
      lights += dot(t * .3, .42 - .07 * Math.sqrt(1 - t * t), .018, cols[i % 3], .6)
    }
    return {
      behind: shape(rr(-.02, 0, .02, .37, .008), c.M, 1),
      parts: [ell(0, .42, .36, .085)],
      inner: fillE(0, .4, .3, .05, '#000', ' opacity=".22"') + lights,
      extras: `<circle cx="${X(0)}" cy="${Y(.535)}" r="${L2(.065)}" fill="#7ed67e" stroke="${INK}" stroke-width=".9"/>` + fillE(-.025, .545, .014, .02, '#101010') + fillE(.025, .545, .014, .02, '#101010') + shape(pth([['M', -.17, .46], ['Q', -.17, .645, 0, .65], ['Q', .17, .645, .17, .46]]), c.GL, 1.2) + streak(-.11, .5, -.06, .6, 1.6, .7),
    }
  },
}

const joker: PawnVariant = {
  anch: { hat: { y: .77, w: .12 }, face: { y: .665, w: .05 }, bow: { y: .55, s: .55 }, lei: { y: .4, w: .26 }, med: { x: .13, y: .3 } },
  draw: (c) => {
    let spring = `M${X(0)},${Y(.4)}`
    for (let i = 1; i <= 6; i++) spring += `L${X(i % 2 ? .06 : -.06)},${Y(.4 + i * .026)}`
    spring += `L${X(0)},${Y(.57)}`
    const cap = c.hat ? '' : shape(pth([['M', -.1, .72], ['Q', -.2, .8, -.22, .88], ['Q', -.12, .8, -.02, .77]]), c.F, 1) + shape(pth([['M', .1, .72], ['Q', .2, .8, .22, .88], ['Q', .12, .8, .02, .77]]), c.G2, 1) + dot(-.22, .88, .03, c.G2) + dot(.22, .88, .03, c.G2)
    const lid = poly([[-.24, .4], [.24, .4], [.3, .52], [-.18, .52]])
    return {
      behind: shape(lid, c.F, 1.1) + ov(lid, '#000', .3),
      parts: [rr(-.24, 0, .24, .4, .02)],
      inner: `<path d="${rr(-.2, .04, .2, .36, .015)}" fill="none" stroke="#F3EAD3" stroke-width="1.4"/>` + sym('♦', 0, .12, .16, CREAM),
      extras: line(spring, INK, 2.6) + line(spring, '#cfd5dc', 1.2) + `<circle cx="${X(0)}" cy="${Y(.66)}" r="${L2(.12)}" fill="${c.SK}" stroke="${INK}" stroke-width="1.3"/>` + dot(-.04, .675, .012, '#24201A', 0) + dot(.04, .675, .012, '#24201A', 0) + line(`M${X(-.05)},${Y(.62)}Q${X(0)},${Y(.585)} ${X(.05)},${Y(.62)}`, '#9a2b2b', 1.2) + cap,
    }
  },
}

/* =================== Carré VIP =================== */

const diamant: PawnVariant = {
  anch: { hat: { y: .9, w: .13 }, face: { y: .68, w: .08 }, bow: { y: .3, s: .55 }, lei: { y: .755, w: .3 }, med: { y: .17 } },
  draw: (c) => ({
    behind: shape(cyl(0, .12, 0, .04), c.G2, 1) + shape(rr(-.024, .03, .024, .42, .01), c.G2, 1),
    parts: [poly([[-.29, .74], [0, .38], [.29, .74]]), rr(-.295, .74, .295, .77, .004), poly([[-.29, .77], [.29, .77], [.13, .9], [-.13, .9]])],
    inner: ov(poly([[-.29, .74], [0, .38], [-.1, .74]]), '#000', .18) + ov(poly([[.1, .74], [0, .38], [.29, .74]]), '#000', .3) + ov(poly([[-.13, .9], [0, .77], [.13, .9]]), '#fff', .3) + line(`M${X(-.29)},${Y(.77)}L${X(-.13)},${Y(.9)}M${X(-.1)},${Y(.77)}L${X(0)},${Y(.9)}M${X(.1)},${Y(.77)}L${X(0)},${Y(.9)}M${X(-.1)},${Y(.74)}L${X(0)},${Y(.38)}L${X(.1)},${Y(.74)}`, '#fff', .7, ' opacity=".5"'),
    extras: line(`M${X(-.07)},${Y(.4)}L${X(-.14)},${Y(.53)}M${X(.07)},${Y(.4)}L${X(.14)},${Y(.53)}`, '#6e4a12', 3.2) + line(`M${X(-.07)},${Y(.4)}L${X(-.14)},${Y(.53)}M${X(.07)},${Y(.4)}L${X(.14)},${Y(.53)}`, GOLDC, 1.8) + sparkle(-.1, .86),
  }),
}

const machine: PawnVariant = {
  anch: { hat: { y: .78, w: .18 }, face: { y: .44, w: .085 }, bow: { y: .21, s: .8 }, lei: { y: .77, w: .25 }, med: { x: .14, y: .17 } },
  draw: (c) => ({
    behind: line(`M${X(.26)},${Y(.45)}L${X(.36)},${Y(.72)}`, INK, 4.6) + line(`M${X(.26)},${Y(.45)}L${X(.36)},${Y(.72)}`, '#d7dce2', 2.6),
    parts: [pth([['M', -.26, 0], ['L', -.26, .6], ['Q', -.26, .78, 0, .78], ['Q', .26, .78, .26, .6], ['L', .26, 0]])],
    inner: line(pth([['M', -.22, .04], ['L', -.22, .6], ['Q', -.22, .74, 0, .74], ['Q', .22, .74, .22, .6], ['L', .22, .04]], 1, 1, 0, 0, false), GOLDC, 1.4) + shape(rr(-.2, .34, .2, .54, .03), c.W, 1.1) + line(`M${X(-.067)},${Y(.35)}L${X(-.067)},${Y(.53)}M${X(.067)},${Y(.35)}L${X(.067)},${Y(.53)}`, INK, .8, ' opacity=".5"') + [-.133, 0, .133].map((x) => txt(x, .405, '7', .1, RED)).join('')
      + [[-.15, .67], [-.075, .715], [0, .73], [.075, .715], [.15, .67]].map(([x, y]) => dot(x, y, .022, '#FFE066', .6)).join('') + shape(rr(-.04, .25, .04, .27, .005), '#24201A', .6) + shape(rr(-.16, .05, .16, .13, .02), '#24201A', 1) + fillE(-.05, .1, .035, .015, GOLDC) + fillE(.04, .095, .035, .015, GOLDC),
    extras: dot(.36, .74, .045, RED) + dot(.26, .45, .03, c.M),
  }),
}

/* =================== Staff =================== */

/* Plaque : plaque de casino rectangulaire, cadre à inserts, emblème doré, STAFF gravé. */
const dealer: PawnVariant = {
  anch: { hat: { y: .945, w: .16 }, face: { y: .7, w: .065 }, bow: { y: .395, s: .6 }, lei: { y: .93, w: .2 }, med: { x: .12, y: .66 } },
  draw: (c) => {
    let ins = ''
    for (const y of [.32, .52, .72]) ins += `<path d="${rr(-.197, y - .035, -.178, y + .035, .008)}" fill="${CREAM}" stroke="${INK}" stroke-width=".5"/><path d="${rr(.178, y - .035, .197, y + .035, .008)}" fill="${CREAM}" stroke="${INK}" stroke-width=".5"/>`
    for (const y of [.12, .92]) ins += `<path d="${rr(-.05, y - .01, .05, y + .01, .008)}" fill="${CREAM}" stroke="${INK}" stroke-width=".5"/>`
    const suitsRow = ['♠', '♥', '♦', '♣'].map((s, i) => sym(s, (i - 1.5) * .05, .285, .05, i === 1 || i === 2 ? CARREAU : '#24201A')).join('')
    const inner = ins + shape(rr(-.162, .152, .162, .888, .026), c.W, .9) + `<path d="${rr(-.142, .172, .142, .868, .018)}" fill="none" stroke="${GOLD}" stroke-width=".9"/>`
      + `<circle cx="${X(0)}" cy="${Y(.7)}" r="${L2(.088)}" fill="${c.G2}" stroke="${INK}" stroke-width=".9"/><circle cx="${X(0)}" cy="${Y(.7)}" r="${L2(.068)}" fill="none" stroke="#7a5512" stroke-width=".6"/>` + sym('♠', 0, .668, .11, '#24201A')
      + line(`M${pt(-.1, .565)}L${pt(.1, .565)}M${pt(-.1, .44)}L${pt(.1, .44)}`, GOLD, .9) + txt(0, .478, 'STAFF', .064, '#24201A', { ls: .6 }) + suitsRow
    return { merge: true, span: [-.22, .22], top: .94, parts: [rr(-.215, .1, .215, .94, .05)], inner, extras: goldBase(c, .28) }
  },
}

/* =================== La Maison =================== */

/* Lauriers : le pique et son pied d'une seule pièce, entre deux branches de laurier d'or, bague sertie. */
const ACE: Profile = [
  ['M', 0, 0], ['L', .33, 0], ['K'], ['L', .33, .03], ['Q', .33, .07, .28, .088], ['Q', .2, .11, .17, .17],
  ['C', .12, .24, .072, .28, .072, .34], ['C', .072, .395, .125, .41, .125, .45], ['C', .125, .49, .05, .5, .05, .545],
  ['C', .12, .5, .3, .53, .305, .69], ['C', .31, .88, .08, 1.02, 0, 1.15],
]

const as: PawnVariant = {
  anch: { hat: { y: 1.04, w: .12 }, face: { y: .865, w: .068 }, bow: { y: .52, s: .7 }, lei: { y: .53, w: .16 }, med: { y: .385 } },
  draw: (c) => {
    const t = tone(c.fid), col = t === 'dark' ? '#EBC665' : t === 'gold' ? '#5a3a0c' : '#24201A'
    const inner = shine(-.15, .86, .075, .026, -52, .42) + shine(.2, .66, .03, .012, 40, .25)
      + txt(.006, .692, 'A', .175, '#fff', { op: .28 }) + txt(0, .7, 'A', .175, col, { op: .95 })
    const collar = shape(rr(-.132, .425, .132, .478, .02), c.G2, 1) + line(`M${pt(-.11, .468)}L${pt(-.02, .468)}`, '#fff6cf', 1, ' opacity=".8"') + `<ellipse cx="${X(0)}" cy="${Y(.451)}" rx="${L2(.022)}" ry="${L2(.017)}" fill="${CARREAU}" stroke="${INK}" stroke-width=".6"/>`
    const branch = (s: number): string => {
      const b: Bezier = [[.1 * s, .43], [.3 * s, .42], [.4 * s, .62], [.34 * s, .9]]
      let g = `<path d="M${pt(...bz(b, 0))}C${pt(...b[1])} ${pt(...b[2])} ${pt(...b[3])}" fill="none" stroke="#6a4710" stroke-width="1.6" stroke-linecap="round"/>`
      for (let i = 1; i <= 7; i++) {
        const tt = i / 7.6, [x, y] = bz(b, tt), [dx, dy] = bzd(b, tt), a = (Math.atan2(dy, dx) * 180) / Math.PI
        for (const side of [1, -1]) {
          if (i === 7 && side === -1) continue
          const r = -(a + side * 38 * s), lx = x + Math.cos(((a + side * 38 * s) * Math.PI) / 180) * .03, ly = y + Math.sin(((a + side * 38 * s) * Math.PI) / 180) * .03
          g += `<ellipse cx="${X(lx)}" cy="${Y(ly)}" rx="${L2(.036)}" ry="${L2(.016)}" fill="${c.G2}" stroke="${INK}" stroke-width=".55" transform="rotate(${r.toFixed(1)} ${X(lx)} ${Y(ly)})"/>`
        }
      }
      return g
    }
    return { merge: true, span: [-.34, .34], top: 1.15, parts: [lath(ACE)], inner, extras: branch(1) + branch(-1) + collar }
  },
}

/** Variante retenue de chaque silhouette, par id de forme du catalogue. */
export const PAWN_SHAPES: Readonly<Record<string, PawnVariant>> = {
  pion, bouchon, de, jeton, shooter, boule, chope, bouteille, cavalier, loup, cocktail,
  quille, tonneau, valet, dame, roi, alien, joker, diamant, machine, dealer, as,
}
