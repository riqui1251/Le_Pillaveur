import { describe, expect, it } from 'vitest'
import { rafaleRelayDelay, rafaleRunMs, rafaleStartDelay, readServerClock } from './online-clock'
import { RAFALE_LATE_BRIEF_MS, RAFALE_LEAD_MS, RAFALE_POST_MS, RAFALE_REVEAL_MS, RAFALE_REVEAL_RUN_MS } from './online-view'
import { drawTableRound, rafalePlayMs } from './rounds'
import { rafaleBriefMs } from './timing'

describe('l’heure du serveur', () => {
  it('garde l’écart le plus court, donc le plus juste', () => {
    let clock = readServerClock(null, 1_000, 1_300)
    clock = readServerClock(clock, 2_000, 2_120)
    clock = readServerClock(clock, 3_000, 3_400)
    expect(clock).toMatchObject({ offsetMs: 120, sure: true })
  })

  it('retrouve une horloge déréglée dès la deuxième vue, en avance ou en retard', () => {
    const ahead = readServerClock(readServerClock(null, 1_000, 61_100), 2_000, 62_080)
    expect(ahead.offsetMs).toBe(60_080)
    const behind = readServerClock(null, 100_000, 40_000)
    expect(behind.offsetMs).toBe(-60_000)
  })

  it('ne prend pas une vieille vue pour une horloge en avance', () => {
    // Page rechargée au milieu de la manche : la vue a déjà six secondes.
    expect(readServerClock(null, 1_000, 7_050).offsetMs).toBe(1_500)
  })

  it('ne relit pas deux fois la même vue', () => {
    const clock = readServerClock(null, 1_000, 1_100)
    expect(readServerClock(clock, 1_000, 5_000)).toBe(clock)
  })
})

describe('le départ de la manche', () => {
  const plan = drawTableRound('coups', 0, 'x')
  const playAt = 50_000
  const view = { index: 0, playAt, phaseEndsAt: playAt + rafalePlayMs(plan) + RAFALE_POST_MS }
  const full = RAFALE_LEAD_MS + rafaleBriefMs(0, 'coups')

  it('part à l’heure dite', () => {
    expect(rafaleStartDelay(view, plan, playAt - full)).toBe(full)
    expect(rafaleStartDelay(view, plan, playAt - 1_600)).toBe(1_600)
    // Une horloge mal calée ne fait jamais attendre plus que la consigne.
    expect(rafaleStartDelay(view, plan, playAt - 9_000)).toBe(full)
  })

  it('en retard, raccourcit la consigne et joue quand même', () => {
    expect(rafaleStartDelay(view, plan, playAt)).toBe(RAFALE_LATE_BRIEF_MS)
    expect(rafaleStartDelay(view, plan, playAt + 3_000)).toBe(RAFALE_LATE_BRIEF_MS)
  })

  it('trop tard, laisse passer la manche', () => {
    expect(rafaleStartDelay(view, plan, playAt + 4_000)).toBeNull()
    expect(rafaleStartDelay({ ...view, playAt: null }, plan, playAt)).toBeNull()
  })

  it('la patate n’attend personne : un écran en retard la prend en route', () => {
    expect(rafaleRelayDelay(view, playAt - 1_200)).toBe(1_200)
    expect(rafaleRelayDelay(view, playAt + 3_000)).toBe(0)
    expect(rafaleRelayDelay(view, playAt - 60_000)).toBe(full)
  })
})

describe('la course des pions', () => {
  const view = { phaseEndsAt: 80_000 }
  const opened = view.phaseEndsAt - RAFALE_REVEAL_MS

  it('se court à l’arrivée des résultats, pas sur un écran rouvert plus tard', () => {
    expect(rafaleRunMs(view, opened)).toBe(RAFALE_REVEAL_RUN_MS)
    expect(rafaleRunMs(view, opened + 300)).toBe(RAFALE_REVEAL_RUN_MS)
    expect(rafaleRunMs(view, opened + RAFALE_REVEAL_RUN_MS + 1)).toBe(0)
  })
})
