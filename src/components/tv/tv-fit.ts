import { textWidth } from '@/lib/moods/lettering'

/**
 * Corps (en rem) qui fait tenir chaque texte en lettre d'affiche sur une ligne
 * de `width` rem : les rangées d'une même liste partagent celui du plus long.
 * Sous `min`, c'est au rendu de couper.
 */
export function tvFit(texts: string | readonly string[], width: number, max: number, min = 1.5): number {
  const longest = Math.max(0.1, ...[texts].flat().map(textWidth))
  return Math.max(min, Math.min(max, width / longest))
}

// Espaces ordinaires seulement : une insécable ne coupe pas la ligne. Un trait d'union, si, sauf retenu (U+2060).
const wordsOf = (text: string) => text.replace(/-(?!\u2060)/g, '- ').split(' ').filter(Boolean).map(textWidth)

/** Lignes que prend un texte en lettre d'affiche de `size` rem sur `width` rem ; Infinity si un mot n'y tient pas. */
export function tvLines(text: string, width: number, size: number): number {
  const space = textWidth(' ')
  let lines = 1
  let used = 0
  for (const word of wordsOf(text)) {
    if (word * size > width) return Infinity
    const next = used > 0 ? used + space + word : word
    if (next * size > width) {
      lines += 1
      used = word
    } else {
      used = next
    }
  }
  return lines
}

/**
 * Plus grand corps (en rem) qui fait tenir un texte en lettre d'affiche dans
 * une boîte, mots entiers, sur autant de lignes qu'il en faut. Plusieurs
 * textes (les cartes d'une grille) partagent celui du plus exigeant.
 */
export function tvFitBox(texts: string | readonly string[], width: number, height: number, max: number, min = 1.5, leading = 1): number {
  const all = [texts].flat()
  for (let size = max; size > min; size -= 0.125) {
    if (all.every((text) => tvLines(text, width, size) * size * leading <= height)) return size
  }
  return min
}
