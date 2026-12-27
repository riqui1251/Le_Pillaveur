"use client"

import { useId, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronDown, Lock } from 'lucide-react'
import { GAMES } from '@/lib/games'
import type { LiveGameItem } from '@/lib/online-room'
import type { OpenLobbies } from '@/hooks/useOpenLobbies'
import { Button } from '@/components/ui/button'
import { RecentLaunchesPanel } from '@/components/online/RecentLaunchesPanel'
import { GameBadge } from '@/components/game/GameBadge'
import { cn } from '@/lib/utils'

/** Pastille « ça joue en ce moment » — rouge d'enseigne, discrète mais vivante. */
export function LiveDot() {
  return (
    <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
      <span className="absolute inline-flex h-full w-full rounded-full bg-suit-red/60 motion-safe:animate-ping" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-suit-red" />
    </span>
  )
}

/**
 * Parties EN COURS, regroupées par jeu. Purement informatif : une partie
 * lancée ne se rejoint pas (le serveur répond `game_already_started`), donc
 * ni bouton « Rejoindre », ni code de table ici.
 * Chaque table dit son jeu, son effectif et son âge — jamais qui y joue :
 * le serveur n'envoie plus aucun pseudo de partie en cours, publique comprise
 * (cf. summarizeLiveGames). Une table fermée porte en plus un cadenas.
 */
export function LiveGamesPanel({ games, total }: { games: LiveGameItem[]; total: number }) {
  const t = useTranslations('onlineLobby')

  const byGame = useMemo(() => {
    const map = new Map<string, LiveGameItem[]>()
    for (const item of games) {
      const list = map.get(item.gameId) ?? []
      list.push(item)
      map.set(item.gameId, list)
    }
    // Le jeu le plus animé en tête.
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length)
  }, [games])

  // Honnêteté : ce que le plafond d'affichage laisse de côté reste compté,
  // mais annoncé comme tel.
  const hidden = Math.max(0, total - games.length)

  if (total <= 0) return null

  return (
    <section>
      <p className="mb-1.5 flex items-center gap-2.5 font-poster text-[28px] leading-none text-pop">
        <LiveDot />
        {t('live.title', { count: total })}
      </p>

      {byGame.length > 0 && (
        <ul className="grid sm:grid-cols-2 sm:gap-x-6">
          {byGame.map(([gameId, items]) => {
            const game = GAMES.find((g) => g.id === gameId)
            const playerCount = items.reduce((sum, item) => sum + item.playerCount, 0)
            // Au moins une table fermée dans ce groupe : le cadenas dit
            // pourquoi ses joueurs ne sont pas nommés.
            const hasPrivate = items.some((item) => item.isPrivate)
            const freshest = items.reduce(
              (min, item) => Math.min(min, item.openedAgoMinutes),
              Number.MAX_SAFE_INTEGER
            )
            return (
              <li
                key={gameId}
                className="flex items-center gap-3 border-t-2 border-dashed border-line/40 py-2.5"
              >
                <GameBadge gameId={gameId} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 truncate font-poster text-[24px] leading-[1.05]">
                    <span className="truncate">{game?.title ?? gameId}</span>
                    {hasPrivate && (
                      <Lock
                        className="h-4 w-4 shrink-0"
                        strokeWidth={2.6}
                        aria-label={t('recentLaunches.privateTable')}
                      />
                    )}
                    {items.length > 1 && (
                      <span className="shrink-0 rounded-full border-2 border-coal bg-gold px-2 font-sans text-sm font-bold text-coal">
                        {t('live.tables', { count: items.length })}
                      </span>
                    )}
                  </p>
                  <p className="flex flex-wrap gap-x-3 text-[15px] font-medium">
                    {playerCount > 0 && <span>{t('playersCount', { count: playerCount })}</span>}
                    <span>{freshest < 1 ? t('live.justOpened') : t('live.openedAgo', { minutes: freshest })}</span>
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {hidden > 0 && (
        <p className="mt-2 text-[15px] font-medium">{t('live.more', { count: hidden })}</p>
      )}
      <p className="mt-2 text-[15px] font-medium text-ink/75">{t('live.notJoinable')}</p>
    </section>
  )
}

/**
 * Tables ouvertes, parties en cours et derniers lancements, sur le hub d'un
 * compte : UNE ligne « Rejoindre », qui se déplie sur le détail. Elle dit
 * l'essentiel (qui attend, ce qui tourne) et le reste est à un toucher.
 * Au-dessus des envies quand il y a du monde, dessous quand tout est calme :
 * c'est la page du hub qui la place, elle lui passe donc les tables.
 */
export function OpenLobbiesList({
  tables,
  onJoin,
  joining,
  error,
}: {
  tables: OpenLobbies
  onJoin: (roomId: string) => void
  joining: boolean
  error: string | null
}) {
  const t = useTranslations('onlineLobby')
  const { lobbies, liveGames, liveGamesTotal, recentLaunches, loading } = tables
  const [open, setOpen] = useState(false)
  const detailId = useId()

  const byGame = useMemo(() => {
    const map = new Map<string, typeof lobbies>()
    for (const lobby of lobbies) {
      const list = map.get(lobby.gameId) ?? []
      list.push(lobby)
      map.set(lobby.gameId, list)
    }
    return map
  }, [lobbies])

  // Même hauteur que la ligne : rien ne saute à l'arrivée de la réponse.
  if (loading && lobbies.length === 0 && liveGamesTotal === 0 && recentLaunches.length === 0) {
    return (
      <div
        aria-busy="true"
        className="mb-3 min-h-[48px] rounded-[18px] border-[2.5px] border-line bg-sheet motion-safe:animate-pulse"
      />
    )
  }

  // Personne n'attend ET personne ne joue : la ligne le dit sobrement (surtout
  // pas un « 0 partie en cours » qui souligne le vide), et se déplie quand
  // même sur les derniers lancements — c'est précisément l'écran vide qu'ils
  // sont là pour démentir.
  const summary = [
    lobbies.length > 0 ? t('compact.waiting', { count: lobbies.length }) : null,
    liveGamesTotal > 0 ? t('compact.live', { count: liveGamesTotal }) : null,
  ]
    .filter((line) => line !== null)
  const hasDetail = lobbies.length > 0 || liveGamesTotal > 0 || recentLaunches.length > 0
  const lineContent = (
    <>
      {liveGamesTotal > 0 && <LiveDot />}
      <span className="flex min-w-0 flex-1 flex-wrap gap-x-3 text-[15px] font-bold leading-snug">
        {(summary.length > 0 ? summary : [t('compact.empty')]).map((line) => (
          <span key={line}>{line}</span>
        ))}
      </span>
    </>
  )
  const lineClass =
    'flex min-h-[52px] w-full items-center gap-2.5 rounded-2xl border-[2.5px] border-line bg-sheet py-1.5 pl-4 pr-3 text-left'

  return (
    <div className="mb-3">
      {hasDetail ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? detailId : undefined}
          onClick={() => setOpen((o) => !o)}
          className={cn(lineClass, 'transition-colors hover:bg-gold/40')}
        >
          {lineContent}
          {lobbies.length > 0 && (
            <span className="shrink-0 rounded-xl border-2 border-coal bg-action px-3 py-1.5 font-poster text-[20px] leading-none text-cream">
              {t('join')}
            </span>
          )}
          <ChevronDown
            strokeWidth={2.6}
            className={cn('h-5 w-5 shrink-0 transition-transform', open && 'rotate-180')}
            aria-hidden
          />
        </button>
      ) : (
        <p className={lineClass}>{lineContent}</p>
      )}

      {error && (
        <p role="alert" className="mt-2 text-[15px] font-bold text-red-300">
          {error}
        </p>
      )}

      {hasDetail && open && (
        <div id={detailId} className="mt-4 space-y-6">
          <LiveGamesPanel games={liveGames} total={liveGamesTotal} />

          {lobbies.length === 0 ? (
            <p className="rounded-2xl border-2 border-dashed border-line/50 px-4 py-3 text-center text-[15px] font-medium">{t('list.empty')}</p>
          ) : (
            <>
              <p className="font-poster text-[28px] leading-none text-pop">{t('list.title', { count: lobbies.length })}</p>

              {Array.from(byGame.entries()).map(([gameId, gameLobbies]) => {
                const game = GAMES.find((g) => g.id === gameId)
                return (
                  <div key={gameId} className="rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
                    <div className="flex items-center gap-3">
                      <GameBadge gameId={gameId} size="sm" />
                      <p className="font-poster text-[28px] leading-none">{game?.title ?? gameId}</p>
                    </div>
                    <ul className="mt-2">
                      {gameLobbies.map((lobby) => {
                        const readyCount = lobby.members.filter((m) => m.isReady).length
                        return (
                          <li
                            key={lobby.id}
                            className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-dashed border-line/40 py-3 last:pb-0"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-base font-bold">{lobby.hostName}</p>
                              <p className="flex flex-wrap gap-x-3 text-[15px] font-medium">
                                <span>{t('playersCount', { count: lobby.memberCount })}</span>
                                <span>{t('readyCount', { ready: readyCount, total: lobby.memberCount })}</span>
                              </p>
                            </div>
                            <Button
                              variant="primary"
                              size="game"
                              disabled={joining}
                              onClick={() => onJoin(lobby.id)}
                              className="shrink-0"
                            >
                              {t('join')}
                            </Button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )
              })}
            </>
          )}

          <RecentLaunchesPanel items={recentLaunches} />
        </div>
      )}
    </div>
  )
}
