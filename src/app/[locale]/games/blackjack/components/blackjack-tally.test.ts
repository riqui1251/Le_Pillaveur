import { describe, expect, it } from 'vitest'
import type { BjTally } from '@/lib/blackjack/engine'
import { bjWinnerIds } from './blackjack-tally'

const tally = (given: number, drunk: number): BjTally => ({ given, drunk, wins: 0, blackjacks: 0, hands: 4 })

describe('bjWinnerIds — qui fête sa victoire au bilan', () => {
  it('le meilleur solde gagné − perdu', () => {
    expect(bjWinnerIds([{ id: 'a', tally: tally(6, 2) }, { id: 'b', tally: tally(9, 8) }, { id: 'c', tally: tally(0, 4) }])).toEqual(['a'])
  })

  it('ex æquo : tous les meilleurs', () => {
    expect(bjWinnerIds([{ id: 'a', tally: tally(5, 1) }, { id: 'b', tally: tally(7, 3) }, { id: 'c', tally: tally(1, 0) }])).toEqual(['a', 'b'])
  })

  it('aucun solde positif (la banque a gagné), ou partie sans main : personne', () => {
    expect(bjWinnerIds([{ id: 'a', tally: tally(2, 2) }, { id: 'b', tally: tally(0, 3) }])).toEqual([])
    expect(bjWinnerIds([{ id: 'a', tally: undefined }])).toEqual([])
    expect(bjWinnerIds([])).toEqual([])
  })
})
