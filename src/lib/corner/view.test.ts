import { describe, expect, it } from 'vitest'
import { NEVER_TOGETHER, togetherOf, type SharedMatchRow } from './view'

const row = (userId: string, outcome: string, at: string, roomId = 'r1', gameId = 'quiz'): SharedMatchRow => ({
  roomId,
  gameId,
  userId,
  outcome,
  finishedAt: new Date(at),
})

describe('ce que deux joueurs ont vécu ensemble', () => {
  it('jamais à la même table : rien', () => {
    expect(togetherOf([], 'moi', 'lina')).toEqual(NEVER_TOGETHER)
    expect(togetherOf([row('moi', 'win', '2026-12-20T20:00:00Z'), row('lina', 'win', '2026-12-20T20:00:00Z', 'r2')], 'moi', 'lina')).toEqual(
      NEVER_TOGETHER
    )
  })

  it('les revanches d’une même salle comptent chacune, la soirée une seule fois', () => {
    const rows = [
      row('moi', 'win', '2026-12-20T20:00:00Z'), row('lina', 'loss', '2026-12-20T20:00:01Z'),
      row('moi', 'loss', '2026-12-20T20:30:00Z'), row('lina', 'win', '2026-12-20T20:30:00Z'),
      row('moi', 'loss', '2026-12-20T21:00:00Z'), row('lina', 'win', '2026-12-20T21:00:00Z'),
    ]
    expect(togetherOf(rows, 'moi', 'lina')).toEqual({ evenings: 1, games: 3, mine: 1, theirs: 2 })
    expect(togetherOf(rows, 'lina', 'moi')).toEqual({ evenings: 1, games: 3, mine: 2, theirs: 1 })
  })

  it('gagner ou perdre ensemble ne départage personne', () => {
    const rows = [
      row('moi', 'win', '2026-12-20T20:00:00Z'), row('lina', 'win', '2026-12-20T20:00:00Z'),
      row('moi', 'loss', '2026-12-20T20:30:00Z'), row('lina', 'loss', '2026-12-20T20:30:00Z'),
    ]
    expect(togetherOf(rows, 'moi', 'lina')).toEqual({ evenings: 1, games: 2, mine: 0, theirs: 0 })
  })

  it('la même salle à un autre moment ou un autre jeu n’est pas la même partie', () => {
    const rows = [
      row('moi', 'win', '2026-12-20T20:00:00Z'), row('lina', 'loss', '2026-12-20T20:10:00Z'),
      row('lina', 'loss', '2026-12-20T20:00:00Z', 'r1', 'espion'),
    ]
    expect(togetherOf(rows, 'moi', 'lina').games).toBe(0)
  })

  it('une partie finie à deux heures du matin reste de la soirée d’avant', () => {
    const rows = [
      row('moi', 'win', '2026-12-20T21:00:00Z'), row('lina', 'loss', '2026-12-20T21:00:00Z'),
      row('moi', 'win', '2026-12-21T01:00:00Z', 'r2'), row('lina', 'loss', '2026-12-21T01:00:00Z', 'r2'),
      row('moi', 'win', '2026-12-21T21:00:00Z', 'r3'), row('lina', 'loss', '2026-12-21T21:00:00Z', 'r3'),
    ]
    expect(togetherOf(rows, 'moi', 'lina').evenings).toBe(2)
  })
})
