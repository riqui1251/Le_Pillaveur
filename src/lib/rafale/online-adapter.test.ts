import { describe, expect, it } from 'vitest'
import { phaseKey } from '@/lib/online/phase-clock'
import { rafaleAdapter as adapter } from './online-adapter'
import { RAFALE_READY_MS } from './online-view'
import { applyRafaleRoomAction, buildRafaleOnlineState, rafaleClientViewJson, rafaleSpectatorViewJson, type RafaleOnlineState } from './server-adapter'

const members = (...ids: string[]) => ids.map((id) => ({ userId: id, user: { displayName: `Joueur ${id}` } }))

/** États bâtis sur l'horloge réelle : l'adaptateur juge les échéances avec Date.now(). */
const fresh = (ids: string[], botsCount = 0) => buildRafaleOnlineState(members(...ids), { seed: 'adaptateur', botsCount })

function inRound(id: 'hilo' | 'patate', ids: string[]): RafaleOnlineState {
  const state = buildRafaleOnlineState(members(...ids), { seed: 'adaptateur', now: Date.now() - RAFALE_READY_MS })
  const result = applyRafaleRoomAction({ ...state, order: [id] }, '__service__', { type: 'advance', phaseKey: phaseKey(state) })
  if (!result.ok) throw new Error(result.error)
  return result.state
}

describe('rafaleAdapter', () => {
  it('de deux à douze joueurs, complétés par des bots', () => {
    expect(adapter).toMatchObject({ minPlayers: 2, maxPlayers: 12, botsFillable: true })
  })

  it('personne au tour, fin sur la phase, relecture à l’identique', () => {
    const state = fresh(['u1', 'u2'])
    expect(adapter.currentActorId(state)).toBeNull()
    expect(adapter.isFinished(state)).toBe(false)
    expect(adapter.isFinished({ ...state, phase: 'finished' })).toBe(true)
    expect(adapter.parse(adapter.serialize(state))).toEqual(state)
    expect(adapter.parse('oups')).toBeNull()
  })

  it('corps mal formé ou mesure impossible : 400', () => {
    const hilo = inRound('hilo', ['u1', 'u2'])
    for (const body of [
      {},
      { action: 'deviner' },
      { action: 'advance' },
      { action: 'measure', measure: { id: 'hilo', up: true } },
      { action: 'measure', index: 0 },
      { action: 'measure', index: 0, measure: { id: 'hilo', up: 'oui' } },
      { action: 'pass', index: 0, seq: 0, ms: -1, boom: false },
      { action: 'pass', index: 0, seq: 0, ms: 12.5, boom: false },
      { action: 'pass', index: 0, seq: 0, ms: 10 },
    ]) {
      expect(adapter.applyAction(hilo, 'u1', body), JSON.stringify(body)).toEqual({ ok: false, error: 'invalid_action', status: 400 })
    }
  })

  it('courses attendues en 409, intrus en 403', () => {
    const hilo = inRound('hilo', ['u1', 'u2'])
    const body = { action: 'measure', index: 0, measure: { id: 'hilo', up: true } }
    expect(adapter.applyAction(hilo, 'intrus', body)).toMatchObject({ error: 'UNKNOWN_PLAYER', status: 403 })
    expect(adapter.applyAction(hilo, 'u1', { ...body, index: 3 })).toMatchObject({ error: 'WRONG_PHASE', status: 409 })
    expect(adapter.applyAction(hilo, '__service__', { action: 'advance', phaseKey: phaseKey(hilo) })).toMatchObject({ error: 'NOT_EXPIRED', status: 409 })
    expect(adapter.applyAction(hilo, '__service__', { action: 'advance', phaseKey: 'ready#1' })).toMatchObject({ error: 'PHASE_CHANGED', status: 409 })
    expect(adapter.applyAction(hilo, 'u1', { action: 'replace-left' })).toMatchObject({ error: 'NOTHING_TO_REPLACE', status: 409 })
    const once = adapter.applyAction(hilo, 'u1', body)
    if (!once.ok) throw new Error(once.error)
    expect(adapter.applyAction(once.state, 'u1', body)).toMatchObject({ error: 'ALREADY_ANSWERED', status: 409 })
  })

  it('la réponse d’une action porte exactement la vue de GET /state', () => {
    for (const state of [inRound('hilo', ['u1', 'u2']), inRound('patate', ['u1', 'u2'])]) {
      for (const viewer of ['u1', 'u2']) {
        const response = adapter.actionResponse(state, viewer)
        expect(response.viewJson).toBe(rafaleClientViewJson(state, viewer))
        expect(response.viewJson).toBe(adapter.clientViewJson(state, viewer))
        expect(response.view).toEqual(JSON.parse(response.viewJson as string))
      }
      expect(adapter.spectatorViewJson(state)).toBe(rafaleSpectatorViewJson(state))
    }
  })

  it('le serveur n’honore que les échéances, et seulement s’il reste un humain', () => {
    const state = fresh(['u1'], 3)
    expect(adapter.serviceTick!(state, 0)).toEqual({ body: { action: 'advance', phaseKey: phaseKey(state) }, dueAt: state.phaseEndsAt })
    expect(adapter.serviceTick!({ ...state, phase: 'finished', phaseEndsAt: null }, 0)).toBeNull()
    expect(adapter.serviceTick!(adapter.markLeft(state, 'u1', Date.now()), 0)).toBeNull()
  })

  it('compte les gorgées des humains seulement', () => {
    const state = { ...fresh(['u1', 'u2'], 1), sips: { u1: 3, u2: 0, 'bot-1': 5 } }
    expect(adapter.drinkTally!(state)).toEqual({ drinks: 3, plays: 2, seats: [{ playerId: 'u1', drinks: 3 }, { playerId: 'u2', drinks: 0 }] })
  })
})
