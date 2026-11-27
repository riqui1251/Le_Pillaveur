/**
 * Géométrie des pions, en unités de pion : hauteur ≈ 1, y vers le haut,
 * socle en 0. Un profil décrit la moitié droite d'une pièce tournée ; le
 * moteur la reflète pour obtenir la silhouette entière.
 */

export type Pt = readonly [number, number]

export type ProfileCmd =
  | readonly ['M' | 'L', number, number]
  | readonly ['K']
  | readonly ['Q', number, number, number, number]
  | readonly ['C', number, number, number, number, number, number]

export type Profile = readonly ProfileCmd[]

/** Échantillonne un profil en points ; `K` double le point courant pour garder une arête vive. */
export function sampleProfile(cmds: Profile, n = 10): Pt[] {
  const pts: Pt[] = []
  let cx = 0
  let cy = 0
  for (const c of cmds) {
    switch (c[0]) {
      case 'M':
      case 'L':
        cx = c[1]
        cy = c[2]
        pts.push([cx, cy])
        break
      case 'K':
        pts.push([cx, cy])
        break
      case 'Q':
        for (let i = 1; i <= n; i++) {
          const s = i / n, a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, d = s * s
          pts.push([a * cx + b * c[1] + d * c[3], a * cy + b * c[2] + d * c[4]])
        }
        cx = c[3]
        cy = c[4]
        break
      case 'C':
        for (let i = 1; i <= n; i++) {
          const s = i / n, a = (1 - s) ** 3, b = 3 * (1 - s) ** 2 * s, d = 3 * (1 - s) * s * s, e = s ** 3
          pts.push([a * cx + b * c[1] + d * c[3] + e * c[5], a * cy + b * c[2] + d * c[4] + e * c[6]])
        }
        cx = c[5]
        cy = c[6]
        break
    }
  }
  return pts
}

/** Rayon du profil échantillonné à la hauteur `y` (0 hors du profil). */
export function rAt(pts: readonly Pt[], y: number): number {
  for (let i = 1; i < pts.length; i++) {
    const [r0, y0] = pts[i - 1], [r1, y1] = pts[i]
    if ((y >= y0 && y <= y1) || (y <= y0 && y >= y1)) {
      if (y1 === y0) return Math.max(r0, r1)
      return r0 + (r1 - r0) * ((y - y0) / (y1 - y0))
    }
  }
  return 0
}

export const PROF: Record<'pion' | 'bouchon' | 'quille' | 'roi' | 'chope', Profile> = {
  pion: [['M', 0, 0], ['L', .33, 0], ['K'], ['L', .33, .035], ['Q', .33, .078, .27, .097], ['Q', .192, .12, .172, .2], ['Q', .142, .33, .136, .47], ['Q', .134, .532, .2, .55], ['Q', .218, .567, .2, .587], ['Q', .152, .602, .112, .62], ['L', .102, .69], ['L', 0, .69]],
  bouchon: [['M', 0, 0], ['L', .2, 0], ['Q', .216, .008, .216, .03], ['L', .2, .44], ['Q', .2, .47, .236, .49], ['Q', .312, .53, .312, .62], ['Q', .312, .745, .22, .8], ['Q', .14, .852, 0, .856]],
  quille: [['M', 0, 0], ['L', .15, 0], ['Q', .2, .02, .235, .12], ['Q', .272, .25, .255, .36], ['Q', .24, .47, .16, .56], ['Q', .1, .62, .098, .68], ['Q', .1, .74, .135, .79], ['Q', .166, .85, .15, .92], ['Q', .126, .99, 0, 1]],
  roi: [['M', 0, 0], ['L', .34, 0], ['K'], ['L', .34, .035], ['Q', .34, .078, .28, .097], ['Q', .2, .12, .18, .2], ['Q', .15, .36, .15, .5], ['Q', .15, .55, .215, .57], ['Q', .232, .585, .215, .602], ['Q', .16, .615, .14, .64], ['Q', .16, .74, .2, .86], ['L', .2, .9], ['K'], ['L', 0, .9]],
  chope: [['M', 0, 0], ['L', .27, 0], ['Q', .292, 0, .292, .028], ['L', .272, .05], ['Q', .3, .3, .272, .575], ['L', .292, .6], ['L', .292, .63], ['L', 0, .63]],
}

export const HEART: Profile = [['M', 0, -.35], ['C', -.1, -.2, -.5, 0, -.5, .3], ['C', -.5, .55, -.2, .62, 0, .38], ['C', .2, .62, .5, .55, .5, .3], ['C', .5, 0, .1, -.2, 0, -.35]]
