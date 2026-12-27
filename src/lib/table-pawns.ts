import { PAWN_STYLES } from '@/lib/pawns/catalog'
import { FREE_SHAPES, defaultPawnLook, type PawnLook } from '@/lib/pawns/look'
import { accountPawn, localPlayerPawn, seatPawns, type LocalPawnUnlocks } from '@/lib/pawns/players'
import { createRng } from '@/lib/petit-buveur/rng'
import { isFillerBotId } from '@/lib/rematch-night'

/** Pions d'une table : look de chaque joueur (par id), et ceux qui ont choisi le même pion qu'un autre. */
export type TablePawns = { looks: ReadonlyMap<string, PawnLook>; duplicates: ReadonlySet<string> }

type PawnPreferences = { pawn?: unknown } | null | undefined

/** Table locale, et sa diffusion TV qui reçoit les mêmes ids ; pièces selon `unlocks` (voir LocalPawnUnlocks). */
export function localTablePawns(players: readonly { id: string; preferences?: PawnPreferences }[], unlocks: LocalPawnUnlocks = 'free'): TablePawns {
  return seatPawns(players.map((p) => ({ id: p.id, look: localPlayerPawn(p.preferences, unlocks) })))
}

/**
 * Les bots se partagent les trois styles et les silhouettes de base, dans un ordre propre à la
 * table : dès trois bots, on voit tous les styles, et jusqu'à six, aucun n'a la forme d'un autre.
 */
function botParts(table: string): (index: number) => Pick<PawnLook, 'style' | 'shape'> {
  const rng = createRng(table)
  const styles = rng.shuffle(PAWN_STYLES)
  const shapes = rng.shuffle(FREE_SHAPES)
  return (index) => ({ style: styles[index % styles.length], shape: shapes[index % shapes.length] })
}

/** Une graine par joueur, tirée de son nom ; deux homonymes gardent des graines distinctes. */
function seedsOf(names: readonly string[]): string[] {
  const used = new Set<string>()
  return names.map((name) => {
    let seed = name
    for (let k = 2; used.has(seed); k++) seed = `${name}\u0000${k}`
    used.add(seed)
    return seed
  })
}

/**
 * Table en ligne, dans l'ordre du moteur. Le pion de base d'un joueur qui n'a
 * pas choisi le sien (bots compris) est tiré de son NOM, pas de son id : l'écran
 * TV ne reçoit que des alias des ids de compte (tv-payload.ts) et doit dessiner
 * le même pion que les téléphones.
 */
export function onlineTablePawns(
  players: readonly { id: string; name: string; isBot?: boolean }[],
  members: readonly { userId: string; preferences?: PawnPreferences }[]
): TablePawns {
  const seeds = seedsOf(players.map((p) => p.name))
  // Seuls comptent les bots assis au départ (`bot-N`). Un joueur remplacé par un bot garde l'id de son
  // compte : le compter décalerait le pion des autres en pleine partie.
  const bots = players.filter((p) => isFillerBotId(p.id))
  const partsOf = botParts(bots.map((bot) => bot.name).join('|'))
  const parts = new Map(bots.map((bot, i) => [bot.id, partsOf(i)]))
  const seated = seatPawns(
    players.map((p, i) => ({
      id: seeds[i],
      look: p.isBot ? null : accountPawn(members.find((m) => m.userId === p.id)?.preferences),
      parts: parts.get(p.id),
    }))
  )
  const looks = new Map<string, PawnLook>()
  const duplicates = new Set<string>()
  players.forEach((p, i) => {
    const look = seated.looks.get(seeds[i])
    if (look) looks.set(p.id, look)
    if (seated.duplicates.has(seeds[i])) duplicates.add(p.id)
  })
  return { looks, duplicates }
}

/**
 * Salle d'attente : les membres ont déjà le pion qu'ils auront en partie. Les bots n'ont pas encore
 * de nom, seulement un numéro (`bot-N`) ; chacun garde son pion quand un autre s'en va.
 */
export function waitingTablePawns(
  roomId: string,
  members: readonly { userId: string; displayName: string; preferences?: PawnPreferences }[],
  bots: readonly number[]
): ReadonlyMap<string, PawnLook> {
  const partsOf = botParts(roomId)
  const names = seedsOf(members.map((m) => m.displayName))
  const seats = [
    ...members.map((m, i) => ({ playerId: m.userId, id: names[i], look: accountPawn(m.preferences) })),
    ...bots.map((bot) => ({ playerId: `bot-${bot}`, id: `${roomId}\u0000${bot}`, look: null, parts: partsOf(bot) })),
  ]
  const { looks } = seatPawns(seats)
  return new Map(seats.map((seat) => [seat.playerId, looks.get(seat.id) ?? defaultPawnLook(seat.id)]))
}

/** Initiale posée sur le pion quand un autre joueur a choisi le même. */
export function pawnInitial(name: string): string {
  return (Array.from(name.trim())[0] ?? '?').toUpperCase()
}

/** Pion d'un joueur de la table ; un id absent de la table (ne devrait pas arriver) reçoit son pion de base. */
export function tablePawnOf(
  pawns: TablePawns,
  id: string,
  name: string
): { look: PawnLook; initial: string | undefined } {
  return {
    look: pawns.looks.get(id) ?? defaultPawnLook(id),
    initial: pawns.duplicates.has(id) ? pawnInitial(name) : undefined,
  }
}
