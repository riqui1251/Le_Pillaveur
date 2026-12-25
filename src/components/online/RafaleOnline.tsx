"use client"

import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2 } from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { OtherWay } from '@/components/rafale/OtherWay'
import { useAdvanceTick, useBotReferee } from '@/hooks/useBotReferee'
import { useGameAction } from '@/hooks/useGameAction'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { useOnlineTablePawns } from '@/hooks/useTablePawns'
import { insist } from '@/lib/rafale/insist'
import type { RafaleClientView } from '@/lib/rafale/online-view'
import type { PotatoPass } from '@/lib/rafale/potato-trip'
import type { RafaleMeasure } from '@/lib/rafale/solo'
import { rafaleTableSeats } from '@/lib/rafale/table-seats'
import { cn } from '@/lib/utils'
import { GameOnlineLobby } from './GameOnlineLobby'
import { GameTutorialModal, useGameTutorial } from './GameTutorialModal'
import { useMemberCosmetics } from './OnlinePlayerTag'
import { RafaleEnd } from './rafale/end'
import { RafaleTable } from './rafale/table'
import { useServerNow } from './rafale/use-server-now'

/** Écart entre deux envois : la table finit sa manche au même instant, chacun écrit à son tour. */
const SEND_GAP_MS = 45

const NOBODY: readonly never[] = []
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function parseView(json: string | null | undefined): RafaleClientView | null {
  if (!json) return null
  try {
    const view = JSON.parse(json) as RafaleClientView
    return Array.isArray(view.players) && Array.isArray(view.ranking) && typeof view.phase === 'string' ? view : null
  } catch {
    return null
  }
}

/**
 * LA RAFALE en ligne (serveur-autoritaire) : toute la table joue les mêmes huit manches en même temps,
 * chacun sur son téléphone. L'épreuve se joue ici avec le moteur de la série solo, et n'envoie que la
 * mesure du joueur ; le serveur refait les points et dit qui boit. `onSolo` : la série du jeudi, sans salon.
 */
export function RafaleOnline({ onSolo }: { onSolo: () => void }) {
  const { user } = useAuth()
  const { room, roomResolved, voteRematch, leaveRoom } = useOnlineRoom()
  const t = useTranslations('games.rafale')
  const tc = useTranslations('common')
  const { mode } = useAmbianceMode()
  const soft = mode === 'soft'
  const { actionError, sendAction } = useGameAction(room?.id)

  const inGame = room?.gameId === 'rafale' && room.status === 'playing'
  const view = useMemo(() => (inGame ? parseView(room?.gameStateJson) : null), [inGame, room?.gameStateJson])
  // Jamais ouvert tout seul : il cacherait une manche en cours. Le briefing d'avant partie le montre déjà.
  const tutorial = useGameTutorial('rafale', false)
  const cosmetics = useMemberCosmetics(room)
  const pawns = useOnlineTablePawns(view?.players ?? NOBODY, room?.members ?? NOBODY)
  const seats = useMemo(() => rafaleTableSeats(view?.players ?? NOBODY, pawns), [view?.players, pawns])

  const { serverNow, offsetMs } = useServerNow(view?.at ?? null)

  /** Dernière manche jouée ici ; une nouvelle partie recommence à la première. */
  const played = useRef(-1)
  const phase = view?.phase ?? null
  useEffect(() => {
    if (phase === 'ready' || phase === 'finished') played.current = -1
  }, [phase])

  /** Ce que la table attend en ce moment : un envoi qui traîne s'arrête avec elle. */
  const openKey = useRef<string | null>(null)
  const phaseKey = view?.phaseKey ?? null
  useEffect(() => {
    openKey.current = phaseKey
    return () => {
      openKey.current = null
    }
  }, [phaseKey])
  const post = useCallback(
    async (body: Record<string, unknown>, afterMs: number) => {
      const key = openKey.current
      if (afterMs > 0) await wait(afterMs)
      await insist({ send: () => sendAction(body), open: () => key !== null && openKey.current === key, wait })
    },
    [sendAction]
  )
  const rank = Math.max(0, seats.findIndex((seat) => seat.id === user?.id))
  const onMeasure = useCallback(
    (index: number, measure: RafaleMeasure, afterMs: number) => void post({ action: 'measure', index, measure }, afterMs + rank * SEND_GAP_MS),
    [post, rank]
  )
  const onPass = useCallback((index: number, pass: PotatoPass) => void post({ action: 'pass', index, ...pass }, 0), [post])

  const live = Boolean(view && user && room && view.phase !== 'finished')
  useAdvanceTick({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: live,
    advance: view && view.phaseEndsAt !== null ? { phaseKey: view.phaseKey, dueAt: view.phaseEndsAt + offsetMs } : null,
  })
  // Les bots jouent au serveur, à la fin de chaque manche : seuls les départs sont à surveiller.
  useBotReferee({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: live,
    replaceLeft: Boolean(view?.players.some((p) => !p.isBot && p.leftAt)),
  })

  if (!inGame) {
    return (
      <>
        {/* Sa place est prise avant de savoir s'il a une table : le salon ne saute pas sous le doigt. */}
        {!room && (
          <div className={cn('mx-auto w-full max-w-lg px-4 pt-4', !roomResolved && 'invisible')}>
            <OtherWay title={t('solo.title')} text={t('online.soloHint')} cta={t('online.soloCta')} onClick={onSolo} />
          </div>
        )}
        <GameOnlineLobby gameId="rafale" />
      </>
    )
  }

  if (!view || !user || !room) {
    return (
      <div role="status" className="flex flex-1 items-center justify-center p-6">
        <Loader2 aria-hidden className="h-8 w-8 text-gold motion-safe:animate-spin" />
        <span className="sr-only">{tc('loading')}</span>
      </div>
    )
  }

  if (view.phase === 'finished') {
    return (
      <RafaleEnd view={view} seats={seats} userId={user.id} soft={soft} cosmetics={cosmetics} onRematch={voteRematch} onLeave={leaveRoom} />
    )
  }

  return (
    <>
      <RafaleTable
        view={view}
        seats={seats}
        userId={user.id}
        soft={soft}
        played={played}
        serverNow={serverNow}
        error={actionError}
        onMeasure={onMeasure}
        onPass={onPass}
        onRules={tutorial.reopen}
      />
      {tutorial.open && <GameTutorialModal gameId="rafale" onClose={tutorial.close} />}
    </>
  )
}
