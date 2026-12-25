/**
 * Un téléphone envoie sa manche une seule fois, et toute la table écrit au même instant : l'envoi
 * recommence tant que le serveur n'a pas tranché et que la manche est ouverte.
 */

type Answer = { status: number; ok: boolean; data: { error?: string } }

/** Un autre envoi de ce téléphone est encore en vol. */
const BUSY_MS = 80
/** Une autre écriture est passée juste avant : on retente, chacun à son moment. */
const CLASH_MS = [40, 160] as const
const OUTAGE_MS = 500
const LONGEST_OUTAGE_MS = 2_000

export async function insist({
  send,
  open,
  wait,
  random = Math.random,
}: {
  /** null : le téléphone envoyait déjà autre chose. Statut 0 : pas de réseau. */
  send: () => Promise<Answer | null>
  /** La manche attend-elle encore cette réponse ? */
  open: () => boolean
  wait: (ms: number) => Promise<void>
  random?: () => number
}): Promise<boolean> {
  let outages = 0
  while (open()) {
    const answer = await send()
    if (answer?.ok) return true
    if (answer === null) await wait(BUSY_MS)
    else if (answer.status === 409 && answer.data.error === 'version_conflict') {
      await wait(Math.round(CLASH_MS[0] + (CLASH_MS[1] - CLASH_MS[0]) * random()))
    } else if (answer.status === 0 || answer.status >= 500) {
      outages += 1
      await wait(Math.min(LONGEST_OUTAGE_MS, OUTAGE_MS * outages))
    } else return false
  }
  return false
}
