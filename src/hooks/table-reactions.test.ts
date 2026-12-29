import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { REACTION_PAUSE_MS, hearReaction, onTableReaction, reactAtTable, type TableReaction } from './table-reactions'

const heard: TableReaction[] = []
const fetchMock = vi.fn(async (_url: string, _init: { body: string }) => new Response('{}'))
const sent = () => fetchMock.mock.calls.map(([url, init]) => [url, JSON.parse(init.body).code])
let stop: () => void
/** Le temps passe d'un test à l'autre : le module se souvient de son dernier envoi. */
let now = Date.now()

beforeEach(() => {
  vi.useFakeTimers({ now: (now += 3_600_000) })
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockClear()
  heard.length = 0
  stop = onTableReaction((reaction) => heard.push(reaction))
})
afterEach(() => {
  stop()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('hearReaction', () => {
  it('passe celles des autres, jamais les siennes', () => {
    hearReaction('r1', '{"from":"medhi","code":"rire"}', 'lea')
    hearReaction('r1', '{"from":"lea","code":"rire"}', 'lea')
    expect(heard).toEqual([{ roomId: 'r1', from: 'medhi', code: 'rire' }])
  })

  it('ignore un message illisible ou inconnu', () => {
    for (const data of ['', '{', 'null', '{"from":"medhi","code":"coucou"}', '{"code":"rire"}', undefined]) hearReaction('r1', data, 'lea')
    expect(heard).toEqual([])
  })
})

describe('reactAtTable', () => {
  it('se voit tout de suite, et part vers la table', () => {
    reactAtTable('r1', 'lea', 'sante')
    expect(heard).toEqual([{ roomId: 'r1', from: 'lea', code: 'sante' }])
    vi.advanceTimersByTime(0)
    expect(sent()).toEqual([['/api/online/rooms/r1/reaction', 'sante']])
  })

  it('n’envoie que la dernière d’une rafale', () => {
    reactAtTable('r1', 'lea', 'sante')
    vi.advanceTimersByTime(0)
    for (const code of ['facile', 'triche', 'rire'] as const) reactAtTable('r1', 'lea', code)
    expect(heard).toHaveLength(4)
    vi.advanceTimersByTime(REACTION_PAUSE_MS)
    expect(sent().map(([, code]) => code)).toEqual(['sante', 'rire'])
  })

  it('un envoi raté reste muet', async () => {
    fetchMock.mockRejectedValueOnce(new Error('hors ligne'))
    reactAtTable('r1', 'lea', 'dodo')
    await vi.advanceTimersByTimeAsync(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
