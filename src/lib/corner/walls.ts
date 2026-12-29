/**
 * Le mur du coin : un papier peint (choisi) dans les couleurs de l'effet du
 * nom (qui suit). Module partagé client/serveur ; les motifs sortent en SVG.
 */

export type WallId = 'rayures' | 'pois' | 'briques' | 'losanges' | 'carreaux' | 'lambris' | 'etoiles' | 'feuilles'

export const WALLS: readonly { id: WallId; level: number }[] = [
  { id: 'rayures', level: 1 },
  { id: 'pois', level: 1 },
  { id: 'briques', level: 2 },
  { id: 'losanges', level: 4 },
  { id: 'carreaux', level: 5 },
  { id: 'lambris', level: 7 },
  { id: 'etoiles', level: 9 },
  { id: 'feuilles', level: 12 },
]

export const DEFAULT_WALL: WallId = 'rayures'

export function findWall(id: unknown): { id: WallId; level: number } | null {
  return WALLS.find((wall) => wall.id === id) ?? null
}

/** Les papiers peints qui s'ouvrent en passant du niveau `from` (exclu) au niveau `to` (inclus). */
export function wallsBetweenLevels(from: number, to: number): WallId[] {
  return WALLS.filter((wall) => wall.level > from && wall.level <= to).map((wall) => wall.id)
}

const INK = '#1a100b'
const CREAM = '#fdeccb'

/** `line` : le motif ; `base` : le fond ; `text` : ce qui se lit dessus (et le troisième ton du motif). */
export type WallPalette = { line: string; base: string; text: string }

const palette = (line: string, base: string, text: string): WallPalette => ({ line, base, text })

const PLAIN = palette('#efcf8c', '#f6dca3', INK)

const PALETTES: Readonly<Record<string, WallPalette>> = {
  red: palette('#b22933', '#c82d38', CREAM),
  blue: palette('#2b47b5', '#3757d6', CREAM),
  emerald: palette('#14573e', '#1a7050', CREAM),
  ocean: palette('#11658d', '#177ba8', CREAM),
  ice: palette('#86c9e2', '#a3d9ec', INK),
  fire: palette('#d4471a', '#ea5c20', CREAM),
  purple: palette('#5a2f96', '#6d3bb2', CREAM),
  sunset: palette('#e0573f', '#ee7350', INK),
  lightning: palette('#f0ae1c', '#fcbb28', INK),
  neon: palette('#2a1350', '#391b6c', CREAM),
  gold: palette('#d6970f', '#e6aa22', INK),
  galaxy: palette('#1c1947', '#29255f', CREAM),
  matrix: palette('#0c2d1a', '#124026', CREAM),
  cyber: palette('#0e3846', '#154c5e', CREAM),
  toast: palette('#b2651a', '#c67624', CREAM),
  rainbow: palette('#bd2c37', '#f2752f', CREAM),
}

/** Les couleurs du mur : celles de l'effet du nom, le papier clair sans effet. */
export function wallPalette(effect: string | null | undefined): WallPalette {
  return (effect && PALETTES[effect]) || PLAIN
}

/** Un carreau de motif : sa taille, puis son dessin (le fond est peint à part). */
type Tile = readonly [width: number, height: number, drawing: string]

const dot = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`

const TILES: Readonly<Record<WallId, (p: WallPalette) => Tile>> = {
  rayures: ({ line, base }) => [
    52, 52,
    `<path d="M0 0H26V52H0Z" fill="${line}"/><path d="M4 0V52M22 0V52" stroke="${base}" stroke-width="1.6"/>`,
  ],
  pois: ({ line }) => [44, 44, dot(11, 11, 7, line) + dot(33, 33, 7, line)],
  briques: ({ line }) => [
    60, 36,
    `<path d="M0 1.5H60M0 19.5H60M1.5 1.5V19.5M31.5 19.5V37.5" stroke="${line}" stroke-width="3.2"/>`,
  ],
  losanges: ({ line, base, text }) => [
    48, 66,
    `<path d="M24 3L45 33L24 63L3 33Z" fill="${line}"/><path d="M24 23L31 33L24 43L17 33Z" fill="${base}"/>` +
      dot(0, 0, 3.2, text) + dot(48, 0, 3.2, text) + dot(0, 66, 3.2, text) + dot(48, 66, 3.2, text),
  ],
  carreaux: ({ line }) => [48, 48, `<path d="M0 0H24V24H0ZM24 24H48V48H24Z" fill="${line}"/>`],
  lambris: ({ line }) => [
    44, 372,
    `<path d="M2 0V372" stroke="${line}" stroke-width="5"/><path d="M10 0V372" stroke="${line}" stroke-width="1.5"/>`,
  ],
  etoiles: ({ line, text }) => [
    92, 92,
    `<path d="M0 0H92V92H0Z" fill="${line}"/><path d="M24 8L27 21L40 24L27 27L24 40L21 27L8 24L21 21Z" fill="${text}"/>` +
      `<path d="M70 56L72 64L80 66L72 68L70 76L68 68L60 66L68 64Z" fill="${text}"/>` +
      dot(66, 20, 2.6, text) + dot(26, 70, 2.6, text) + dot(48, 46, 1.8, text),
  ],
  feuilles: ({ line }) => [
    84, 84,
    `<g fill="${line}"><path d="M42 80C38 58 38 34 42 6C46 34 46 58 42 80Z"/>` +
      '<path d="M42 26C52 10 66 6 76 8C74 22 60 32 43 34ZM42 26C32 10 18 6 8 8C10 22 24 32 41 34ZM43 52C54 38 68 34 78 37C75 50 60 60 43 60ZM41 52C30 38 16 34 6 37C9 50 24 60 41 60Z"/></g>',
  ],
}

export type WallPaint = { backgroundColor: string; backgroundImage: string; backgroundSize: string }

/** Le papier peint en style CSS : il se répète à toute largeur, sans image à charger. */
export function wallPaint(id: WallId, effect: string | null | undefined, scale = 1): WallPaint {
  const colors = wallPalette(effect)
  const [width, height, drawing] = TILES[id](colors)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${drawing}</svg>`
  return {
    backgroundColor: colors.base,
    backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(svg)}")`,
    backgroundSize: `${width * scale}px ${height * scale}px`,
  }
}
