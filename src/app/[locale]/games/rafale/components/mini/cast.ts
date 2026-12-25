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

/** Jamais de figurant à la forme du joueur : il ne doit pas se chercher. */
export const extrasFor = (look: PawnLook, count: number): PawnLook[] => EXTRAS.filter(({ shape }) => shape !== look.shape).slice(0, count)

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

/** Les dessins des figurants se chargent avant la première manche : une consigne ne dure que deux secondes. */
export function preloadMiniArt(look: PawnLook) {
  const crowd = CROWD_SHAPES.map((shape) => ({ ...DEFAULT_PAWN_LOOK, style: look.style, shape }))
  for (const one of [...EXTRAS, ...crowd, ...lookalikes(look)]) void loadPawnArt(pawnArtKey(one))
}

/** Le reste de la foule, du même trait que le joueur : un pion doré au milieu des dessinés sauterait aux yeux. */
export function crowdFor(look: PawnLook, rng: SeededRng): PawnLook[] {
  const finishes = rng.shuffle([...CROWD_FINISHES, ...CROWD_FINISHES])
  return rng
    .shuffle(CROWD_SHAPES.filter((shape) => shape !== look.shape))
    .map((shape, i) => ({ ...DEFAULT_PAWN_LOOK, style: look.style, shape, finish: finishes[i], hat: rng.pick(CROWD_HATS) }))
}
