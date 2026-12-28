import { DEFAULT_PAWN_LOOK, type PawnLook } from '@/lib/pawns/look'
import { loadPawnArt, pawnArtKey } from '@/lib/pawns/render'
import type { SeededRng } from '@/lib/petit-buveur/rng'

const inked = (shape: string, finish: string, more: Partial<PawnLook> = {}): PawnLook => ({
  ...DEFAULT_PAWN_LOOK,
  style: 'dessin',
  shape,
  finish,
  ...more,
})

/**
 * Les figurants, tous dessinés les yeux grands ouverts : on doit voir d'un coup d'œil qui s'endort.
 * D'autres formes du dessin animé rient les yeux fermés ou ont l'air de somnoler.
 */
const EXTRAS: readonly PawnLook[] = [
  inked('dame', 'rose'),
  inked('cavalier', 'bleu'),
  inked('joker', 'violet'),
  inked('cocktail', 'vert'),
  inked('shooter', 'ambre'),
  inked('machine', 'rouge'),
]

/** Jamais de figurant à la forme d'un joueur déjà en scène : personne ne doit se chercher. */
export const extrasFor = (onStage: readonly PawnLook[], count: number): PawnLook[] =>
  EXTRAS.filter(({ shape }) => onStage.every((look) => look.shape !== shape)).slice(0, count)

const COOL_FINISHES = new Set(['bleu', 'violet', 'vert', 'feutre', 'holo', 'nacre', 'verre'])

/** Quatre sosies : le pion du joueur, à un détail près. */
export function lookalikes(look: PawnLook): PawnLook[] {
  const [other, another] = COOL_FINISHES.has(look.finish) ? ['rouge', 'ambre'] : ['bleu', 'vert']
  return [
    { ...look, hat: look.hat === 'none' ? 'pointu' : 'none' },
    { ...look, finish: other },
    { ...look, hat: look.hat === 'couronne' ? 'beret' : 'couronne' },
    { ...look, finish: another, acc: look.acc === 'none' ? 'noeud' : 'none' },
  ]
}

const CROWD_SHAPES = ['pion', 'bouchon', 'de', 'jeton', 'boule', 'chope', 'bouteille', 'loup', 'quille', 'tonneau', 'valet', 'dame', 'roi', 'alien']
const CROWD_FINISHES = ['ivoire', 'encre', 'rouge', 'bleu', 'vert', 'ambre', 'rose', 'violet']
const CROWD_HATS = ['none', 'none', 'none', 'pointu', 'beret', 'melon']

/** Tête nue, aucune de ces formes n'a l'air de porter un chapeau : ni bouchon, ni mousse, ni couronne. */
const GUEST_SHAPES = ['pion', 'de', 'jeton', 'shooter', 'boule', 'tonneau', 'alien', 'quille']
/** Quatre chapeaux que personne ne prend pour autre chose. */
const GUEST_HATS = ['sombrero', 'hautforme', 'melon', 'beret']

/** Les dessins des figurants se chargent avant la première manche : une consigne ne dure que deux secondes. */
export function preloadMiniArt(look: PawnLook) {
  const base = { ...DEFAULT_PAWN_LOOK, style: look.style }
  const crowd = CROWD_SHAPES.map((shape) => ({ ...base, shape }))
  const hatted = [...CROWD_HATS, ...GUEST_HATS].map((hat) => ({ ...base, hat }))
  for (const one of [...EXTRAS, ...crowd, ...hatted, ...lookalikes(look)]) void loadPawnArt(pawnArtKey(one))
}

/** La file du videur, du trait du joueur : `hats` dit qui porte lequel des quatre chapeaux, 0 pour personne. */
export function guestsFor(look: PawnLook, hats: readonly number[], rng: SeededRng): PawnLook[] {
  const shapes = rng.shuffle(GUEST_SHAPES)
  const finishes = rng.shuffle(CROWD_FINISHES)
  return hats.map((hat, i) => ({
    ...DEFAULT_PAWN_LOOK,
    style: look.style,
    shape: shapes[i % shapes.length],
    finish: finishes[(i * 3) % finishes.length],
    hat: hat === 0 ? 'none' : GUEST_HATS[hat - 1],
  }))
}

/** Le reste de la foule, du même trait que le joueur : un pion doré au milieu des dessinés sauterait aux yeux. */
export function crowdFor(look: PawnLook, rng: SeededRng): PawnLook[] {
  const finishes = rng.shuffle([...CROWD_FINISHES, ...CROWD_FINISHES])
  return rng
    .shuffle(CROWD_SHAPES.filter((shape) => shape !== look.shape))
    .map((shape, i) => ({ ...DEFAULT_PAWN_LOOK, style: look.style, shape, finish: finishes[i], hat: rng.pick(CROWD_HATS) }))
}
