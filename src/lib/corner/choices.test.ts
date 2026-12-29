import { describe, expect, it } from 'vitest'
import { PLAYER_ICON_SERIES } from '@/lib/online/player-icon-defs'
import { ACHIEVEMENT_TYPES } from '@/lib/online/achievements'
import { VIP_FRAME_IDS, xpForLevel, type UnlockContext } from '@/lib/online/cosmetics'
import { DEFAULT_PAWN_LOOK } from '@/lib/pawns/look'
import type { CornerLook } from './characters'
import {
  ACHIEVEMENT_ICONS,
  CORNER_TABS,
  SECTIONS,
  drawCharacter,
  drawOutfit,
  drawTemper,
  drawWall,
  missingAchievement,
  openingLevel,
  optionsOf,
  tabOf,
  wearing,
  wornIn,
  xpToLevel,
} from './choices'
import { gateCornerLook } from './corner'

const at = (level: number, role = 'user', granted: string[] = []): UnlockContext => ({
  xp: xpForLevel(level),
  role,
  grantedKeys: new Set(granted),
})
const LOOK: CornerLook = { pawn: { ...DEFAULT_PAWN_LOOK }, icon: 'chope', specialEffect: null, iconFrame: null }
const ids = (section: Parameters<typeof optionsOf>[0], ctx: UnlockContext) => optionsOf(section, ctx).map((option) => option.id)

describe('ce qu’on peut choisir dans le coin', () => {
  it('chaque rubrique a de quoi choisir dès le niveau 1, et sait à quel onglet elle est', () => {
    for (const tab of CORNER_TABS) {
      for (const section of SECTIONS[tab]) {
        expect(tabOf(section)).toBe(tab)
        const options = optionsOf(section, at(1))
        expect(options.some((option) => option.lockedAt === null), section).toBe(true)
        expect(new Set(options.map((option) => option.id)).size, section).toBe(options.length)
      }
    }
  })

  it('une chose fermée annonce son niveau, et s’ouvre à ce niveau-là', () => {
    for (const tab of CORNER_TABS) {
      for (const section of SECTIONS[tab]) {
        for (const { id, lockedAt } of optionsOf(section, at(1))) {
          if (lockedAt === null) continue
          const later = optionsOf(section, at(lockedAt)).find((option) => option.id === id)
          expect(later?.lockedAt, `${section} ${id}`).toBeNull()
        }
      }
    }
  })

  it('Carré VIP, grades et Fondateur : montrés à qui les a, promis à personne', () => {
    expect(ids('bord', at(99))).not.toContain('prestige')
    for (const id of VIP_FRAME_IDS) expect(ids('bord', at(99))).not.toContain(id)
    expect(ids('bord', at(1, 'user', ['frame:pionnier']))).toContain('pionnier')
    expect(ids('bord', at(1, 'moderator'))).toContain('sentinel')
    const locked = optionsOf('icone', at(1)).map((option) => option.lockedAt ?? 0)
    expect(Math.max(...locked)).toBeLessThan(900)
    const founder = PLAYER_ICON_SERIES.find((series) => series.unlockLevel >= 900)!
    expect(ids('icone', at(1, 'fondateur'))).toContain(founder.icons[0].id)
  })

  it('ce qui est à soi vient d’abord, cadre offert compris, puis les niveaux dans l’ordre', () => {
    const frames = optionsOf('bord', at(8, 'user', ['frame:pionnier']))
    expect(frames.map((option) => option.id).slice(0, 4)).toEqual([null, 'silver', 'pionnier', 'gold'])
    for (const tab of CORNER_TABS) {
      for (const section of SECTIONS[tab]) {
        const levels = optionsOf(section, at(8, 'admin')).map((option) => option.lockedAt ?? 0)
        expect(levels, section).toEqual([...levels].sort((a, b) => a - b))
      }
    }
  })

  it('porter une chose la montre portée', () => {
    for (const section of ['finish', 'hat', 'enseigne', 'bord', 'icone'] as const) {
      const id = optionsOf(section, at(30)).at(-1)!.id
      expect(wornIn(section, wearing(LOOK, section, id))).toBe(id)
    }
    expect(wearing(LOOK, 'mur', 'pois')).toBe(LOOK)
    expect(wearing(LOOK, 'icone', null)).toBe(LOOK)
  })
})

describe('la cloche « Au hasard »', () => {
  const throws = [0, 0.13, 0.37, 0.62, 0.88, 0.999]

  it('ne tire que ce qui est à soi, jamais ce qu’on a déjà', () => {
    for (const level of [1, 5, 12]) {
      const ctx = at(level)
      for (const roll of throws) {
        const random = () => roll
        const id = drawCharacter('videur', ctx, random)
        expect(optionsOf('gens', ctx).find((option) => option.id === id)?.lockedAt).toBeNull()
        expect(id).not.toBe('videur')
        expect(drawWall('rayures', ctx, random)).not.toBe('rayures')
        const outfit = drawOutfit(LOOK, ctx, random)
        expect(gateCornerLook(outfit, ctx, 'soi')).toEqual(outfit)
        expect(outfit.pawn.shape).toBe(LOOK.pawn.shape)
      }
    }
  })
})

describe('l’onglet Caractère', () => {
  it('ses quatre rubriques sont les quatre moments', () => {
    expect(SECTIONS.car).toEqual(['arrive', 'gagne', 'boit', 'perd'])
    for (const moment of SECTIONS.car) expect(tabOf(moment)).toBe('car')
  })

  it('les fermés disent leur niveau, sauf celui du personnage au comptoir', () => {
    const locks = (who?: string) => Object.fromEntries(optionsOf('gagne', at(1), who).map((option) => [option.id, option.lockedAt]))
    expect(locks()).toEqual({ genereux: null, frimeur: null, raleur: null, timide: null, charmeur: 4, sage: 5, dormeur: 6, hurleur: 9 })
    expect(locks('croupier').dormeur).toBeNull()
  })

  it('en choisir un efface les retouches de l’ancien', () => {
    const reworked = { ...LOOK, voice: { temper: 'raleur' as const, lines: { gagne: 'sage' as const } } }
    expect(wearing(reworked, 'boit', 'frimeur').voice).toEqual({ temper: 'frimeur' })
    expect(wearing(reworked, 'boit', 'inconnu')).toBe(reworked)
  })

  it('au hasard : un autre, parmi les siens', () => {
    for (const roll of [0, 0.3, 0.6, 0.999]) {
      expect(['frimeur', 'raleur', 'timide']).toContain(drawTemper('genereux', at(1), 'soi', () => roll))
      expect(['genereux', 'frimeur', 'raleur', 'timide']).toContain(drawTemper('dormeur', at(1), 'croupier', () => roll))
    }
  })
})

describe('ce que raconte une chose vue ailleurs', () => {
  it('le niveau qui l’ouvre, ou rien quand le niveau n’y suffit pas', () => {
    expect(openingLevel('gens', 'loup')).toBe(9)
    expect(openingLevel('gens', 'soi')).toBe(1)
    expect(openingLevel('mur', 'feuilles')).toBe(12)
    expect(openingLevel('enseigne', null)).toBe(1)
    expect(openingLevel('enseigne', 'fire')).toBe(6)
    const founder = PLAYER_ICON_SERIES.find((series) => series.unlockLevel >= 900)!
    expect(openingLevel('icone', founder.icons[0].id)).toBeNull()
  })

  it('l’XP qui manque ne descend pas sous zéro', () => {
    expect(xpToLevel(0, 1)).toBe(0)
    expect(xpToLevel(xpForLevel(9) - 40, 9)).toBe(40)
    expect(xpToLevel(xpForLevel(12), 9)).toBe(0)
  })
})

describe('les succès au mur', () => {
  it('chacun a une icône qui existe', () => {
    const known = new Set(PLAYER_ICON_SERIES.flatMap((series) => series.icons.map((icon) => icon.id)))
    for (const type of ACHIEVEMENT_TYPES) expect(known.has(ACHIEVEMENT_ICONS[type]), type).toBe(true)
  })

  it('un clou libre parle d’un succès qui manque, un autre par clou', () => {
    expect(missingAchievement(['first_game'], 0)).toBe('first_win')
    expect(new Set([0, 1, 2, 3].map((nail) => missingAchievement(['first_game'], nail))).size).toBe(4)
    expect(missingAchievement([...ACHIEVEMENT_TYPES], 2)).toBeNull()
  })
})
