import { describe, expect, it } from 'vitest'
import { xpForLevel, type UnlockContext } from '@/lib/online/cosmetics'
import type { AchievementType } from '@/lib/online/achievements'
import { SELF, findCharacter, withVoice, type CornerLook } from './characters'
import {
  DEFAULT_CORNER,
  cornerLookOf,
  framesOf,
  gateCorner,
  gateCornerLook,
  gateVoice,
  isLineOpen,
  isRetouched,
  isTemperOpen,
  lookOf,
  newcomersOf,
  parseCorner,
  sanitizeCorner,
  shelfOf,
  takePlace,
  toggleFrame,
  type CornerState,
} from './corner'

const at = (level: number, over: Partial<UnlockContext> = {}): UnlockContext => ({
  xp: xpForLevel(level),
  role: 'user',
  grantedKeys: new Set(),
  ...over,
})

const MINE: CornerLook = {
  pawn: { style: 'bois', shape: 'boule', finish: 'violet', hat: 'none', acc: 'none', base: 'bois', trail: 'none', win: 'saut' },
  icon: 'chope',
  specialEffect: 'blue',
  iconFrame: null,
}
const loup = findCharacter('loup')!.look

const corner = (over: Partial<CornerState> = {}): CornerState => ({ ...DEFAULT_CORNER, ...over })

describe('relire un coin enregistré', () => {
  it('absent, illisible ou d’une autre forme : le coin par défaut', () => {
    for (const json of [null, undefined, '', '{', '[]', '12', 'null']) expect(parseCorner(json)).toEqual(DEFAULT_CORNER)
  })

  it('ce qui n’existe pas disparaît, ce qui est en double aussi', () => {
    const read = sanitizeCorner({
      who: 'loup',
      looks: { loup: MINE, barman: MINE, toString: MINE, timide: 'x' },
      shelf: ['loup', 'barman', 'barman', 'inconnu', 3],
      frames: ['first_win', 'first_win', 'night_owl', 'pas_un_succes'],
      hidden: ['first_win', 'first_room'],
      wall: 'marbre',
      lampOff: 'oui',
      seenLevel: -2,
    })
    expect(read).toEqual({
      who: 'loup',
      looks: { barman: MINE },
      shelf: ['barman'],
      frames: ['first_win', 'night_owl'],
      hidden: ['first_room'],
      wall: 'rayures',
      lampOff: false,
      seenLevel: null,
    })
  })

  it('survit à un aller-retour en base', () => {
    const state = corner({ who: 'loup', looks: { soi: MINE }, shelf: ['soi', 'barman'], frames: ['first_win'], wall: 'pois', seenLevel: 9 })
    expect(parseCorner(JSON.stringify(state))).toEqual(state)
  })
})

describe('changer de place', () => {
  it('celui du comptoir prend la place de celui qui vient, sans perdre sa tenue', () => {
    const start = corner({ shelf: ['videur', 'croupier', 'loup', 'barman'] })
    const { corner: next, look } = takePlace(start, MINE, 'loup', at(9))
    expect(next.who).toBe('loup')
    expect(look).toEqual(loup)
    expect(next.shelf.slice(0, 4)).toEqual(['videur', 'croupier', 'soi', 'barman'])
    expect(lookOf(next, SELF, look)).toEqual(MINE)
  })

  it('l’aller-retour rend la tenue fait main', () => {
    const away = takePlace(corner(), MINE, 'classique', at(3))
    const back = takePlace(away.corner, away.look, SELF, at(3))
    expect(back.look).toEqual(MINE)
    expect(back.corner.who).toBe(SELF)
    expect(back.corner.looks).toEqual({})
  })

  it('une retouche reste sur son personnage', () => {
    const asLoup = takePlace(corner(), MINE, 'loup', at(9))
    const withBeret: CornerLook = { ...asLoup.look, pawn: { ...asLoup.look.pawn, hat: 'beret' } }
    expect(isRetouched(asLoup.corner, 'loup', asLoup.look)).toBe(false)
    expect(isRetouched(asLoup.corner, 'loup', withBeret)).toBe(true)
    const away = takePlace(asLoup.corner, withBeret, 'barman', at(9))
    expect(away.corner.looks.loup).toEqual(withBeret)
    expect(takePlace(away.corner, away.look, 'loup', at(9)).look).toEqual(withBeret)
  })

  it('venu des réglages, il fait descendre le dernier qu’un téléphone montre', () => {
    const start = corner({ shelf: ['videur', 'croupier', 'matelot', 'timide', 'fetard', 'barman'] })
    const { corner: next } = takePlace(start, MINE, 'classique', at(3))
    expect(next.shelf.slice(0, 4)).toEqual(['videur', 'croupier', 'matelot', 'soi'])
  })

  it('un personnage d’un niveau plus haut ne vient pas, ni celui qui est déjà là', () => {
    const start = corner()
    expect(takePlace(start, MINE, 'roi', at(5))).toEqual({ corner: start, look: MINE })
    expect(takePlace(start, MINE, SELF, at(5))).toEqual({ corner: start, look: MINE })
    expect(takePlace(start, MINE, 'inconnu', at(5))).toEqual({ corner: start, look: MINE })
  })
})

describe('l’étagère', () => {
  it('un joueur sans coin y trouve ses plus hauts personnages', () => {
    expect(shelfOf(corner(), at(1))).toHaveLength(6)
    expect(shelfOf(corner(), at(9)).slice(0, 2)).toEqual(['loup', 'canasson'])
  })

  it('garde l’ordre du joueur, sans lui ni quelqu’un de verrouillé', () => {
    const shelf = shelfOf(corner({ who: 'videur', shelf: ['timide', 'videur', 'roi', 'croupier'] }), at(3))
    expect(shelf.slice(0, 3)).toEqual(['timide', 'croupier', 'soi'])
    expect(shelf).not.toContain('videur')
    expect(shelf).not.toContain('roi')
  })

  it('un nouveau venu prend une des places qu’un téléphone montre', () => {
    const state = corner({ shelf: ['videur', 'croupier', 'artiste', 'canasson', 'timide', 'barman'], seenLevel: 8 })
    expect(newcomersOf(state, at(9))).toEqual(['loup'])
    expect(shelfOf(state, at(9)).slice(0, 4)).toEqual(['videur', 'croupier', 'artiste', 'loup'])
  })

  it('un coin jamais réglé n’a pas de nouveaux venus', () => {
    expect(newcomersOf(corner(), at(9))).toEqual([])
  })

  it('n’est jamais vide ni en double, quel que soit le niveau', () => {
    for (const level of [1, 2, 5, 9, 15, 40]) {
      for (const who of [SELF, 'videur']) {
        const shelf = shelfOf(corner({ who, seenLevel: 1, shelf: ['croupier'] }), at(level))
        expect(new Set(shelf).size).toBe(shelf.length)
        expect(shelf.length).toBeGreaterThanOrEqual(5)
        expect(shelf).not.toContain(who)
      }
    }
  })
})

describe('les succès au mur', () => {
  // Du plus récent au plus ancien, comme les rend la base.
  const earned: AchievementType[] = ['night_owl', 'first_win', 'first_friend', 'first_room', 'first_game']

  it('sans choix, les quatre derniers gagnés', () => {
    expect(framesOf(corner(), earned)).toEqual(['night_owl', 'first_win', 'first_friend', 'first_room'])
  })

  it('un clou libre reçoit le succès suivant, sauf ceux qu’on a décrochés', () => {
    const chosen = corner({ frames: ['first_game'], hidden: ['night_owl', 'first_friend', 'first_room'] })
    expect(framesOf(chosen, earned)).toEqual(['first_game', 'first_win'])
    expect(framesOf(chosen, ['speed_demon', ...earned])).toEqual(['first_game', 'speed_demon', 'first_win'])
  })

  it('décrocher tient, et raccrocher aussi', () => {
    const off = toggleFrame(corner(), earned, 'first_win')
    expect(framesOf(off, earned)).toEqual(['night_owl', 'first_friend', 'first_room', 'first_game'])
    const on = toggleFrame(off, earned, 'first_win')
    expect(framesOf(on, earned)).toContain('first_win')
    expect(framesOf(on, earned)).toHaveLength(4)
  })

  it('sans clou libre, le premier accroché s’en va, et ne revient pas de lui-même', () => {
    const next = toggleFrame(corner(), earned, 'first_game')
    expect(framesOf(next, earned)).toEqual(['first_win', 'first_friend', 'first_room', 'first_game'])
  })

  it('un succès pas encore gagné ne s’accroche pas', () => {
    expect(toggleFrame(corner(), earned, 'perfect_game')).toEqual(corner())
  })
})

describe('ce que le serveur laisse passer', () => {
  const none = new Set<string>()

  it('un personnage, un papier peint et un succès hors de portée retombent', () => {
    const asked = corner({ who: 'roi', shelf: ['loup', 'videur'], wall: 'feuilles', frames: ['night_owl'], hidden: ['first_win'] })
    expect(gateCorner(asked, at(3), none, corner({ wall: 'pois' }))).toEqual(
      corner({ shelf: ['videur'], wall: 'pois', seenLevel: 3 })
    )
  })

  it('un papier peint enregistré puis perdu revient aux rayures', () => {
    const asked = corner({ wall: 'feuilles' })
    expect(gateCorner(asked, at(1), none, asked).wall).toBe('rayures')
  })

  it('les tenues rangées perdent leurs pièces verrouillées, pas les autres', () => {
    const crowned: CornerLook = { pawn: { ...MINE.pawn, hat: 'couronne' }, icon: 'couronne', specialEffect: 'toast', iconFrame: 'crown' }
    const kept = gateCorner(corner({ who: 'videur', looks: { soi: crowned } }), at(2), none).looks.soi
    expect(kept.pawn).toMatchObject({ shape: 'boule', finish: 'violet', hat: 'none' })
    expect(kept.specialEffect).toBeNull()
    expect(kept.iconFrame).toBeNull()
  })

  it('une pièce refusée revient à celle d’avant, si elle est toujours permise', () => {
    const asked: CornerLook = { ...MINE, pawn: { ...MINE.pawn, hat: 'couronne' }, specialEffect: 'toast', iconFrame: 'crown' }
    const before: CornerLook = { ...MINE, pawn: { ...MINE.pawn, hat: 'pointu' }, specialEffect: 'red' }
    expect(gateCornerLook(asked, at(1), SELF, before)).toEqual({ ...MINE, pawn: { ...MINE.pawn, hat: 'pointu' }, specialEffect: 'red' })
  })

  it('un cadre offert et le grade ouvrent ce que le niveau ferme', () => {
    const asked: CornerLook = { ...MINE, iconFrame: 'vip-ambre' }
    expect(gateCornerLook(asked, at(1), SELF).iconFrame).toBeNull()
    expect(gateCornerLook(asked, at(1, { grantedKeys: new Set(['frame:vip-ambre']) }), SELF).iconFrame).toBe('vip-ambre')
    expect(gateCorner(corner({ who: 'roi', wall: 'feuilles' }), at(1, { role: 'fondateur' }), none)).toMatchObject({ who: 'roi', wall: 'feuilles' })
  })
})

describe('le caractère', () => {
  it('se choisit à son niveau, mais chaque personnage arrive avec le sien', () => {
    expect(isTemperOpen(at(1), 'raleur', SELF)).toBe(true)
    expect(isTemperOpen(at(5), 'dormeur', SELF)).toBe(false)
    expect(isTemperOpen(at(1), 'dormeur', 'croupier')).toBe(true)
    expect(isTemperOpen(at(6), 'dormeur', SELF)).toBe(true)
    expect(isTemperOpen(at(1, { role: 'fondateur' }), 'hurleur', SELF)).toBe(true)
  })

  it('les hurlements ne se prêtent pas ; les autres répliques, si', () => {
    expect(isLineOpen(at(1), 'sage', SELF)).toBe(true)
    expect(isLineOpen(at(8), 'hurleur', SELF)).toBe(false)
    expect(isLineOpen(at(9), 'hurleur', SELF)).toBe(true)
  })

  it('trop haut, il revient à celui d’avant, puis à celui du personnage', () => {
    expect(gateVoice({ temper: 'hurleur' }, at(4), SELF, { temper: 'charmeur' })).toEqual({ temper: 'charmeur' })
    expect(gateVoice({ temper: 'hurleur' }, at(4), 'croupier')).toEqual({ temper: 'dormeur' })
    expect(gateVoice({ temper: 'hurleur' }, at(4), SELF, { temper: 'sage' })).toEqual({ temper: 'genereux' })
  })

  it('une réplique fermée s’efface, le reste des retouches demeure', () => {
    const asked = { temper: 'raleur', lines: { arrive: 'hurleur', perd: 'plus1' }, faces: { gagne: 'coeur' } } as const
    expect(gateVoice(asked, at(3), SELF)).toEqual({ temper: 'raleur', lines: { perd: 'plus1' }, faces: { gagne: 'coeur' } })
    expect(gateVoice(asked, at(9), SELF)).toEqual(asked)
  })

  it('une tenue envoyée sans lui garde celui d’avant', () => {
    expect(gateCornerLook(MINE, at(1), SELF, { ...MINE, voice: { temper: 'frimeur' } }).voice).toEqual({ temper: 'frimeur' })
    expect(gateCornerLook(MINE, at(1), SELF)).not.toHaveProperty('voice')
  })

  it('changé, il attend avec son personnage ; naturel, il ne s’enregistre pas', () => {
    const asLoup = takePlace(corner(), MINE, 'loup', at(9))
    expect(asLoup.look.voice).toEqual({ temper: 'hurleur' })
    const natural = takePlace(asLoup.corner, asLoup.look, 'barman', at(9))
    expect(natural.corner.looks.loup).toBeUndefined()
    const sulky: CornerLook = { ...asLoup.look, voice: { temper: 'raleur', lines: { gagne: 'plus2' } } }
    const away = takePlace(asLoup.corner, sulky, 'barman', at(9))
    expect(away.corner.looks.loup).toEqual(sulky)
    expect(parseCorner(JSON.stringify(away.corner)).looks.loup).toEqual(sulky)
  })

  it('d’un personnage porté avant les caractères, c’est le sien', () => {
    const { voice: _voice, ...plain } = loup
    expect(withVoice(plain, 'moi').voice).toEqual({ temper: 'hurleur' })
    expect(withVoice({ ...plain, icon: 'chope' }, 'moi', 'loup').voice).toEqual({ temper: 'hurleur' })
    expect(withVoice(MINE, 'moi').voice).toEqual(withVoice(MINE, 'moi', SELF).voice)
  })
})

describe('la tenue portée', () => {
  it('sans pion enregistré, celui qu’on lui donne ; le reste garde ses valeurs', () => {
    const look = cornerLookOf({ icon: 'cocktail', specialEffect: 'red', iconFrame: null }, MINE.pawn)
    expect(look).toEqual({ pawn: MINE.pawn, icon: 'cocktail', specialEffect: 'red', iconFrame: null })
  })
})
