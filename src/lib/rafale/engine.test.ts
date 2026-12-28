import { describe, expect, it } from 'vitest'
import { rafaleBots } from './bots'
import {
  createRafale,
  finishRafale,
  openRafaleRound,
  seedRafale,
  tapRafale,
  tickRafale,
  type RafaleEvent,
  type RafaleRound,
  type RafaleState,
} from './engine'
import { MINI_REVEAL_MS, RAFALE_MINI_IDS, isMiniPlan, miniIdle, miniMinMs, miniPlayMs, type MiniMeasure } from './mini'
import { perfectMini } from './mini/perfect.fixture'
import {
  BALLON_LAST_MS,
  PATATE_GRACE_MS,
  PATATE_PASS_FLIGHT_MS,
  RAFALE_ROUNDS,
  SIGNAL_WINDOW_MS,
  drawTableRound,
  rafaleHasBots,
  rafaleWeekOrder,
  soloPlans,
  type RafaleRoundId,
} from './rounds'
import { averageHold, minimumSoloMs, parseRafaleMeasures, soloTotal, type RafaleMeasure } from './solo'

const WEEK = '2026-12-17'

/** Une série qui se joue toute seule : l'horloge avance image par image, comme dans le navigateur. */
class Run {
  now = 1_000
  state: RafaleState
  events: RafaleEvent[] = []

  constructor(
    state: RafaleState,
    private readonly step = 16
  ) {
    this.state = state
  }

  private take(step: { state: RafaleState; events: readonly RafaleEvent[] }) {
    this.state = step.state
    this.events.push(...step.events)
  }

  tap(at = this.now) {
    this.take(tapRafale(this.state, at))
  }

  finish(measure: MiniMeasure) {
    this.take(finishRafale(this.state, measure, this.now))
  }

  frame(ms = this.step) {
    this.now += ms
    this.take(tickRafale(this.state, this.now))
  }

  wait(ms: number) {
    for (const end = this.now + ms; this.now < end; ) this.frame()
  }

  until(test: (state: RafaleState) => boolean, max = 60_000) {
    for (const end = this.now + max; this.now < end; this.frame()) if (test(this.state)) return
    throw new Error(`jamais atteint, bloqué en ${this.state.phase} (${this.state.round?.id ?? this.state.plan?.id})`)
  }

  round<Id extends RafaleRoundId>(id: Id): Extract<RafaleRound, { id: Id }> {
    const { round } = this.state
    if (round?.id !== id) throw new Error(`manche en cours : ${round?.id}`)
    return round as Extract<RafaleRound, { id: Id }>
  }

  get result() {
    return this.state.result!
  }
}

/** Série amenée droit sur l'épreuve voulue. */
function runAt(id: RafaleRoundId, seed = 'x', step?: number): Run {
  const order = [id, ...rafaleWeekOrder(WEEK).filter((other) => other !== id)].slice(0, RAFALE_ROUNDS)
  const run = new Run(createRafale({ order, seed, now: 1_000 }), step)
  run.tap()
  run.until((s) => s.phase === 'play')
  return run
}

const settled = (state: RafaleState) => state.phase === 'settle'
const SEEDS = Array.from({ length: 60 }, (_, i) => `graine ${i}`)

describe('mise en place', () => {
  const order = rafaleWeekOrder(WEEK)

  it('attend que le joueur touche son pion, puis décompte de trois', () => {
    const run = new Run(createRafale({ order, seed: 'x', now: 1_000 }))
    run.wait(3_000)
    expect(run.state.phase).toBe('gather')
    run.tap()
    run.tap()
    expect(run.events).toEqual([{ t: 'ready', seat: 0 }])
    run.until((s) => s.phase === 'count')
    expect(run.state.beat).toBe(3)
    run.until((s) => s.phase === 'brief')
    expect(run.events.filter((e) => e.t === 'beat')).toHaveLength(3)
    expect(run.events.filter((e) => e.t === 'go')).toHaveLength(1)
  })

  it('le décompte attend la graine du serveur', () => {
    const run = new Run(createRafale({ order, seed: null, now: 1_000 }))
    run.tap()
    run.wait(2_000)
    expect(run.state.phase).toBe('gather')
    run.state = seedRafale(run.state, 'graine', order)
    run.frame()
    expect(run.state.phase).toBe('count')
  })

  it('une graine arrivée trop tard ne change pas une série déjà partie', () => {
    const run = runAt('hilo')
    expect(seedRafale(run.state, 'autre', order)).toBe(run.state)
  })

  it('ne compte pas un toucher parti avant le début de l’épreuve', () => {
    const run = runAt('ballon')
    run.tap(run.round('ballon').startedAt - 1)
    expect(run.round('ballon').pumps[0]).toBe(0)
  })
})

describe('Dégaine, contre trois bots', () => {
  const fooled = SEEDS.find((seed) => runAt('degaine', seed).round('degaine').bots.some((bot) => bot.fooledAt !== null))!
  const honest = SEEDS.find((seed) => runAt('degaine', seed).round('degaine').bots.every((bot) => bot.fooledAt === null))!
  const toSignal = (run: Run) => {
    run.until(() => run.round('degaine').signalAt !== null)
    return run.round('degaine').signalAt!
  }

  it('laisse les bots dégainer après le joueur, puis montre les quatre temps', () => {
    const run = runAt('degaine', honest)
    const { bots } = run.round('degaine')
    const signal = toSignal(run)
    run.tap(signal + 200)
    expect(run.state.phase).toBe('play')
    run.until(settled)
    expect(run.now - signal).toBeLessThan(700)
    expect(run.result.seats.map((s) => s.label)).toEqual([200, ...bots.map((bot) => bot.rt)].map((ms) => ({ t: 'seconds', ms })))
    expect(run.result).toMatchObject({ points: 90, note: { t: 'first' } })
    expect(run.result.seats[0].tone).toBe('top')
  })

  it('retire dix points par bot plus rapide, et dit lesquels', () => {
    const run = runAt('degaine', honest)
    const { bots } = run.round('degaine')
    run.tap(toSignal(run) + 400)
    run.until(settled)
    const ahead = [1, 2, 3].filter((seat) => bots[seat - 1].rt < 400)
    expect(ahead.length).toBeGreaterThan(0)
    expect(run.result).toMatchObject({ points: 50 - 10 * ahead.length, note: { t: 'beaten', seats: ahead } })
  })

  it('un bot trompé par un leurre se couche avant le signal et ne passe devant personne', () => {
    const run = runAt('degaine', fooled)
    const seat = 1 + run.round('degaine').bots.findIndex((bot) => bot.fooledAt !== null)
    const signal = toSignal(run)
    expect(run.round('degaine').taps[seat]).toEqual({ rt: null })
    expect(run.events).toContainEqual({ t: 'bad', seat })
    run.tap(signal + 700)
    expect(settled(run.state)).toBe(false)
    run.until(settled)
    expect(run.result.seats[seat]).toEqual({ label: { t: 'early' }, tone: 'bad', down: true })
    expect(run.result.note).toEqual({ t: 'beaten', seats: [1, 2, 3].filter((bot) => bot !== seat) })
  })

  it('un départ avant le signal arrête tout : zéro', () => {
    const run = runAt('degaine')
    run.tap()
    expect(settled(run.state)).toBe(true)
    expect(run.result).toMatchObject({ points: 0, note: null })
    expect(run.result.seats[0]).toEqual({ label: { t: 'early' }, tone: 'bad', down: true })
  })

  it('compte trop tôt un toucher moins de 100 ms après le signal', () => {
    const early = runAt('degaine')
    early.tap(toSignal(early) + 99)
    expect(early.result.points).toBe(0)
    const fair = runAt('degaine')
    fair.tap(toSignal(fair) + 100)
    fair.until(settled)
    expect(fair.result.points).toBe(100)
  })

  it('sans toucher, la manche se ferme : trop tard', () => {
    const run = runAt('degaine')
    const signal = toSignal(run)
    run.until(settled)
    expect(run.now - signal).toBeGreaterThanOrEqual(SIGNAL_WINDOW_MS)
    expect(run.result).toMatchObject({ points: 0, measure: { id: 'degaine', rt: null } })
    expect(run.result.seats[0].label).toEqual({ t: 'late' })
  })
})

describe('Patate Chaude, contre trois bots', () => {
  const landed = (run: Run) => {
    run.until(() => run.round('patate').flight === null && run.round('patate').route[run.round('patate').step] === 0)
    return run.round('patate').landedAt
  }

  it('part chez un bot, qui la passe, et arrive au joueur', () => {
    const run = runAt('patate')
    const { route } = run.round('patate')
    expect(run.round('patate').flight).toMatchObject({ from: null, to: route[0] })
    landed(run)
    expect(run.round('patate').step).toBe(route.indexOf(0))
    expect(run.events.filter((e) => e.t === 'press').length).toBe(route.indexOf(0))
    expect(run.events).toContainEqual({ t: 'catch', seat: 0 })
  })

  it('repart quand le joueur touche, et retient combien de temps il l’a gardée', () => {
    const run = runAt('patate')
    const at = landed(run)
    run.tap(at + 210)
    const round = run.round('patate')
    expect(round.holds).toEqual([210])
    expect(round.flight).toEqual({ from: 0, to: round.route[round.step], at: at + 210, ms: PATATE_PASS_FLIGHT_MS })
    expect(round.route[round.step]).toBeGreaterThan(0)
  })

  it('touchée à peine avant qu’elle se pose, repart aussitôt, sans pénalité', () => {
    const run = runAt('patate')
    run.until(() => run.round('patate').flight?.to === 0)
    const flight = run.round('patate').flight!
    const lands = flight.at + flight.ms
    run.now = lands - 60
    run.tap()
    run.tap(lands - 20)
    run.until(() => run.round('patate').holds.length === 1)
    expect(run.round('patate')).toMatchObject({ holds: [0], early: 0, passedAt: lands })
  })

  it('touchée trop tôt, reste où elle est et coûte dix points', () => {
    const run = runAt('patate')
    run.until(() => run.round('patate').flight === null)
    expect(run.round('patate').route[run.round('patate').step]).toBeGreaterThan(0)
    run.tap()
    expect(run.round('patate')).toMatchObject({ early: 1, hasty: true, holds: [] })
    expect(run.events.at(-1)).toEqual({ t: 'bad', seat: 0 })
    run.until(() => run.round('patate').flight === null && !run.round('patate').hasty)
    expect(run.round('patate').early).toBe(1)
  })

  it('ne reproche rien pendant le tout premier vol, ni au doigt qui rebondit sur sa propre relance', () => {
    const run = runAt('patate')
    run.tap()
    expect(run.round('patate').early).toBe(0)
    const at = landed(run)
    run.tap(at + 150)
    run.tap(at + 260)
    expect(run.round('patate').early).toBe(0)
    run.tap(at + 320)
    expect(run.round('patate').early).toBe(1)
  })

  it('explose chez un bot si le joueur la renvoie bien : les points viennent du temps gardé', () => {
    for (const seed of SEEDS) {
      const run = runAt('patate', seed)
      while (run.state.phase === 'play') {
        const round = run.round('patate')
        if (round.flight === null && round.route[round.step] === 0 && run.now - round.landedAt >= 180) run.tap(round.landedAt + 200)
        run.frame()
      }
      const round = run.round('patate')
      expect(round.boomed, seed).toBeGreaterThan(0)
      expect(round.holds.length, seed).toBeGreaterThanOrEqual(4)
      expect(run.result, seed).toMatchObject({ points: 72, note: { t: 'hold', ms: 200 } })
      expect(run.result.seats[round.boomed!]).toEqual({ label: { t: 'boom' }, tone: 'bad', down: true })
    }
  })

  it('explose au nez du joueur qui la garde, mais jamais avant de lui laisser le temps d’un réflexe', () => {
    for (const seed of SEEDS) {
      const run = runAt('patate', seed)
      run.until(settled)
      const round = run.round('patate')
      expect(round.boomed, seed).toBe(0)
      expect(run.now - round.landedAt, seed).toBeGreaterThanOrEqual(PATATE_GRACE_MS)
      expect(run.result, seed).toMatchObject({ points: 0, note: null, measure: { id: 'patate', holds: [], early: 0, boom: true } })
    }
  })

  it('n’explose jamais en vol', () => {
    for (const seed of SEEDS) {
      const run = runAt('patate', seed)
      while (run.state.phase === 'play') {
        const round = run.round('patate')
        if (round.flight === null && round.route[round.step] === 0) run.tap()
        run.frame()
      }
      const round = run.round('patate')
      expect(round.flight, seed).toBeNull()
      expect(run.now - round.startedAt, seed).toBeGreaterThanOrEqual(round.fuseMs)
      expect(run.now - round.startedAt, seed).toBeLessThan(round.fuseMs + PATATE_PASS_FLIGHT_MS + PATATE_GRACE_MS + 32)
    }
  })

  it('se joue pareil sur un téléphone qui rame', () => {
    const play = (step: number) => {
      const run = runAt('patate', 'lent', step)
      const { startedAt } = run.round('patate')
      // Les doigts tombent aux mêmes instants : ceux d'une partie à 125 images par seconde.
      const taps = run.round('patate').route.length
      let done = 0
      while (run.state.phase === 'play') {
        const round = run.round('patate')
        if (round.flight === null && round.route[round.step] === 0 && done < taps) {
          run.tap(round.landedAt + 130)
          done += 1
        }
        run.frame()
      }
      const round = run.round('patate')
      return { holds: round.holds, boomed: round.boomed, landed: Math.round(round.landedAt - startedAt), points: run.result.points }
    }
    expect(play(96)).toEqual(play(8))
  })
})

describe('Ballon Surprise, contre trois bots', () => {
  it('sans le joueur, les bots le font éclater à la dernière seconde', () => {
    const run = runAt('ballon')
    const { startedAt, limit } = run.round('ballon')
    run.until(settled)
    const { pumps, popped } = run.round('ballon')
    expect(popped).toBeGreaterThan(0)
    expect(pumps.reduce((a, b) => a + b, 0)).toBe(limit)
    expect(run.now - startedAt).toBeLessThanOrEqual(BALLON_LAST_MS + 32)
    expect(run.result).toMatchObject({ points: 0, measure: { id: 'ballon', pumps: 0, popped: false } })
    expect(run.result.seats[0].label).toEqual({ t: 'none' })
    expect(run.result.seats[popped!]).toEqual({ label: { t: 'pop' }, tone: 'bad', down: true })
  })

  it('éclaté par le joueur, il ne vaut rien', () => {
    const run = runAt('ballon')
    const { limit } = run.round('ballon')
    for (let i = 0; i < limit; i += 1) run.tap()
    expect(settled(run.state)).toBe(true)
    expect(run.result).toMatchObject({ points: 0, note: null, measure: { id: 'ballon', pumps: limit, popped: true } })
    expect(run.result.seats[0]).toEqual({ label: { t: 'pop' }, tone: 'bad', down: true })
  })

  it('éclaté par un bot, il paie les coups du joueur', () => {
    const run = runAt('ballon')
    const { limit } = run.round('ballon')
    for (let i = 0; i < 12; i += 1) run.tap()
    run.until(settled)
    expect(run.round('ballon').popped).toBeGreaterThan(0)
    expect(run.result).toMatchObject({
      points: Math.min(100, Math.round(1200 / (0.7 * limit))),
      note: { t: 'share', n: 12, limit },
    })
  })
})

describe('Course PMU, contre trois bots', () => {
  const race = (gapMs: number) => {
    const run = runAt('coups')
    const { startedAt } = run.round('coups')
    for (let i = 1; run.state.phase === 'play'; i += 1) {
      run.now = startedAt + i * gapMs - 16
      run.frame()
      if (run.state.phase === 'play') run.tap()
    }
    return run
  }

  it('s’arrête quand le joueur arrive, et dit où en sont les autres', () => {
    const run = race(120)
    expect(run.result).toMatchObject({ points: 83, note: { t: 'first' }, measure: { id: 'coups', taps: 20, ms: 2_400 } })
    expect(run.result.seats[0].label).toEqual({ t: 'seconds', ms: 2_400 })
    for (const seat of [1, 2, 3]) expect(run.result.seats[seat].label).toMatchObject({ t: 'of', goal: 20 })
  })

  it('retire dix points par bot déjà arrivé', () => {
    const run = race(200)
    const { bots } = run.round('coups')
    const ahead = [1, 2, 3].filter((seat) => bots[seat - 1] < 4_000)
    expect(ahead.length).toBeGreaterThan(0)
    expect(run.result).toMatchObject({ points: 38 - 10 * ahead.length, note: { t: 'beaten', seats: ahead } })
    for (const seat of ahead) expect(run.result.seats[seat].label).toEqual({ t: 'seconds', ms: bots[seat - 1] })
  })

  it('les bots avancent d’un pas régulier et finissent tous, même si le joueur ne bouge pas', () => {
    const run = runAt('coups')
    run.wait(1_500)
    const midway = run.round('coups').taps
    expect(midway[0]).toBe(0)
    for (const n of midway.slice(1)) expect(n).toBeGreaterThan(3)
    run.until(settled)
    expect(run.round('coups').done.slice(1)).toEqual([...run.round('coups').bots])
    expect(run.result).toMatchObject({ points: 0, note: { t: 'beaten', seats: [1, 2, 3] }, measure: { id: 'coups', taps: 0, ms: null } })
  })

  it('une cadence impossible est ramenée à ce que le serveur accepte', () => {
    const run = runAt('coups')
    const { startedAt } = run.round('coups')
    for (let i = 1; i <= 20; i += 1) run.tap(startedAt + i * 20)
    expect(run.result.measure).toEqual({ id: 'coups', taps: 20, ms: 900 })
    expect(run.result.points).toBe(100)
  })
})

describe('manches jouées seul', () => {
  it('Monsieur 3 ouvre le tir au lancer qui montre un trois', () => {
    const run = runAt('trois')
    const { decoys } = run.round('trois')
    run.until(() => run.round('trois').signalAt !== null)
    expect(run.round('trois').step).toBe(decoys.length)
    expect(run.events.filter((e) => e.t === 'roll')).toHaveLength(decoys.length + 1)
    run.tap(run.round('trois').signalAt! + 250)
    expect(settled(run.state)).toBe(true)
    expect(run.result).toMatchObject({ points: 80, note: null })
    expect(run.result.seats).toHaveLength(1)
  })

  it('Pile Poil ignore un doigt qui rebondit au départ, puis s’arrête au toucher', () => {
    const run = runAt('pile')
    const { startedAt, seconds } = run.round('pile')
    run.tap(startedAt + 200)
    expect(run.round('pile').stop).toBeNull()
    run.tap(startedAt + seconds * 1_000 - 10)
    expect(settled(run.state)).toBe(true)
    expect(run.result).toMatchObject({ points: 100, measure: { id: 'pile', at: seconds * 1_000 - 10 } })
  })

  it('Pile Poil se ferme tout seul si le joueur oublie', () => {
    const run = runAt('pile')
    run.until(settled)
    expect(run.result.points).toBe(0)
    expect(run.result.seats[0].label).toEqual({ t: 'never' })
  })

  it('Hi-Lo lit le dernier choix, et « plus bas » quand on n’a rien touché', () => {
    for (const taps of [0, 1, 2]) {
      const run = runAt('hilo')
      for (let i = 0; i < taps; i += 1) run.tap()
      run.until(() => run.round('hilo').revealedAt !== null)
      run.tap()
      run.until(settled)
      const higher = run.round('hilo').next.rank > run.round('hilo').card.rank
      expect(run.result.measure).toEqual({ id: 'hilo', up: taps === 1 })
      expect(run.result.points).toBe((taps === 1) === higher ? 100 : 0)
      expect(run.result.note).toEqual({ t: higher ? 'higher' : 'lower' })
    }
  })

  it('Doigt du Destin dure jusqu’à la dernière tentation, et s’arrête au premier toucher', () => {
    const calm = runAt('rien')
    calm.until(settled)
    expect(calm.events.filter((e) => e.t === 'tempt')).toHaveLength(4)
    expect(calm.result).toMatchObject({ points: 100, note: null })
    const caved = runAt('rien')
    caved.wait(500)
    caved.tap()
    expect(settled(caved.state)).toBe(true)
    expect(caved.result.seats[0]).toEqual({ label: { t: 'caved' }, tone: 'bad', down: true })
  })

  it('Vue de Nez n’écoute le pion qu’une fois les verres cachés', () => {
    const run = runAt('compte')
    run.tap()
    expect(run.round('compte').taps).toBe(0)
    run.until(() => run.round('compte').coveredAt !== null)
    const n = run.round('compte').glasses.length
    for (let i = 0; i < n - 1; i += 1) run.tap()
    run.until(settled)
    expect(run.result).toMatchObject({ points: 65, note: { t: 'counted', n }, measure: { id: 'compte', taps: n - 1 } })
  })
})

describe('mini-jeux', () => {
  const playMini = (id: (typeof RAFALE_MINI_IDS)[number]) => {
    const run = runAt(id)
    const { round } = run.state
    if (!round || !isMiniPlan(round)) throw new Error(`${id} attendu`)
    return { run, plan: round }
  }

  it('la scène rend sa mesure, le moteur la note et dit pourquoi', () => {
    for (const id of RAFALE_MINI_IDS) {
      const { run, plan } = playMini(id)
      run.wait(500)
      const measure = perfectMini(plan)
      run.finish(measure)
      expect(settled(run.state), id).toBe(true)
      expect(run.result, id).toMatchObject({ id, measure, note: { t: 'word', id } })
      expect(run.result.points, id).toBeGreaterThanOrEqual(90)
      expect(run.result.seats, id).toEqual([{ label: expect.any(Object), tone: 'top', down: false }])
      const since = run.now
      run.until((s) => s.phase === 'verdict')
      expect(run.now - since, id).toBeGreaterThanOrEqual(MINI_REVEAL_MS[id])
      expect(run.events.at(-1), id).toEqual({ t: 'verdict', good: true })
    }
  })

  it('ne prend pas un toucher pour un coup : la scène suit le doigt elle-même', () => {
    for (const id of RAFALE_MINI_IDS) {
      const { run } = playMini(id)
      const before = run.state
      run.tap()
      expect(run.state, id).toBe(before)
    }
  })

  it('se ferme sans la scène si elle ne rend rien : comme si personne n’avait joué', () => {
    for (const id of RAFALE_MINI_IDS) {
      const { run, plan } = playMini(id)
      run.wait(miniPlayMs(plan))
      expect(run.state.phase, id).toBe('play')
      run.until(settled, 2_000)
      expect(run.result.measure, id).toEqual(miniIdle(plan))
    }
  })

  it('n’accepte ni la mesure d’une autre scène, ni une mesure impossible, ni deux mesures', () => {
    const { run, plan } = playMini('pression')
    run.finish({ id: 'photo', at: 2_000 })
    expect(run.state.phase).toBe('play')
    run.finish({ id: 'pression', ms: 60_000 })
    expect(run.result).toMatchObject({ points: 0, measure: miniIdle(plan) })
    const { result } = run.state
    run.finish(perfectMini(plan))
    expect(run.state.result).toBe(result)
  })

  it('se jouent aussi seuls, une manche à la fois, pour une table en ligne', () => {
    for (const id of RAFALE_MINI_IDS) {
      const plan = drawTableRound(id, 3, 'table')
      if (!isMiniPlan(plan)) throw new Error(id)
      const run = new Run(openRafaleRound({ plan, index: 3, playAt: 5_000 }))
      run.until((s) => s.phase === 'play')
      expect(run.now, id).toBeGreaterThanOrEqual(5_000)
      expect(run.now, id).toBeLessThan(5_050)
      run.finish(perfectMini(plan))
      expect(run.result.points, id).toBeGreaterThanOrEqual(90)
    }
  })
})

/** Un joueur presque parfait : il lit le plan et vise juste. `good` faux : il ne touche plus rien après le départ. */
function playSeries(seed: string, good: boolean, week = WEEK): Run {
  const run = new Run(createRafale({ order: rafaleWeekOrder(week), seed, now: 1_000 }))
  // Calculé une fois par manche : à chaque image, la suite de tests prendrait dix fois plus longtemps.
  const best = new Map<string, MiniMeasure>()
  run.tap()
  while (run.state.phase !== 'end') {
    const { round } = run.state
    if (run.state.phase === 'play' && round && good) {
      const t = run.now - round.startedAt
      if (isMiniPlan(round)) {
        const measure = best.get(round.id) ?? perfectMini(round)
        best.set(round.id, measure)
        if (t >= miniMinMs(round, measure)) run.finish(measure)
      } else if ((round.id === 'degaine' || round.id === 'trois') && round.signalAt !== null && run.now - round.signalAt >= 200) run.tap()
      else if (round.id === 'pile' && t >= round.seconds * 1000 - 8) run.tap()
      else if (round.id === 'patate' && round.flight === null && round.route[round.step] === 0) run.tap()
      else if (round.id === 'ballon' && round.pumps[0] < Math.ceil(0.7 * round.limit) && t >= round.pumps[0] * 90) run.tap()
      else if (round.id === 'hilo' && round.vote === null && round.next.rank > round.card.rank) run.tap()
      else if (round.id === 'compte' && round.coveredAt !== null && round.taps < round.glasses.length) run.tap()
      else if (round.id === 'coups' && round.taps[0] * 110 <= t) run.tap()
    }
    run.frame()
  }
  return run
}

describe('série complète', () => {
  const measuresOf = (run: Run): RafaleMeasure[] => run.state.history.map((round) => round.measure)

  it('rend des mesures que le serveur accepte, et le même total que lui', () => {
    for (const seed of SEEDS.slice(0, 12)) {
      for (const good of [true, false]) {
        const run = playSeries(seed, good)
        const plans = soloPlans(WEEK, seed)
        const measures = parseRafaleMeasures(plans, JSON.parse(JSON.stringify(measuresOf(run))))
        expect(measures, `${seed} ${good}`).not.toBeNull()
        const points = run.state.history.reduce((sum, round) => sum + round.points, 0)
        expect(soloTotal(plans, measures!)).toBe(points)
        expect(run.now - 1_000).toBeGreaterThanOrEqual(minimumSoloMs(plans, measures!))
        if (good) expect(points, seed).toBeGreaterThan(620)
      }
    }
  })

  it('n’assoit les bots que dans les manches qui en ont besoin', () => {
    const run = playSeries('a', true)
    expect(run.state.history).toHaveLength(RAFALE_ROUNDS)
    for (const { id, seats } of run.state.history) expect(seats, id).toHaveLength(rafaleHasBots(id) ? 4 : 1)
  })

  it('dure moins d’une minute et demie, à peine plus si personne ne joue', () => {
    // Les manches changent chaque semaine, et la durée avec elles.
    for (const [i, seed] of SEEDS.slice(0, 50).entries()) {
      const week = new Date(Date.UTC(2026, 11, 31 + 7 * i)).toISOString().slice(0, 10)
      expect(playSeries(seed, true, week).now, week).toBeLessThan(90_000)
      expect(playSeries(seed, false, week).now, week).toBeLessThan(110_000)
    }
  })

  it('fait jouer les trois mêmes bots du début à la fin', () => {
    const paces = rafaleBots('a').map((bot) => bot.pace)
    const run = playSeries('a', true)
    const race = run.state.history.find((round) => round.id === 'coups')
    if (race) expect(race.seats).toHaveLength(paces.length + 1)
    expect(averageHold([])).toBe(0)
  })
})
