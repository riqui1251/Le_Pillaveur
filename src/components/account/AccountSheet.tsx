"use client"

// Pseudo animé, cadre et Collection : ces styles ne sont servis qu'aux
// segments qui en ont besoin (compte, jeux, TV) — la feuille s'ouvre depuis
// n'importe quelle page, ils arrivent donc avec elle.
import '@/styles/online-cosmetics.css'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronRight, LogOut, Mail, Shield, Trophy, Users } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { AmbianceModeToggle } from '@/components/auth/AmbianceModeToggle'
import { GuestUpgradeCard } from '@/components/auth/GuestUpgradeCard'
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher'
import { OnlinePlayerIcon } from '@/components/online/OnlinePlayerTag'
import { AccountPawnLink } from '@/components/pawns/PawnEntryLink'
import { FridayReminderSetting } from '@/components/ui/FridayReminderSetting'
import { PlayingCard } from '@/components/ui/PlayingCard'
import { fieldLabel } from '@/components/ui/input'
import { useAuth } from '@/hooks/useAuth'
import { canAccessSupervision } from '@/lib/roles'
import { cn } from '@/lib/utils'
import { ACCOUNT_ROW_CLASS } from './account-row'
import { AccountCodeButton } from './AccountCodeButton'
import { AccountLogoutButton } from './AccountLogoutButton'
import type { AccountSheetProps } from './AccountSheets'
import { BottomSheet } from './BottomSheet'
import { DeleteAccountSection } from './DeleteAccountSection'
import { GuestExpiryNotice } from './GuestExpiryNotice'
import { AccountOnlineCollection, OnlineProfileEditor, useOnlineIdentity } from './OnlineProfileEditor'

/**
 * « Mon compte » en feuille du bas, ouverte depuis la barre ou l'accueil :
 * l'essentiel du compte sans quitter la page. Chaque réglage s'enregistre
 * seul, comme sur /compte ; tables, amis et joueurs locaux restent sur la
 * page complète, à une ligne d'ici.
 */
export function AccountSheet({ open, onOpenChange }: AccountSheetProps) {
  const t = useTranslations('account')
  const { user, loading } = useAuth()

  // Déconnexion (ici ou dans un autre onglet) : plus rien à montrer.
  useEffect(() => {
    if (open && !loading && !user) onOpenChange(false)
  }, [open, loading, user, onOpenChange])

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      eyebrow={t('sheet.eyebrow')}
      title={t('title')}
      description={t('sheet.description')}
    >
      {user && <AccountSheetContent onNavigate={() => onOpenChange(false)} />}
    </BottomSheet>
  )
}

/** Contenu de la feuille, monté à chaque ouverture (Radix démonte le contenu fermé). */
export function AccountSheetContent({ onNavigate }: { onNavigate: () => void }) {
  const t = useTranslations('account')
  const tNav = useTranslations('nav')
  const tAmbiance = useTranslations('hub.ambianceMode')
  const { user } = useAuth()
  const [customizing, setCustomizing] = useState(false)
  const upgradeCardRef = useRef<HTMLDivElement>(null)

  if (!user) return null

  return (
    <>
      <AccountIdentityCard />

      <div className="space-y-4">
        {/* Invité : la sauvegarde du compte passe avant tout le reste, comme
            sur /compte — c'est sa seule protection contre la purge. */}
        {user.isGuest && <GuestExpiryNotice />}
        {/* Cible de « Sauvegarder mon compte » (confirmation de déconnexion
            d'un invité). `empty:hidden` : la carte ne rend rien pour un
            compte déjà enregistré, l'enveloppe vide ne doit pas creuser
            d'espace. */}
        <div ref={upgradeCardRef} tabIndex={-1} className="scroll-mt-4 outline-none empty:hidden">
          <GuestUpgradeCard />
        </div>

        <SheetGroup title={t('sheet.profileTitle')}>
          <OnlineProfileEditor variant="sheet" onCustomize={() => setCustomizing(true)} />
          <AccountPawnLink onNavigate={onNavigate} />
        </SheetGroup>

        <SheetGroup title={t('sheet.preferencesTitle')}>
          <div>
            <p className={fieldLabel}>{tAmbiance('label')}</p>
            <AmbianceModeToggle />
          </div>
          <div>
            <p className={fieldLabel}>{t('sheet.language')}</p>
            <LanguageSwitcher className="h-[50px] w-full rounded-2xl border-[2.5px] border-line bg-sheet px-4 text-base font-bold text-ink sm:h-[58px] sm:text-lg" />
          </div>
          {/* Un invité n'a nulle part où recevoir le rappel. */}
          {user.email && !user.isGuest && <FridayReminderSetting />}
        </SheetGroup>

        <div className="space-y-2.5 border-t-2 border-dashed border-line/40 pt-4">
          <Link href="/achievements" onClick={onNavigate} className={ACCOUNT_ROW_CLASS}>
            <Trophy className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden />
            {tNav('pages.achievements.title')}
            <ChevronRight className="ml-auto h-5 w-5 shrink-0" strokeWidth={2.4} aria-hidden />
          </Link>
          <Link href="/compte" onClick={onNavigate} className={ACCOUNT_ROW_CLASS}>
            <Users className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden />
            {t('sheet.fullAccount')}
            <ChevronRight className="ml-auto h-5 w-5 shrink-0" strokeWidth={2.4} aria-hidden />
          </Link>
          {canAccessSupervision(user.role) && (
            <Link href="/supervision" onClick={onNavigate} className={ACCOUNT_ROW_CLASS}>
              <Shield className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden />
              {t('supervision')}
              <ChevronRight className="ml-auto h-5 w-5 shrink-0" strokeWidth={2.4} aria-hidden />
            </Link>
          )}

          <AccountLogoutButton className={ACCOUNT_ROW_CLASS} saveTargetRef={upgradeCardRef}>
            <LogOut className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden />
            {t('logout')}
          </AccountLogoutButton>

          <DeleteAccountSection />
        </div>
      </div>

      <AccountOnlineCollection open={customizing} onOpenChange={setCustomizing} />
    </>
  )
}

/** Carte d'identité du compte : une carte à jouer, as de pique. */
export function AccountIdentityCard({ nameAs: Name = 'p' }: { nameAs?: 'p' | 'h1' }) {
  const t = useTranslations('account')
  const { user } = useAuth()
  const { cosmetics, progression } = useOnlineIdentity()
  if (!user) return null

  const caption = user.isGuest
    ? t('sheet.cardGuest')
    : progression
      ? t('sheet.cardLevel', { level: progression.level })
      : t('brand')

  return (
    <PlayingCard suit="spade" rank="A">
      <div className="flex items-center gap-3.5 px-8 py-5">
        <OnlinePlayerIcon
          cosmetics={cosmetics}
          className={cn(
            'h-14 w-14 bg-felt text-3xl',
            // Un cadre équipé porte déjà son anneau (box-shadow) : on ne le recouvre pas.
            !cosmetics.preferences.iconFrame && 'ring-[2.5px] ring-coal'
          )}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold text-suit-red">{caption}</p>
          <Name className="truncate font-poster text-[34px] leading-[1.05] text-coal" title={user.displayName}>
            {user.displayName}
          </Name>
          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-sm font-medium text-coal/80">
            {user.accountCode && (
              <AccountCodeButton
                code={user.accountCode}
                className="relative before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-['']"
              />
            )}
            {user.email ? (
              <span className="flex min-w-0 items-center gap-1.5">
                <Mail className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 break-all">{user.email}</span>
              </span>
            ) : (
              user.isGuest && <span>{t('sheet.noEmail')}</span>
            )}
          </div>
        </div>
      </div>
    </PlayingCard>
  )
}

function SheetGroup({ title, children }: { title: string; children: ReactNode }) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="space-y-3 border-t-2 border-dashed border-line/40 pt-4"
    >
      <h3 id={titleId} className="font-poster text-[30px] leading-none text-pop">
        {title}
      </h3>
      {children}
    </section>
  )
}
