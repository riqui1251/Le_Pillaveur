/**
 * Le monogramme du site, pour les icônes et l'écran de lancement : même dessin
 * que src/components/brand/brand-mark.ts, sur le rouge du store.
 */

export const STORE_RED = '#bd2c37'

export const CARDS = `
  <g stroke="#1a100b" stroke-width="2">
    <rect x="9" y="3" width="20" height="29" rx="3.5" transform="rotate(9 19 17)" fill="#fcbb28"/>
    <rect x="4" y="6" width="20" height="29" rx="3.5" transform="rotate(-6 14 20)" fill="#fdeccb"/>
  </g>
  <path d="M14 13.5 19 20.5 14 27.5 9 20.5Z" transform="rotate(-6 14 20)" fill="#bd2c37"/>`

// Silhouette une couleur (Android n'en garde que l'alpha et la teinte lui-même) :
// carte de devant pleine, carreau évidé ; carte de derrière réduite à son contour,
// effacée autour de la carte de devant pour que les deux cartes restent lisibles.
export const CARDS_MONO = `
  <mask id="mono" maskUnits="userSpaceOnUse" x="-8" y="-8" width="56" height="56">
    <rect x="9" y="3" width="20" height="29" rx="3.5" transform="rotate(9 19 17)" fill="none" stroke="#fff" stroke-width="2.4"/>
    <rect x="4" y="6" width="20" height="29" rx="3.5" transform="rotate(-6 14 20)" fill="#000" stroke="#000" stroke-width="3.8"/>
    <rect x="4" y="6" width="20" height="29" rx="3.5" transform="rotate(-6 14 20)" fill="#fff"/>
    <path d="M14 13.5 19 20.5 14 27.5 9 20.5Z" transform="rotate(-6 14 20)" fill="#000"/>
  </mask>
  <rect x="-8" y="-8" width="56" height="56" fill="#fff" mask="url(#mono)"/>`

/** Le dessin centré dans un carré de 64, à l'échelle voulue (16.8, 18.8 : son centre mesuré, traits compris). */
export const centered = (scale, art = CARDS) =>
  `<g transform="translate(32 32) scale(${scale}) translate(-16.8 -18.8)">${art}</g>`

/** Un carré de 64 : fond rouge, ou transparent. */
export const square = (size, content, background = STORE_RED) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">` +
  `${background ? `<rect width="64" height="64" fill="${background}"/>` : ''}${content}</svg>`
