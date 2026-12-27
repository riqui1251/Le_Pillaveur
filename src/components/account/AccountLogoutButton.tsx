"use client"

import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { revealElement } from '@/components/online/FirstStepsCard'
import { useAuth } from '@/hooks/useAuth'
import { ORPHAN_GUEST_INACTIVITY_DAYS } from './guest-retention'

/**
 * Bouton de déconnexion (son allure vient de l'appelant). Déconnexion d'un
 * INVITÉ : son cookie de session est sa seule clé (ni email, ni mot de
 * passe, ni Google). Se déconnecter le rend inaccessible pour toujours — on
 * le dit avant, avec la sortie « sauvegarder » en premier, qui mène à
 * `saveTargetRef` (l'enveloppe de la carte GuestUpgradeCard).
 */
export function AccountLogoutButton({
  className,
  children,
  ariaLabel,
  saveTargetRef,
}: {
  className?: string
  children: ReactNode
  ariaLabel?: string
  saveTargetRef: RefObject<HTMLElement | null>
}) {
  const t = useTranslations('account')
  const tCommon = useTranslations('common')
  const tAuthErrors = useTranslations('auth.errors')
  const { user, logout } = useAuth()

  const [confirmGuestLogout, setConfirmGuestLogout] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  // Posé par « Sauvegarder mon compte » : à la fermeture de la confirmation,
  // le focus va à la carte de pérennisation au lieu de revenir au bouton.
  const goToUpgradeOnCloseRef = useRef(false)

  const logoutGuestAnyway = async () => {
    setLoggingOut(true)
    setLogoutError(null)
    try {
      await logout()
      setConfirmGuestLogout(false)
    } catch {
      setLogoutError(tAuthErrors('network'))
    } finally {
      setLoggingOut(false)
    }
  }

  const onGuestLogoutCloseAutoFocus = (event: Event) => {
    if (!goToUpgradeOnCloseRef.current) return
    goToUpgradeOnCloseRef.current = false
    event.preventDefault()
    // Image suivante : le verrou de défilement de la modale est levé.
    window.requestAnimationFrame(() => revealElement(saveTargetRef.current))
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (user?.isGuest) {
            setLogoutError(null)
            setConfirmGuestLogout(true)
            return
          }
          void logout()
        }}
        aria-label={ariaLabel}
        className={className}
      >
        {children}
      </button>

      <Dialog
        open={confirmGuestLogout}
        onOpenChange={(open) => {
          if (loggingOut) return
          setConfirmGuestLogout(open)
        }}
      >
        {/* Sans la croix (cible de 16 px sur téléphone, libellé non traduit) :
            un vrai bouton Annuler la remplace. Échap reste actif hors envoi —
            le composant le bloque dès que la croix est retirée, d'où ce
            gestionnaire explicite. */}
        <DialogContent
          showCloseButton={false}
          onEscapeKeyDown={(event) => {
            if (loggingOut) event.preventDefault()
          }}
          onCloseAutoFocus={onGuestLogoutCloseAutoFocus}
        >
          <DialogHeader>
            <DialogTitle>{t('guestLogout.title')}</DialogTitle>
            <DialogDescription className="text-base font-medium leading-snug text-ink">
              {t('guestLogout.body', { days: ORPHAN_GUEST_INACTIVITY_DAYS })}
            </DialogDescription>
          </DialogHeader>
          {logoutError && (
            <Notice tone="error" role="alert">{logoutError}</Notice>
          )}
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              onClick={() => {
                goToUpgradeOnCloseRef.current = true
                setConfirmGuestLogout(false)
              }}
              disabled={loggingOut}
              variant="primary"
              size="gameLg"
              className="h-auto min-h-[3.5rem] w-full whitespace-normal py-2"
            >
              {/* Même libellé que le bouton de la carte vers laquelle il mène. */}
              {t('guestUpgrade.submit')}
            </Button>
            <Button
              type="button"
              variant="danger"
              size="game"
              onClick={() => {
                void logoutGuestAnyway()
              }}
              disabled={loggingOut}
              className="h-auto min-h-[3rem] w-full whitespace-normal py-2"
            >
              {loggingOut ? tCommon('loading') : t('guestLogout.logoutAnyway')}
            </Button>
            <DialogClose asChild>
              <Button
                type="button"
                variant="quiet"
                size="game"
                disabled={loggingOut}
                className="w-full"
              >
                {tCommon('cancel')}
              </Button>
            </DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
