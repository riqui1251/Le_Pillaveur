"use client"

import { useState, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { Trash2, LogOut, UserRound, Users, Shield, Pencil, TextCursorInput, AlertTriangle, X, Globe, ChevronDown, ChevronRight, FileText, Trophy, type LucideIcon } from 'lucide-react'
import { SectionTitle } from '@/components/layout/PageTitle'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input, pageField } from '@/components/ui/input'
import { Notice } from '@/components/ui/Notice'
import { Spinner } from '@/components/ui/Spinner'
import { usePlayers } from '@/hooks/usePlayers'
import { useAuth } from '@/hooks/useAuth'
import { FriendsManager } from '@/components/friends/FriendsManager'
import { GuestUpgradeCard } from '@/components/auth/GuestUpgradeCard'
import { MyOnlineStats } from '@/components/online/MyOnlineStats'
import { RecentTables } from '@/components/online/RecentTables'
import { canAccessSupervision } from '@/lib/roles'
import { PlayerIcon } from '@/components/ui/PlayerIcon'
import { PlayerName } from '@/components/ui/PlayerName'
import { PlayerCustomizer } from '@/components/ui/PlayerCustomizer'
import { FirstStepsCard, revealElement } from '@/components/online/FirstStepsCard'
import { FridayReminderSetting } from '@/components/ui/FridayReminderSetting'
import { ACCOUNT_ROW_CLASS } from '@/components/account/account-row'
import { AccountIdentityCard } from '@/components/account/AccountSheet'
import { AccountLogoutButton } from '@/components/account/AccountLogoutButton'
import { DeleteAccountSection } from '@/components/account/DeleteAccountSection'
import { GuestExpiryNotice } from '@/components/account/GuestExpiryNotice'
import { AccountOnlineCollection, OnlineProfileEditor, useOnlineIdentity } from '@/components/account/OnlineProfileEditor'
import { AccountPawnLink } from '@/components/pawns/PawnEntryLink'
import { Player, getPlayerNameValidationError } from '@/lib/players'
import { nameValidationI18nKey } from '@/lib/name-moderation'
import { reportProfanityIfNeeded } from '@/lib/name-moderation-attempt-client'
import { getSafeStorage } from '@/lib/storage'
import { useLocalizedGames } from '@/lib/games-i18n'
import { cn } from '@/lib/utils'

/** Un titre de carte de bistrot : le libellé, les points, le chiffre. */
function StatLine({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-baseline gap-2 font-poster text-[30px] leading-[1.2]">
      <dt>{label}</dt>
      <span aria-hidden className="dots-leader" />
      <dd className="tabular-nums text-pop">{value}</dd>
    </div>
  )
}

/** Une partie du compte qui se déplie sous sa ligne. */
function AccountFold({
  icon: Icon,
  title,
  note,
  open,
  onToggle,
  children,
}: {
  icon: LucideIcon
  title: string
  note?: ReactNode
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section>
      <button type="button" onClick={onToggle} aria-expanded={open} className={ACCOUNT_ROW_CLASS}>
        <Icon className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden />
        <span className="shrink-0">{title}</span>
        <span className="min-w-0 flex-1 truncate text-right text-[15px] font-semibold text-ink/75">{note}</span>
        <ChevronDown
          className={cn('h-5 w-5 shrink-0 transition-transform', open && 'rotate-180')}
          strokeWidth={2.4}
          aria-hidden
        />
      </button>
      {children}
    </section>
  )
}

export function AccountInfo() {
  const t = useTranslations('account')
  const tCommon = useTranslations('common')
  const tNameValidation = useTranslations('common.nameValidation')
  const locale = useLocale()
  const games = useLocalizedGames()
  const gameNames = useMemo(
    () => Object.fromEntries(games.map((g) => [g.id, g.title])),
    [games]
  )
  const { user } = useAuth()
  // Les effets réseau ne dépendent que de l'identité du compte, pas de
  // l'objet `user` (nouvelle référence à chaque rafraîchissement de session).
  const userId = user?.id
  const { name: onlineDisplayName, progression, progressionLoading } = useOnlineIdentity()
  const { players, loading, removePlayer, updatePlayer, updatePlayerPreferences } = usePlayers()
  const tFriends = useTranslations('account.friends')
  const tNav = useTranslations('nav')
  const [totalGames, setTotalGames] = useState(0)
  const [totalDrinks, setTotalDrinks] = useState(0)
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [renamingPlayerId, setRenamingPlayerId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [customizingPlayer, setCustomizingPlayer] = useState<Player | null>(null)
  const [nameModerationWarning, setNameModerationWarning] = useState(false)

  const upgradeCardRef = useRef<HTMLDivElement>(null)

  const [customizingOnline, setCustomizingOnline] = useState(false)
  // Liste des joueurs locaux repliée par défaut (elle peut être très longue).
  const [showLocalPlayers, setShowLocalPlayers] = useState(false)
  const [showOnlineSection, setShowOnlineSection] = useState(false)
  const [showFriends, setShowFriends] = useState(false)

  // Ouvrir la Collection, c'est aussi déplier la section en ligne : à la
  // fermeture, le joueur voit tout de suite son aperçu avec le nouveau look.
  const openOnlineCollection = () => {
    setShowOnlineSection(true)
    setCustomizingOnline(true)
  }

  // Liens profonds (fin de partie, bannières, e-mail du rappel) :
  // ?focus=profil ouvre la Collection, ?focus=sauvegarde amène la carte de
  // pérennisation, ?focus=premiers-pas la carte Premiers pas, ?focus=rappel
  // l'interrupteur du rappel du vendredi. Lu UNE fois au montage puis
  // retiré de l'URL (sans navigation, comme replaceUrlParam en Supervision) :
  // un rechargement ou un retour arrière ne rouvrirait pas la Collection.
  // Les deux cartes ne sont dans la page qu'après le chargement des joueurs
  // (spinner avant) : la demande attend donc son tour.
  const [pendingUpgradeFocus, setPendingUpgradeFocus] = useState(false)
  const [focusFirstSteps, setFocusFirstSteps] = useState(false)
  const [pendingReminderFocus, setPendingReminderFocus] = useState(false)
  const reminderRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const url = new URL(window.location.href)
    const focus = url.searchParams.get('focus')
    if (focus === null) return
    url.searchParams.delete('focus')
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
    if (focus === 'profil') openOnlineCollection()
    else if (focus === 'sauvegarde') setPendingUpgradeFocus(true)
    else if (focus === 'premiers-pas') setFocusFirstSteps(true)
    else if (focus === 'rappel') setPendingReminderFocus(true)
  }, [])

  // Même attente que la carte de pérennisation : l'interrupteur n'est dans la
  // page qu'une fois les joueurs chargés.
  useEffect(() => {
    if (!pendingReminderFocus || loading) return
    setPendingReminderFocus(false)
    window.requestAnimationFrame(() => revealElement(reminderRef.current))
  }, [pendingReminderFocus, loading])

  useEffect(() => {
    if (!pendingUpgradeFocus || loading) return
    setPendingUpgradeFocus(false)
    // Image suivante : la carte vient d'entrer dans la mise en page.
    window.requestAnimationFrame(() => revealElement(upgradeCardRef.current))
  }, [pendingUpgradeFocus, loading])

  // Ce que mesure la carte Premiers pas et qui change sur cette page même :
  // icône, effet (Collection), statut d'invité (sauvegarde), XP. Une
  // nouvelle clé = la liste est redemandée. Null tant que la progression de
  // CETTE visite n'est pas arrivée : au chargement à froid, l'XP passait de
  // « 0 » (rien encore) à sa vraie valeur, et la carte demandait sa liste
  // deux fois — la première jetée. Une lecture échouée termine aussi
  // l'attente (la carte se contente alors de l'XP connue, ou de 0).
  const firstStepsKey = progressionLoading
    ? null
    : [
        user?.onlinePreferences?.icon ?? '',
        user?.onlinePreferences?.specialEffect ?? '',
        user?.isGuest ? 'guest' : 'member',
        progression?.xp ?? 0,
      ].join('|')

  useEffect(() => {
    if (!userId) {
      setNameModerationWarning(false)
      return
    }
    let cancelled = false
    fetch('/api/name-moderation/status', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.showWarning) {
          setNameModerationWarning(true)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [userId])

  const startRename = (player: Player) => {
    setConfirmDelete(null)
    setRenamingPlayerId(player.id)
    setRenameValue(player.name)
  }

  const cancelRename = () => {
    setRenamingPlayerId(null)
    setRenameValue('')
    setRenameError(null)
  }

  const saveRename = (playerId: string) => {
    const trimmed = renameValue.trim()
    if (!trimmed) return

    const validationError = getPlayerNameValidationError(trimmed)
    if (validationError) {
      void reportProfanityIfNeeded(trimmed, validationError, 'local_player_rename').then(
        (result) => {
          if (result?.showWarning) setNameModerationWarning(true)
        }
      )
      const key = nameValidationI18nKey(validationError)
      const messageKey =
        validationError === 'invalid_characters' ? 'invalidCharactersPlayer' : key
      setRenameError(tNameValidation(messageKey))
      return
    }

    updatePlayer(playerId, { name: trimmed })
    cancelRename()
  }

  const dismissModerationWarning = async () => {
    setNameModerationWarning(false)
    await fetch('/api/name-moderation/dismiss-warning', { method: 'POST', credentials: 'include' })
  }

  useEffect(() => {
    const storage = getSafeStorage()
    const storedGames = storage?.getItem('games') ?? null
    const gamesData = storedGames ? JSON.parse(storedGames) : []

    if (gamesData.length === 0 && players.length > 0) {
      setTotalGames(players.reduce((total, p) => total + (p.stats.gamesPlayed || 0), 0))
    } else {
      setTotalGames(gamesData.length)
    }
    setTotalDrinks(players.reduce((total, p) => total + (p.stats.totalDrinks || 0), 0))
  }, [players])

  if (loading) {
    return (
      <>
        <Spinner label={tCommon('loading')} className="py-20" />
        <PlayerCustomizer
          player={customizingPlayer}
          open={customizingPlayer !== null}
          onOpenChange={(open) => { if (!open) setCustomizingPlayer(null) }}
          onSave={updatePlayerPreferences}
        />
      </>
    )
  }

  return (
    <div className="space-y-7">
      <div className="space-y-2.5">
        <AccountIdentityCard nameAs="h1" />
        <div className="grid grid-flow-col gap-2.5 [grid-auto-columns:minmax(0,1fr)]">
          {user && canAccessSupervision(user.role) && (
            <Link href="/supervision" className={buttonVariants({ variant: 'quiet', size: 'game', className: 'gap-2' })}>
              <Shield className="h-5 w-5" strokeWidth={2.4} aria-hidden />
              {t('supervision')}
            </Link>
          )}
          <AccountLogoutButton
            saveTargetRef={upgradeCardRef}
            className={buttonVariants({ variant: 'quiet', size: 'game', className: 'gap-2' })}
          >
            <LogOut className="h-5 w-5" strokeWidth={2.4} aria-hidden />
            {t('logout')}
          </AccountLogoutButton>
        </div>
      </div>

      {user?.isGuest && <GuestExpiryNotice />}

      {/* Cible de « Sauvegarder mon compte » (confirmation de déconnexion).
          `empty:hidden` : la carte ne rend rien pour un compte déjà
          enregistré, l'enveloppe vide ne doit pas creuser d'espace. */}
      <div ref={upgradeCardRef} tabIndex={-1} className="scroll-mt-28 outline-none empty:hidden">
        <GuestUpgradeCard />
      </div>

      {/* Visible sans rien déplier : c'est le guide du nouveau venu. La carte
          se masque d'elle-même (sans compte, tout fait, « Masquer »). */}
      <FirstStepsCard
        refreshKey={firstStepsKey}
        onCustomize={openOnlineCollection}
        onSave={() => revealElement(upgradeCardRef.current)}
        focusOnReady={focusFirstSteps}
      />

      {nameModerationWarning && (
        <Notice role="alert" icon={AlertTriangle} className="items-start font-semibold">
          <div className="flex gap-2">
            <p className="flex-1">{t('nameModerationWarning')}</p>
            <button
              type="button"
              onClick={() => { void dismissModerationWarning() }}
              aria-label={tCommon('close')}
              className="touch-target grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors hover:bg-coal/10 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-coal"
            >
              <X className="h-5 w-5" strokeWidth={2.6} aria-hidden />
            </button>
          </div>
        </Notice>
      )}

      <div className="space-y-2.5">
        <AccountFold
          icon={Globe}
          title={t('onlineSection.title')}
          note={progression ? t('progression.level', { level: progression.level }) : onlineDisplayName}
          open={showOnlineSection}
          onToggle={() => setShowOnlineSection((v) => !v)}
        >
          <div className={cn('space-y-6 px-1 pb-4 pt-5', !showOnlineSection && 'hidden')}>
            {progression && (
              <div>
                <div className="flex items-baseline justify-between gap-3">
                  <p className="font-poster text-[40px] leading-none text-pop">
                    {t('progression.level', { level: progression.level })}
                  </p>
                  <span className="shrink-0 font-poster text-2xl leading-none tabular-nums">
                    {t('progression.totalXp', { xp: progression.xp })}
                  </span>
                </div>
                <div className="mt-2.5 h-5 overflow-hidden rounded-full border-[2.5px] border-line bg-sheet">
                  <div
                    className={cn('h-full bg-gold transition-all', progression.current > 0 && 'border-r-[2.5px] border-line')}
                    style={{
                      width: `${Math.min(100, Math.round((progression.current / Math.max(1, progression.required)) * 100))}%`,
                    }}
                  />
                </div>
                <p className="mt-1.5 text-[15px] font-bold tabular-nums">
                  {t('progression.xpToNext', {
                    current: progression.current,
                    required: progression.required,
                  })}
                </p>
                <p className="mt-0.5 text-sm font-medium leading-snug text-ink/80">{t('progression.hint')}</p>
              </div>
            )}

            <OnlineProfileEditor onCustomize={() => setCustomizingOnline(true)} />

            <RecentTables />

            <MyOnlineStats />
          </div>
        </AccountFold>

        {/* Liste repliable : elle peut compter des dizaines de joueurs. */}
        <AccountFold
          icon={UserRound}
          title={t('playersList.title')}
          note={players.length}
          open={showLocalPlayers}
          onToggle={() => setShowLocalPlayers((v) => !v)}
        >
          {showLocalPlayers && (
            <div className="px-1 pb-4 pt-3">
              {players.length === 0 ? (
                <p className="text-base font-medium">{t('playersList.empty')}</p>
              ) : (
                <ul>
                  {players.map((player) => {
                    const isConfirming = confirmDelete === player.id
                    const isRenaming = renamingPlayerId === player.id
                    return (
                      <li
                        key={player.id}
                        className="border-t-2 border-dashed border-line/40 py-2.5 first:border-t-0"
                      >
                        {isRenaming ? (
                          <div className="space-y-2">
                            <Input
                              type="text"
                              value={renameValue}
                              onChange={(e) => {
                                setRenameValue(e.target.value)
                                if (renameError) setRenameError(null)
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') saveRename(player.id)
                                if (e.key === 'Escape') cancelRename()
                              }}
                              placeholder={t('playersList.renamePlaceholder')}
                              aria-label={t('playersList.rename')}
                              className={pageField}
                              autoFocus
                              maxLength={40}
                              aria-invalid={renameError ? true : undefined}
                            />
                            {renameError && <Notice tone="error" role="alert">{renameError}</Notice>}
                            <div className="grid grid-cols-2 gap-2">
                              <Button
                                type="button"
                                variant="primary"
                                size="game"
                                onClick={() => saveRename(player.id)}
                                disabled={!renameValue.trim()}
                              >
                                {tCommon('save')}
                              </Button>
                              <Button type="button" variant="quiet" size="game" onClick={cancelRename}>
                                {tCommon('cancel')}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center gap-3">
                            <PlayerIcon player={player} size="md" className="h-11 w-11 shrink-0 text-2xl" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-[17px] font-bold leading-tight">
                                <PlayerName player={player} />
                              </p>
                              <p className="mt-0.5 flex flex-wrap gap-x-2.5 text-sm font-medium leading-snug text-ink/80">
                                <span>{t('playersList.gamesPlayed', { count: player.stats.gamesPlayed })}</span>
                                <span>{t('playersList.wins', { count: player.stats.wins })}</span>
                                {player.stats.favoriteGame && (
                                  <span>{gameNames[player.stats.favoriteGame] ?? player.stats.favoriteGame}</span>
                                )}
                                {player.stats.lastPlayed ? (
                                  <span>{new Date(player.stats.lastPlayed).toLocaleDateString(locale)}</span>
                                ) : null}
                              </p>
                            </div>
                            {isConfirming ? (
                              <div className="flex shrink-0 flex-col gap-1.5">
                                <Button
                                  variant="destructive"
                                  onClick={() => { removePlayer(player.id); setConfirmDelete(null) }}
                                >
                                  {t('playersList.confirmDelete')}
                                </Button>
                                <Button variant="outline" onClick={() => setConfirmDelete(null)}>
                                  {tCommon('cancel')}
                                </Button>
                              </div>
                            ) : (
                              <div className="flex shrink-0 items-center gap-2">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="touch-target"
                                  onClick={() => startRename(player)}
                                  title={t('playersList.rename')}
                                >
                                  <TextCursorInput className="h-5 w-5" strokeWidth={2.2} />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="touch-target"
                                  onClick={() => setCustomizingPlayer(player)}
                                  title={t('playersList.customize')}
                                >
                                  <Pencil className="h-5 w-5" strokeWidth={2.2} />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="touch-target"
                                  onClick={() => setConfirmDelete(player.id)}
                                  title={tFriends('remove')}
                                >
                                  <Trash2 className="h-5 w-5" strokeWidth={2.2} />
                                </Button>
                              </div>
                            )}
                          </div>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )}
        </AccountFold>

        <AccountFold
          icon={Users}
          title={tFriends('title')}
          open={showFriends}
          onToggle={() => setShowFriends((v) => !v)}
        >
          <div className={cn('px-1 pb-4 pt-4', !showFriends && 'hidden')}>
            <FriendsManager />
          </div>
        </AccountFold>

        {/* Rappel « On remet ça ? » du vendredi : un compte avec adresse
            seulement (un invité n'a nulle part où le recevoir). Cible du lien
            ?focus=rappel (carte de fin de partie, e-mail du rappel). */}
        {user?.email && !user.isGuest && (
          <section ref={reminderRef} tabIndex={-1} className="scroll-mt-28 outline-none">
            <FridayReminderSetting />
          </section>
        )}
      </div>

      <section>
        <SectionTitle className="mb-1">{t('localSection.title')}</SectionTitle>
        <dl>
          <StatLine label={t('stats.players')} value={players.length} />
          <StatLine label={t('stats.games')} value={totalGames} />
          <StatLine label={t('stats.sips')} value={totalDrinks} />
        </dl>
        <p className="mt-2 text-[15px] font-medium leading-snug text-ink/80">{t('sync')}</p>
      </section>

      <PlayerCustomizer
        player={customizingPlayer}
        open={customizingPlayer !== null}
        onOpenChange={(open) => { if (!open) setCustomizingPlayer(null) }}
        onSave={updatePlayerPreferences}
      />

      <AccountOnlineCollection open={customizingOnline} onOpenChange={setCustomizingOnline} />

      {/* Mêmes gabarits que les lignes qui se déplient : la flèche › dit
          « ça ouvre un autre écran ». */}
      <section className="space-y-2.5">
        <AccountPawnLink />
        <Link href="/achievements" className={ACCOUNT_ROW_CLASS}>
          <Trophy className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden />
          {tNav('pages.achievements.title')}
          <ChevronRight className="ml-auto h-5 w-5 shrink-0" strokeWidth={2.4} aria-hidden />
        </Link>
        <Link href="/legal/cgu" className={ACCOUNT_ROW_CLASS}>
          <FileText className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden />
          <span className="min-w-0">{tNav('legal.cgu')} &amp; {tNav('legal.confidentialite')}</span>
          <ChevronRight className="ml-auto h-5 w-5 shrink-0" strokeWidth={2.4} aria-hidden />
        </Link>
        {/* Zone de danger : suppression du compte (droit à l'effacement). */}
        <DeleteAccountSection />
      </section>
    </div>
  )
}
