import { ACHIEVEMENT_TYPES, type AchievementType } from '@/lib/online/achievements'
import { DEFAULT_ONLINE_ICON, isCosmeticUnlocked, levelForXp, type UnlockContext } from '@/lib/online/cosmetics'
import { sanitizeOnlinePreferences, type OnlinePreferences } from '@/lib/online-preferences'
import { DEFAULT_PAWN_LOOK, gatePawnLook } from '@/lib/pawns/look'
import {
  CHARACTERS,
  SELF,
  findCharacter,
  isCharacterOpen,
  isCornerPerson,
  isLevelOpen,
  sameCornerLook,
  voiceOf,
  type CornerLook,
  type LevelContext,
} from './characters'
import { TEMPERS, sameVoice, sanitizeVoice, temperLevel, type Line, type Temper, type Voice } from './temperaments'
import { DEFAULT_WALL, findWall, type WallId } from './walls'

/**
 * Le coin d'un joueur : qui se tient au comptoir, qui attend sur l'étagère, ce
 * qui est accroché au mur.
 *
 * Ce que le joueur PORTE (pion, icône, effet, bord, caractère) n'est pas ici :
 * ça reste dans ses préférences en ligne, lues par tout le site. Le coin ne
 * garde que ce que les tables n'ont pas à lire.
 *
 * Module partagé client/serveur : le navigateur change l'état avec ces
 * fonctions, le serveur le relit et le rabote avec les mêmes règles.
 */

export type CornerState = {
  /** Au comptoir : un personnage, ou `soi`. */
  who: string
  /** Tenues retouchées de ceux qui ne sont PAS au comptoir (le comptoir porte la sienne). */
  looks: Record<string, CornerLook>
  /** Ordre de l'étagère, tel que le joueur l'a laissé. */
  shelf: string[]
  /** Succès accrochés par le joueur, le plus ancien d'abord. */
  frames: AchievementType[]
  /** Succès décrochés : ils ne reviennent pas d'eux-mêmes sur un clou libre. */
  hidden: AchievementType[]
  wall: WallId
  lampOff: boolean
  /** Niveau au dernier réglage : au-dessus, les personnages sont des nouveaux venus. Null = coin jamais réglé. */
  seenLevel: number | null
}

/** Places de l'étagère : quatre au téléphone, six quand la pièce est large. */
export const SHELF_NARROW = 4
export const SHELF_WIDE = 6
/** Clous au mur. */
export const NAILS = 4

export const DEFAULT_CORNER: Readonly<CornerState> = {
  who: SELF,
  looks: {},
  shelf: [],
  frames: [],
  hidden: [],
  wall: DEFAULT_WALL,
  lampOff: false,
  seenLevel: null,
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const unique = <T>(list: readonly T[]): T[] => [...new Set(list)]

const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

const achievementsOf = (value: unknown): AchievementType[] =>
  unique(listOf(value)).filter((id): id is AchievementType => (ACHIEVEMENT_TYPES as readonly unknown[]).includes(id))

/** Tenue reçue ou relue : toute valeur inconnue retombe sur celle par défaut. */
export function sanitizeCornerLook(input: unknown): CornerLook | null {
  if (!isObject(input)) return null
  const known = sanitizeOnlinePreferences(input)
  if (!known.pawn) return null
  return {
    pawn: known.pawn,
    icon: known.icon ?? DEFAULT_ONLINE_ICON,
    specialEffect: known.specialEffect ?? null,
    iconFrame: known.iconFrame ?? null,
    ...(known.voice ? { voice: known.voice } : {}),
  }
}

/** La même tenue, dans la forme que lit le reste du site (préférences en ligne du compte). */
export function preferencesOf(look: CornerLook): OnlinePreferences {
  return sanitizeOnlinePreferences(look as Partial<OnlinePreferences>)
}

/** Valide la FORME d'un coin (base ou requête) ; les déblocages sont l'affaire de gateCorner. */
export function sanitizeCorner(input: unknown): CornerState {
  if (!isObject(input)) return { ...DEFAULT_CORNER }
  const who = isCornerPerson(input.who) ? input.who : SELF
  const looks: Record<string, CornerLook> = {}
  if (isObject(input.looks)) {
    for (const [id, raw] of Object.entries(input.looks)) {
      if (!isCornerPerson(id) || id === who) continue
      const look = sanitizeCornerLook(raw)
      if (look) looks[id] = look
    }
  }
  const frames = achievementsOf(input.frames).slice(0, NAILS)
  return {
    who,
    looks,
    shelf: unique(listOf(input.shelf).filter(isCornerPerson)).filter((id) => id !== who).slice(0, SHELF_WIDE),
    frames,
    hidden: achievementsOf(input.hidden).filter((id) => !frames.includes(id)),
    wall: findWall(input.wall)?.id ?? DEFAULT_WALL,
    lampOff: input.lampOff === true,
    seenLevel:
      typeof input.seenLevel === 'number' && Number.isInteger(input.seenLevel) && input.seenLevel > 0 ? input.seenLevel : null,
  }
}

export function parseCorner(json: string | null | undefined): CornerState {
  if (!json) return { ...DEFAULT_CORNER }
  try {
    return sanitizeCorner(JSON.parse(json))
  } catch {
    return { ...DEFAULT_CORNER }
  }
}

/** Peut-on choisir ce caractère ? `who` arrive avec le sien, quel que soit le niveau. */
export function isTemperOpen(ctx: LevelContext, temper: Temper, who: string): boolean {
  return isLevelOpen(ctx, temperLevel(temper)) || findCharacter(who)?.look.voice.temper === temper
}

/** Toutes les répliques se prêtent, sauf les hurlements. */
export function isLineOpen(ctx: LevelContext, line: Line, who: string): boolean {
  return line !== 'hurleur' || isTemperOpen(ctx, line, who)
}

/** Ramène un caractère à ce que `who` peut avoir : trop haut, il reprend le sien ; une réplique fermée redevient celle du caractère. */
export function gateVoice(voice: Voice, ctx: LevelContext, who: string, spare?: Voice): Voice {
  const open = (temper: Temper | undefined): temper is Temper => temper !== undefined && isTemperOpen(ctx, temper, who)
  const temper = [voice.temper, spare?.temper, findCharacter(who)?.look.voice.temper].find(open) ?? TEMPERS[0]
  const lines = Object.fromEntries(Object.entries(voice.lines ?? {}).filter(([, line]) => isLineOpen(ctx, line, who)))
  return sanitizeVoice({ ...voice, temper, lines }) ?? { temper }
}

/** Ramène la tenue de `who` à ce que le compte a débloqué, pièce par pièce, d'après `fallback`. */
export function gateCornerLook(look: CornerLook, ctx: UnlockContext, who: string, fallback?: CornerLook | null): CornerLook {
  const spare = fallback ?? null
  // Un onglet ouvert avant les caractères n'en envoie pas : on garde celui d'avant.
  const voice = look.voice ? gateVoice(look.voice, ctx, who, spare?.voice) : spare?.voice
  const icon = (id: string) => id === DEFAULT_ONLINE_ICON || isCosmeticUnlocked(ctx, 'icon', id)
  const effect = (id: string | null) => id === null || isCosmeticUnlocked(ctx, 'effect', id)
  const frame = (id: string | null) => id === null || isCosmeticUnlocked(ctx, 'frame', id)
  return {
    pawn: gatePawnLook(look.pawn, ctx, spare?.pawn),
    icon: icon(look.icon) ? look.icon : spare && icon(spare.icon) ? spare.icon : DEFAULT_ONLINE_ICON,
    specialEffect: effect(look.specialEffect) ? look.specialEffect : spare && effect(spare.specialEffect) ? spare.specialEffect : null,
    iconFrame: frame(look.iconFrame) ? look.iconFrame : spare && frame(spare.iconFrame) ? spare.iconFrame : null,
    ...(voice ? { voice } : {}),
  }
}

/**
 * Ne garde d'un coin que ce que le compte peut avoir : personnages et papier
 * peint de son niveau, succès gagnés, tenues débloquées. `previous` : le coin
 * déjà enregistré, sur lequel retombe un papier peint refusé.
 */
export function gateCorner(
  corner: CornerState,
  ctx: UnlockContext,
  earned: ReadonlySet<string>,
  previous: CornerState = DEFAULT_CORNER
): CornerState {
  const who = isCharacterOpen(ctx, corner.who) ? corner.who : SELF
  const looks: Record<string, CornerLook> = {}
  for (const [id, look] of Object.entries(corner.looks)) {
    if (id === who || !isCharacterOpen(ctx, id)) continue
    looks[id] = gateCornerLook(look, ctx, id, findCharacter(id)?.look)
  }
  const wallOpen = (id: WallId) => isLevelOpen(ctx, findWall(id)?.level ?? 1)
  return {
    who,
    looks,
    shelf: corner.shelf.filter((id) => id !== who && isCharacterOpen(ctx, id)),
    frames: corner.frames.filter((id) => earned.has(id)),
    hidden: corner.hidden.filter((id) => earned.has(id)),
    wall: wallOpen(corner.wall) ? corner.wall : wallOpen(previous.wall) ? previous.wall : DEFAULT_WALL,
    lampOff: corner.lampOff,
    seenLevel: levelForXp(ctx.xp),
  }
}

/** La tenue de quelqu'un : retouchée si elle l'a été, sinon la sienne. `current` : ce que porte le comptoir. */
export function lookOf(corner: CornerState, id: string, current: CornerLook): CornerLook {
  if (id === corner.who) return current
  return corner.looks[id] ?? findCharacter(id)?.look ?? current
}

/** Le personnage au comptoir n'est plus celui d'origine. */
export function isRetouched(corner: CornerState, id: string, current: CornerLook): boolean {
  const original = findCharacter(id)?.look
  return original ? !sameCornerLook(lookOf(corner, id, current), original) : false
}

/** Personnages arrivés depuis le dernier réglage du coin, le plus récent d'abord. */
export function newcomersOf(corner: CornerState, ctx: LevelContext): string[] {
  if (corner.seenLevel === null) return []
  const seen = corner.seenLevel
  const level = levelForXp(ctx.xp)
  return CHARACTERS.filter((c) => c.level > seen && c.level <= level && c.id !== corner.who && !corner.shelf.includes(c.id))
    .map((c) => c.id)
    .reverse()
}

/**
 * Qui attend sur l'étagère, dans l'ordre : ceux que le joueur y a laissés, puis
 * les plus hauts personnages débloqués. Un nouveau venu prend une des premières
 * places, les seules qu'un téléphone montre.
 */
export function shelfOf(corner: CornerState, ctx: LevelContext): string[] {
  const waiting = (id: string) => id !== corner.who && isCharacterOpen(ctx, id)
  const byLevel = [...CHARACTERS].reverse().map((c) => c.id)
  const everyone = unique([...corner.shelf, ...(corner.who === SELF ? [] : [SELF]), ...byLevel]).filter(waiting)
  const fresh = newcomersOf(corner, ctx).filter(waiting).slice(0, 2)
  if (fresh.length === 0) return everyone.slice(0, SHELF_WIDE)
  const settled = everyone.filter((id) => !fresh.includes(id))
  const inSight = SHELF_NARROW - fresh.length
  return [...settled.slice(0, inSight), ...fresh, ...settled.slice(inSight)].slice(0, SHELF_WIDE)
}

/** Vous changez de place : `id` vient au comptoir, celui qui y était prend la sienne. */
export function takePlace(
  corner: CornerState,
  current: CornerLook,
  id: string,
  ctx: LevelContext
): { corner: CornerState; look: CornerLook } {
  if (id === corner.who || !isCornerPerson(id) || !isCharacterOpen(ctx, id)) return { corner, look: current }
  const shelf = shelfOf(corner, ctx)
  const place = shelf.indexOf(id)
  // Venu du tiroir : il ne laisse aucune place vide, la dernière qu'un téléphone montre fait l'affaire.
  shelf[place >= 0 ? place : Math.min(SHELF_NARROW - 1, shelf.length)] = corner.who

  const looks = { ...corner.looks }
  const look = lookOf(corner, id, current)
  delete looks[id]
  const original = findCharacter(corner.who)?.look
  if (!original || !sameCornerLook(current, original) || !sameVoice(voiceOf(current, '', corner.who), original.voice)) looks[corner.who] = current
  return { corner: { ...corner, who: id, looks, shelf: unique(shelf) }, look }
}

/** Les succès au mur : ceux que le joueur a accrochés, puis les derniers gagnés sur les clous libres. */
export function framesOf(corner: CornerState, earned: readonly AchievementType[]): AchievementType[] {
  const hung = corner.frames.filter((id) => earned.includes(id))
  const spare = earned.filter((id) => !hung.includes(id) && !corner.hidden.includes(id))
  return [...hung, ...spare].slice(0, NAILS)
}

/** Accroche ou décroche un succès ; sans clou libre, le plus ancien laisse sa place. */
export function toggleFrame(corner: CornerState, earned: readonly AchievementType[], id: AchievementType): CornerState {
  if (!earned.includes(id)) return corner
  const hung = framesOf(corner, earned)
  if (hung.includes(id)) {
    return { ...corner, frames: hung.filter((x) => x !== id), hidden: unique([...corner.hidden, id]) }
  }
  const frames = [...(hung.length < NAILS ? hung : hung.slice(1)), id]
  const evicted = hung.filter((x) => !frames.includes(x))
  return { ...corner, frames, hidden: unique([...corner.hidden.filter((x) => x !== id), ...evicted]) }
}

/** Pion gratuit à la place d'un choix absent : le coin montre toujours quelqu'un. */
export function cornerLookOf(
  preferences: { pawn?: unknown; icon?: string | null; specialEffect?: string | null; iconFrame?: string | null; voice?: unknown },
  fallbackPawn: CornerLook['pawn'] = { ...DEFAULT_PAWN_LOOK }
): CornerLook {
  const known = sanitizeCornerLook({ ...preferences, pawn: preferences.pawn ?? fallbackPawn })
  return known ?? { pawn: fallbackPawn, icon: DEFAULT_ONLINE_ICON, specialEffect: null, iconFrame: null }
}
