'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'

/** Ce que le joueur a demandé : ouvrir une table sur un jeu, ou s'asseoir à celle d'un autre. */
export type OnlineWish =
  | { kind: 'open'; gameId: string; /** Bots assis d'office, pour jouer seul. */ bots: number }
  | { kind: 'join'; room: { code: string } | { roomId: string } }

/** Réponse ignorée : la salle propose elle aussi ces deux gestes. */
const tellRoom = (roomId: string, what: 'settings' | 'ready', body: { botsCount: number } | { isReady: true }) =>
  fetch(`/api/online/rooms/${roomId}/${what}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(body),
  }).catch(() => null)

/**
 * D'un toucher à une place autour d'une table en ligne. Le joueur dit ce qu'il
 * veut ; l'effet avance dans l'ordre que la salle exige : passer le compte en
 * ligne, attendre de savoir s'il est déjà assis quelque part (`roomResolved` :
 * une salle créée avant cette réponse serait effacée par elle), puis ouvrir,
 * changer de jeu ou rejoindre.
 *
 * `onSeated` reçoit le jeu dont la page est à ouvrir. Il faut une session :
 * l'écran demande d'abord un prénom à qui n'en a pas.
 */
export function useOnlineEntry(onSeated: (gameId: string) => void) {
  const { user, setPlayMode } = useAuth()
  const { room, roomResolved, createRoom, joinRoom, changeGame, error: roomError } = useOnlineRoom()
  const [wish, setWish] = useState<OnlineWish | null>(null)
  /** `room` : la salle a refusé, et son message est chez elle. */
  const [refusal, setRefusal] = useState<{ from: 'room' } | { message: string } | null>(null)
  const [leaving, setLeaving] = useState(false)
  // Une étape à la fois ; `turn` relance l'effet quand elle est finie.
  const working = useRef(false)
  const [turn, setTurn] = useState(0)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (!wish || !user || working.current) return
    const online = user.playMode === 'online'
    if (online && !roomResolved) return

    /** Le jeu où l'on est assis, ou null si la salle a refusé (elle dit pourquoi). */
    const takeSeat = async (): Promise<string | null> => {
      if (wish.kind === 'join') {
        const joined = await joinRoom(wish.room)
        // Taper le code d'une table, c'est être prêt à y jouer : l'hôte n'attend pas un second geste de chacun.
        if (joined?.status === 'waiting') await tellRoom(joined.id, 'ready', { isReady: true })
        return joined?.gameId ?? null
      }
      if (!room) {
        const created = await createRoom(wish.gameId, { visibility: 'private' })
        if (created && wish.bots > 0) await tellRoom(created.id, 'settings', { botsCount: wish.bots })
        return created ? wish.gameId : null
      }
      // Déjà à une table : l'hôte la fait changer de jeu tant qu'elle attend.
      // Sinon on ne la quitte pas dans son dos, la page du jeu dit où il est assis.
      const canSwitch = room.status === 'waiting' && room.hostUserId === user.id && room.gameId !== wish.gameId
      return !canSwitch || (await changeGame(wish.gameId)) ? wish.gameId : null
    }

    const step = async () => {
      if (!online) {
        const refused = await setPlayMode('online')
        if (refused) {
          setWish(null)
          setRefusal({ message: refused })
        }
        return
      }
      const gameId = await takeSeat()
      setWish(null)
      if (!mounted.current) return
      if (!gameId) return setRefusal({ from: 'room' })
      setLeaving(true)
      onSeated(gameId)
    }

    working.current = true
    void step().finally(() => {
      working.current = false
      setTurn((count) => count + 1)
    })
  }, [wish, turn, user, room, roomResolved, setPlayMode, createRoom, joinRoom, changeGame, onSeated])

  const ask = useCallback((next: OnlineWish) => {
    setRefusal(null)
    setWish(next)
  }, [])

  return {
    /** Le vœu s'exauce : la table s'ouvre, puis sa page. */
    busy: leaving || (wish !== null && user !== null),
    refusal: refusal && ('message' in refusal ? refusal.message : roomError),
    ask,
  }
}
