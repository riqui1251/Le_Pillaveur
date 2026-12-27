import localFont from 'next/font/local'
import { Source_Sans_3 } from 'next/font/google'

/**
 * Les lettres du site : Source Sans 3 pour le texte, et la lettre d'affiche des
 * jeux (Sofia Sans Extra Condensed 900, licence SIL OFL 1.1) pour les titres.
 *
 * Deux dessins de la même lettre. `affiche` garde son corps d'origine : les
 * affiches de jeu et la barre sont réglées dessus au pixel
 * (src/lib/moods/lettering.ts connaît ses largeurs). `titre` est la même,
 * grossie de 35 % dans le fichier (unitsPerEm) : très étroite, elle paraîtrait
 * minuscule aux corps de titre du site. Dans le fichier et non par
 * `size-adjust`, que Safari n'écoute que depuis la version 17.
 *
 * globals.css les assemble en --font-poster et --font-display, avec leur
 * police de secours.
 */
const sans = Source_Sans_3({ subsets: ['latin'], variable: '--font-sans' })

const affiche = localFont({
  src: '../fonts/affiche-latin.woff2',
  weight: '900',
  variable: '--font-affiche',
  adjustFontFallback: false,
})
const afficheExt = localFont({
  src: '../fonts/affiche-latin-ext.woff2',
  weight: '900',
  variable: '--font-affiche-ext',
  adjustFontFallback: false,
  preload: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0100-02FF, U+1E00-1EFF, U+2020, U+20A0-20C0, U+2113' }],
})
const titre = localFont({
  src: '../fonts/affiche-large-latin.woff2',
  weight: '900',
  variable: '--font-titre',
  adjustFontFallback: false,
})
const titreExt = localFont({
  src: '../fonts/affiche-large-latin-ext.woff2',
  weight: '900',
  variable: '--font-titre-ext',
  adjustFontFallback: false,
  preload: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0100-02FF, U+1E00-1EFF, U+2020, U+20A0-20C0, U+2113' }],
})

/** À poser sur <html> : les variables de toutes les lettres. */
export const fontVariables = [sans, affiche, afficheExt, titre, titreExt].map((font) => font.variable).join(' ')
