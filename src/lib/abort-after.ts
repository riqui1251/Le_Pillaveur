/**
 * Délai d'une requête d'une table en ligne. Large : une réponse arrive en une
 * fraction de seconde, même sur un réseau de cave ; au-delà, elle est perdue.
 */
export const ONLINE_REQUEST_TIMEOUT_MS = 10_000

/**
 * Signal qui abandonne une requête au bout de `ms`. Un réseau coupé en silence
 * (tunnel, ascenseur) ne la fait pas échouer : elle pend plusieurs minutes, et
 * avec elle tout ce qui attend sa réponse — la page reste figée alors que le
 * réseau est revenu. `AbortSignal.timeout` manque aux navigateurs d'avant
 * 2022, AbortController aux plus vieux : la requête part alors sans délai.
 */
export function abortAfter(ms: number): AbortSignal | undefined {
  if (typeof AbortController !== 'function') return undefined
  const controller = new AbortController()
  setTimeout(() => controller.abort(), ms)
  return controller.signal
}
