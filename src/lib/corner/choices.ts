import { ACHIEVEMENT_TYPES, type AchievementType } from '@/lib/online/achievements'
import {
  COSMETICS,
  GRANT_ONLY_FRAME_LEVEL,
  ROLE_FRAME_MIN_RANK,
  isCosmeticUnlocked,
  xpForLevel,
  type CosmeticKind,
  type UnlockContext,
} from '@/lib/online/cosmetics'
import { PAWN_CATALOG, PAWN_SLOTS, isPawnPieceUnlocked, type PawnSlot } from '@/lib/pawns/catalog'
import { CHARACTERS, SELF, isCharacterOpen, isLevelOpen, type CornerLook } from './characters'
import { WALLS, type WallId } from './walls'

/**
 * Ce qu'on peut choisir dans le coin, rubrique par rubrique. Une chose fermée
 * se montre avec le niveau qui l'ouvre ; ce qui ne s'ouvre pas par le niveau
 * (Carré VIP, grades) ne se montre qu'à ceux qui l'ont.
 */

export const CORNER_TABS = ['gens', 'tenue', 'decor'] as const
export type CornerTab = (typeof CORNER_TABS)[number]

export const DECOR_SECTIONS = ['mur', 'succes', 'enseigne', 'bord', 'icone'] as const
export type DecorSection = (typeof DECOR_SECTIONS)[number]

export type CornerSection = 'gens' | PawnSlot | DecorSection

export const SECTIONS: Readonly<Record<CornerTab, readonly CornerSection[]>> = {
  gens: ['gens'],
  tenue: PAWN_SLOTS,
  decor: DECOR_SECTIONS,
}

export function tabOf(section: CornerSection): CornerTab {
  return CORNER_TABS.find((tab) => SECTIONS[tab].includes(section)) ?? 'gens'
}

export function isPawnSection(section: CornerSection): section is PawnSlot {
  return (PAWN_SLOTS as readonly string[]).includes(section)
}

/** `id` null : « aucun ». `lockedAt` : le niveau qui l'ouvre, null quand c'est à soi. */
export type Option = { id: string | null; lockedAt: number | null }

const mine = (id: string | null): Option => ({ id, lockedAt: null })

function cosmetics(ctx: UnlockContext, kind: CosmeticKind): Option[] {
  return COSMETICS.filter((c) => c.kind === kind)
    .map((c) => ({ id: c.id, lockedAt: isCosmeticUnlocked(ctx, kind, c.id) ? null : c.unlockLevel }))
    .filter((option) => option.lockedAt === null || option.lockedAt < GRANT_ONLY_FRAME_LEVEL)
}

/**
 * Ce qui est à soi d'abord (une pièce offerte, Pionnier ou Carré VIP, ne se
 * cherche pas derrière les niveaux à venir), puis le reste, du plus proche au plus lointain.
 */
export function optionsOf(section: CornerSection, ctx: UnlockContext): Option[] {
  return catalogue(section, ctx).sort((a, b) => (a.lockedAt ?? 0) - (b.lockedAt ?? 0))
}

function catalogue(section: CornerSection, ctx: UnlockContext): Option[] {
  switch (section) {
    case 'gens':
      return [mine(SELF), ...CHARACTERS.map((c) => ({ id: c.id, lockedAt: isCharacterOpen(ctx, c.id) ? null : c.level }))]
    case 'mur':
      return WALLS.map((wall) => ({ id: wall.id, lockedAt: isLevelOpen(ctx, wall.level) ? null : wall.level }))
    case 'succes':
      return ACHIEVEMENT_TYPES.map(mine)
    case 'enseigne':
      return [mine(null), ...cosmetics(ctx, 'effect')]
    case 'bord': {
      const ranks = Object.keys(ROLE_FRAME_MIN_RANK).filter((id) => isCosmeticUnlocked(ctx, 'frame', id))
      return [mine(null), ...cosmetics(ctx, 'frame'), ...ranks.map(mine)]
    }
    case 'icone':
      return cosmetics(ctx, 'icon')
    default:
      return PAWN_CATALOG[section].flatMap((piece): Option[] => {
        if (isPawnPieceUnlocked(ctx, section, piece.id)) return [mine(piece.id)]
        return piece.unlock.t === 'level' ? [{ id: piece.id, lockedAt: piece.unlock.lv }] : []
      })
  }
}

/** Ce que porte la tenue dans cette rubrique. */
export function wornIn(section: CornerSection, look: CornerLook): string | null {
  if (isPawnSection(section)) return look.pawn[section]
  if (section === 'enseigne') return look.specialEffect
  if (section === 'bord') return look.iconFrame
  return section === 'icone' ? look.icon : null
}

/** La tenue avec cette chose en plus (essai compris : le serveur, lui, refuse ce qui est fermé). */
export function wearing(look: CornerLook, section: CornerSection, id: string | null): CornerLook {
  if (isPawnSection(section)) return id === null ? look : { ...look, pawn: { ...look.pawn, [section]: id } }
  if (section === 'enseigne') return { ...look, specialEffect: id }
  if (section === 'bord') return { ...look, iconFrame: id }
  return section === 'icone' && id !== null ? { ...look, icon: id } : look
}

export function xpToLevel(xp: number, level: number): number {
  return Math.max(0, xpForLevel(level) - Math.max(0, xp))
}

const openIds = (section: CornerSection, ctx: UnlockContext) =>
  optionsOf(section, ctx).filter((option) => option.lockedAt === null).map((option) => option.id)

const draw = <T>(list: readonly T[], random: () => number): T => list[Math.min(list.length - 1, Math.floor(random() * list.length))]

/** Un autre personnage au hasard, parmi ceux que le niveau a ouverts. */
export function drawCharacter(who: string, ctx: UnlockContext, random: () => number = Math.random): string {
  return draw(openIds('gens', ctx).filter((id): id is string => id !== null && id !== SELF && id !== who), random)
}

/** De quoi l'habiller au hasard : ce qui se voit d'abord, sa silhouette ne bouge pas. */
export function drawOutfit(look: CornerLook, ctx: UnlockContext, random: () => number = Math.random): CornerLook {
  return (['finish', 'hat', 'acc', 'base'] as const).reduce((dressed, slot) => wearing(dressed, slot, draw(openIds(slot, ctx), random)), look)
}

export function drawWall(wall: WallId, ctx: UnlockContext, random: () => number = Math.random): WallId {
  return draw(openIds('mur', ctx).filter((id) => id !== wall), random) as WallId
}

/** Le niveau qui ouvre une chose vue chez quelqu'un ; null quand le niveau n'y suffit pas (Carré VIP, grades). */
export function openingLevel(kind: 'gens' | 'mur' | 'enseigne' | 'icone', id: string | null): number | null {
  if (id === null || id === SELF) return 1
  if (kind === 'gens') return CHARACTERS.find((c) => c.id === id)?.level ?? null
  if (kind === 'mur') return WALLS.find((wall) => wall.id === id)?.level ?? null
  const level = COSMETICS.find((c) => c.kind === (kind === 'enseigne' ? 'effect' : 'icon') && c.id === id)?.unlockLevel
  return level === undefined || level >= GRANT_ONLY_FRAME_LEVEL ? null : level
}

/** L'icône de chaque succès, sous verre dans son cadre. */
export const ACHIEVEMENT_ICONS: Readonly<Record<AchievementType, string>> = {
  first_game: 'trinque',
  first_win: 'trophee',
  first_friend: 'coeur',
  first_room: 'couronne',
  speed_demon: 'eclair',
  perfect_game: 'cible',
  social_butterfly: 'phalene',
  night_owl: 'hibou',
}

/** Le succès que raconte un clou libre : le premier de la liste qui manque, un différent par clou. */
export function missingAchievement(earned: readonly AchievementType[], nail: number): AchievementType | null {
  const missing = ACHIEVEMENT_TYPES.filter((type) => !earned.includes(type))
  return missing[nail % Math.max(1, missing.length)] ?? null
}
