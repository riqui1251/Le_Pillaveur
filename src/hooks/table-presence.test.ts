import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isRoomGamePath } from '@/components/online/room-page'
import { GAMES } from '@/lib/games'
import {
  PRESENCE_BEAT_MS,
  PRESENCE_RETRY_MS,
  isAtTable,
  seatBeats,
  seatToken,
} from './table-presence'

/**
 * Le battement prévient le serveur qu'on est là, et la page que son réseau est
 * tombé. Il ne doit ni crier au loup (une requête bloquée par le navigateur
 * n'est pas une coupure), ni se taire quand la page revient.
 */

describe('isAtTable', () => {
  it('reconnaît la page de chaque jeu en ligne, et elle seule', () => {
    for (const { id, path } of GAMES.filter((game) => game.onlineReady)) {
      expect(isAtTable(path, id), id).toBe(true)
      expect(isAtTable(`${path}/`, id), id).toBe(true)
      for (const pathname of ['/', '/jeux', '/games', '/games/autre', `/regles${path}`, `${path}-bis`]) {
        expect(isAtTable(pathname, id), `${id} ${pathname}`).toBe(isRoomGamePath(pathname, id))
      }
    }
    expect(isAtTable('/games/quiz', null)).toBe(false)
  })
})

describe('seatToken', () => {
  it('lit le jeton porté par `ready`', () => {
    expect(seatToken('{"seat":"abc"}')).toBe('abc')
  })

  it('null sans jeton (ancien serveur), ou sur une trame illisible', () => {
    for (const data of ['{}', '{"seat":4}', 'null', 'ok', '', undefined, 12]) expect(seatToken(data)).toBeNull()
  })
})

describe('seatBeats', () => {
  /** Ce que répond le serveur au prochain battement ; `null` : injoignable. */
  let answer: boolean | null
  const beat = vi.fn(async () => {
    if (answer === null) throw new Error('réseau')
    return answer
  })
  const farewell = vi.fn()
  const onSilence = vi.fn()
  const onBack = vi.fn()
  const onUnknown = vi.fn()
  const start = (heard?: boolean) => seatBeats({ heard, beat, farewell, onSilence, onBack, onUnknown })
  const beats = (count: number) => vi.advanceTimersByTimeAsync(count * PRESENCE_BEAT_MS)

  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    answer = true
  })
  afterEach(() => vi.useRealTimers())

  it('bat tout de suite, puis toutes les 5 s, même si le serveur traîne', async () => {
    const seat = start()
    seat.show()
    expect(beat).toHaveBeenCalledTimes(1)
    beat.mockImplementationOnce(() => new Promise(() => {}))
    await beats(3)
    expect(beat).toHaveBeenCalledTimes(4)
    seat.stop()
    await beats(3)
    expect(beat).toHaveBeenCalledTimes(4)
  })

  it('deux battements perdus d’affilée : coupure, dite une fois ; puis le retour, dit une fois', async () => {
    const seat = start()
    seat.show()
    await beats(1)
    answer = null
    await beats(1)
    expect(onSilence).not.toHaveBeenCalled()
    await beats(1)
    expect(onSilence).toHaveBeenCalledTimes(1)
    await beats(4)
    expect(onSilence).toHaveBeenCalledTimes(1)
    answer = true
    await beats(3)
    expect(onBack).toHaveBeenCalledTimes(1)
    seat.stop()
  })

  it('coupé, il bat plus vite : le retour se voit en 2 s, puis la cadence normale reprend', async () => {
    const seat = start()
    seat.show()
    await beats(1)
    answer = null
    await beats(3)
    beat.mockClear()
    await vi.advanceTimersByTimeAsync(5 * PRESENCE_RETRY_MS)
    expect(beat).toHaveBeenCalledTimes(5)
    answer = true
    await vi.advanceTimersByTimeAsync(PRESENCE_RETRY_MS)
    expect(onBack).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(PRESENCE_RETRY_MS)
    beat.mockClear()
    await beats(4)
    expect(beat).toHaveBeenCalledTimes(4)
    seat.stop()
  })

  it('les battements restés en l’air pendant la coupure ne refont pas une coupure au retour', async () => {
    const seat = start()
    seat.show()
    await beats(1)
    const pending: (() => void)[] = []
    const giveUp = async () => {
      for (const fail of pending.splice(0)) fail()
      await vi.advanceTimersByTimeAsync(0)
    }
    for (let i = 0; i < 4; i += 1) {
      beat.mockImplementationOnce(
        () => new Promise<boolean>((_, reject) => pending.push(() => reject(new Error('délai'))))
      )
    }
    await beats(2)
    await giveUp()
    expect(onSilence).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(PRESENCE_BEAT_MS + 2 * PRESENCE_RETRY_MS)
    expect(onBack).toHaveBeenCalledTimes(1)
    expect(pending).toHaveLength(2)
    await giveUp()
    expect(onSilence).toHaveBeenCalledTimes(1)
    seat.stop()
  })

  it('un hoquet d’un seul battement ne dit rien', async () => {
    const seat = start()
    seat.show()
    await beats(1)
    answer = null
    await beats(1)
    answer = true
    await beats(2)
    expect(onSilence).not.toHaveBeenCalled()
    expect(onBack).not.toHaveBeenCalled()
    seat.stop()
  })

  it('jamais entendu : la route est bloquée, le réseau n’est pas en cause', async () => {
    answer = null
    const seat = start()
    seat.show()
    await beats(6)
    expect(onSilence).not.toHaveBeenCalled()
    // Débloquée en cours de route : pas de « retour » non plus.
    answer = true
    await beats(2)
    expect(onBack).not.toHaveBeenCalled()
    seat.stop()
  })

  it('page déjà entendue, siège tout neuf : une coupure dès le premier battement se voit', async () => {
    answer = null
    const seat = start(true)
    seat.show()
    await beats(1)
    expect(onSilence).toHaveBeenCalledTimes(1)
    answer = true
    await beats(1)
    expect(onBack).toHaveBeenCalledTimes(1)
    seat.stop()
  })

  it('siège inconnu (serveur redémarré) : se tait et réclame un nouveau jeton', async () => {
    const seat = start()
    seat.show()
    answer = false
    await beats(4)
    expect(onUnknown).toHaveBeenCalledTimes(1)
    expect(beat).toHaveBeenCalledTimes(2)
  })

  it('page cachée : prévient et se tait ; de retour, bat aussitôt', async () => {
    const seat = start()
    seat.show()
    seat.hide()
    await beats(3)
    expect(farewell.mock.calls).toEqual([['away']])
    expect(beat).toHaveBeenCalledTimes(1)
    seat.show()
    expect(beat).toHaveBeenCalledTimes(2)
    seat.stop()
  })

  it('page fermée : dit qu’elle s’en va, et ne se rétracte pas en se cachant juste après', () => {
    const seat = start()
    seat.show()
    seat.close()
    seat.hide()
    expect(farewell.mock.calls).toEqual([['closing']])
    // Page retrouvée intacte par « Précédent » : elle peut de nouveau se cacher.
    seat.show()
    seat.hide()
    expect(farewell.mock.calls).toEqual([['closing'], ['away']])
  })

  it('une réponse arrivée après l’arrêt ne compte plus', async () => {
    let reply: (known: boolean) => void = () => {}
    beat.mockImplementationOnce(() => new Promise<boolean>((resolve) => (reply = resolve)))
    const seat = start()
    seat.show()
    seat.stop()
    reply(false)
    await vi.advanceTimersByTimeAsync(0)
    expect(onUnknown).not.toHaveBeenCalled()
  })
})
