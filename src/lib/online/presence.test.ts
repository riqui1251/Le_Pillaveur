import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRESENCE_BEAT_MS } from '@/hooks/table-presence'
import {
  BROKEN_LOST_MS,
  PAUSES_PER_PLAYER,
  PAUSE_QUOTA_WINDOW_MS,
  SILENT_LOST_MS,
  anySeat,
  beatSeat,
  clearSeats,
  expectReturn,
  forgetSeat,
  forgiveSilence,
  isSeatLost,
  lostSeats,
  noteSeatContact,
  openSeat,
  settleSeats,
  spendPause,
  standSeats,
  sweepSeats,
} from '@/lib/online/presence'

/**
 * Qui a perdu la connexion ? Se tromper coûte cher dans les deux sens : une
 * table arrêtée pour un téléphone verrouillé, ou qui continue sans un joueur
 * dont le Wi-Fi vient de tomber.
 */

const T0 = Date.UTC(2026, 11, 28, 21, 0, 0)
const LEA = [{ roomId: 'r1', userId: 'lea' }]

/** Léa s'assoit et sa page bat une première fois. */
function sit(userId = 'lea', roomId = 'r1') {
  const seat = openSeat(roomId, userId)
  beatSeat(roomId, seat.token, 'here')
  return seat
}

const later = (ms: number) => vi.setSystemTime(Date.now() + ms)

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(T0)
  clearSeats()
})

afterEach(() => vi.useRealTimers())

describe('un joueur est perdu', () => {
  it('au bout de 12 s de silence, et le dit une seule fois', () => {
    sit()
    later(SILENT_LOST_MS - 1)
    expect(sweepSeats()).toEqual([])
    later(1)
    expect(sweepSeats()).toEqual(LEA)
    expect(sweepSeats()).toEqual([])
    expect(lostSeats('r1')).toEqual(['lea'])
  })

  it('un seul battement manqué ne suffit pas', () => {
    const { token } = sit()
    later(2 * PRESENCE_BEAT_MS)
    expect(sweepSeats()).toEqual([])
    beatSeat('r1', token, 'here')
    later(2 * PRESENCE_BEAT_MS)
    expect(sweepSeats()).toEqual([])
  })

  it('en 6 s quand sa page se ferme', () => {
    const { token } = sit()
    beatSeat('r1', token, 'closing')
    later(BROKEN_LOST_MS - 1)
    expect(sweepSeats()).toEqual([])
    later(1)
    expect(sweepSeats()).toEqual(LEA)
  })

  it('en 6 s quand tous ses flux se coupent, pas au premier', () => {
    const first = sit()
    const second = openSeat('r1', 'lea')
    first.release()
    later(BROKEN_LOST_MS)
    expect(sweepSeats()).toEqual([])
    beatSeat('r1', second.token, 'here')
    second.release()
    later(BROKEN_LOST_MS)
    expect(sweepSeats()).toEqual(LEA)
  })

  it('même cachée d’abord : elle se cache puis se ferme', () => {
    const { token } = sit()
    beatSeat('r1', token, 'away')
    beatSeat('r1', token, 'closing')
    later(BROKEN_LOST_MS)
    expect(sweepSeats()).toEqual(LEA)
  })
})

describe('un joueur n’est PAS perdu', () => {
  it('quand sa page se recharge', () => {
    const { token, release } = sit()
    beatSeat('r1', token, 'closing')
    release()
    later(3_000)
    // Même compte, même siège : le jeton ne change pas.
    expect(openSeat('r1', 'lea').token).toBe(token)
    later(BROKEN_LOST_MS)
    expect(sweepSeats()).toEqual([])
  })

  it('quand il ferme un onglet de trop : l’autre bat encore', () => {
    const { token } = sit()
    beatSeat('r1', token, 'closing')
    later(PRESENCE_BEAT_MS)
    beatSeat('r1', token, 'here')
    later(BROKEN_LOST_MS)
    expect(sweepSeats()).toEqual([])
  })

  it('téléphone verrouillé ou autre appli : la page a prévenu, même si son flux se coupe', () => {
    const { token, release } = sit()
    beatSeat('r1', token, 'away')
    release()
    later(5 * 60_000)
    expect(sweepSeats()).toEqual([])
  })

  it('onglet d’avant cette version, qui ne bat jamais', () => {
    openSeat('r1', 'lea')
    later(5 * 60_000)
    expect(sweepSeats()).toEqual([])
  })

  it('tant qu’il joue : un coup vaut un battement', () => {
    sit()
    later(SILENT_LOST_MS - 1)
    noteSeatContact('r1', 'lea')
    later(SILENT_LOST_MS - 1)
    expect(sweepSeats()).toEqual([])
  })

  it('quand c’est le serveur qui s’est figé', () => {
    const { token } = sit()
    sit('tom')
    beatSeat('r1', token, 'closing')
    later(60_000)
    forgiveSilence(60_000)
    expect(sweepSeats()).toEqual([])
    later(BROKEN_LOST_MS)
    expect(sweepSeats()).toEqual(LEA)
  })
})

describe('le retour', () => {
  it('le premier battement après une perte le dit, une fois', () => {
    const { token } = sit()
    later(SILENT_LOST_MS)
    sweepSeats()
    expect(beatSeat('r1', token, 'here')).toMatchObject({ userId: 'lea', returned: true })
    expect(isSeatLost('r1', 'lea')).toBe(false)
    expect(beatSeat('r1', token, 'here')).toMatchObject({ returned: false })
  })

  it('un onglet caché ou un coup de service ne le ramènent pas', () => {
    const { token } = sit()
    later(SILENT_LOST_MS)
    sweepSeats()
    expect(beatSeat('r1', token, 'away')).toMatchObject({ returned: false })
    noteSeatContact('r1', 'lea')
    expect(isSeatLost('r1', 'lea')).toBe(true)
  })

  it('demande à vérifier sa place : à son arrivée, et quand la table ne l’attendait plus', () => {
    const { token } = openSeat('r1', 'lea')
    expect(beatSeat('r1', token, 'here')?.check).toBe(true)
    expect(beatSeat('r1', token, 'here')?.check).toBe(false)
    expectReturn('r1', 'lea')
    expect(beatSeat('r1', token, 'here')?.check).toBe(true)
  })

  it('un jeton inconnu, ou d’une autre table, ne vaut rien', () => {
    const { token } = sit()
    expect(beatSeat('r1', 'autre', 'here')).toBeNull()
    expect(beatSeat('r2', token, 'here')).toBeNull()
    forgetSeat('r1', 'lea')
    expect(beatSeat('r1', token, 'here')).toBeNull()
  })
})

describe('pauses accordées', () => {
  it('trois par fenêtre de dix minutes, qui glisse', () => {
    sit()
    for (let i = 0; i < PAUSES_PER_PLAYER; i += 1) {
      expect(spendPause('r1', 'lea')).toBe(true)
      later(60_000)
    }
    expect(spendPause('r1', 'lea')).toBe(false)
    later(PAUSE_QUOTA_WINDOW_MS - PAUSES_PER_PLAYER * 60_000)
    expect(spendPause('r1', 'lea')).toBe(true)
    expect(spendPause('r1', 'lea')).toBe(false)
  })

  it('chacun les siennes, et aucune sans siège', () => {
    sit()
    sit('tom')
    for (let i = 0; i < PAUSES_PER_PLAYER; i += 1) spendPause('r1', 'lea')
    expect(spendPause('r1', 'tom')).toBe(true)
    expect(spendPause('r1', 'inconnu')).toBe(false)
  })
})

describe('vie de la table', () => {
  it('nouvelle partie : plus personne de perdu, les pauses reviennent', () => {
    sit()
    for (let i = 0; i < PAUSES_PER_PLAYER; i += 1) spendPause('r1', 'lea')
    later(SILENT_LOST_MS)
    sweepSeats()
    settleSeats('r1')
    expect(lostSeats('r1')).toEqual([])
    expect(sweepSeats()).toEqual([])
    expect(spendPause('r1', 'lea')).toBe(true)
  })

  it('retour au salon : le silence n’y veut plus rien dire, jusqu’au prochain battement', () => {
    const { token } = sit()
    standSeats('r1')
    later(SILENT_LOST_MS)
    expect(sweepSeats()).toEqual([])
    beatSeat('r1', token, 'here')
    later(SILENT_LOST_MS)
    expect(sweepSeats()).toEqual(LEA)
  })

  it('un siège sans flux ni nouvelle finit oublié, une table vide aussi', () => {
    const { token, release } = sit()
    beatSeat('r1', token, 'away')
    later(20 * 60_000)
    sweepSeats()
    expect(anySeat()).toBe(true)
    release()
    sweepSeats()
    expect(anySeat()).toBe(false)
  })
})
