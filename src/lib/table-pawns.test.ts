import { describe, expect, it } from 'vitest'
import { BOT_PERSONAS } from '@/lib/online/bot-personas'
import { PAWN_STYLES } from '@/lib/pawns/catalog'
import { defaultPawnLook, samePawnLook, type PawnLook } from '@/lib/pawns/look'
import { localPlayerPawn } from '@/lib/pawns/players'
import { localTablePawns, onlineTablePawns, pawnInitial, tablePawnOf, waitingTablePawns } from './table-pawns'

const LOOK: PawnLook = { style: 'email', shape: 'cavalier', finish: 'rouge', hat: 'beret', acc: 'noeud', base: 'jeton', trail: 'confettis', win: 'toupie' }

function allDistinct(looks: PawnLook[]): boolean {
  return looks.every((a, i) => looks.every((b, j) => i === j || !samePawnLook(a, b)))
}

describe('localTablePawns — joueurs locaux → sièges → pions', () => {
  it('pion choisi en pièces gratuites, pion de base distinct pour les autres', () => {
    const players = [
      { id: 'p1', preferences: { pawn: LOOK } },
      { id: 'p2', preferences: {} },
      { id: 'p3', preferences: null },
    ]
    const { looks, duplicates } = localTablePawns(players)
    expect(looks.get('p1')).toEqual(localPlayerPawn({ pawn: LOOK }))
    expect(allDistinct(players.map((p) => looks.get(p.id)!))).toBe(true)
    expect(duplicates.size).toBe(0)
  })

  it('deux joueurs au même pion choisi : initiale pour les deux', () => {
    const pawns = localTablePawns([
      { id: 'p1', preferences: { pawn: LOOK } },
      { id: 'p2', preferences: { pawn: { ...LOOK } } },
    ])
    expect(tablePawnOf(pawns, 'p1', 'Alice').initial).toBe('A')
    expect(tablePawnOf(pawns, 'p2', ' élodie').initial).toBe('É')
  })
})

describe('onlineTablePawns — comptes et bots → sièges → pions', () => {
  const members = [{ userId: 'ck-alice', preferences: { pawn: LOOK } }, { userId: 'ck-bob', preferences: {} }]
  const players = [
    { id: 'ck-alice', name: 'Alice' },
    { id: 'ck-bob', name: 'Bob' },
    { id: 'bot-1', name: 'Gégé', isBot: true },
  ]

  it('pion du compte tel quel, pion de base pour un compte sans pion et pour un bot', () => {
    const { looks } = onlineTablePawns(players, members)
    expect(looks.get('ck-alice')).toEqual(LOOK)
    expect(allDistinct(players.map((p) => looks.get(p.id)!))).toBe(true)
  })

  it('un bot ne porte jamais de pion choisi, même homonyme d’un membre', () => {
    const { looks } = onlineTablePawns([{ id: 'ck-alice', name: 'Alice', isBot: true }], members)
    expect(looks.get('ck-alice')).not.toEqual(LOOK)
  })

  it('la TV, qui ne voit que des alias des ids, dessine les mêmes pions que les téléphones', () => {
    const phone = onlineTablePawns(players, members)
    const alias = (id: string) => (id.startsWith('ck-') ? `p${id.length}${id.slice(3)}` : id)
    const tv = onlineTablePawns(
      players.map((p) => ({ ...p, id: alias(p.id) })),
      members.map((m) => ({ ...m, userId: alias(m.userId) }))
    )
    for (const p of players) expect(tv.looks.get(alias(p.id))).toEqual(phone.looks.get(p.id))
  })

  it('homonymes : deux pions distincts, chacun sous son id', () => {
    const twins = [
      { id: 'u1', name: 'Joueur' },
      { id: 'u2', name: 'Joueur' },
    ]
    const { looks, duplicates } = onlineTablePawns(twins, [])
    expect(looks.size).toBe(2)
    expect(samePawnLook(looks.get('u1')!, looks.get('u2')!)).toBe(false)
    expect(duplicates.size).toBe(0)
  })
})

describe('les bots se partagent les trois styles de pion', () => {
  const human = { id: 'ck-alice', name: 'Alice', isBot: false }
  const bots = (count: number, first = 0) =>
    Array.from({ length: count }, (_, i) => ({ id: `bot-${i + 1}`, name: BOT_PERSONAS[(first + i) % BOT_PERSONAS.length].name, isBot: true }))
  const stylesOf = (players: { id: string; name: string; isBot: boolean }[]) => {
    const { looks } = onlineTablePawns(players, [])
    return players.filter((p) => p.isBot).map((p) => looks.get(p.id)!.style)
  }
  const tables = BOT_PERSONAS.map((_, first) => first)

  it('dès trois bots, les trois styles sont à la table', () => {
    for (const first of tables) expect(new Set(stylesOf([human, ...bots(3, first)]))).toEqual(new Set(PAWN_STYLES))
  })

  it('plus nombreux, aucun style ne prend le dessus', () => {
    for (const count of [4, 5, 7, 11]) {
      const styles = stylesOf([human, ...bots(count)])
      const shares = PAWN_STYLES.map((style) => styles.filter((s) => s === style).length)
      expect(Math.max(...shares) - Math.min(...shares), `${count} bots`).toBeLessThanOrEqual(1)
    }
  })

  it('jusqu’à six bots, chacun a sa silhouette', () => {
    for (const first of tables) {
      const seated = bots(6, first)
      const { looks } = onlineTablePawns([human, ...seated], [])
      expect(new Set(seated.map((bot) => looks.get(bot.id)!.shape)).size).toBe(6)
    }
  })

  it('l’ordre des styles change d’une table à l’autre', () => {
    expect(new Set(tables.map((first) => stylesOf([human, ...bots(3, first)]).join(' '))).size).toBeGreaterThanOrEqual(4)
  })

  it('un joueur parti, remplacé par un bot, ne change pas le pion des autres bots', () => {
    const seated = [human, { id: 'ck-bob', name: 'Bob', isBot: false }, ...bots(3)]
    const before = onlineTablePawns(seated, [])
    const after = onlineTablePawns(seated.map((p) => (p.id === 'ck-alice' ? { ...p, isBot: true } : p)), [])
    for (const bot of bots(3)) expect(after.looks.get(bot.id)).toEqual(before.looks.get(bot.id))
  })
})

describe('salle d’attente', () => {
  const members = [{ userId: 'ck-alice', displayName: 'Alice', preferences: { pawn: LOOK } }, { userId: 'ck-bob', displayName: 'Bob' }]

  it('un membre a déjà le pion qu’il aura en partie', () => {
    const waiting = waitingTablePawns('salle', members, [0, 1])
    const { looks } = onlineTablePawns(members.map((m) => ({ id: m.userId, name: m.displayName })), members)
    for (const m of members) expect(waiting.get(m.userId)).toEqual(looks.get(m.userId))
  })

  it('les bots ont des silhouettes différentes et les trois styles', () => {
    const waiting = waitingTablePawns('salle', members, [0, 1, 2, 3, 4])
    const bots = [0, 1, 2, 3, 4].map((bot) => waiting.get(`bot-${bot}`)!)
    expect(new Set(bots.map((look) => look.shape)).size).toBe(5)
    expect(new Set(bots.map((look) => look.style))).toEqual(new Set(PAWN_STYLES))
  })

  it('un bot qui s’en va ne change pas le pion des autres', () => {
    const before = waitingTablePawns('salle', members, [0, 1, 2])
    const after = waitingTablePawns('salle', members, [0, 2])
    expect(after.get('bot-0')).toEqual(before.get('bot-0'))
    expect(after.get('bot-2')).toEqual(before.get('bot-2'))
  })
})

describe('tablePawnOf', () => {
  it('un id hors de la table reçoit son pion de base, sans initiale', () => {
    const pawn = tablePawnOf(localTablePawns([]), 'absent', 'Zoé')
    expect(pawn).toEqual({ look: defaultPawnLook('absent'), initial: undefined })
  })

  it('initiale : première lettre, emoji compris', () => {
    expect(pawnInitial('  léa')).toBe('L')
    expect(pawnInitial('🦊 Renard')).toBe('🦊')
    expect(pawnInitial('')).toBe('?')
  })
})
