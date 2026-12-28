"use client"

import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { useAuth } from '@/components/providers/AuthProvider'
import { useAccountSheets } from '@/components/account/AccountSheets'
import { LocalGamePrelobby } from '@/components/game/LocalGamePrelobby'
import { GameShowcase } from '@/components/online/GameShowcase'
import { OnlineGameSkeleton } from '@/components/online/OnlineGameSkeleton'
import { OnlineGameStage } from '@/components/online/OnlineGameStage'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { playGameSound } from '@/lib/sound/game-sounds'
import { SoloLobby } from './components/solo-lobby'

const RafaleOnline = dynamic(() => import('@/components/online/RafaleOnline').then((m) => m.RafaleOnline), {
  loading: () => <OnlineGameSkeleton gameId="rafale" />,
})
type SoloGame = ComponentType<{ onExit: () => void }>
const loadSoloGame = () => import('./components/solo-game')
const LateSoloGame: SoloGame = dynamic(loadSoloGame, { loading: () => <OnlineGameSkeleton gameId="rafale" /> })

/** La série du jeudi reste ouverte à un compte en ligne : `?solo` dans l'adresse, ou pas de réseau. Null avant de le savoir. */
function useSoloChoice() {
  const [solo, setSolo] = useState<boolean | null>(null)
  useEffect(() => setSolo(new URLSearchParams(window.location.search).has('solo') || !navigator.onLine), [])
  const choose = useCallback((next: boolean) => {
    window.history.replaceState(null, '', next ? '?solo=1' : window.location.pathname)
    setSolo(next)
  }, [])
  return { solo, choose }
}

/** En local, un joueur seul : la série du jeudi. En ligne, un salon : chacun joue sur son téléphone. */
export default function RafalePage() {
  const t = useTranslations('games.rafale')
  const { user, loading, setPlayMode } = useAuth()
  const { openAuth } = useAccountSheets()
  const { room } = useOnlineRoom()
  const { solo, choose } = useSoloChoice()
  const [Game, setGame] = useState<SoloGame | null>(null)
  const online = user?.playMode === 'online'

  // Le jeu et toutes ses manches arrivent pendant qu'on lit la page : elle s'ouvre plus vite, et le départ reste immédiat.
  const soloGame = useRef(LateSoloGame)
  const alone = !loading && solo !== null && (solo || !online)
  useEffect(() => {
    if (alone) loadSoloGame().then((m) => (soloGame.current = m.default), () => {})
  }, [alone])

  if (Game) return <Game onExit={() => setGame(null)} />

  // Compte pas encore connu : la vitrine du jeu, celle que lisent les moteurs de recherche.
  if (loading || solo === null) return <GameShowcase gameId="rafale" pending />

  // Une table ouverte sur ce jeu passe devant : on y est attendu.
  if (online && (!solo || room?.gameId === 'rafale')) {
    return (
      <OnlineGameStage>
        <RafaleOnline onSolo={() => choose(true)} />
      </OnlineGameStage>
    )
  }

  const start = () => {
    // Le geste qui lance la partie ouvre aussi l'audio (iOS le refuse ensuite).
    playGameSound('step')
    setGame(() => soloGame.current)
  }
  const openTable = () => {
    choose(false)
    if (!user) openAuth({ reason: 'online', redirectTo: '/games/rafale' })
    else if (!online) void setPlayMode('online')
  }

  return (
    <LocalGamePrelobby gameId="rafale" alone onStart={start} startLabel={t('solo.start')}>
      <SoloLobby onTable={openTable} />
    </LocalGamePrelobby>
  )
}
