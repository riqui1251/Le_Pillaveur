import type { PawnShapeArt, PawnStyle } from './art'

/**
 * Où se pose un visage sur chaque forme, dans le repère du pion.
 *
 * Le dessin animé a un visage partout : on efface l'ancien et on redessine
 * dessus. L'émail et le bois n'en ont que quatre (loup, valet, joker, alien) :
 * les autres formes montrent le leur dans un médaillon, le temps de parler.
 */
export type FaceSpot = {
  /** Milieu des yeux, inclinaison, échelle (1 = 20 unités entre les yeux), hauteur de la bouche. */
  at: readonly [x: number, y: number, tilt: number, scale: number, mouth: number]
  /** Les épaules : hauteur, bords gauche et droit du corps à cette hauteur. */
  arms: readonly [y: number, left: number, right: number]
  /** Surface du dessin qui porte déjà un visage : [zone, contour]. */
  skin?: readonly [zone: number, outline: number]
  /** Les traits de ce visage au dessin animé : des îlots d'encre, par leur rang dans `t`. */
  ink?: readonly number[]
  /** Un trait soudé au contour, recouvert à la main. */
  patch?: string
  /** Surface à remettre à nu sous le médaillon : les points d'un dé, le robinet d'un tonneau. */
  bare?: readonly [zone: number, outline: number]
  /** Médaillon : centre et rayons. */
  plate?: readonly [x: number, y: number, rx: number, ry: number]
  /** Une truffe pour nez. */
  muzzle?: true
  /** Un museau, une moustache : la bouche reste, seul le regard change. */
  eyesOnly?: true
}

const SPOTS: Readonly<Record<PawnStyle, Readonly<Record<string, FaceSpot>>>> = {
  dessin: {
    pion: { at: [47.3, 41, 0, 0.885, 13.5], arms: [92, 18.5, 82], skin: [0, 0], ink: [4, 5, 6, 7, 8, 9] },
    bouchon: { at: [46.5, 61.5, 5, 1.065, 16.9], arms: [80, 14.5, 85], skin: [0, 0], ink: [5, 6, 8, 10, 11, 12, 13] },
    de: { at: [38.4, 71, 3, 1.1, 16.3], arms: [84, 9, 95], skin: [0, 0], ink: [2, 3, 4, 5, 6, 7, 8] },
    jeton: { at: [50.6, 40.3, 0, 0.92, 7.5], arms: [82, 8.5, 91], skin: [0, 6], ink: [6, 7, 8, 9, 10, 11, 12] },
    shooter: { at: [48.9, 56, 0, 1.08, 17.7], arms: [80, 18, 83], skin: [0, 3], ink: [4, 5, 6, 7, 8, 9, 10] },
    boule: { at: [54.2, 68.6, 0, 1.075, 14], arms: [78, 13.5, 92.5], skin: [0, 0], ink: [2, 3, 4, 5, 6] },
    chope: { at: [45, 66.3, 0, 0.893, 13], arms: [80, 18.5, 94.5], skin: [0, 0], ink: [6, 7, 8, 9, 10, 12, 13] },
    bouteille: { at: [50.5, 77.5, 0, 0.978, 10.9], arms: [80, 15.5, 85], skin: [0, 0], ink: [3, 4, 5, 6, 7, 8] },
    cavalier: { at: [42.5, 43, 10, 0.69, 7.1], arms: [74, 11.5, 90.5], skin: [0, 5], eyesOnly: true, ink: [14, 15, 16] },
    loup: { at: [44.5, 72, 2, 0.828, 26.8], arms: [96, 26, 80.5], skin: [1, 0], eyesOnly: true, ink: [5], patch: 'M30.3 75.1L30.2 71.5C30.4 68 31.6 64.6 33.6 62.9C35.6 61.3 38 61.6 39.2 63.6C40 65 40.2 67 41.2 69.3L45 72L44 78.4L37.6 78.2L33.5 76Z' },
    cocktail: { at: [48.4, 63.5, 0, 0.854, 5.6], arms: [72, 18.5, 79], skin: [0, 1], ink: [3, 4, 5, 6, 7, 8, 9] },
    quille: { at: [50, 74.6, 0, 0.99, 17.6], arms: [80, 18, 82], skin: [0, 0], ink: [1, 2, 3, 4, 5, 6, 7, 8] },
    tonneau: { at: [47.7, 64, 0, 1.095, 10.4], arms: [80, 8, 92], skin: [0, 0], ink: [17, 18, 19, 20, 21, 22] },
    valet: { at: [44, 63.8, 0, 0.61, 20], arms: [80, 9.5, 91], skin: [0, 0], eyesOnly: true, ink: [12, 15, 16], patch: 'M32 59H42.6V64.9L41 65.1L38.6 66L36 67L34.2 67.4L32 66Z' },
    dame: { at: [46.8, 64.5, 0, 0.98, 11.7], arms: [80, 26.5, 70.5], skin: [1, 0], ink: [5, 6, 7, 8, 9, 10, 11] },
    roi: { at: [52.5, 60, 0, 0.782, 21.6], arms: [96, 17, 83.5], skin: [0, 0], eyesOnly: true, ink: [9, 10] },
    alien: { at: [51.6, 62.8, 0, 0.675, 11.2], arms: [92, 6.5, 94.5], skin: [1, 0], ink: [12, 13, 15, 16, 17, 18] },
    joker: { at: [47.9, 45, 0, 0.725, 17.8], arms: [80, 24, 75.5], skin: [0, 1], ink: [12, 13, 14, 15, 17, 19, 21, 23] },
    diamant: { at: [51, 53.5, 0, 1.24, 12.3], arms: [80, 24, 75], skin: [0, 0], ink: [5, 6, 7, 8, 9, 14, 15] },
    machine: { at: [46.4, 52.2, 0, 0.77, 13.6], arms: [80, 10.5, 84], skin: [0, 6], ink: [18, 19, 20, 22, 23], patch: 'M28.5 57.5H62V62.5L59 66L53 73.7H38L30 64L28.5 62Z' },
    dealer: { at: [48.6, 53.5, 0, 0.875, 14.2], arms: [80, 10, 89.5], skin: [0, 0], ink: [10, 11, 12, 13, 14, 15] },
    as: { at: [50, 62.6, 0, 0.85, 15.4], arms: [80, 6, 93], skin: [0, 0], ink: [6, 7, 10, 11, 12, 13, 14] },
  },
  email: {
    pion: { at: [50.5, 34, 0, 0.74, 12], arms: [92, 14.5, 86], plate: [50.5, 37.5, 16.5, 16.5] },
    bouchon: { at: [48, 64, 0, 0.9, 13], arms: [80, 14, 82.5], plate: [48, 69, 20.5, 20] },
    de: { at: [50, 55, 0, 1.1, 13], arms: [84, 4.5, 95.5], plate: [50, 61, 25, 24.5], bare: [0, 0] },
    jeton: { at: [50.5, 57, 0, 0.95, 13], arms: [82, 7.5, 92], plate: [50.5, 63, 22.5, 22.5] },
    shooter: { at: [49, 62.5, 0, 0.82, 13], arms: [80, 16, 82], plate: [49, 67.5, 19, 18] },
    boule: { at: [50, 52, 0, 1.1, 13], arms: [78, 9, 90.5], plate: [49.8, 58, 25, 25] },
    chope: { at: [45, 38, 0, 0.72, 11.5], arms: [80, 16, 97] },
    bouteille: { at: [50, 74, 0, 0.88, 12.5], arms: [80, 12, 88], skin: [1, 0] },
    cavalier: { at: [42, 41, 8, 0.62, 7], arms: [74, 28.5, 88], plate: [42, 41, 11.5, 7.5], eyesOnly: true },
    loup: { at: [50.5, 78, 0, 1.05, 13], arms: [96, 18, 83.5], skin: [0, 0], muzzle: true },
    cocktail: { at: [45, 60, 0, 0.78, 12], arms: [72, 23.5, 67.5], plate: [45, 65, 17, 16.5] },
    quille: { at: [51, 26.5, 0, 0.58, 12], arms: [80, 19, 81], plate: [51, 27.5, 12, 12] },
    tonneau: { at: [50, 56, 0, 0.95, 13], arms: [80, 10, 90], plate: [50, 63, 21.5, 22] },
    valet: { at: [50.6, 70, 0, 0.56, 11.5], arms: [80, 9.5, 90.5], skin: [0, 3] },
    dame: { at: [50, 70, 0, 0.68, 12], arms: [80, 26.5, 74], plate: [50, 74, 15, 14.5] },
    roi: { at: [50, 56, 0, 0.68, 12], arms: [96, 17.5, 82.5], plate: [50, 60, 15, 15] },
    alien: { at: [51.3, 56, 0, 0.6, 10.5], arms: [92, 11.5, 88], skin: [1, 4] },
    joker: { at: [49.8, 41, 0, 0.6, 9.5], arms: [80, 16.5, 83.5], skin: [1, 8] },
    diamant: { at: [50, 50, 0, 0.9, 12.5], arms: [80, 22.5, 76], plate: [50, 55.5, 20, 19] },
    machine: { at: [48, 44, 0, 0.62, 12], arms: [80, 11, 89], plate: [48, 47.5, 15, 14] },
    dealer: { at: [50, 50, 0, 0.92, 12.5], arms: [80, 14, 85.5], plate: [50, 55.5, 20, 19.5] },
    as: { at: [50, 53, 0, 0.82, 12.5], arms: [80, 6.5, 93.5], plate: [50, 58, 18, 17.5] },
  },
  bois: {
    pion: { at: [50, 34, 0, 0.74, 12], arms: [92, 11, 89], plate: [50, 37.5, 16.5, 16.5] },
    bouchon: { at: [48.5, 64, 0, 0.9, 13], arms: [80, 13.5, 85.5], plate: [48.5, 70, 20.5, 20] },
    de: { at: [49.5, 53, 0, 1.1, 13], arms: [84, 3.5, 96.5], plate: [49.5, 59, 25, 24.5], bare: [0, 0] },
    jeton: { at: [50, 58, 0, 0.95, 13], arms: [82, 6, 93.5], plate: [50, 64, 22.5, 22.5] },
    shooter: { at: [47, 64, 0, 0.82, 13], arms: [80, 13.5, 85.5], plate: [47, 69, 19, 18] },
    boule: { at: [50.2, 53, 0, 1.1, 13], arms: [78, 7, 92], plate: [50.2, 59, 25.5, 26] },
    chope: { at: [44, 40, 0, 0.72, 11.5], arms: [80, 13, 98] },
    bouteille: { at: [50, 75, 0, 0.9, 12.5], arms: [80, 10.5, 89], skin: [1, 0] },
    cavalier: { at: [44, 42, 8, 0.62, 7], arms: [74, 15.5, 90.5], plate: [44, 42, 11.5, 7.5], eyesOnly: true },
    loup: { at: [50, 78, 0, 1.05, 13], arms: [96, 16, 83.5], skin: [0, 0], muzzle: true },
    cocktail: { at: [45, 61, 0, 0.78, 12], arms: [72, 14, 76.5], plate: [45, 66, 17, 16.5] },
    quille: { at: [51, 26.5, 0, 0.6, 12], arms: [80, 18.5, 82], plate: [51, 27.5, 13, 12.5] },
    tonneau: { at: [50, 58, 0, 0.95, 13], arms: [80, 9, 91], plate: [50, 65, 21.5, 22] },
    valet: { at: [50.4, 71, 0, 0.58, 11.5], arms: [80, 8.5, 91.5], skin: [0, 3] },
    dame: { at: [50, 70, 0, 0.68, 12], arms: [80, 27.5, 72.5], plate: [50, 74, 15, 14.5] },
    roi: { at: [50, 60, 0, 0.68, 12], arms: [96, 15, 85.5], plate: [50, 64, 15, 15] },
    alien: { at: [50.3, 60.5, 0, 0.6, 10.5], arms: [92, 4, 96], plate: [50.3, 63.5, 13, 12] },
    joker: { at: [49.3, 43, 0, 0.6, 9.5], arms: [80, 21, 76.5], plate: [49.3, 46, 14, 13] },
    diamant: { at: [50, 50, 0, 0.9, 12.5], arms: [80, 14.5, 85], plate: [50, 55.5, 20, 19] },
    machine: { at: [49.5, 47, 0, 0.62, 12], arms: [80, 9, 90.5], plate: [49.5, 50.5, 15, 14] },
    dealer: { at: [50, 50, 0, 0.92, 12.5], arms: [80, 10, 90], plate: [50, 55.5, 20, 19.5] },
    as: { at: [50, 50, 0, 0.86, 12.5], arms: [80, 6, 93.5], plate: [50, 55, 19, 18.5] },
  },
}

const outlines = (path: string) => path.split(/(?=M)/)

/** Le contour d'une surface, sans ses trous. */
export function outlineOf(shape: PawnShapeArt, [zone, index]: readonly [zone: number, outline: number]): string {
  return outlines(shape.a[zone][1])[index]
}

/** Le dessin sans son visage : ses traits d'encre partent, la peau se referme dessous. */
export function withoutFace(shape: PawnShapeArt, { skin, ink, eyesOnly }: FaceSpot): PawnShapeArt {
  if (!skin || !ink || !shape.t) return shape
  const parts = outlines(shape.t)
  const closed = eyesOnly ? ink.map((i) => parts[i]).join('') : outlineOf(shape, skin)
  return { ...shape, a: [...shape.a, [shape.a[skin[0]][0], closed]], t: parts.filter((_, i) => !ink.includes(i)).join('') }
}

export function faceSpot(style: PawnStyle, shape: string): FaceSpot | null {
  return Object.prototype.hasOwnProperty.call(SPOTS[style], shape) ? SPOTS[style][shape] : null
}

/** Ce pion a-t-il un visage même quand il se tait ? */
export function hasOwnFace(style: PawnStyle, shape: string): boolean {
  return style === 'dessin' || (faceSpot(style, shape)?.skin !== undefined && shape !== 'bouteille')
}
