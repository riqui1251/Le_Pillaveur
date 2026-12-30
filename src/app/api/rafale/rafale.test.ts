import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Routes /api/rafale : vraies routes, vrai jeton, vrai calcul des points. Session et base simulées.
 */

const { prismaMock, userMock } = vi.hoisted(() => ({
  prismaMock: {
    rafaleScore: { findMany: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
    user: { findMany: vi.fn() },
  },
  userMock: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }))
vi.mock('@/lib/auth-server', () => ({ getCurrentUser: userMock }))

import { GET as leaderboard } from './leaderboard/route'
import { POST as scores } from './scores/route'
import { POST as start } from './start/route'
import { isMiniPlan } from '@/lib/rafale/mini'
import { perfectMini } from '@/lib/rafale/mini/perfect.fixture'
import { soloPlans, type RafalePlan } from '@/lib/rafale/rounds'
import { soloTotal, type RafaleMeasure } from '@/lib/rafale/solo'

const NOW = Date.parse('2026-12-23T20:00:00Z')
/** Durée d'une série normale. */
const SERIES_MS = 90_000

let network = 0
const post = (path: string, body?: unknown) =>
  new Request(`http://localhost/api/rafale/${path}`, {
    method: 'POST',
    // Une adresse par test : les quotas ne débordent pas de l'un à l'autre.
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `203.0.113.${network}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

/** Une série honnête, bonne partout. */
function measure(plan: RafalePlan): RafaleMeasure {
  if (isMiniPlan(plan)) return perfectMini(plan)
  switch (plan.id) {
    case 'degaine':
    case 'trois':
      return { id: plan.id, rt: 240 }
    case 'pile':
      return { id: 'pile', at: plan.seconds * 1000 + 40 }
    case 'patate':
      return { id: 'patate', holds: [180, 220, 200], early: 0, boom: false }
    case 'ballon':
      return { id: 'ballon', pumps: Math.round(0.6 * plan.limit), popped: false }
    case 'hilo':
      return { id: 'hilo', up: plan.next.rank > plan.card.rank }
    case 'rien':
      return { id: 'rien', touched: false }
    case 'compte':
      return { id: 'compte', taps: plan.glasses.length }
    case 'coups':
      return { id: 'coups', taps: plan.goal, ms: 2_600 }
  }
}

async function begin() {
  const run = await (await start(post('start'))).json()
  const plans = soloPlans(run.week, run.seed)
  return { run, plans, rounds: plans.map(measure) }
}

beforeEach(() => {
  network += 1
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  vi.resetAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  userMock.mockResolvedValue({ id: `joueur-${network}`, role: 'user' })
  prismaMock.rafaleScore.updateMany.mockResolvedValue({ count: 0 })
  prismaMock.rafaleScore.findUnique.mockResolvedValue(null)
  prismaMock.rafaleScore.findMany.mockResolvedValue([])
  prismaMock.rafaleScore.create.mockResolvedValue({})
  prismaMock.user.findMany.mockResolvedValue([])
})

afterEach(() => {
  vi.useRealTimers()
})

describe('POST /api/rafale/start', () => {
  it('donne à un visiteur la semaine en cours et une graine, sans rien écrire', async () => {
    userMock.mockResolvedValue(null)
    const res = await start(post('start'))
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toBe('private, no-store')
    const body = await res.json()
    expect(body).toMatchObject({ week: '2026-12-17', endsAt: Date.parse('2026-12-24T17:00:00Z') })
    expect(body.seed).toMatch(/^[0-9a-f]{16}$/)
    expect(prismaMock.rafaleScore.create).not.toHaveBeenCalled()
  })

  it('finit par refuser un réseau qui en demande sans arrêt', async () => {
    let status = 200
    for (let i = 0; i < 401; i += 1) status = (await start(post('start'))).status
    expect(status).toBe(429)
  })
})

describe('POST /api/rafale/scores', () => {
  it('refait le calcul depuis la graine et classe le score', async () => {
    const { run, plans, rounds } = await begin()
    vi.setSystemTime(NOW + SERIES_MS)
    const res = await scores(post('scores', { token: run.token, rounds }))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.points).toBe(soloTotal(plans, rounds))
    expect(body.points).toBeGreaterThan(600)
    expect(body).toMatchObject({ best: body.points, improved: true, board: { period: 'week', signedIn: true } })
    expect(prismaMock.rafaleScore.create).toHaveBeenCalledWith({
      data: { userId: `joueur-${network}`, week: '2026-12-17', points: body.points, achievedAt: new Date(NOW + SERIES_MS) },
    })
  })

  it('ignore des points envoyés par le téléphone', async () => {
    const { run, plans, rounds } = await begin()
    vi.setSystemTime(NOW + SERIES_MS)
    const cheat = rounds.map((r) => ({ ...r, points: 100 }))
    const body = await (await scores(post('scores', { token: run.token, rounds: cheat, points: 800 }))).json()
    expect(body.points).toBe(soloTotal(plans, rounds))
  })

  it('demande un compte : 401, et le jeton reste utilisable ensuite', async () => {
    const { run, rounds } = await begin()
    vi.setSystemTime(NOW + SERIES_MS)
    userMock.mockResolvedValue(null)
    const refused = await scores(post('scores', { token: run.token, rounds }))
    expect(refused.status).toBe(401)
    expect(await refused.json()).toMatchObject({ error: 'auth_required' })
    userMock.mockResolvedValue({ id: `invité-${network}`, role: 'user' })
    expect((await scores(post('scores', { token: run.token, rounds }))).status).toBe(200)
  })

  it('refuse une série rendue plus vite qu’elle ne se joue', async () => {
    const { run, rounds } = await begin()
    vi.setSystemTime(NOW + 20_000)
    const res = await scores(post('scores', { token: run.token, rounds }))
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ error: 'rafale_run_invalid' })
    expect(prismaMock.rafaleScore.create).not.toHaveBeenCalled()
  })

  it('refuse une série déjà rendue par un autre, et répond à nouveau à celui qui la renvoie', async () => {
    const { run, rounds } = await begin()
    vi.setSystemTime(NOW + SERIES_MS)
    const body = { token: run.token, rounds }
    expect((await scores(post('scores', body))).status).toBe(200)
    expect((await scores(post('scores', body))).status).toBe(200)
    userMock.mockResolvedValue({ id: `autre-${network}`, role: 'user' })
    expect((await scores(post('scores', body))).status).toBe(409)
  })

  it('refuse un jeton inventé, des mesures impossibles ou incomplètes', async () => {
    const { run, rounds } = await begin()
    vi.setSystemTime(NOW + SERIES_MS)
    for (const body of [
      { token: 'faux.jeton', rounds },
      { rounds },
      { token: run.token },
      { token: run.token, rounds: rounds.slice(0, 7) },
      { token: run.token, rounds: rounds.map((r, i) => (i === 0 ? { ...r, id: 'inconnu' } : r)) },
      null,
    ]) {
      expect((await scores(post('scores', body))).status, JSON.stringify(body)?.slice(0, 60)).toBe(409)
    }
    expect(prismaMock.rafaleScore.create).not.toHaveBeenCalled()
  })

  it('range le score dans la semaine du départ, même rendu après 18 h', async () => {
    const thursday = Date.parse('2026-12-24T16:59:00Z')
    vi.setSystemTime(thursday)
    const { run, rounds } = await begin()
    vi.setSystemTime(thursday + SERIES_MS)
    const body = await (await scores(post('scores', { token: run.token, rounds }))).json()
    expect(prismaMock.rafaleScore.create.mock.calls[0][0].data.week).toBe('2026-12-17')
    expect(body.board.week).toBe('2026-12-24')
  })

  it('borne le nombre d’envois par compte', async () => {
    let status = 0
    for (let i = 0; i < 61; i += 1) status = (await scores(post('scores', {}))).status
    expect(status).toBe(429)
  })
})

describe('GET /api/rafale/leaderboard', () => {
  const get = (query = '') => leaderboard(new Request(`http://localhost/api/rafale/leaderboard${query}`))

  it('visiteur : rangs et points, jamais de pseudo ni de cache partagé', async () => {
    userMock.mockResolvedValue(null)
    prismaMock.rafaleScore.findMany.mockResolvedValue([{ userId: 'u1', points: 512 }])
    const res = await get()
    expect(res.headers.get('Cache-Control')).toBe('private, no-store')
    expect(await res.json()).toMatchObject({
      period: 'week',
      signedIn: false,
      total: 1,
      top: [{ position: 1, points: 512, userId: null, name: null, pawn: null, me: false }],
    })
  })

  it('« all » rend les records, toute autre valeur la semaine', async () => {
    expect(await (await get('?period=all')).json()).toMatchObject({ period: 'all' })
    expect(await (await get('?period=siecle')).json()).toMatchObject({ period: 'week' })
  })

  it('base illisible : 500 en JSON', async () => {
    prismaMock.rafaleScore.findMany.mockRejectedValue(Object.assign(new Error('no such table'), { code: 'P2021' }))
    const res = await get()
    expect(res.status).toBe(500)
    expect(await res.json()).toMatchObject({ error: 'server_error' })
  })
})
