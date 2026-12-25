import { describe, expect, it } from 'vitest'
import { insist } from './insist'

type Answer = { status: number; ok: boolean; data: { error?: string } }
const OK: Answer = { status: 200, ok: true, data: {} }
const refusal = (status: number, error?: string): Answer => ({ status, ok: false, data: { error } })

/** Joue les réponses dans l'ordre ; `closesAfter` : la manche se ferme après tant d'envois. */
async function run(answers: (Answer | null)[], closesAfter = Infinity) {
  const waits: number[] = []
  let sent = 0
  const heard = await insist({
    send: async () => answers[Math.min(sent++, answers.length - 1)],
    open: () => sent < closesAfter,
    wait: async (ms) => void waits.push(ms),
    random: () => 0.5,
  })
  return { heard, sent, waits }
}

describe('envoyer sa manche', () => {
  it('une fois suffit quand le serveur l’a reçue', async () => {
    expect(await run([OK])).toEqual({ heard: true, sent: 1, waits: [] })
  })

  it('recommence après une écriture concurrente ou un envoi déjà en vol', async () => {
    expect(await run([refusal(409, 'version_conflict'), null, OK])).toEqual({ heard: true, sent: 3, waits: [100, 80] })
  })

  it('attend de plus en plus longtemps sans réseau', async () => {
    const { heard, waits } = await run([refusal(0), refusal(503), refusal(0), refusal(0), refusal(0), OK])
    expect(heard).toBe(true)
    expect(waits).toEqual([500, 1_000, 1_500, 2_000, 2_000])
  })

  it('n’insiste pas quand le serveur a tranché', async () => {
    expect(await run([refusal(409, 'WRONG_PHASE'), OK])).toEqual({ heard: false, sent: 1, waits: [] })
    expect(await run([refusal(400, 'invalid_action'), OK])).toMatchObject({ heard: false, sent: 1 })
  })

  it('s’arrête quand la manche se ferme', async () => {
    expect(await run([refusal(0)], 3)).toMatchObject({ heard: false, sent: 3 })
    expect(await run([OK], 0)).toMatchObject({ heard: false, sent: 0 })
  })
})
