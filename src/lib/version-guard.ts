/**
 * Une page ancienne n'ouvre jamais le contenu d'une autre version du site.
 *
 * Next précharge les liens à l'écran. Après un déploiement, la réponse vient de
 * la version neuve, et la lire suffit à charger les morceaux de code qu'elle
 * nomme : ils entrent dans la page ancienne sous les mêmes numéros de modules.
 * Next compare bien les versions, mais après cette lecture
 * (fetch-server-response.js). Le 31/12/2026, des onglets de la version 5839139
 * avaient ainsi reçu le module 5813 de 55e1c61 : ouvrir la table du Loup-Garou
 * a planté sur « (0 , F.P) is not a function ».
 *
 * Chaque réponse porte donc sa version (`headers` de next.config.js). Une autre
 * version que la nôtre devient un refus, sans être lue : Next retombe sur ce
 * qu'il fait déjà dans ce cas, un chargement complet au moment du clic, et un
 * simple préchargement ne change rien à la partie en cours.
 */
export const BUILD_HEADER = 'x-lp-build'

type Fetch = typeof fetch

function isPageContentRequest(input: RequestInfo | URL, init?: RequestInit): boolean {
  const headers = init?.headers ?? (input instanceof Request ? input.headers : undefined)
  return headers !== undefined && new Headers(headers).get('rsc') === '1'
}

/** Le refus garde l'adresse de la réponse : c'est elle que Next charge en entier. */
function refusal(response: Response): Response {
  void response.body?.cancel().catch(() => {})
  const refused = new Response(null, { status: 409 })
  Object.defineProperty(refused, 'url', { value: response.url })
  Object.defineProperty(refused, 'redirected', { value: response.redirected })
  return refused
}

export function withVersionGuard(request: Fetch, mine: string): Fetch {
  return async (input, init) => {
    const response = await request(input, init)
    if (!isPageContentRequest(input, init)) return response
    const theirs = response.headers.get(BUILD_HEADER)
    return theirs && theirs !== mine ? refusal(response) : response
  }
}

/** Avant le premier rendu : Next lit `window.fetch` à chaque navigation. */
export function installVersionGuard(scope: { fetch: Fetch }, mine: string | undefined): void {
  if (mine) scope.fetch = withVersionGuard(scope.fetch.bind(scope), mine)
}
