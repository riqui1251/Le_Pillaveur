/**
 * Le monogramme, en couleurs littérales : favicon, icône iOS et images de
 * partage sont dessinés hors du site, sans ses variables CSS. Même dessin que
 * `BrandMark` et que les icônes de l'application (mobile/gen-assets.mjs).
 */
export const BRAND_MARK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 40" stroke="#1a100b" stroke-width="2">' +
  '<rect x="9" y="3" width="20" height="29" rx="3.5" transform="rotate(9 19 17)" fill="#fcbb28"/>' +
  '<rect x="4" y="6" width="20" height="29" rx="3.5" transform="rotate(-6 14 20)" fill="#fdeccb"/>' +
  '<path d="M14 13.5 19 20.5 14 27.5 9 20.5Z" transform="rotate(-6 14 20)" fill="#bd2c37" stroke="none"/></svg>'

export const BRAND_MARK_URI = `data:image/svg+xml,${encodeURIComponent(BRAND_MARK_SVG)}`
