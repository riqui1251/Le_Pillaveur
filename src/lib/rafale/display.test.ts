import { describe, expect, it } from 'vitest'
import { RAFALE_SEAT_COLORS, balloonScale, rafaleSeatView } from './display'
import { createRafale, tapRafale, type RafaleRound, type RafaleState } from './engine'
import { RAFALE_ONLINE_MAX_PLAYERS } from './online-view'
import { rafaleWeekOrder } from './rounds'

const SEATS = [0, 1, 2, 3]

describe('apparence d’un pion', () => {
  const base = createRafale({ order: rafaleWeekOrder('2026-12-17'), seed: 'x', now: 0 })
  const playing = (round: RafaleRound): RafaleState => ({ ...base, phase: 'play', round })
  const potato = {
    id: 'patate' as const,
    fuseMs: 7000,
    route: [1, 0, 2],
    botHolds: [400, 0, 400],
    startedAt: 0,
    step: 1,
    flight: null,
    landedAt: 0,
    queued: false,
    passedAt: null,
    holds: [],
    early: 0,
    hasty: false,
    boomed: null,
  }

  it('coche le joueur dès qu’il a touché son pion', () => {
    expect(rafaleSeatView(base, 0).ok).toBe(false)
    expect(rafaleSeatView(tapRafale(base, 10).state, 0).ok).toBe(true)
  })

  it('éclaire celui qui tient la patate, pas pendant qu’elle vole', () => {
    expect(SEATS.map((seat) => rafaleSeatView(playing(potato), seat).glow)).toEqual([true, false, false, false])
    expect(SEATS.map((seat) => rafaleSeatView(playing({ ...potato, step: 2 }), seat).glow)).toEqual([false, false, true, false])
    const flying = playing({ ...potato, flight: { from: 1, to: 0, at: 0, ms: 280 } })
    expect(SEATS.some((seat) => rafaleSeatView(flying, seat).glow)).toBe(false)
  })

  it('ne dit « trop tôt » qu’au joueur', () => {
    const hasty = playing({ ...potato, step: 0, hasty: true, early: 1 })
    expect(rafaleSeatView(hasty, 0)).toMatchObject({ label: { t: 'early' }, tone: 'bad', glow: false })
    expect(rafaleSeatView(hasty, 1)).toMatchObject({ label: null, glow: true })
  })

  it('à Dégaine, montre chaque temps, et couche le bot trompé par un leurre', () => {
    const state = playing({
      id: 'degaine',
      decoys: [],
      bots: [],
      startedAt: 0,
      step: 0,
      stepAt: 0,
      signalAt: 900,
      taps: [null, { rt: 290 }, { rt: null }, null],
    })
    expect(SEATS.map((seat) => rafaleSeatView(state, seat).label)).toEqual([null, { t: 'seconds', ms: 290 }, { t: 'early' }, null])
    expect(SEATS.map((seat) => rafaleSeatView(state, seat).down)).toEqual([false, false, true, false])
  })

  it('au ballon, compte les coups de chacun', () => {
    const state = playing({ id: 'ballon', limit: 30, schedule: [], startedAt: 0, sent: 3, popped: null, pumps: [5, 2, 0, 1] })
    expect(SEATS.map((seat) => rafaleSeatView(state, seat).label)).toEqual([{ t: 'count', n: 5 }, { t: 'count', n: 2 }, null, { t: 'count', n: 1 }])
  })

  it('au verdict, reprend le résultat de chaque place', () => {
    const state: RafaleState = {
      ...base,
      phase: 'verdict',
      result: {
        id: 'degaine',
        points: 74,
        note: null,
        measure: { id: 'degaine', rt: 220 },
        seats: [
          { label: { t: 'seconds', ms: 220 }, tone: 'top', down: false },
          { label: { t: 'early' }, tone: 'bad', down: true },
        ],
      },
    }
    expect(rafaleSeatView(state, 0)).toMatchObject({ tone: 'top', label: { t: 'seconds', ms: 220 }, down: false })
    expect(rafaleSeatView(state, 1)).toMatchObject({ tone: 'bad', label: { t: 'early' }, down: true })
  })

  it('donne une couleur à chaque place', () => {
    expect(new Set(RAFALE_SEAT_COLORS).size).toBe(RAFALE_ONLINE_MAX_PLAYERS)
  })
})

describe('ballon', () => {
  it('grossit à chaque coup, sans dépasser sa taille', () => {
    expect(balloonScale(0)).toBeCloseTo(0.3)
    expect(balloonScale(0.5)).toBeGreaterThan(balloonScale(0.4))
    expect(balloonScale(1.4)).toBeCloseTo(1)
  })
})
