"use client"

import { Suspense, useCallback, useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { LogIn, UserPlus } from 'lucide-react'
import { HubShell } from '@/components/hub/HubShell'
import { PawnEditor } from '@/components/pawns/PawnEditor'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { accountStartLook, localStartLook, pawnHeaderChip, pawnTotalCount, pawnUnlockContext } from '@/components/pawns/pawn-screen'
import { Button } from '@/components/ui/button'
import { useAuth, type AuthUser } from '@/hooks/useAuth'
import { useLocalPawnUnlocks } from '@/hooks/useLocalPawnUnlocks'
import { useOnlineProgression } from '@/hooks/useOnlineProgression'
import { usePlayers } from '@/hooks/usePlayers'
import { Link, useRouter } from '@/i18n/navigation'
import { levelForXp } from '@/lib/online/cosmetics'
import { accountPawn } from '@/lib/pawns/players'
import type { PawnLook } from '@/lib/pawns/look'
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
      <LocalPawnEditor
        key={player.id}
        player={player}
        onSave={(look) => {
          updatePlayerPreferences(player.id, { pawn: look })
          return true
        }}
        onBack={() => back('/joueurs')}
      />
    )
  }

  if (loading) return <Loading />
  if (user) return <AccountPawnEditor key={user.id} user={user} onBack={() => back('/compte')} />
  if (playersLoading) return <Loading />
  return <LocalPicker players={players} showLogin />
}

function AccountPawnEditor({ user, onBack }: { user: AuthUser; onBack: () => void }) {
  const t = useTranslations('pawns')
  const { refresh } = useAuth()
  const { progression, loading } = useOnlineProgression()
  const ctx = useMemo(() => pawnUnlockContext(user.role, progression), [user.role, progression])

  if (loading && !progression) return <Loading />

  const total = pawnTotalCount(ctx)
  const chip = pawnHeaderChip(ctx)
  const save = async (look: PawnLook) => {
    try {
      const res = await fetch('/api/auth/online-preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ pawn: look }),
      })
      if (!res.ok) return false
      await refresh()
      return true
    } catch {
      return false
    }
  }

  return (
    <PawnEditor
      ctx={ctx}
      initialLook={accountStartLook(user.onlinePreferences, user.displayName, ctx)}
      stored={accountPawn(user.onlinePreferences) !== null}
      subtitle={t('subtitle.account', { level: levelForXp(ctx.xp), unlocked: total.unlocked, total: total.total })}
      chip={t(chip.key, chip.values)}
      onBack={onBack}
      onSave={save}
      savedMessage={t('toast.saved')}
    />
  )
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
        <div className="mb-2 flex justify-end">
          <Link
            href={{ pathname: '/pion', query: { joueur: '' } }}
            className="inline-flex min-h-[36px] items-center rounded-full px-2 text-xs font-semibold text-gold underline-offset-4 hover:underline"
          >
            {t('local.otherPlayer')}
          </Link>
        </div>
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
    <div className="mx-auto w-full max-w-[480px] space-y-4">
      <div className="px-1">
        <h1 className="font-display text-2xl font-extrabold text-cream">{t('title')}</h1>
        {notFound && (
          <p role="alert" className="mt-1 text-sm text-orange-300">
            {t('local.notFound')}
          </p>
        )}
      </div>

      <section className="space-y-3 rounded-[18px] border border-white/10 bg-white/[0.03] p-3.5" aria-labelledby="pion-pick-title">
        <h2 id="pion-pick-title" className="text-[15px] font-extrabold text-cream">
          {t('local.pickTitle')}
        </h2>
        <p className="text-[13px] text-cream/70">{t('local.pickHint')}</p>
        {players.length === 0 ? (
          <div className="space-y-3">
            <p className="text-sm text-cream/60">{t('local.none')}</p>
            <Button asChild variant="quiet" size="game">
              <Link href="/joueurs">
                <UserPlus className="h-4 w-4" aria-hidden />
                {t('local.addPlayers')}
              </Link>
            </Button>
          </div>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-2">
            {players.map((player) => (
              <li key={player.id}>
                <Link
                  href={{ pathname: '/pion', query: { joueur: player.id } }}
                  className="grid min-h-[44px] justify-items-center gap-1.5 rounded-[13px] border border-white/10 bg-white/[0.03] px-1.5 py-2.5 text-center transition-colors hover:border-gold/50"
                >
                  <PlayerPawn look={localStartLook(player.preferences, player.id, unlocks)} height={64} />
                  <span className="w-full truncate text-xs font-bold text-cream">{player.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {showLogin && (
        <section className="space-y-2 rounded-[18px] border border-gold/30 bg-gold/10 p-3.5" aria-labelledby="pion-login-title">
          <h2 id="pion-login-title" className="text-[15px] font-extrabold text-cream">
            {t('local.loginTitle')}
          </h2>
          <p className="text-[13px] text-cream/75">{t('local.loginHint')}</p>
          <Button asChild variant="primary" size="game">
            <Link href="/compte">
              <LogIn className="h-4 w-4" aria-hidden />
              {t('local.loginCta')}
            </Link>
          </Button>
        </section>
      )}
    </div>
  )
}

function Loading() {
  const t = useTranslations('pawns')
  return (
    <div className="flex items-center justify-center py-20" role="status" aria-label={t('loading')}>
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-amber-400/30 border-t-amber-400" />
    </div>
  )
}
