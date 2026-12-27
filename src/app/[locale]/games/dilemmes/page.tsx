"use client"

import dynamic from 'next/dynamic'
import { useTranslations } from 'next-intl'
import { useAuth } from '@/components/providers/AuthProvider'
import { OnlineGameSkeleton } from '@/components/online/OnlineGameSkeleton'
import { OnlineGameStage } from '@/components/online/OnlineGameStage'
import { GameShowcase } from '@/components/online/GameShowcase'
import { Button } from '@/components/ui/button'
import { TryBotsGate } from '@/components/online/TryBotsGate'

// Composant en ligne chargé À LA DEMANDE : le visiteur qui ne voit que la
// vitrine « essayer avec des bots » n'a pas à télécharger le lobby, le
// briefing et la bibliothèque d'animation. Pas de `ssr: false` : le squelette
// (en-tête indexable) reste dans le HTML, et tient aussi la place du morceau.
const DilemmesOnline = dynamic(
  () => import('@/components/online/DilemmesOnline').then((m) => m.DilemmesOnline),
  { loading: () => <OnlineGameSkeleton gameId="dilemmes" /> }
)

/**
 * Dilemmes — jeu EN LIGNE uniquement : les votes restent secrets jusqu'à la
 * révélation simultanée, impossible en passe-et-joue.
 */
export default function DilemmesPage() {
  const t = useTranslations('games.dilemmes.page')
  const { user, loading, setPlayMode } = useAuth()

  if (loading) {
    // Même vitrine que hors salle, bouton principal désactivé : le HTML rendu
    // au build — celui que lit Googlebot — est déjà ce que le visiteur verra.
    return <GameShowcase gameId="dilemmes" note={t('onlineOnly')} pending />
  }

  if (user?.playMode === 'online') {
    return (
      <OnlineGameStage>
        <DilemmesOnline />
      </OnlineGameStage>
    )
  }

  return (
    <GameShowcase gameId="dilemmes" note={t('onlineOnly')}>
      {user ? (
        <Button variant="primary" size="page" className="w-full" onClick={() => { void setPlayMode('online') }}>
          {t('switchOnline')}
        </Button>
      ) : (
        <TryBotsGate gameId="dilemmes" />
      )}
    </GameShowcase>
  )
}
