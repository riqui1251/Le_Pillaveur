/** Pions qu'une monture porte au plus : au-delà, ils ne tiennent plus sur un dos de cheval ni sous un ballon. */
export const MAX_RIDERS_SHOWN = 3

/**
 * Joueurs portés par une monture (cheval du PMU, ballon de Ballon Surprise) :
 * les premiers dans l'ordre de la table restent visibles, les autres se
 * résument en « +N ».
 */
export function splitRiders<T>(riders: readonly T[], max = MAX_RIDERS_SHOWN): { shown: T[]; extra: number } {
  const cap = Math.max(0, Math.floor(max))
  if (riders.length <= cap) return { shown: [...riders], extra: 0 }
  return { shown: riders.slice(0, cap), extra: riders.length - cap }
}
