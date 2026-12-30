import { createElement as h, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { EndDoors } from '@/components/corner/EndDoors'
import { RankingRow } from '@/components/ranking/RankingRow'
import type { RoomMemberDto } from '@/lib/online-room'
import { defaultPawnLook } from '@/lib/pawns/look'
import { stagePeople } from './EndStage'
import { OnlinePlayerName, type MemberCosmetics } from './OnlinePlayerTag'

const viewer = vi.hoisted(() => ({ user: null as { id: string } | null }))
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => viewer }))
vi.mock('@/components/account/AccountSheets', () => ({ useAccountSheets: () => ({ openCorner: () => {} }) }))
vi.mock('next-intl', () => ({ useTranslations: () => (key: string, values?: { name?: string }) => (key === 'note.visit' ? `Passer chez ${values?.name}` : key === 'title' ? 'Ton coin' : key) }))

const pawn = { ...defaultPawnLook('Nora'), shape: 'chope' as const }
const member = (userId: string, displayName: string, preferences = {}): RoomMemberDto =>
  ({ userId, displayName, preferences, level: 4, role: 'user' }) as RoomMemberDto
const members = [member('lina', 'Lina'), member('nora', 'Nora', { pawn })]
const people = stagePeople(
  [
    { id: 'nora', name: 'Nora', isBot: false, moment: 'gagne', place: 1 },
    { id: 'lina', name: 'Lina', isBot: false, moment: 'perd', place: 2 },
    { id: 'bot-1', name: 'Dédé', isBot: true, moment: 'perd', place: 3 },
  ],
  members
)

describe('qui a un coin à la fin d’une partie', () => {
  it('les joueurs, pas les bots', () => {
    expect(people.map(({ visit }) => visit?.name)).toEqual(['Nora', 'Lina', undefined])
  })

  it('un pion jamais choisi reste celui que la table lui a tiré', () => {
    expect(people[0].visit).toMatchObject({ level: 4, drawnPawn: undefined, look: { pawn } })
    expect(people[1].visit?.drawnPawn).toEqual(people[1].look)
  })
})

describe('les noms du bilan', () => {
  const cosmetics = new Map<string, MemberCosmetics>(members.map(({ userId, preferences, level, role }) => [userId, { preferences, level, role }]))
  const nameOf = (id: string, name: string) => h(OnlinePlayerName, { name, cosmetics: cosmetics.get(id) })
  const render = (inside: ReactNode, around: typeof people | null = people) =>
    renderToStaticMarkup(around ? h(EndDoors, { people: around, children: inside }) : h('div', null, inside))
  const row = (id: string, name: string) => h(RankingRow, { name: nameOf(id, name), value: 3, note: nameOf(id, name) })

  beforeEach(() => {
    viewer.user = { id: 'lina' }
  })

  it('mènent au coin du joueur, une fois par ligne ; le sien mène au sien', () => {
    const nora = render(row('nora', 'Nora'))
    expect(nora.match(/<button/g)).toHaveLength(1)
    expect(nora).toContain('aria-label="Passer chez Nora"')
    expect(render(row('lina', 'Lina'))).toContain('aria-label="Lina. Ton coin"')
  })

  it('y mènent encore quand le joueur a quitté la table', () => {
    cosmetics.delete('nora')
    expect(render(row('nora', 'Nora'))).toContain('aria-label="Passer chez Nora"')
  })

  it('ne se trompent pas de porte quand un bot porte le même', () => {
    const [nora, lina, bot] = people
    const table = [nora, lina, { ...bot, name: 'Nora' }]
    expect(render(row('nora', 'Nora'), table)).not.toContain('<button')
    expect(render(row('lina', 'Lina'), table)).toContain('<button')
  })

  it('restent de simples noms pour un bot, ou sans compte', () => {
    expect(render(row('bot-1', 'Dédé'))).not.toContain('<button')
    viewer.user = null
    expect(render(row('nora', 'Nora'))).not.toContain('<button')
  })

  it('restent de simples noms hors d’un bilan, et ailleurs que sur leur ligne', () => {
    expect(render(row('nora', 'Nora'), null)).not.toContain('<button')
    expect(render(nameOf('nora', 'Nora'))).not.toContain('<button')
  })
})
