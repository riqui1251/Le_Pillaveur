import { createTranslator } from 'next-intl'
import { describe, expect, it } from 'vitest'
import type { CornerRecord } from '@/lib/corner/view'
import messages from '../../../messages/fr.json'
import { recordPages, slateLabel, visitPages } from './corner-pages'

type Translate = Parameters<typeof recordPages>[0]
const t = createTranslator({ locale: 'fr', messages, namespace: 'corner' }) as unknown as Translate
const title = (id: string) => (id === 'pmu' ? 'PMU' : undefined)

const record: CornerRecord = { games: 41, wins: 23, streak: 3, favorite: { gameId: 'pmu', games: 12, wins: 1 } }
const none: CornerRecord = { games: 0, wins: 0, streak: 0, favorite: null }

describe('ardoise', () => {
  it('raconte les victoires, la série, puis le jeu favori', () => {
    expect(recordPages(t, record, true, title)).toEqual([
      { title: '23 victoires', middle: 'sur 41 parties', small: "3 semaines d’affilée" },
      { title: 'Ton jeu', middle: 'PMU', small: '1 victoire' },
    ])
  })

  it('une semaine seule n’est pas une série, et un jeu retiré du site ne s’affiche pas', () => {
    const pages = recordPages(t, { ...record, streak: 1, favorite: { gameId: 'disparu', games: 3, wins: 0 } }, true, title)
    expect(pages).toHaveLength(1)
    expect(pages[0].small).toBeUndefined()
  })

  it('sans partie, elle invite au lieu d’afficher des zéros', () => {
    expect(recordPages(t, none, true, title)).toEqual([{ title: 'Aucune partie', small: "La première s’écrira ici" }])
    expect(visitPages(t, 4, none, title)).toEqual([{ title: 'Niveau 4', small: 'Tout reste à jouer' }])
  })

  it('chez un autre, le niveau et les parties tiennent sur la même page', () => {
    expect(visitPages(t, 9, record, title)).toEqual([
      { title: 'Niveau 9', middle: '23 victoires', small: 'sur 41 parties' },
      { title: 'Son jeu', middle: 'PMU', small: '1 victoire' },
    ])
    expect(visitPages(t, 9, null, title)).toEqual([{ title: 'Niveau 9' }])
    expect(visitPages(t, undefined, null, title)).toEqual([{ title: '…' }])
  })

  it('se lit à voix haute d’une traite', () => {
    expect(slateLabel(t, { title: 'Niveau 9', small: 'encore 890 XP' })).toBe('Ardoise : Niveau 9, encore 890 XP. Voir la suite')
  })
})
