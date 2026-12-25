import { DEFAULT_PAWN_LOOK, sanitizePawnLook, type PawnLook } from '../look'

/**
 * Dessins des pions, chargés à la demande : un petit fichier par forme et par
 * style, un pour les coiffes, un pour les accessoires. Une page ne télécharge
 * que les pions qu'elle montre.
 *
 * Les chemins sont en vingtièmes d'unité. Une forme est posée dans le repère
 * du pion (viewBox "0 -12 100 142") ; une pièce fait 40 unités de large,
 * centrée en x, son bas à 0.
 */

export type PawnStyle = 'dessin' | 'email' | 'bois'

/** Une surface peinte : [rôle ou couleur, chemin]. */
export type PawnZone = readonly [paint: string, path: string]

export type PawnDrawing = {
  /** Silhouette. */
  s: string
  a: readonly PawnZone[]
  /** Surfaces posées par-dessus, sans filet (reflets, sourires, lettres). */
  x?: readonly PawnZone[]
  /** Dessin animé : trous du trait d'encre, et couleur du fond d'une pièce. */
  t?: string
  f?: string
  /** Émail : demi-largeur du bord d'or, taille d'un pixel de l'original, verres d'une monture. */
  e?: number
  u?: number
  g?: string
}

export type PawnAnchors = {
  /** Coiffe : x, y du front, largeur de tête, inclinaison. */
  h: readonly number[]
  /** Yeux : x, y, écart, inclinaison. */
  y: readonly number[]
  /** Sous le nez : x, y, largeur, inclinaison. */
  b: readonly number[]
  /** Nœud : x, y, largeur. */
  n: readonly number[]
  /** Collier : x, y, demi-largeur, creux. */
  c: readonly number[]
  /** Médaille : x, y du haut, largeur. */
  d: readonly number[]
  /** Hauteur de l'auréole, quand une couronne ou des oreilles dépassent. */
  a?: number
  /** Chapeau pointu glissé derrière une couronne : hauteur de son bas. */
  q?: number
}

/** `b` : cadre de la forme [gauche, haut, droite, bas]. */
export type PawnShapeArt = PawnDrawing & { b: readonly number[]; p: PawnAnchors }
/** `h` : hauteur ; `q` : réglages de pose (voir pose.ts). */
export type PawnPieceArt = PawnDrawing & { h: number; q?: readonly number[] }
export type PawnPieces = Readonly<Record<string, PawnPieceArt>>

/** waiting : dessin en route ; partial : le pion est là, une pièce portée manque ; failed : pas de dessin. */
export type PawnArtState = 'waiting' | 'ready' | 'partial' | 'failed'

/* Une ligne par fichier, jamais un gabarit : react-loadable-manifest.json ne
   liste que les imports écrits en toutes lettres, et c'est là que le service
   worker trouve les dessins à garder hors ligne. */
const LOADERS: Readonly<Record<PawnStyle, Readonly<Record<string, () => Promise<{ default: unknown }>>>>> = {
  dessin: {
    pion: () => import('./art/dessin/pion.json'),
    bouchon: () => import('./art/dessin/bouchon.json'),
    de: () => import('./art/dessin/de.json'),
    jeton: () => import('./art/dessin/jeton.json'),
    shooter: () => import('./art/dessin/shooter.json'),
    boule: () => import('./art/dessin/boule.json'),
    chope: () => import('./art/dessin/chope.json'),
    bouteille: () => import('./art/dessin/bouteille.json'),
    cavalier: () => import('./art/dessin/cavalier.json'),
    loup: () => import('./art/dessin/loup.json'),
    cocktail: () => import('./art/dessin/cocktail.json'),
    quille: () => import('./art/dessin/quille.json'),
    tonneau: () => import('./art/dessin/tonneau.json'),
    valet: () => import('./art/dessin/valet.json'),
    dame: () => import('./art/dessin/dame.json'),
    roi: () => import('./art/dessin/roi.json'),
    alien: () => import('./art/dessin/alien.json'),
    joker: () => import('./art/dessin/joker.json'),
    diamant: () => import('./art/dessin/diamant.json'),
    machine: () => import('./art/dessin/machine.json'),
    dealer: () => import('./art/dessin/dealer.json'),
    as: () => import('./art/dessin/as.json'),
    coiffes: () => import('./art/dessin/coiffes.json'),
    accessoires: () => import('./art/dessin/accessoires.json'),
  },
  email: {
    pion: () => import('./art/email/pion.json'),
    bouchon: () => import('./art/email/bouchon.json'),
    de: () => import('./art/email/de.json'),
    jeton: () => import('./art/email/jeton.json'),
    shooter: () => import('./art/email/shooter.json'),
    boule: () => import('./art/email/boule.json'),
    chope: () => import('./art/email/chope.json'),
    bouteille: () => import('./art/email/bouteille.json'),
    cavalier: () => import('./art/email/cavalier.json'),
    loup: () => import('./art/email/loup.json'),
    cocktail: () => import('./art/email/cocktail.json'),
    quille: () => import('./art/email/quille.json'),
    tonneau: () => import('./art/email/tonneau.json'),
    valet: () => import('./art/email/valet.json'),
    dame: () => import('./art/email/dame.json'),
    roi: () => import('./art/email/roi.json'),
    alien: () => import('./art/email/alien.json'),
    joker: () => import('./art/email/joker.json'),
    diamant: () => import('./art/email/diamant.json'),
    machine: () => import('./art/email/machine.json'),
    dealer: () => import('./art/email/dealer.json'),
    as: () => import('./art/email/as.json'),
    coiffes: () => import('./art/email/coiffes.json'),
    accessoires: () => import('./art/email/accessoires.json'),
  },
  bois: {
    pion: () => import('./art/bois/pion.json'),
    bouchon: () => import('./art/bois/bouchon.json'),
    de: () => import('./art/bois/de.json'),
    jeton: () => import('./art/bois/jeton.json'),
    shooter: () => import('./art/bois/shooter.json'),
    boule: () => import('./art/bois/boule.json'),
    chope: () => import('./art/bois/chope.json'),
    bouteille: () => import('./art/bois/bouteille.json'),
    cavalier: () => import('./art/bois/cavalier.json'),
    loup: () => import('./art/bois/loup.json'),
    cocktail: () => import('./art/bois/cocktail.json'),
    quille: () => import('./art/bois/quille.json'),
    tonneau: () => import('./art/bois/tonneau.json'),
    valet: () => import('./art/bois/valet.json'),
    dame: () => import('./art/bois/dame.json'),
    roi: () => import('./art/bois/roi.json'),
    alien: () => import('./art/bois/alien.json'),
    joker: () => import('./art/bois/joker.json'),
    diamant: () => import('./art/bois/diamant.json'),
    machine: () => import('./art/bois/machine.json'),
    dealer: () => import('./art/bois/dealer.json'),
    as: () => import('./art/bois/as.json'),
    coiffes: () => import('./art/bois/coiffes.json'),
    accessoires: () => import('./art/bois/accessoires.json'),
  },
}

type Entry = { data?: unknown; failed?: boolean; pending?: Promise<void> }

const entries = new Map<string, Entry>()
const listeners = new Set<() => void>()

/** Dessins dont ce look a besoin, la forme en tête ; un id inconnu retombe sur la pièce par défaut. */
export function pawnArtKey(input: PawnLook): string {
  const look = sanitizePawnLook(input) ?? DEFAULT_PAWN_LOOK
  const files = [look.shape]
  if (look.hat !== 'none') files.push('coiffes')
  if (look.acc !== 'none' || look.base === 'coussin') files.push('accessoires')
  return files.map((file) => `${look.style}/${file}`).join(' ')
}

function loadFile(name: string): Promise<void> {
  const entry = entries.get(name) ?? {}
  if (entry.data) return Promise.resolve()
  if (entry.pending) return entry.pending
  const settle = (data?: unknown) => {
    entry.data = data
    entry.failed = data === undefined
    entry.pending = undefined
    for (const notify of [...listeners]) notify()
  }
  const [style, file] = name.split('/')
  entry.pending = LOADERS[style as PawnStyle][file]().then((module) => settle(module.default), () => settle())
  entries.set(name, entry)
  return entry.pending
}

/** Charge les dessins d'une clé pawnArtKey ; ceux qui ont raté sont retentés. Ne rejette jamais. */
export async function loadPawnArt(key: string): Promise<void> {
  await Promise.all(key.split(' ').map(loadFile))
}

export function pawnArtState(key: string): PawnArtState {
  const [shape, ...pieces] = key.split(' ').map((name) => entries.get(name))
  if (!shape?.data) return shape?.failed ? 'failed' : 'waiting'
  if (pieces.every((piece) => piece?.data)) return 'ready'
  return pieces.every((piece) => piece?.data || piece?.failed) ? 'partial' : 'waiting'
}

function retryFailed() {
  for (const [name, entry] of entries) if (entry.failed) void loadFile(name)
}

/** Prévient à chaque dessin arrivé ou raté ; tant que quelqu'un écoute, les ratés repartent au retour du réseau. */
export function subscribePawnArt(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener('online', retryFailed)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener('online', retryFailed)
  }
}

const fileData = <T>(name: string) => entries.get(name)?.data as T | undefined

export const shapeArt = (style: PawnStyle, shape: string) => fileData<PawnShapeArt>(`${style}/${shape}`) ?? null

export function pieceArt(style: PawnStyle, file: 'coiffes' | 'accessoires', id: string): PawnPieceArt | null {
  const pieces = fileData<PawnPieces>(`${style}/${file}`)
  return pieces && Object.prototype.hasOwnProperty.call(pieces, id) ? pieces[id] : null
}
