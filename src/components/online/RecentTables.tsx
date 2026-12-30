"use client"

import { useCallback, useEffect, useId, useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { RotateCcw } from 'lucide-react'
import { useRouter } from '@/i18n/navigation'
import { useAuth } from '@/hooks/useAuth'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { useLocalizedGames, type LocalizedGameMeta } from '@/lib/games-i18n'
import { isGameInCatalog } from '@/lib/game-catalog'
import { useGameCatalog } from '@/hooks/useGameCatalog'
import { PawnHead } from '@/components/corner/PawnFace'
import { PlayerDoor } from '@/components/corner/PlayerDoor'
import { GameBadge } from '@/components/game/GameBadge'
import { Button } from '@/components/ui/button'
import type { CornerLook } from '@/lib/corner/characters'
import { cn } from '@/lib/utils'

/** Partenaire humain d'une partie (voir GET /api/online/matches). */
type TablePartner = { userId: string; name: string; isFriend: boolean; look: CornerLook }

type RecentTable = {
  gameId: string
  finishedAt: string
  outcome: 'win' | 'loss'
  rank: number | null
  playerCount: number
  humanCount: number
  partners: TablePartner[]
}

/** Clé stable d'une partie : la réponse ne porte pas l'identifiant de salle. */
const tableKey = (table: RecentTable) => `${table.gameId}|${table.finishedAt}`

/**
 * « Mes dernières tables » (fiche compte, section En ligne) : les dix
 * dernières parties en ligne classées, avec qui, et une revanche par ligne.
 *
 * La revanche ouvre une table PRIVÉE du même jeu puis invite les partenaires
 * AMIS — la route d'invitation refuse tout autre compte (not_friends) ; les
 * autres rejoignent avec le code, et la ligne le dit avant le clic. Contrairement
 * à « Rejouer » sur /jeux, pas de proposition à cocher : la ligne montre déjà
 * qui sera invité, le clic vaut accord.
 */
export function RecentTables() {
  const t = useTranslations('account.tables')
  const format = useFormatter()
  const router = useRouter()
  const games = useLocalizedGames()
  const { user, setPlayMode } = useAuth()
  const { hiddenIds } = useGameCatalog()
  const { room, createRoom, loading: roomLoading, error: roomError } = useOnlineRoom()
  const userId = user?.id

  const [tables, setTables] = useState<RecentTable[] | null>(null)
  const [failed, setFailed] = useState(false)
  // Horloge des dates relatives, prise à la réception : Date.now() au rendu
  // différerait entre serveur et client.
  const [now, setNow] = useState<number | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  // Revanche ratée, sur quelle ligne. `fromRoom` : l'échec vient de la
  // création de table, dont le hook garde le message déjà traduit.
  const [failure, setFailure] = useState<{ key: string; fromRoom: boolean } | null>(null)
  // Explication « déjà à une table », reliée aux boutons qu'elle désactive.
  const inRoomId = useId()

  const load = useCallback(async (signal?: { cancelled: boolean }) => {
    setFailed(false)
    try {
      const res = await fetch('/api/online/matches', { credentials: 'include' })
      if (!res.ok) throw new Error(String(res.status))
      const data = (await res.json()) as { tables?: unknown }
      if (signal?.cancelled) return
      setTables(Array.isArray(data.tables) ? (data.tables as RecentTable[]) : [])
      setNow(Date.now())
    } catch {
      if (!signal?.cancelled) setFailed(true)
    }
  }, [])

  // Les effets réseau ne dépendent que de l'identité du compte.
  useEffect(() => {
    if (!userId) return
    const signal = { cancelled: false }
    setTables(null)
    void load(signal)
    return () => {
      signal.cancelled = true
    }
  }, [userId, load])

  if (!user) return null

  const soft = user.ambianceMode === 'soft'
  const gameById = new Map(games.map((g) => [g.id, g]))
  /** Revanche possible : jeu encore ouvert en ligne (ni retiré ni caché par l'équipe) et proposé en Soft si besoin. */
  const replayable = (game: LocalizedGameMeta | undefined): game is LocalizedGameMeta =>
    Boolean(game && game.onlineReady && isGameInCatalog(game, hiddenIds) && (!soft || game.softModeReady))

  const busy = roomLoading || busyKey !== null
  // Créer une table fait quitter l'actuelle (leaveOtherRooms, côté serveur) —
  // et marque « parti » si une partie y tourne : pas de revanche depuis ici.
  const seated = room !== null

  const startRematch = async (table: RecentTable, game: LocalizedGameMeta) => {
    if (busy || seated) return
    const key = tableKey(table)
    setBusyKey(key)
    setFailure(null)
    try {
      // Les pages de jeu n'ouvrent la salle qu'en mode en ligne : sans cette
      // bascule, le joueur atterrirait sur la vitrine locale, sa table ouverte
      // dans son dos. Bascule AVANT la création : si elle échoue, aucune table
      // n'a été ouverte pour rien.
      if (user.playMode !== 'online') {
        const modeError = await setPlayMode('online')
        if (modeError) {
          setFailure({ key, fromRoom: false })
          return
        }
      }
      const created = await createRoom(table.gameId, { visibility: 'private' })
      if (!created) {
        setFailure({ key, fromRoom: true })
        return
      }
      // Invitations tolérantes, comme « Rejouer » sur /jeux : un ami perdu
      // entre-temps, banni ou déjà assis fait échouer SON invitation, jamais
      // l'ouverture de la table. Au plus une douzaine d'appels : loin du
      // quota de 20 par minute de la route.
      const friendIds = table.partners.filter((p) => p.isFriend).map((p) => p.userId)
      if (friendIds.length > 0) {
        await Promise.allSettled(
          friendIds.map((friendUserId) =>
            fetch(`/api/online/rooms/${created.id}/invite`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ friendUserId }),
            })
          )
        )
      }
      router.push(game.path)
    } catch {
      setFailure({ key, fromRoom: false })
    } finally {
      setBusyKey(null)
    }
  }

  return (
    <section>
      <h2 className="mb-2 font-poster text-[30px] leading-none text-ink">{t('title')}</h2>

      {failed ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[15px] font-medium leading-snug">{t('error')}</p>
          <Button type="button" variant="quiet" size="game" onClick={() => { void load() }} className="shrink-0">
            {t('retry')}
          </Button>
        </div>
      ) : tables === null ? (
        <p
          aria-busy="true"
          className="text-[15px] font-medium text-ink/80 motion-safe:animate-pulse"
        >
          {t('loading')}
        </p>
      ) : tables.length === 0 ? (
        <p className="text-[15px] font-medium leading-snug text-ink/80">{t('empty')}</p>
      ) : (
        <>
          {seated && (
            <p id={inRoomId} className="mb-2 text-[15px] font-bold leading-snug">
              {t('inRoom')}
            </p>
          )}
          <ul>
            {tables.map((table) => {
              const key = tableKey(table)
              const game = gameById.get(table.gameId)
              const title = game?.title ?? table.gameId
              const bots = Math.max(0, table.playerCount - table.humanCount)
              const friends = table.partners.filter((p) => p.isFriend).length
              const others = table.partners.length - friends
              const canReplay = replayable(game)
              const won = table.outcome === 'win'

              return (
                <li
                  key={key}
                  className="border-t-2 border-dashed border-line/40 py-3 first:border-t-0"
                >
                  <div className="flex items-center gap-3">
                    <GameBadge gameId={table.gameId} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-poster text-[26px] leading-[1.05]">{title}</p>
                      <p className="truncate text-sm font-semibold text-ink/75">
                        {now !== null && (
                          <>
                            <time dateTime={table.finishedAt}>
                              {format.relativeTime(new Date(table.finishedAt), now)}
                            </time>
                            {', '}
                          </>
                        )}
                        {t('players', { count: table.playerCount })}
                        {bots > 0 && ` ${t('bots', { count: bots })}`}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'shrink-0 rounded-full border-2 border-line px-2.5 py-1 font-poster text-xl leading-none tabular-nums',
                        won ? 'bg-felt text-cream' : 'bg-sheet text-ink'
                      )}
                    >
                      {table.rank !== null ? t('rank', { rank: table.rank }) : won ? t('win') : t('loss')}
                      {table.rank !== null && (
                        <span className="sr-only"> · {won ? t('win') : t('loss')}</span>
                      )}
                    </span>
                  </div>

                  {/* Ceux de la table, chacun menant à son coin ; un ami est en jaune. */}
                  {table.partners.length > 0 && (
                    <ul
                      className="mt-2.5 flex flex-wrap gap-2"
                      aria-label={t('partners', {
                        names: table.partners
                          .map((p) => (p.isFriend ? t('friendMark', { name: p.name }) : p.name))
                          .join(', '),
                      })}
                    >
                      {table.partners.map(({ userId, name, look, isFriend }) => (
                        <li key={userId} className="max-w-full">
                          <PlayerDoor
                            player={{ userId, name, look }}
                            className={cn(
                              'flex h-11 max-w-full items-center gap-2 rounded-full border-2 border-line pl-[3px] pr-3.5 text-[15px] font-bold',
                              isFriend ? 'bg-gold text-coal' : 'bg-sheet text-ink'
                            )}
                          >
                            <PawnHead look={look} size={34} />
                            <span className="min-w-0 truncate">{name}</span>
                          </PlayerDoor>
                        </li>
                      ))}
                    </ul>
                  )}

                  {canReplay && (
                    <div className="mt-2 flex items-center justify-end gap-3">
                      {/* Qui sera invité, dit AVANT le clic : l'invitation est
                          réservée aux amis (route /invite, not_friends). */}
                      {table.partners.length > 0 && (
                        <p className="min-w-0 flex-1 text-sm font-medium leading-snug text-ink/80">
                          {others === 0
                            ? t('inviteAll', { count: friends })
                            : friends === 0
                              ? t('inviteNone')
                              : t('inviteSome', { count: friends })}
                        </p>
                      )}
                      <Button
                        type="button"
                        variant="primary"
                        size="game"
                        disabled={busy || seated}
                        onClick={() => { void startRematch(table, game) }}
                        // Pendant la création, le texte visible (« Création… »)
                        // devient le nom : un libellé fixe l'aurait masqué.
                        aria-label={busyKey === key ? undefined : t('rematchLabel', { game: title })}
                        aria-busy={busyKey === key || undefined}
                        aria-describedby={seated ? inRoomId : undefined}
                        className="h-11 shrink-0 gap-1.5 rounded-xl px-3"
                      >
                        <RotateCcw className="h-4 w-4" strokeWidth={2.8} aria-hidden />
                        {busyKey === key ? t('rematching') : t('rematch')}
                      </Button>
                    </div>
                  )}

                  {failure?.key === key && (
                    <p role="alert" className="mt-1.5 text-[15px] font-bold leading-snug text-red-300">
                      {(failure.fromRoom && roomError) || t('rematchFailed')}
                    </p>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
    </section>
  )
}
