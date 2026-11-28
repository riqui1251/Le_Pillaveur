import { defaultPawnLook, type PawnLook } from '@/lib/pawns/look'
import { accountPawn, localPlayerPawn, seatPawns, type LocalPawnUnlocks } from '@/lib/pawns/players'

/** Pions d'une table : look de chaque joueur (par id), et ceux qui ont choisi le même pion qu'un autre. */
export type TablePawns = { looks: ReadonlyMap<string, PawnLook>; duplicates: ReadonlySet<string> }

type PawnPreferences = { pawn?: unknown } | null | undefined

/** Table locale, et sa diffusion TV qui reçoit les mêmes ids ; pièces selon `unlocks` (voir LocalPawnUnlocks). */
export function localTablePawns(players: readonly { id: string; preferences?: PawnPreferences }[], unlocks: LocalPawnUnlocks = 'free'): TablePawns {
  return seatPawns(players.map((p) => ({ id: p.id, look: localPlayerPawn(p.preferences, unlocks) })))
}

/**
 * Table en ligne, dans l'ordre du moteur. Le pion de base d'un joueur qui n'a
 * pas choisi le sien (bots compris) est tiré de son NOM, pas de son id : l'écran
 * TV ne reçoit que des alias des ids de compte (tv-payload.ts) et doit dessiner
 * le même pion que les téléphones. Deux homonymes gardent des graines distinctes.
 */
export function onlineTablePawns(
  players: readonly { id: string; name: string; isBot?: boolean }[],
  members: readonly { userId: string; preferences?: PawnPreferences }[]
): TablePawns {
  const used = new Set<string>()
  const seeds = players.map((p) => {
    let seed = p.name
    for (let k = 2; used.has(seed); k++) seed = `${p.name}\u0000${k}`
    used.add(seed)
    return seed
  })
  const seated = seatPawns(
    players.map((p, i) => ({
      id: seeds[i],
      look: p.isBot ? null : accountPawn(members.find((m) => m.userId === p.id)?.preferences),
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
