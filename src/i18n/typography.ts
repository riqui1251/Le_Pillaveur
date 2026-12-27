/** Une apostrophe droite entre deux lettres, simple ou doublée (l'échappement ICU). */
const STRAIGHT_APOSTROPHE = /(\p{L})''?(?=\p{L})/gu
/** Le trait d'union d'un pronom inversé (« lynchez-vous », « va-t-il », « celui-là »). */
const BOUND_HYPHEN =
  /(\p{Ll})-(?=(?:t-)?(?:je|tu|il|elle|on|nous|vous|ils|elles|ce|ci|là|moi|toi|lui|leur|le|la|les|y|en)(?!\p{L}))/gu

/**
 * Le soin d'un texte français avant affichage : « ? », « ! », « : », « ; » et
 * les guillemets se tiennent à leur mot (avec une espace ordinaire, un titre
 * en lettre d'affiche rejette le point d'interrogation seul à la ligne), un
 * pronom inversé ne quitte pas son verbe, et l'apostrophe est courbe. `::`
 * reste intact : c'est la syntaxe des formats ICU. À appeler aussi sur les
 * textes qui ne viennent pas des catalogues (questions, cartes, dilemmes) ;
 * sans effet dans les langues qui ne mettent pas d'espace avant leur
 * ponctuation.
 */
export function typeset(text: string): string {
  return text
    .replace(STRAIGHT_APOSTROPHE, '$1’')
    // U+2060 : le trait d'union insécable (U+2011) manque aux polices du site.
    .replace(BOUND_HYPHEN, '$1-\u2060')
    .replace(/« /g, '«\u00a0')
    .replace(/ (?=[»?!;]|:(?!:))/g, '\u00a0')
}

/** Un prénom composé posé dans une phrase : « Marie-Charlotte » ne se coupe pas à son trait d'union. */
export const keepName = (name: string) => name.replace(/-(?!\u2060)/g, '-\u2060')

/** Tout un catalogue de textes, tableaux compris ; l'original n'est pas touché. */
export function typesetMessages<T>(messages: T): T {
  if (typeof messages === 'string') return typeset(messages) as T
  if (Array.isArray(messages)) return messages.map(typesetMessages) as T
  if (messages && typeof messages === 'object') {
    return Object.fromEntries(Object.entries(messages).map(([key, value]) => [key, typesetMessages(value)])) as T
  }
  return messages
}
