'use client'

import { useLocale } from 'next-intl'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { useTour } from '@/components/tour/TourProvider'
import { useAuth } from '@/hooks/useAuth'
import { useBrowserOnline } from '@/hooks/useBrowserOnline'
import { useFeaturedGameIds, useGameCatalog } from '@/hooks/useGameCatalog'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { useSeatedPlayers } from '@/hooks/useSeatedPlayers'
import { useTableHere } from '@/hooks/useTableHere'
import { isGameInCatalog, isGameListed } from '@/lib/game-catalog'
import { hasContentIn, type GameMeta } from '@/lib/games'
import { useLocalizedGames, type LocalizedGameMeta } from '@/lib/games-i18n'
import { groupByMood, interleave, orderMoodGames } from '@/lib/moods'
import { asksWho, seatsFor, waysToPlay, type TableWay } from '@/lib/moods/ways'

/** Une table déjà réunie, prête pour le jeu suivant. */
export type ReadyTable = { way: TableWay; names: string[]; count: number }

/**
 * Les jeux que le hub propose. Il ne demande plus « local ou en ligne » : tous
 * sont là, et c'est l'affiche d'un jeu qui dit comment on y joue. Ce qui change
 * la liste, c'est ce qu'on sait déjà : la table réunie, l'absence de réseau,
 * l'envie de jouer seul avec les bots (`solo`, ?solo=1).
 */
export function useHubGames(solo: boolean) {
  const locale = useLocale()
  const all = useLocalizedGames()
  const { hiddenIds, popular } = useGameCatalog()
  const featuredIds = useFeaturedGameIds()
  const browserOnline = useBrowserOnline()
  const { mode: ambiance } = useAmbianceMode()
  const { active: tour } = useTour()
  const { user } = useAuth()
  const { room } = useOnlineRoom()
  const seated = useSeatedPlayers()
  const here = useTableHere()

  const isSoft = ambiance === 'soft'
  // Les bots vivent sur le serveur : sans réseau, ?solo=1 retombe sur le
  // catalogue normal, sous le bandeau hors ligne.
  const soloBots = solo && browserOnline
  // La table en ligne dont on est l'hôte, tant qu'elle attend : elle change de
  // jeu quand il veut. Celle d'un autre se suit depuis sa salle, pas d'ici.
  const hosting = room !== null && room.status === 'waiting' && room.hostUserId === user?.id
  const table: ReadyTable | null = hosting
    ? { way: 'chacun', names: room.members.map((member) => member.displayName), count: room.members.length + (room.settings.botsCount ?? 0) }
    : here && seated.length > 0
      ? { way: 'ici', names: seated.map((player) => player.name), count: seated.length }
      : null

  /** Comment ce jeu se joue, ici et maintenant, réseau mis à part. */
  const waysOf = (game: GameMeta): TableWay[] =>
    waysToPlay(game, isSoft).filter((way) => (way === 'ici' ? !soloBots : hasContentIn(game, locale)))
  const isUnplayable = (game: GameMeta) => waysOf(game).every((way) => way === 'chacun' && !browserOnline)
  /** La table réunie peut-elle lancer ce jeu telle quelle ? */
  const fitsTable = (game: GameMeta) => {
    const seats = table && !soloBots && waysOf(game).includes(table.way) && asksWho(game, table.way) ? seatsFor(game, table.way) : null
    return Boolean(table && seats && table.count >= seats.min && (seats.max === undefined || table.count <= seats.max))
  }

  // Retiré du code OU caché par l'équipe depuis la Supervision.
  const listed = all.filter((game) => isGameListed(game, hiddenIds))
  const games = listed.filter((game) => {
    // Un mode à part garde son affiche (`listed`), que sa carte de l'accueil ouvre, sans être proposé ici.
    if (!isGameInCatalog(game, hiddenIds)) return false
    if (soloBots) return Boolean(game.botsFillable) && waysOf(game).length > 0
    // Le tuto lance une première partie sur cet appareil-ci.
    return !tour || !game.onlineOnly
  })

  const needsOwnPhone = (game: GameMeta) => !soloBots && Boolean(game.onlineOnly)
  /** Seul avec les bots : ce jeu se joue surtout entre potes. */
  const isBetterTogether = (game: GameMeta) => soloBots && game.soloFit === 'group'
  const isFeatured = (game: GameMeta) => !soloBots && featuredIds.includes(game.id) && hasContentIn(game, locale)

  const popularIds = interleave(popular.local, popular.online)
  const groups = groupByMood(games).map(({ mood, games: inMood }) => ({
    mood,
    games: orderMoodGames(inMood, {
      featuredIds,
      popularIds,
      comesLast: (game) => isUnplayable(game) || isBetterTogether(game) || (table !== null && !waysOf(game).includes(table.way)),
    }),
  }))

  return { listed, games, groups, table, isSoft, soloBots, browserOnline, waysOf, isUnplayable, fitsTable, needsOwnPhone, isBetterTogether, isFeatured }
}

export type HubGames = ReturnType<typeof useHubGames>
export type HubGame = LocalizedGameMeta
