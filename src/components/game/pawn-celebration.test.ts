import { describe, expect, it } from 'vitest'
import { pawnTrailMoves, pawnWinBannerKey } from './pawn-celebration'

const at = (entries: [string, number][]) => new Map(entries)

describe('pawnTrailMoves — quelle traînée émettre', () => {
  it('le pion qui change de case émet sa traînée, les autres rien', () => {
    const moves = pawnTrailMoves(at([['a', 3], ['b', 5]]), [
      { id: 'a', position: 4, trail: 'confettis' },
      { id: 'b', position: 5, trail: 'bulles' },
    ])
    expect(moves).toEqual([{ id: 'a', trail: 'confettis' }])
  })

  it('recul et téléport aussi : le pion glisse vers sa case', () => {
    expect(pawnTrailMoves(at([['a', 12]]), [{ id: 'a', position: 9, trail: 'etincelles' }])).toEqual([{ id: 'a', trail: 'etincelles' }])
  })

  it('« none » ou pièce inconnue : rien à émettre', () => {
    const now = [
      { id: 'a', position: 4, trail: 'none' },
      { id: 'b', position: 6, trail: 'inconnue' },
    ]
    expect(pawnTrailMoves(at([['a', 3], ['b', 5]]), now)).toEqual([])
  })

  it('premier rendu, joueur qui arrive : pas de traînée', () => {
    expect(pawnTrailMoves(null, [{ id: 'a', position: 4, trail: 'mousse' }])).toEqual([])
    expect(pawnTrailMoves(at([['a', 4]]), [{ id: 'a', position: 4, trail: 'mousse' }, { id: 'b', position: 2, trail: 'mousse' }])).toEqual([])
  })

  it('toute la table revenue à la case 1 (« Rejouer ») : aucune traînée', () => {
    const now = [
      { id: 'a', position: 0, trail: 'confettis' },
      { id: 'b', position: 0, trail: 'jetons' },
    ]
    expect(pawnTrailMoves(at([['a', 29], ['b', 17]]), now)).toEqual([])
  })
})

describe('pawnWinBannerKey — bannière de la victoire', () => {
  it('champagne et maison ont leur bannière, les autres non', () => {
    expect(pawnWinBannerKey('champagne', false)).toBe('banner.champagne')
    expect(pawnWinBannerKey('maison', false)).toBe('banner.maison')
    expect(pawnWinBannerKey('saut', false)).toBeNull()
    expect(pawnWinBannerKey('toupie', true)).toBeNull()
  })

  it('en Sans alcool, le champagne fait des bulles ; la maison ne change pas', () => {
    expect(pawnWinBannerKey('champagne', true)).toBe('banner.champagneSoft')
    expect(pawnWinBannerKey('maison', true)).toBe('banner.maison')
  })
})
