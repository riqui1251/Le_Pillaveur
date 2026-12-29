/**
 * Titres d'affiche : la lettre la plus grande possible sans jamais déborder.
 *
 * CSS ne sait pas ajuster un corps à la largeur d'un mot. On connaît donc la
 * chasse des capitales de la lettre d'affiche (Sofia Sans Extra Condensed 900,
 * src/app/fonts.ts), mesurée au navigateur : la largeur d'un titre se calcule,
 * et le serveur rend déjà le bon corps, sans mesure après coup ni texte qui
 * saute. Changer de police, c'est remesurer ce tableau.
 */

/** Largeur des caractères, en millièmes du corps. */
const ADVANCE: Readonly<Record<string, number>> = {
  A: 463, B: 440, C: 468, D: 469, E: 395, F: 389, G: 473, H: 480, I: 216, J: 216, K: 462, L: 361, M: 582, N: 481,
  O: 472, P: 421, Q: 472, R: 452, S: 408, T: 404, U: 472, V: 464, W: 645, X: 446, Y: 446, Z: 404, Œ: 635, Æ: 620,
  0: 439, 1: 383, 2: 398, 3: 411, 4: 455, 5: 417, 6: 438, 7: 409, 8: 442, 9: 437,
  ' ': 126, '\u00a0': 126, "'": 187, '’': 269, '!': 242, '?': 381, '¿': 380, '¡': 234, '.': 247, '/': 331, '-': 343, '–': 518,
  ':': 237, '…': 696, ',': 269, ';': 257, '«': 444, '»': 444, '“': 458, '”': 469, '‘': 258, '"': 372, '(': 218, ')': 218,
  '+': 420, '×': 420, '&': 473, '%': 677, '€': 453, '·': 257, '—': 613, '\u2060': 0,
}
const ADVANCE_LOWER: Readonly<Record<string, number>> = {
  a: 380, b: 394, c: 383, d: 394, e: 394, f: 295, g: 388, h: 398, i: 199, j: 196, k: 408, l: 199, m: 588, n: 398,
  o: 394, p: 393, q: 394, r: 300, s: 362, t: 320, u: 395, v: 395, w: 562, x: 409, y: 391, z: 364, œ: 599, æ: 580, ß: 442,
}
/** Caractère inconnu : la largeur d'un M, pour se tromper du côté qui rentre. */
const UNKNOWN = ADVANCE.M

/** Largeur d'un texte en capitales, en cadratins, interlettrage compris. */
export function letteringWidth(text: string, tracking = 0): number {
  const letters = [...text.toUpperCase()]
  const sum = letters.reduce((total, letter) => {
    const base = letter in ADVANCE ? letter : letter.normalize('NFD')[0]
    return total + (ADVANCE[base] ?? UNKNOWN)
  }, 0)
  return sum / 1000 + tracking * Math.max(0, letters.length - 1)
}

/** Largeur d'un texte tel qu'il est écrit, minuscules comprises, en cadratins : un nom, un titre courant. */
export function textWidth(text: string): number {
  const sum = [...text].reduce((total, letter) => {
    const base = letter in ADVANCE || letter in ADVANCE_LOWER ? letter : letter.normalize('NFD')[0]
    return total + (ADVANCE[base] ?? ADVANCE_LOWER[base] ?? UNKNOWN)
  }, 0)
  return sum / 1000
}

type Piece = { text: string; /** Collé au morceau d'avant (après un trait d'union), sans espace. */ glued: boolean }

/** Là où un titre peut se couper : entre deux mots, après un trait d'union (sauf suivi d'U+2060) ; jamais devant un signe seul (« Menteur ? »). */
function piecesOf(title: string): Piece[] {
  const pieces: Piece[] = []
  for (const word of title.split(/\s+/).filter(Boolean)) {
    if (pieces.length > 0 && /^[!?:»…]+$/.test(word)) {
      pieces[pieces.length - 1].text += `\u00a0${word}`
      continue
    }
    const parts = word.match(/(?:[^-]|-\u2060)+-*|-+/g) ?? [word]
    parts.forEach((text, k) => pieces.push({ text, glued: k > 0 }))
  }
  return pieces
}

const joined = (pieces: Piece[]) =>
  pieces.reduce((line, piece, k) => (k === 0 ? piece.text : `${line}${piece.glued ? '' : ' '}${piece.text}`), '')

/** Un accent au-dessus d'une capitale : il monte toucher la ligne du dessus. */
const hasRoof = (line: string) => /[\u0300-\u030c]/.test(line.normalize('NFD'))

export type FittedTitle = {
  lines: string[]
  /** Largeur de la plus longue, en cadratins : corps = largeur à remplir / em. */
  em: number
  /** Une ligne, passé la première, porte un accent : elles demandent un peu plus d'air. */
  roofed: boolean
}

/**
 * Coupe un titre d'affiche en lignes (trois au plus) : la coupe qui laisse le
 * plus grand corps, sachant que `cap(lignes)` est le corps permis par la
 * hauteur et `width` la largeur à remplir, dans la même unité. `capitals` à
 * faux : le texte s'affiche tel qu'il est écrit, minuscules comprises.
 * `breath` : ce qu'on préfère une coupe après un signe, comme on respire en
 * parlant (« Ah ! / Quand même. ») ; 1, seule la taille compte.
 */
export function fitTitle(
  title: string,
  {
    width,
    cap,
    tracking = 0,
    capitals = true,
    breath = 1,
  }: { width: number; cap: (lines: number) => number; tracking?: number; capitals?: boolean; breath?: number }
): FittedTitle {
  const pieces = piecesOf(title)
  const measure = (line: string) => (capitals ? letteringWidth(line, tracking) : textWidth(line))
  let best: { lines: string[]; em: number; size: number } | null = null
  const consider = (lines: string[]) => {
    const em = Math.max(...lines.map(measure))
    const breathes = lines.slice(0, -1).some((line) => /[.,;:!?…]$/.test(line))
    const size = Math.min(cap(lines.length), width / em) * (breathes ? breath : 1)
    // À corps égal, la coupe la mieux partagée : « À Vue / de Nez », pas « À / Vue de Nez ».
    if (!best || size > best.size + 0.01 || (size > best.size - 0.01 && em < best.em)) best = { lines, em, size }
  }
  const split = (from: number, left: number, lines: string[]) => {
    if (from === pieces.length) return consider(lines)
    if (left === 0) return
    for (let to = from + 1; to <= pieces.length; to++) split(to, left - 1, [...lines, joined(pieces.slice(from, to))])
  }
  split(0, 3, [])
  const { lines, em } = best ?? { lines: [title], em: measure(title) }
  return { lines, em, roofed: lines.slice(1).some(hasRoof) }
}
