"use client"

import { useEffect, useId, useRef, useState } from 'react'
import { GameBadge } from '@/components/game/GameBadge'
import { chipClass } from '@/components/ui/chip'
import { cn } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Check } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { useLocalizedGames } from '@/lib/games-i18n'
import { isGameInCatalog } from '@/lib/game-catalog'
import { useGameCatalog } from '@/hooks/useGameCatalog'
import { Button } from '@/components/ui/button'

type ReplayMate = { userId: string; displayName: string }

type HistoryEntry = {
  gameId: string
  lastPlayedAt: string
  playCount: number
  softModeReady: boolean
  /** Partenaires humains de la dernière table, encore invitables (voir /api/online/history) */
  mates: ReplayMate[]
}

/** Proposition ouverte au clic « Rejouer » quand la table précédente avait des humains. */
type ReplayProposal = {
  gameId: string
  path: string
  gameTitle: string
  mates: ReplayMate[]
}

/**
 * « Vos dernières tables » : les 3-5 derniers jeux joués en ligne, avec un
 * bouton Rejouer qui recrée une table privée. Strictement « rejouer » — la
 * reprise d'une partie en cours reste l'affaire de RejoinBanner.
 *
 * Rejouer PROPOSE de reconvoquer les partenaires de la dernière table (on ne
 * lance jamais d'invitations dans le dos du joueur : il voit les noms et
 * décide) ; sans partenaire invitable, le clic ouvre directement la table.
 */
export function RecentGamesRow() {
  const { user, setPlayMode } = useAuth()
  const { room, createRoom, loading } = useOnlineRoom()
  const t = useTranslations('hub.jeuxOnline.recent')
  const router = useRouter()
  const games = useLocalizedGames()
  const { hiddenIds } = useGameCatalog()
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [replayingId, setReplayingId] = useState<string | null>(null)
  const [proposal, setProposal] = useState<ReplayProposal | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const fetchedRef = useRef(false)
  const titleId = useId()

  useEffect(() => {
    if (!user || fetchedRef.current) return
    fetchedRef.current = true
    void (async () => {
      try {
        const res = await fetch('/api/online/history', { credentials: 'include' })
        if (res.ok) {
          const data = await res.json()
          const rows: HistoryEntry[] = Array.isArray(data?.history)
            ? data.history.map((h: HistoryEntry) => ({
                ...h,
                mates: Array.isArray(h?.mates) ? h.mates : [],
              }))
            : []
          setHistory(rows)
        }
      } catch {
        // pas d'historique, pas de rangée — jamais bloquant
      }
    })()
  }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Une table active se gère via RejoinBanner / le lobby du jeu.
  if (!user || room) return null

  const soft = user.ambianceMode === 'soft'
  const entries = history
    .filter((h) => (soft ? h.softModeReady : true))
    .map((h) => ({ entry: h, game: games.find((g) => g.id === h.gameId) }))
    .filter(
      (x): x is { entry: HistoryEntry; game: NonNullable<typeof x.game> } =>
        Boolean(x.game) && isGameInCatalog(x.game as NonNullable<typeof x.game>, hiddenIds)
    )

  if (entries.length === 0) return null

  const startReplay = async (gameId: string, path: string, mateIds: string[]) => {
    setReplayingId(gameId)
    try {
      // Avant de créer : la page du jeu n'ouvre la salle qu'à un compte en ligne.
      if (user.playMode !== 'online' && (await setPlayMode('online'))) return
      const created = await createRoom(gameId, { visibility: 'private' })
      if (!created) return
      // Invitations tolérantes : un ami perdu entre-temps, un compte supprimé
      // ou banni fait échouer SON invitation, jamais l'ouverture de la table.
      if (mateIds.length > 0) {
        await Promise.allSettled(
          mateIds.map((friendUserId) =>
            fetch(`/api/online/rooms/${created.id}/invite`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({ friendUserId }),
            })
          )
        )
      }
      router.push(path)
    } finally {
      setReplayingId(null)
      setProposal(null)
    }
  }

  const handleReplay = (entry: HistoryEntry, gameId: string, path: string, gameTitle: string) => {
    if (loading || replayingId) return
    if (entry.mates.length === 0) {
      void startReplay(gameId, path, [])
      return
    }
    setProposal({ gameId, path, gameTitle, mates: entry.mates })
    setSelectedIds(entry.mates.map((m) => m.userId))
  }

  const toggleMate = (userId: string) => {
    setSelectedIds((ids) =>
      ids.includes(userId) ? ids.filter((id) => id !== userId) : [...ids, userId]
    )
  }

  const busy = loading || replayingId !== null

  return (
    // Le titre de la rangée est lu au lecteur d'écran seulement : chaque
    // puce dit déjà « Rejouer », et sa ligne de 24 px repoussait la grille.
    <section aria-labelledby={titleId} className="mb-3">
      <h2 id={titleId} className="sr-only">
        {t('title')}
      </h2>
      <div className="flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {entries.map(({ entry, game }) => (
          <button
            key={entry.gameId}
            type="button"
            disabled={busy}
            onClick={() => handleReplay(entry, game.id, game.path, game.title)}
            className="flex min-h-[56px] shrink-0 items-center gap-2.5 rounded-2xl border-[2.5px] border-line bg-sheet py-1.5 pl-1.5 pr-4 text-left transition-colors hover:bg-gold/40 disabled:opacity-60"
          >
            <GameBadge gameId={game.id} size="sm" />
            <span className="min-w-0">
              <span className="block max-w-[9rem] truncate font-poster text-[22px] leading-[1.05]">
                {game.title}
              </span>
              <span className="block text-[15px] font-bold leading-tight text-pop">
                {replayingId === entry.gameId ? t('replaying') : t('replay')}
              </span>
            </span>
          </button>
        ))}
      </div>

      {proposal && (
        <div className="mt-2 rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
          <p className="text-balance font-poster text-[28px] leading-[0.95]">
            {t('inviteTitle', { game: proposal.gameTitle })}
          </p>
          <p className="mt-1.5 text-pretty text-[15px] font-medium leading-snug">{t('inviteHint')}</p>
          {/* Puces de 36 px, 44 au doigt (.touch-target) : les 8 px d'écart
              font se rejoindre les zones invisibles sans qu'elles se
              chevauchent d'une rangée à l'autre. */}
          <div className="mt-2 flex flex-wrap gap-2">
            {proposal.mates.map((mate) => {
              const on = selectedIds.includes(mate.userId)
              return (
                <button
                  key={mate.userId}
                  type="button"
                  aria-pressed={on}
                  disabled={busy}
                  onClick={() => toggleMate(mate.userId)}
                  className={chipClass(on, cn('touch-target disabled:opacity-60', !on && 'line-through decoration-current'))}
                >
                  {on && <Check className="h-4 w-4" strokeWidth={3} aria-hidden />}
                  <span className="max-w-[8rem] truncate">{mate.displayName}</span>
                </button>
              )
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="primary"
              size="game"
              disabled={busy}
              onClick={() => void startReplay(proposal.gameId, proposal.path, selectedIds)}
            >
              {replayingId
                ? t('replaying')
                : selectedIds.length > 0
                  ? t('inviteConfirm', { count: selectedIds.length })
                  : t('createAlone')}
            </Button>
            <Button type="button" variant="quiet" size="game" disabled={busy} onClick={() => setProposal(null)}>
              {t('cancel')}
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
