"use client"

import { Suspense } from "react"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { Link, useRouter } from "@/i18n/navigation"
import { PlayerManager } from "@/components/PlayerManager"
import { HubShell } from "@/components/hub/HubShell"
import { useSelectedPlayers } from "@/hooks/useSelectedPlayers"
import { useAuth } from "@/hooks/useAuth"
import { useBrowserOnline } from "@/hooks/useBrowserOnline"
import { useLocalizedGame } from "@/lib/games-i18n"
import { resolveNextGame } from "@/lib/next-game-path"
import { Notice } from "@/components/ui/Notice"

export default function JoueursPage() {
  const t = useTranslations('hub.joueurs')

  return (
    <HubShell
      title={t('title')}
      subtitle={t('subtitle')}
    >
      {/* useSearchParams réclame sa propre frontière Suspense : sans elle, un
          rendu statique de la page échouerait au build. Le titre, lui, ne
          dépend pas de l'URL et reste hors du repli. */}
      <Suspense fallback={null}>
        <JoueursContent />
      </Suspense>
    </HubShell>
  )
}

function JoueursContent() {
  const t = useTranslations('hub.joueurs')
  const router = useRouter()
  const { select } = useSelectedPlayers()
  const { user, loading } = useAuth()
  const searchParams = useSearchParams()
  // Le jeu que le groupe avait choisi avant d'être envoyé ici (?next=, posé
  // par la garde des pages de jeu, l'état vide d'un jeu ou la carte du hub) :
  // on y retourne après « Commencer » au lieu de renvoyer au hub re-toucher
  // la carte. Valeur d'URL, donc filtrée : seul un jeu publié du catalogue
  // passe, tout le reste ramène au hub comme avant.
  const nextGame = resolveNextGame(searchParams.get('next'))
  // Titre localisé (et adouci en ambiance sans alcool) : « Jouer à Purple »
  // dit où l'on va, « Commencer la partie » non.
  const localizedGame = useLocalizedGame(nextGame?.id ?? '')
  const startLabel = localizedGame ? t('playGame', { game: localizedGame.title }) : undefined
  // Hors ligne, un compte connecté passe pour un visiteur (session
  // invérifiable) : pas de « créez un compte » à qui en a peut-être un — et
  // /compte n'est de toute façon pas servi sans réseau.
  const online = useBrowserOnline()

  return (
    <PlayerManager
      startLabel={startLabel}
      onPlayersSelected={(ids) => {
        select(ids)
        router.push(nextGame?.path ?? '/jeux')
      }}
      onStartOnline={() => {
        select([])
        router.push('/jeux')
      }}
      minPlayers={2}
      hideRemoveButtons
    >
      {!loading && !user && online && (
        <Notice className="font-semibold">
          <p>{t('guestPrompt')}</p>
          <Link href="/compte" className="mt-1 inline-flex min-h-[44px] items-center font-bold underline decoration-2 underline-offset-4">
            {t('guestCta')}
          </Link>
        </Notice>
      )}
    </PlayerManager>
  )
}
