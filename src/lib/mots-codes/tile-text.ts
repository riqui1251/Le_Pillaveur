/**
 * Taille du mot d'une tuile de Mots codés, en lettre d'affiche capitale.
 *
 * La tuile fait un cinquième de la grille : environ 66 px utiles à 390 px de
 * large, 60 à 360, 84 dès `sm` (grille max-w-lg). Le mot prend toute la place :
 * sa largeur est estimée lettre à lettre (un M n'a pas la chasse d'un I).
 * Jamais sous 14 px : les très longs sont alors coupés par la césure (hyphens).
 *
 * `roomy` : la grille de jeu. Sans lui : la grille résolue de l'écran de fin,
 * bornée à max-w-sm.
 */

/** Chasses de la lettre d'affiche, en em ; les lettres absentes valent `MOYENNE`. */
const CHASSE: Record<string, number> = {
  E: 0.4, F: 0.39, I: 0.22, J: 0.22, L: 0.36, M: 0.59, S: 0.41, T: 0.41, W: 0.65, Z: 0.41,
  'Œ': 0.64, 'Æ': 0.62, ' ': 0.13, '-': 0.35, '’': 0.27,
}
const MOYENNE = 0.47
/** Resserrement des mots longs, pour qu'ils tiennent avant de devoir être coupés. */
const SERRE_EM = -0.025

function width(word: string): number {
  // Les accents ne changent pas la chasse : É se mesure comme E.
  const bare = word.trim().toLocaleUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  return Array.from(bare).reduce((sum, letter) => sum + (CHASSE[letter] ?? MOYENNE), 0)
}

export function mcTileStyle(word: string, roomy = false): { fontSize: string; letterSpacing?: string } {
  const length = Array.from(word.trim()).length
  const tight = length >= 9
  // Jamais plus étroit que quatre lettres : « OR » ne doit pas devenir énorme.
  const em = Math.round(Math.max(1.85, width(word) + (tight ? SERRE_EM * length : 0)) * 100) / 100
  const max = Math.min(32, Math.floor((roomy ? 80 : 62) / em))
  return {
    fontSize: `max(14px, min(${max}px, calc((20vw - 12px) / ${em})))`,
    ...(tight && { letterSpacing: `${SERRE_EM}em` }),
  }
}
