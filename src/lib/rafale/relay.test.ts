import { describe, expect, it } from 'vitest'
import { PATATE_FIRST_FLIGHT_MS, PATATE_GRACE_MS, PATATE_PASS_FLIGHT_MS } from './rounds'
import { RELAY_HOLD_MS, openRelay, passRelay, relayLeftMs, relayTravelMs, skipHolder, type RafaleRelay, type RelaySeat } from './relay'

const SEEDS = Array.from({ length: 200 }, (_, i) => `graine ${i}`)
const humans = (n: number): RelaySeat[] => Array.from({ length: n }, (_, i) => ({ id: `h${i + 1}`, pace: null }))
const bots = (n: number): RelaySeat[] => Array.from({ length: n }, (_, i) => ({ id: `b${i + 1}`, pace: (['fast', 'medium', 'slow'] as const)[i % 3] }))

/** La table renvoie la patate après `ms`, jusqu'à l'explosion. */
function play(seats: RelaySeat[], seed: string, ms = 250): RafaleRelay[] {
  const steps = [openRelay(seats, seed)]
  while (steps[steps.length - 1].holder !== null) {
    if (steps.length > 200) throw new Error('n’explose jamais')
    steps.push(passRelay(steps[steps.length - 1], seats, { ms, boom: false }, seed))
  }
  return steps
}

const visits = (steps: RafaleRelay[]) => steps.flatMap((step) => step.hops.map((hop) => hop.to))

describe('trajet de la patate', () => {
  it('arrive toujours chez un humain, sauf si elle explose chez un bot en route', () => {
    for (const seed of SEEDS) {
      for (const step of play([...humans(2), ...bots(3)], seed)) {
        const last = step.hops[step.hops.length - 1]
        if (step.holder) {
          expect(last).toEqual({ to: step.holder, holdMs: 0 })
          expect(step.holder).toMatch(/^h/)
        } else {
          expect(step.boomed).toBeTruthy()
          if (last) expect(last.to).toBe(step.boomed)
        }
        for (const hop of step.hops.slice(0, -1)) expect(hop.to).toMatch(/^b/)
      }
    }
  })

  it('sert toute la table avant de repasser chez quelqu’un', () => {
    for (const seed of SEEDS) {
      const seats = humans(5)
      const seen = visits(play(seats, seed, 100))
      expect(new Set(seen.slice(0, 5)).size, seed).toBe(5)
      expect(new Set(seen.slice(5, 10)).size, seed).toBe(Math.min(5, seen.length - 5))
    }
  })

  it('ne revient jamais aussitôt chez celui qui la lance, même à deux', () => {
    for (const seed of SEEDS) {
      for (const seats of [humans(2), [...humans(1), ...bots(1)], [...humans(3), ...bots(4)]]) {
        const seen = visits(play(seats, seed))
        for (const [i, id] of seen.entries()) if (i > 0) expect(id, seed).not.toBe(seen[i - 1])
      }
    }
  })

  it('annonce le bon suivant à celui qui la tient', () => {
    for (const seed of SEEDS) {
      const steps = play([...humans(3), ...bots(2)], seed)
      for (const [i, step] of steps.entries()) {
        const next = steps[i + 1]
        if (step.holder && next?.hops.length) expect(next.hops[0].to, seed).toBe(step.queue[0])
      }
    }
  })

  it('se rejoue à l’identique depuis la graine', () => {
    expect(play([...humans(2), ...bots(2)], 'x')).toEqual(play([...humans(2), ...bots(2)], 'x'))
  })
})

describe('mèche', () => {
  it('sert tout le monde au moins une fois quand la table joue vite, même à douze', () => {
    for (const seed of SEEDS) {
      const seats = [...humans(8), ...bots(4)]
      const served = new Set(visits(play(seats, seed, 150)))
      expect(served.size, seed).toBe(12)
    }
  })

  it('dure de cinq à douze secondes, temps des messages non compris', () => {
    for (const seed of SEEDS) {
      for (const n of [2, 4, 8, 12]) {
        const { fuseMs } = openRelay(humans(n), seed)
        expect(fuseMs).toBeGreaterThanOrEqual(5_000)
        expect(fuseMs).toBeLessThanOrEqual(12_000)
      }
    }
  })

  it('ne brûle que pendant les vols et les temps gardés', () => {
    const seats = humans(3)
    const first = openRelay(seats, 'x')
    expect(first.burntMs).toBe(PATATE_FIRST_FLIGHT_MS)
    const second = passRelay(first, seats, { ms: 400, boom: false }, 'x')
    expect(second.burntMs).toBe(PATATE_FIRST_FLIGHT_MS + 400 + PATATE_PASS_FLIGHT_MS)
    expect(second.holds).toEqual({ [first.holder!]: [400] })
    expect(second).toMatchObject({ seq: 1, from: first.holder })
  })

  it('laisse toujours le temps d’un réflexe, et jamais plus de trois secondes', () => {
    const relay = openRelay(humans(2), 'x')
    expect(relayLeftMs({ ...relay, fuseMs: 6_000, burntMs: 5_950 })).toBe(PATATE_GRACE_MS)
    expect(relayLeftMs({ ...relay, fuseMs: 6_000, burntMs: 5_000 })).toBe(1_000)
    expect(relayLeftMs({ ...relay, fuseMs: 12_000, burntMs: 500 })).toBe(RELAY_HOLD_MS)
  })

  it('mèche brûlée, le répit raccourcit à chaque renvoi : même une table de réflexes finit par sauter', () => {
    const relay = { ...openRelay(humans(2), 'x'), fuseMs: 6_000, burntMs: 6_000 }
    expect([0, 1, 2, 9].map((saves) => relayLeftMs({ ...relay, saves }))).toEqual([380, 320, 260, 0])
    for (const seed of SEEDS) {
      for (const ms of [0, 100, 250]) {
        const steps = play(humans(4), seed, ms)
        expect(steps[steps.length - 1].boomed, seed).toBeTruthy()
        expect(steps.filter((step) => step.saves > 0).length, seed).toBeLessThanOrEqual(8)
      }
    }
  })

  it('explose chez celui qui la garde trop, ou dont le téléphone le dit', () => {
    const seats = humans(3)
    const relay = openRelay(seats, 'x')
    for (const hand of [{ ms: relayLeftMs(relay), boom: false }, { ms: 0, boom: true }]) {
      const over = passRelay(relay, seats, hand, 'x')
      expect(over).toMatchObject({ boomed: relay.holder, holder: null, hops: [], holds: {}, seq: 1 })
    }
    const over = passRelay(relay, seats, { ms: 0, boom: true }, 'x')
    expect(passRelay(over, seats, { ms: 0, boom: false }, 'x')).toBe(over)
  })
})

describe('départs', () => {
  it('repart sans celui qui la tenait', () => {
    const seats = humans(3)
    const relay = openRelay(seats, 'x')
    const rest = seats.filter((seat) => seat.id !== relay.holder)
    const next = skipHolder(relay, rest, 'x')
    expect(next.holder).not.toBeNull()
    expect(next.holder).not.toBe(relay.holder)
    expect(next).toMatchObject({ seq: 1, from: relay.holder, holds: {} })
    expect(next.queue).not.toContain(relay.holder)
  })

  it('s’arrête sans exploser s’il ne reste personne à qui la passer', () => {
    const relay = openRelay(humans(2), 'x')
    const last = humans(2).filter((seat) => seat.id !== relay.holder)
    expect(skipHolder(relay, last, 'x')).toMatchObject({ holder: null, boomed: null, hops: [] })
    expect(openRelay(humans(1), 'x')).toMatchObject({ holder: null, boomed: null, hops: [] })
  })
})

it('chronomètre le trajet affiché', () => {
  expect(relayTravelMs({ from: null, hops: [{ to: 'b1', holdMs: 400 }, { to: 'h1', holdMs: 0 }] })).toBe(420 + 400 + 280)
  expect(relayTravelMs({ from: 'h2', hops: [{ to: 'h1', holdMs: 0 }] })).toBe(280)
  expect(relayTravelMs({ from: 'h2', hops: [] })).toBe(0)
})
