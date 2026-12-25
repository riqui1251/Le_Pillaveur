import type { Mock } from 'vitest'

type RoomMock = Record<'findUnique' | 'update' | 'updateMany', Mock>

/** Un accès à la base cède la main, comme une vraie requête. */
export const yieldTurn = () => new Promise<void>((resolve) => setImmediate(resolve))

/**
 * Table en ligne en mémoire, pour les tests de requêtes simultanées. Elle se
 * comporte comme SQLite pour ce qui compte ici : une lecture rend l'état du
 * moment, `updateMany` ne touche la ligne que si son filtre correspond encore,
 * `update` l'écrit sans condition. Des requêtes lancées ensemble lisent donc
 * toutes la table avant que la première n'écrive.
 *
 * `meanwhile` : ce qui arrive à la table juste avant la prochaine écriture.
 */
export function memoryRoom<Room extends object>(mock: RoomMock, initial: Room) {
  const table: { room: Room; meanwhile: (() => void) | null } = { room: initial, meanwhile: null }

  const beforeWrite = async () => {
    await yieldTurn()
    const event = table.meanwhile
    table.meanwhile = null
    event?.()
  }
  const matches = (where: Partial<Room>) =>
    (Object.keys(where) as (keyof Room)[]).every((key) => table.room[key] === where[key])

  mock.findUnique.mockImplementation(async () => {
    await yieldTurn()
    return structuredClone(table.room)
  })
  mock.update.mockImplementation(async ({ data }: { data: Partial<Room> }) => {
    await beforeWrite()
    return Object.assign(table.room, data)
  })
  mock.updateMany.mockImplementation(async ({ where, data }: { where: Partial<Room>; data: Partial<Room> }) => {
    await beforeWrite()
    if (!matches(where)) return { count: 0 }
    Object.assign(table.room, data)
    return { count: 1 }
  })

  return table
}
