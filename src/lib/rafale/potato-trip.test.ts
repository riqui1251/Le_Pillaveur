import { describe, expect, it } from 'vitest'
import type { RafalePotatoView } from './online-view'
import { potatoAt, sameSpot, spotOwner, syncTrip, tapTrip, tickTrip, type PotatoTrip } from './potato-trip'
import { PATATE_FIRST_FLIGHT_MS, PATATE_PASS_FLIGHT_MS } from './rounds'

const ME = 'moi'
const view = (over: Partial<RafalePotatoView> = {}): RafalePotatoView => ({
  seq: 0,
  from: null,
  hops: [
    { to: 'bot-1', holdMs: 400 },
    { to: ME, holdMs: 0 },
  ],
  holder: ME,
  boomed: null,
  heat: 0,
  hand: { leftMs: 1_000, next: 'lea' },
  ...over,
})
const OPENS = 10_000
const trip = (over?: Partial<RafalePotatoView>): PotatoTrip => syncTrip(null, view(over), 9_000, OPENS)
const LANDS = OPENS + PATATE_FIRST_FLIGHT_MS + 400 + PATATE_PASS_FLIGHT_MS

describe('le trajet affiché', () => {
  it('attend le départ de la manche, vole, se pose, repart', () => {
    const t = trip()
    expect(potatoAt(t, OPENS - 1)).toEqual({ t: 'waiting' })
    expect(potatoAt(t, OPENS + 10)).toEqual({ t: 'flying', from: null, to: 'bot-1', leg: 0, at: OPENS, ms: PATATE_FIRST_FLIGHT_MS })
    expect(potatoAt(t, OPENS + PATATE_FIRST_FLIGHT_MS + 10)).toEqual({ t: 'held', by: 'bot-1', leg: 0 })
    expect(potatoAt(t, LANDS - 10)).toEqual({
      t: 'flying',
      from: 'bot-1',
      to: ME,
      leg: 1,
      at: LANDS - PATATE_PASS_FLIGHT_MS,
      ms: PATATE_PASS_FLIGHT_MS,
    })
    expect(potatoAt(t, LANDS + 60_000)).toEqual({ t: 'held', by: ME, leg: 1 })
  })

  it('explose chez le bot au bout de son étape', () => {
    const t = trip({ hops: [{ to: 'bot-1', holdMs: 400 }], holder: null, boomed: 'bot-1', hand: null })
    expect(potatoAt(t, OPENS + PATATE_FIRST_FLIGHT_MS + 399)).toMatchObject({ t: 'held', by: 'bot-1' })
    expect(potatoAt(t, OPENS + PATATE_FIRST_FLIGHT_MS + 400)).toEqual({ t: 'boom', by: 'bot-1' })
  })

  it('n’affiche rien quand la table s’est vidée', () => {
    expect(potatoAt(trip({ hops: [], holder: null, hand: null }), OPENS + 5_000)).toEqual({ t: 'waiting' })
  })

  it('ne redessine que ce qui change, et sait chez qui elle va', () => {
    const at = (ms: number) => potatoAt(trip(), OPENS + ms)
    expect(sameSpot(at(10), at(200))).toBe(true)
    expect(sameSpot(at(10), at(PATATE_FIRST_FLIGHT_MS + 10))).toBe(false)
    expect(sameSpot(at(PATATE_FIRST_FLIGHT_MS + 10), at(60_000))).toBe(false)
    expect([at(-1), at(10), at(PATATE_FIRST_FLIGHT_MS + 10), at(60_000)].map(spotOwner)).toEqual([null, 'bot-1', 'bot-1', ME])
  })
})

describe('le doigt', () => {
  it('la renvoie vers le suivant, avec le temps qu’il l’a gardée', () => {
    const { trip: next, pass, early } = tapTrip(trip(), ME, LANDS + 321)
    expect(pass).toEqual({ seq: 0, ms: 321, boom: false })
    expect(early).toBe(false)
    expect(potatoAt(next, LANDS + 400)).toMatchObject({ t: 'flying', from: ME, to: 'lea' })
    // Le doigt rebondit, puis retape alors qu'elle est chez Léa.
    expect(tapTrip(next, ME, LANDS + 400)).toMatchObject({ pass: null, early: false })
    expect(tapTrip(next, ME, LANDS + 900)).toMatchObject({ pass: null, early: true })
  })

  it('juste avant qu’elle se pose : elle repart aussitôt', () => {
    const queued = tapTrip(trip(), ME, LANDS - 60)
    expect(queued).toMatchObject({ pass: null, early: false, trip: { queued: true } })
    expect(tickTrip(queued.trip, ME, LANDS - 1).pass).toBeNull()
    expect(tickTrip(queued.trip, ME, LANDS + 16).pass).toEqual({ seq: 0, ms: 0, boom: false })
  })

  it('trop tôt : rien ne part', () => {
    const t = trip()
    expect(tapTrip(t, ME, LANDS - 200)).toEqual({ trip: t, pass: null, early: true })
    // Avant la première prise, et avant le départ, un doigt pressé ne se reproche rien.
    expect(tapTrip(t, ME, OPENS + 50).early).toBe(false)
    expect(tapTrip(t, ME, OPENS - 50).early).toBe(false)
  })

  it('gardée trop longtemps, elle explose dans ses mains, qu’il touche ou non', () => {
    const slept = tickTrip(trip(), ME, LANDS + 1_016)
    expect(slept.pass).toEqual({ seq: 0, ms: 1_000, boom: true })
    expect(potatoAt(slept.trip, LANDS + 1_016)).toEqual({ t: 'boom', by: ME })
    expect(tapTrip(trip(), ME, LANDS + 1_005).pass).toMatchObject({ boom: true })
    expect(tickTrip(trip(), ME, LANDS + 999).pass).toBeNull()
  })

  it('n’envoie qu’une fois', () => {
    const { trip: next } = tapTrip(trip(), ME, LANDS + 100)
    expect(tickTrip(next, ME, LANDS + 30_000).pass).toBeNull()
    expect(tapTrip(next, ME, LANDS + 30_000).pass).toBeNull()
  })

  it('ne fait rien sur le téléphone d’un autre', () => {
    const t = trip({ hand: null })
    expect(tapTrip(t, 'zoe', LANDS + 100)).toEqual({ trip: t, pass: null, early: true })
    expect(tickTrip(t, 'zoe', LANDS + 60_000)).toEqual({ trip: t, pass: null, early: false })
  })
})

describe('les vues du serveur', () => {
  const sent = tapTrip(trip(), ME, LANDS + 300).trip
  const answer = (over: Partial<RafalePotatoView> = {}) =>
    view({ seq: 1, from: ME, hops: [{ to: 'lea', holdMs: 0 }], holder: 'lea', hand: null, ...over })

  it('la même vue, ou une plus ancienne, ne relance pas le trajet', () => {
    const t = trip()
    expect(syncTrip(t, view(), OPENS + 700, 0)).toBe(t)
    expect(syncTrip(sent, view(), OPENS + 700, 0)).toBe(sent)
  })

  it('la réponse à sa relance ne fait pas repartir le vol', () => {
    expect(syncTrip(sent, answer(), LANDS + 480, 0)).toMatchObject({ seq: 1, startedAt: LANDS + 300, sent: false })
    const bots = answer({ hops: [{ to: 'lea', holdMs: 380 }, { to: ME, holdMs: 0 }], holder: ME, hand: { leftMs: 900, next: 'bot-1' } })
    expect(syncTrip(sent, bots, LANDS + 480, 0)).toMatchObject({ startedAt: LANDS + 300, hand: { next: 'bot-1' } })
  })

  it('un trajet qu’il n’a pas lancé part à l’arrivée de la vue', () => {
    expect(syncTrip(trip(), answer({ from: 'bot-1' }), 20_000, 0).startedAt).toBe(20_000)
    // Il l'a relancée, mais le serveur l'avait déjà fait exploser chez lui.
    expect(syncTrip(sent, answer({ hops: [], holder: null, boomed: ME }), 20_000, 0)).toMatchObject({ startedAt: 20_000, boomed: ME })
    // Le suivant a quitté la table entre-temps : elle change de cap.
    expect(syncTrip(sent, answer({ hops: [{ to: 'zoe', holdMs: 0 }], holder: 'zoe' }), 20_000, 0).startedAt).toBe(20_000)
  })

  it('l’explosion dans ses mains reste à sa place dans le temps', () => {
    const boom = tickTrip(trip(), ME, LANDS + 1_000).trip
    expect(syncTrip(boom, answer({ hops: [], holder: null, boomed: ME }), LANDS + 1_200, 0).startedAt).toBe(LANDS + 1_000)
  })
})
