"use client"

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { JoinByCode } from '@/components/hub/moods/JoinByCode'
import { MoodHub } from '@/components/hub/moods/MoodHub'
import { TableRecordsPanel } from '@/components/hub/SelectedPlayersBar'
import { OpenLobbiesList } from '@/components/online/OpenLobbiesList'
import { FriendInviteBanner } from '@/components/online/FriendInviteBanner'
import { FridayTableBanner } from '@/components/online/FridayTableBanner'
import { RejoinBanner } from '@/components/online/RejoinBanner'
import { RecentGamesRow } from '@/components/online/RecentGamesRow'
import { RecentLocalGamesRow } from '@/components/hub/RecentLocalGamesRow'
import { OfflineBanner } from '@/components/hub/OfflineBanner'
import { requestAgeVerification } from '@/components/legal/AgeGate'
import { TourAutoStart } from '@/components/tour/TourAutoStart'
import { useAuth } from '@/hooks/useAuth'
import { useOnlineEntry } from '@/hooks/useOnlineEntry'
import { useOpenLobbies } from '@/hooks/useOpenLobbies'
import { Link, useRouter } from '@/i18n/navigation'
import { COLLECTION_SLUGS } from '@/lib/collections'
import { getGameById } from '@/lib/games'
import { clearPendingJoin, notePendingJoin, parseRoomCode, readPendingJoin } from '@/lib/pending-join'

/**
 * Le hub est rendu UNE fois au build, sans URL : tout ce qui lit
 * useSearchParams vit dans un composant enfant sous sa propre frontière
 * Suspense (JoinDeepLink, SoloFilterFromUrl, HubViewFromUrl), au repli VIDE —
 * ces enfants ne rendent rien, ils agissent. Sans frontière, Next repassait la
 * page ENTIÈRE au navigateur — HTML vide, catalogue invisible pour Googlebot —
 * ou refusait le build. Le reste (envies, liste des jeux, bandeaux) ne dépend
 * pas de l'URL et part dans le HTML, sans attendre l'authentification.
 */
export default function GamesHubPage() {
  const tCollections = useTranslations('hub.collections')
  const router = useRouter()
  const { user, loading: authLoading } = useAuth()
  // Un compte suit ses amis et les tables ouvertes d'où qu'il joue : c'est ici
  // qu'il décide d'être chacun sur son téléphone, pas avant d'arriver.
  const tables = useOpenLobbies({ pollMs: user?.playMode === 'online' ? undefined : 15_000 })
  const online = useOnlineEntry(useCallback((gameId: string) => router.push(getGameById(gameId)?.path ?? '/jeux'), [router]))
  const join = (roomId: string) => online.ask({ kind: 'join', room: { roomId } })
  const crowded = tables.lobbies.length > 0 || tables.liveGamesTotal > 0
  // Filtre ?solo=1, remonté par SoloFilterFromUrl une fois l'URL lisible.
  const [solo, setSolo] = useState(false)
  return (
    <>
      {/* Porte d'invitation (?join=CODE) : ne rend rien avant que l'auth ait
          répondu, le repli vide du build ne change donc rien à l'écran. */}
      <Suspense fallback={null}>
        <JoinDeepLink />
      </Suspense>
      <Suspense fallback={null}>
        <SoloFilterFromUrl onChange={setSolo} />
      </Suspense>
      <TourAutoStart />
      <main className="relative">
        {/* Avant les envies, seulement ce qui presse : pas de réseau, une partie
            en cours, une invitation, la table du vendredi pendant la soirée, les
            tables ouvertes. Chacun se tait tant qu'il n'a rien à dire. */}
        <MoodHub solo={solo}>
          <OfflineBanner />
          {user && <RejoinBanner onJoin={join} joining={online.busy} />}
          {user && <FriendInviteBanner onJoin={join} joining={online.busy} />}
          <FridayTableBanner show="live" />
          {user && crowded && <OpenLobbiesList tables={tables} onJoin={join} joining={online.busy} error={online.refusal} />}
        </MoodHub>

        {/* Dessous : ce qu'on vient chercher entre deux parties. */}
        <div className="container relative mx-auto max-w-6xl space-y-6 px-4 pb-6 pt-8 sm:px-6">
          {user && !crowded && <OpenLobbiesList tables={tables} onJoin={join} joining={online.busy} error={online.refusal} />}
          {user && <RecentGamesRow />}
          {/* Après la réponse de l'auth, comme les tables en ligne : rien ne
              s'intercale dessous une fois affiché. */}
          {!authLoading && <RecentLocalGamesRow />}
          {!authLoading && <TableRecordsPanel />}
          <FridayTableBanner show="upcoming" className="mb-0" />
          {/* Une porte par intention (« jeux à boire », « à 2 »…) : des pages
              serveur indexables (/jeux/<collection>), liées d'ici pour le
              maillage — sans condition, elles partent dans le HTML. Sans
              préchargement : une page statique se précharge ENTIÈRE (≈ 30 Ko
              compressés par collection). */}
          <nav aria-label={tCollections('chipsLabel')} className="flex flex-wrap gap-2">
            {COLLECTION_SLUGS.map((slug) => (
              <Link
                key={slug}
                href={`/jeux/${slug}`}
                prefetch={false}
                className={`rounded-full border-[1.5px] border-line px-3.5 py-2 text-[13px] font-semibold text-ink/90 transition-colors hover:border-line hover:text-ink${slug === 'jeux-a-boire' ? ' drink-level' : ''}`}
              >
                {tCollections(`${slug}.chip`)}
              </Link>
            ))}
          </nav>
        </div>
      </main>
    </>
  )
}

/**
 * Funnel landing « Jouer seul avec les bots » : ?solo=1 ne garde que les jeux
 * jouables avec des bots (voir useHubGames). Ne rend RIEN : lit l'URL
 * et remonte le drapeau à la page. Par useSearchParams, pas window.location :
 * il suit les navigations client entre /jeux?solo=1 et /jeux (« tout revoir »
 * dans le bandeau du hub), qui ne remontent pas la page.
 */
function SoloFilterFromUrl({ onChange }: { onChange: (solo: boolean) => void }) {
  const searchParams = useSearchParams()
  const solo = searchParams.get('solo') === '1'
  useEffect(() => {
    onChange(solo)
  }, [solo, onChange])
  return null
}

/**
 * Lien ou QR « rejoins ma table » : ?join=CODE. Quelqu'un de connecté est assis
 * d'office ; un visiteur arrive sur « J'ai un code », le code déjà rempli : il
 * voit la table et donne son prénom. Le code attend aussi dans le navigateur,
 * pour qui passe par l'inscription avant de revenir ici.
 */
function JoinDeepLink() {
  const router = useRouter()
  const { user, loading } = useAuth()
  const brought = parseRoomCode(useSearchParams().get('join'))
  const { ask, refusal } = useOnlineEntry(useCallback((gameId: string) => router.replace(getGameById(gameId)?.path ?? '/jeux'), [router]))
  // Dernier code pris en charge : le même ne tourne pas en boucle, un second
  // lien repart. Une fois l'écran ouvert, c'est lui qui finit le travail, même
  // si la session arrive entre-temps.
  const [code, setCode] = useState<string | null>(null)
  const [screen, setScreen] = useState(false)

  useEffect(() => {
    if (loading) return
    const next = brought ?? readPendingJoin()
    if (next === code) return
    if (!next || user) {
      clearPendingJoin()
      setCode(next)
      if (next) ask({ kind: 'join', room: { code: next } })
      return
    }
    notePendingJoin(next)
    // Le portail 18+ s'affiche au-dessus de tout : l'écran attend la réponse,
    // sinon son champ prendrait la main dessous.
    let stale = false
    void requestAgeVerification().then((verified) => {
      if (stale || !verified) return
      setCode(next)
      setScreen(true)
    })
    return () => {
      stale = true
    }
  }, [brought, user, loading, code, ask])

  // Table introuvable, partie commencée : l'écran le dit, et laisse taper un autre code.
  useEffect(() => {
    if (refusal) setScreen(true)
  }, [refusal])

  return (
    <JoinByCode
      open={screen}
      code={code}
      refusal={refusal}
      onClose={() => {
        clearPendingJoin()
        setScreen(false)
        router.replace('/jeux')
      }}
    />
  )
}
