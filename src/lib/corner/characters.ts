import { levelForXp } from '@/lib/online/cosmetics'
import { DEFAULT_PAWN_LOOK, type PawnLook } from '@/lib/pawns/look'
import { roleRank } from '@/lib/roles'
import { drawnTemper, type Temper, type Voice } from './temperaments'

/**
 * Les personnages du « coin » : dix-huit tenues toutes prêtes. Prendre un
 * personnage, c'est porter d'un coup son pion, son icône, l'effet de son nom,
 * son bord et son caractère. Chacun arrive au niveau où TOUTES ses pièces sont
 * débloquées (tenu par characters.test.ts) : le serveur n'en refuse donc jamais
 * une. Son caractère vient avec lui, même si le choisir demande plus.
 *
 * Module partagé client/serveur, sans DOM, React ni Prisma. Les noms sont
 * traduits (`corner.people.<id>`).
 */

/** Ce que les autres voient d'un joueur : la part de OnlinePreferences que le coin règle. */
export type CornerLook = {
  pawn: PawnLook
  icon: string
  specialEffect: string | null
  iconFrame: string | null
  /** Absent d'une tenue enregistrée avant les caractères : voir voiceOf. */
  voice?: Voice
}

export type Character = { id: string; level: number; look: CornerLook & { voice: Voice } }

const character = (
  id: string,
  level: number,
  temper: Temper,
  pawn: Partial<PawnLook>,
  icon: string,
  specialEffect: string | null,
  iconFrame: string | null = null
): Character => ({ id, level, look: { pawn: { ...DEFAULT_PAWN_LOOK, ...pawn }, icon, specialEffect, iconFrame, voice: { temper } } })

export const CHARACTERS: readonly Character[] = [
  character('classique', 1, 'timide', { shape: 'pion', finish: 'rouge', acc: 'noeud' }, 'trinque', null),
  character('fetard', 1, 'genereux', { shape: 'de', finish: 'bleu', hat: 'pointu', trail: 'bulles' }, 'cocktail', 'red'),
  character('videur', 1, 'raleur', { shape: 'boule', finish: 'encre', acc: 'noeud' }, 'whisky', 'blue'),
  character('croupier', 1, 'dormeur', { shape: 'jeton', finish: 'vert', acc: 'noeud' }, 'olive', 'red'),
  character('matelot', 1, 'frimeur', { shape: 'shooter', finish: 'bleu' }, 'glacon', null),
  character('timide', 1, 'timide', { shape: 'bouchon', finish: 'rose' }, 'citron', 'blue'),
  character('barman', 3, 'genereux', { shape: 'shooter', finish: 'ambre', acc: 'noeud', base: 'sousbock' }, 'shaker', 'emerald'),
  character('artiste', 4, 'charmeur', { shape: 'bouchon', finish: 'ivoire', hat: 'beret', acc: 'lunettes', trail: 'mousse' }, 'masque', 'blue'),
  character('sommelier', 5, 'sage', { shape: 'bouteille', finish: 'vert', acc: 'moustache', base: 'sousbock', win: 'toupie' }, 'vin', 'ice', 'silver'),
  character('prince', 7, 'charmeur', { shape: 'chope', finish: 'rose', hat: 'galette', base: 'jeton', win: 'toupie' }, 'flute', 'purple', 'silver'),
  character('canasson', 8, 'frimeur', { shape: 'cavalier', finish: 'bois', acc: 'noeud', trail: 'confettis', win: 'toupie' }, 'cible', 'sunset', 'silver'),
  character('loup', 9, 'hurleur', { shape: 'loup', finish: 'argent', trail: 'mousse', win: 'culsec' }, 'loup', 'lightning', 'silver'),
  character('flambeur', 10, 'frimeur', { shape: 'jeton', finish: 'rouge', acc: 'soleil', base: 'jeton', trail: 'confettis', win: 'toupie' }, 'de', 'neon', 'gold'),
  character('vacancier', 12, 'dormeur', { shape: 'cocktail', finish: 'vert', hat: 'sombrero', acc: 'lei', base: 'plateau', trail: 'bulles' }, 'citron', 'fire', 'gold'),
  character('diablotin', 13, 'raleur', { shape: 'boule', finish: 'rouge', hat: 'cornes', base: 'jeton', win: 'culsec' }, 'diablotin', 'gold', 'gold'),
  character('ange', 15, 'charmeur', { shape: 'pion', finish: 'nacre', hat: 'aureole', base: 'plateau', trail: 'etincelles' }, 'ange', 'ocean', 'ember'),
  character('alien', 22, 'timide', { shape: 'alien', finish: 'vert', base: 'marbre', trail: 'etincelles', win: 'feu' }, 'alien', 'galaxy', 'neon'),
  character('roi', 24, 'raleur', { shape: 'roi', finish: 'rouge', hat: 'couronne', base: 'marbre', trail: 'cartes', win: 'feu' }, 'coeur', 'rainbow', 'neon'),
]

/** Soi-même : le pion fait main, à côté des personnages. */
export const SELF = 'soi'

const BY_ID = new Map(CHARACTERS.map((c) => [c.id, c]))

export function findCharacter(id: string): Character | null {
  return BY_ID.get(id) ?? null
}

/** Quelqu'un qui peut se tenir au comptoir : un personnage, ou soi. */
export function isCornerPerson(id: unknown): id is string {
  return typeof id === 'string' && (id === SELF || BY_ID.has(id))
}

/** Ce qui décide d'un déblocage par le niveau : l'XP, et le grade (super administrateur et au-dessus : tout). */
export type LevelContext = { xp: number; role: string }

const EVERYTHING_RANK = roleRank('superadmin')

export function isLevelOpen(ctx: LevelContext, level: number): boolean {
  return roleRank(ctx.role) >= EVERYTHING_RANK || levelForXp(ctx.xp) >= level
}

export function isCharacterOpen(ctx: LevelContext, id: string): boolean {
  if (id === SELF) return true
  const found = BY_ID.get(id)
  return found ? isLevelOpen(ctx, found.level) : false
}

/** Les personnages qui arrivent en passant du niveau `from` (exclu) au niveau `to` (inclus). */
export function charactersBetweenLevels(from: number, to: number): string[] {
  return CHARACTERS.filter((c) => c.level > from && c.level <= to).map((c) => c.id)
}

/** Le prochain à venir s'installer après ce niveau ; null quand ils sont tous arrivés. */
export function nextCharacterAfter(level: number): Character | null {
  return CHARACTERS.find((c) => c.level > level) ?? null
}

/** La même tenue ; le caractère ne compte pas. */
export function sameCornerLook(a: CornerLook, b: CornerLook): boolean {
  return (
    a.icon === b.icon &&
    (a.specialEffect ?? null) === (b.specialEffect ?? null) &&
    (a.iconFrame ?? null) === (b.iconFrame ?? null) &&
    (Object.keys(DEFAULT_PAWN_LOOK) as (keyof PawnLook)[]).every((slot) => a.pawn[slot] === b.pawn[slot])
  )
}

/**
 * Le caractère d'un joueur : celui qu'il a, sinon celui de son personnage
 * (`who`, ou reconnu à sa tenue), sinon un tiré de son compte (`seed`).
 */
export function voiceOf(look: CornerLook, seed: string, who?: string): Voice {
  if (look.voice) return look.voice
  const character = who === undefined ? CHARACTERS.find((c) => sameCornerLook(c.look, look)) : BY_ID.get(who)
  return character?.look.voice ?? { temper: drawnTemper(seed) }
}

export const withVoice = (look: CornerLook, seed: string, who?: string): CornerLook => ({ ...look, voice: voiceOf(look, seed, who) })
