"use client"

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import type { CornerScreenProps, CornerStart } from '@/components/corner/CornerScreen'
import { useFreshCorner } from '@/components/corner/useFreshCorner'
import { PanelLoading } from '@/components/layout/PanelLoading'
import { onDemandPanel } from '@/components/layout/on-demand'
import { usePathname } from '@/i18n/navigation'
// Pas depuis soiree-ui : ce module lit les textes « soiree », absents du socle des autres pages.
import { scrollPageTop } from '@/lib/scroll-page-top'

/**
 * Pourquoi la feuille de connexion s'ouvre : « online » = le joueur a choisi de
 * jouer en ligne sans compte (accueil, bascule du hub). La feuille l'explique,
 * propose le compte invité et, une fois la session ouverte, pose le mode en
 * ligne avant d'envoyer vers `redirectTo`.
 */
export type AuthSheetReason = 'online'

export type AuthSheetOptions = {
  reason?: AuthSheetReason
  /** Chemin interne (sans langue) où aller une fois connecté ; par défaut, la page courante. */
  redirectTo?: string
  tab?: 'login' | 'register'
}

export type AuthSheetProps = { open: boolean; onOpenChange: (open: boolean) => void; options: AuthSheetOptions }
export type AccountSheetProps = { open: boolean; onOpenChange: (open: boolean) => void }

type AccountSheetsContext = {
  openAuth: (options?: AuthSheetOptions) => void
  openAccount: () => void
  /** Son coin (pion, nom, mur…), ou celui d'un autre joueur (`visit`). */
  openCorner: (start?: CornerStart) => void
  close: () => void
}

const Ctx = createContext<AccountSheetsContext | null>(null)

/**
 * Feuilles chargées à leur première ouverture seulement, comme les panneaux de
 * la barre (Navbar.tsx) : le fournisseur est sur toutes les pages, leur code
 * n'a pas à voyager avec chaque visite. `ssr: false` : fermées au premier rendu.
 */
const AuthSheet = onDemandPanel(
  () => dynamic<AuthSheetProps>(() => import('./AuthSheet').then((m) => m.AuthSheet), { ssr: false }),
  ({ onOpenChange }) => onOpenChange(false)
)
const AccountSheet = onDemandPanel(
  () => dynamic<AccountSheetProps>(() => import('./AccountSheet').then((m) => m.AccountSheet), { ssr: false }),
  ({ onOpenChange }) => onOpenChange(false)
)
const CornerScreen = onDemandPanel(
  () =>
    dynamic<CornerScreenProps>(() => import('@/components/corner/CornerScreen').then((m) => m.CornerScreen), {
      ssr: false,
      // Au-dessus des écrans de fin, comme le coin ; déjà en cache, il s'ouvre avant que le voile ne paraisse.
      loading: () => <PanelLoading className="z-[120] animate-[soiree-backdrop-in_.2s_ease-out_.15s_backwards]" />,
    }),
  ({ onOpenChange }) => onOpenChange(false)
)

/**
 * Ouvre la connexion, « Mon compte » ou un coin depuis n'importe quelle page
 * (barre, accueil, hub, table) : un seul écran à la fois, dont le code n'est
 * téléchargé qu'à sa première ouverture.
 *
 * Sur /compte, la page EST déjà le formulaire de connexion ou le compte : la
 * feuille monterait une seconde fois la carte invité, la suppression et
 * Google Identity Services (initialisation globale : le bouton Google de la
 * page viserait ensuite la feuille démontée). On ramène en haut de la page.
 */
export function AccountSheetsProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const onAccountPage = pathname === '/compte'
  const [open, setOpen] = useState<'auth' | 'account' | 'corner' | null>(null)
  const [authOptions, setAuthOptions] = useState<AuthSheetOptions>({})
  const [corner, setCorner] = useState<CornerStart | null>(null)

  const openAuth = useCallback((options: AuthSheetOptions = {}) => {
    if (onAccountPage) return scrollPageTop()
    setAuthOptions(options)
    setOpen('auth')
  }, [onAccountPage])
  const openAccount = useCallback(() => {
    if (onAccountPage) return scrollPageTop()
    setOpen('account')
  }, [onAccountPage])
  const openCorner = useCallback((start: CornerStart = {}) => {
    setCorner(start)
    setOpen('corner')
  }, [])
  const close = useCallback(() => setOpen(null), [])
  useFreshCorner(open === 'corner' ? corner : null, openCorner)

  const value = useMemo(() => ({ openAuth, openAccount, openCorner, close }), [openAuth, openAccount, openCorner, close])

  return (
    <Ctx.Provider value={value}>
      {children}
      <AuthSheet open={open === 'auth'} onOpenChange={(next) => setOpen(next ? 'auth' : null)} options={authOptions} />
      <AccountSheet open={open === 'account'} onOpenChange={(next) => setOpen(next ? 'account' : null)} />
      {corner && (
        <CornerScreen
          open={open === 'corner'}
          start={corner}
          onOpenChange={(next) => setOpen((now) => (next ? 'corner' : now === 'corner' ? null : now))}
          onAccount={openAccount}
        />
      )}
    </Ctx.Provider>
  )
}

export function useAccountSheets(): AccountSheetsContext {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAccountSheets doit être appelé sous AccountSheetsProvider')
  return ctx
}
