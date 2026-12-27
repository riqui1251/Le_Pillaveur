/**
 * Identité visuelle des cases du Petit Buveur — partagée local + online.
 *
 * Chaque type de case appartient à une FAMILLE (couleur) et porte une icône :
 * on comprend d'un coup d'œil si la case est un cadeau, une punition, un
 * déplacement ou une interaction, avant même de lire le texte.
 */

export type CaseFamily = 'bonus' | 'malus' | 'move' | 'interactive' | 'neutral'

/** Classes Tailwind par famille (palette « Cartes sur Table » : rouge, vert, bleu jeton, or, crème). */
export const CASE_FAMILY_STYLE: Record<
  CaseFamily,
  { border: string; bg: string; text: string; chip: string }
> = {
  bonus: {
    border: 'border-emerald-700/60',
    bg: 'bg-emerald-500/25',
    text: 'text-emerald-200',
    chip: 'border-emerald-700/60 bg-emerald-500/25 text-emerald-100',
  },
  malus: {
    border: 'border-suit-red',
    bg: 'bg-suit-red/20',
    text: 'text-red-200',
    chip: 'border-suit-red/60 bg-suit-red/25 text-ink',
  },
  move: {
    border: 'border-chip-blue',
    bg: 'bg-chip-blue/30',
    text: 'text-sky-100',
    chip: 'border-chip-blue bg-chip-blue/30 text-ink',
  },
  interactive: {
    border: 'border-line',
    bg: 'bg-gold/30',
    text: 'text-pop',
    chip: 'border-line bg-gold/40 text-pop',
  },
  neutral: {
    border: 'border-line',
    bg: 'bg-paper',
    text: 'text-ink/80',
    chip: 'border-line bg-paper text-ink/80',
  },
}

/**
 * Anneau du jeton de case (CaseToken) : la famille en couleur pleine autour
 * d'un centre crème, où l'emoji le plus sombre reste lisible.
 */
export const CASE_FAMILY_TOKEN_RING: Record<CaseFamily, string> = {
  bonus: 'border-emerald-700',
  malus: 'border-suit-red',
  move: 'border-chip-blue',
  interactive: 'border-line',
  neutral: 'border-[#6B6455]',
}

type CaseMeta = { family: CaseFamily; icon: string }

const CASE_META: Record<string, CaseMeta> = {
  // Punitions / boire
  'gorgée': { family: 'malus', icon: '🍺' },
  tous: { family: 'malus', icon: '🍻' },
  solo: { family: 'malus', icon: '🥃' },
  'double-peine': { family: 'malus', icon: '⚡' },
  bombe: { family: 'malus', icon: '💣' },
  'roulette-russe': { family: 'malus', icon: '💥' },
  malediction: { family: 'malus', icon: '👻' },
  piege: { family: 'malus', icon: '🕳️' },
  'passe-tour': { family: 'malus', icon: '⏭️' },
  ancre: { family: 'malus', icon: '⚓' },

  // Cadeaux
  protection: { family: 'bonus', icon: '🛡️' },
  chance: { family: 'bonus', icon: '🍀' },
  'case-bonus': { family: 'bonus', icon: '🎁' },

  // Déplacements
  avance: { family: 'move', icon: '➡️' },
  recul: { family: 'move', icon: '↩️' },
  'recul-groupe': { family: 'move', icon: '👥' },
  grappin: { family: 'move', icon: '🪝' },
  pont: { family: 'move', icon: '🌉' },
  teleport: { family: 'move', icon: '🚀' },

  // Interactions / mini-jeux
  defi: { family: 'interactive', icon: '🎯' },
  'defi-chaine': { family: 'interactive', icon: '🔗' },
  roue: { family: 'interactive', icon: '🎡' },
  // Une icône par case : roue / roue des défis, dé de la honte / double case
  // et miroir / miroir inversé partageaient la leur.
  'roue-defis': { family: 'interactive', icon: '📜' },
  'de-honte': { family: 'interactive', icon: '🎲' },
  'pile-face': { family: 'interactive', icon: '🪙' },
  question: { family: 'interactive', icon: '❓' },
  vote: { family: 'interactive', icon: '🗳️' },
  echange: { family: 'interactive', icon: '🔄' },
  copie: { family: 'interactive', icon: '📋' },
  repetition: { family: 'interactive', icon: '🔁' },
  miroir: { family: 'interactive', icon: '🪞' },
  'miroir-inverse': { family: 'interactive', icon: '🙃' },
  melange: { family: 'interactive', icon: '🌀' },
  inversion: { family: 'interactive', icon: '🔃' },
  rewind: { family: 'interactive', icon: '⏪' },
  loterie: { family: 'interactive', icon: '🎰' },
  'double-case': { family: 'interactive', icon: '✌️' },

  // Rien
  // ▫️ (carré blanc) disparaissait sur le centre crème du jeton.
  normal: { family: 'neutral', icon: '😌' },
}

export function getCaseMeta(type: string): CaseMeta {
  return CASE_META[type] ?? CASE_META.normal
}

export function getCaseFamilyStyle(type: string) {
  return CASE_FAMILY_STYLE[getCaseMeta(type).family]
}
