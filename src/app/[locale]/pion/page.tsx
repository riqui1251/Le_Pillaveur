"use client"

import { Suspense, useCallback, useMemo, type ReactNode } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { HubShell } from '@/components/hub/HubShell'
import { AccountPawnEditor, PawnLoading as Loading } from '@/components/pawns/AccountPawnEditor'
import { PawnEditor } from '@/components/pawns/PawnEditor'
import { PawnCoaster } from '@/components/pawns/PawnCoaster'
import { localStartLook, pawnTotalCount, pawnUnlockContext } from '@/components/pawns/pawn-screen'
import { PageTitle, SectionTitle } from '@/components/layout/PageTitle'
import { buttonVariants } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import { useAuth } from '@/hooks/useAuth'
import { useLocalPawnUnlocks } from '@/hooks/useLocalPawnUnlocks'
import { useOnlineProgression } from '@/hooks/useOnlineProgression'
import { usePlayers } from '@/hooks/usePlayers'
import { Link, useRouter } from '@/i18n/navigation'
import type { PawnLook } from '@/lib/pawns/look'
import { getColorFromClass } from '@/lib/playerUtils'
import type { Player } from '@/lib/players'

/**
 * « Mon pion » : le pion qui représente le joueur sur les plateaux.
 * - `?joueur=<id>` : le pion d'un joueur local (pièces gratuites, rangé dans
 *   ses préférences sur l'appareil) ; `?joueur=` vide : choisir le joueur ;
 * - sinon, compte connecté : son pion, pièces selon sa progression ;
 * - sinon : choisir un joueur local, avec l'invitation à se connecter.
 */
export default function PionPage() {
  const t = useTranslations('pawns')
  return (
    <HubShell title={t('title')} subtitle={t('entry.accountHint')} compact>
      {/* useSearchParams réclame sa frontière Suspense pour le rendu statique. */}
      <Suspense fallback={<Loading />}>
        <PionContent />
      </Suspense>
    </HubShell>
  )
}

function PionContent() {
  const searchParams = useSearchParams()
  const playerId = searchParams.get('joueur')
  const { user, loading } = useAuth()
  const { players, loading: playersLoading, updatePlayerPreferences } = usePlayers()
  const router = useRouter()

  const back = useCallback(
    (fallback: string) => {
      if (window.history.length > 1) router.back()
      else router.push(fallback)
    },
    [router]
  )

  if (playerId !== null) {
    if (playersLoading) return <Loading />
    if (playerId === '') return <LocalPicker players={players} showLogin={!loading && !user} />
    const player = players.find((p) => p.id === playerId)
    if (!player) return <LocalPicker players={players} notFound showLogin={!loading && !user} />
    return (
      <EditorSheet>
        <LocalPawnEditor
          key={player.id}
          player={player}
          onSave={(look) => {
            updatePlayerPreferences(player.id, { pawn: look })
            return true
          }}
          onBack={() => back('/joueurs')}
        />
      </EditorSheet>
    )
  }

  if (loading) return <Loading />
  if (user) {
    return (
      <EditorSheet>
        <AccountPawnEditor key={user.id} user={user} onBack={() => back('/compte')} />
      </EditorSheet>
    )
  }
  if (playersLoading) return <Loading />
  return <LocalPicker players={players} showLogin />
}

/** Rend la marge basse de la page : la barre d'enregistrement finit au bord de l'écran. */
function EditorSheet({ children }: { children: ReactNode }) {
  return <div className="-mb-16">{children}</div>
}

function LocalPawnEditor({
  player,
  onSave,
  onBack,
}: {
  player: Player
  onSave: (look: PawnLook) => boolean
  onBack: () => void
}) {
  const t = useTranslations('pawns')
  // Un joueur local porte les pièces du compte connecté sur l'appareil ; sans compte, les pièces de base.
  const { user, loading: authLoading } = useAuth()
  const { progression, loading: progressionLoading } = useOnlineProgression()
  const ctx = useMemo(() => (user && progression ? pawnUnlockContext(user.role, progression) : null), [user, progression])
  if (authLoading || (user && progressionLoading && !progression)) return <Loading />
  const total = pawnTotalCount(ctx)
  return (
    <PawnEditor
      ctx={ctx}
      initialLook={localStartLook(player.preferences, player.id, ctx ?? 'free')}
      stored={player.preferences?.pawn !== undefined}
      subtitle={t('subtitle.local', { name: player.name, unlocked: total.unlocked, total: total.total })}
      chip={t('chip.local')}
      notice={
        <Link
          href={{ pathname: '/pion', query: { joueur: '' } }}
          className="inline-flex min-h-[40px] items-center text-[15px] font-bold underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line"
        >
          {t('local.otherPlayer')}
        </Link>
      }
      onBack={onBack}
      onSave={onSave}
      savedMessage={t('toast.savedLocal', { name: player.name })}
    />
  )
}

/** Sans compte ni joueur désigné : choisir un joueur local, et l'invitation à se connecter. */
function LocalPicker({ players, notFound = false, showLogin }: { players: Player[]; notFound?: boolean; showLogin: boolean }) {
  const t = useTranslations('pawns')
  const unlocks = useLocalPawnUnlocks()
  return (
    <div className="mx-auto w-full max-w-lg space-y-7 pt-2 sm:pt-4">
      <PageTitle title={t('title')} />
      {notFound && <Notice tone="error" role="alert">{t('local.notFound')}</Notice>}

      <section aria-labelledby="pion-pick-title">
        <SectionTitle id="pion-pick-title">{t('local.pickTitle')}</SectionTitle>
        <p className="mt-2 text-base font-medium leading-snug">{t('local.pickHint')}</p>
        {players.length === 0 ? (
          <div className="mt-4 space-y-3">
            <p className="text-base font-bold leading-snug">{t('local.none')}</p>
            <Link href="/joueurs" className={buttonVariants({ variant: 'quiet', size: 'gameLg' })}>
              {t('local.addPlayers')}
            </Link>
          </div>
        ) : (
          <ul className="mt-4 grid grid-cols-3 gap-x-2.5 gap-y-4 sm:grid-cols-4">
            {players.map((player) => (
              <li key={player.id} className="min-w-0">
                <Link
                  href={{ pathname: '/pion', query: { joueur: player.id } }}
                  className="block rounded-3xl focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus"
                >
                  <PawnCoaster
                    look={localStartLook(player.preferences, player.id, unlocks)}
                    name={player.name}
                    color={getColorFromClass(player.preferences.color)}
                    tick={false}
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {showLogin && (
        <section
          className="rounded-[18px] border-[2.5px] border-line bg-gold p-4 text-coal sm:p-5"
          aria-labelledby="pion-login-title"
        >
          <h2 id="pion-login-title" className="text-balance font-poster text-[32px] leading-[0.95]">
            {t('local.loginTitle')}
          </h2>
          <p className="mt-2 text-base font-medium leading-snug">{t('local.loginHint')}</p>
          <Link href="/compte" className={buttonVariants({ variant: 'primary', size: 'gameLg', className: 'mt-4 w-full' })}>
            {t('local.loginCta')}
          </Link>
        </section>
      )}
    </div>
  )
}
