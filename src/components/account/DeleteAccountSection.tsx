"use client"

import { useEffect, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { ChevronDown, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, pageField } from '@/components/ui/input'
import { Notice } from '@/components/ui/Notice'
import { NativeGoogleButton } from '@/components/auth/NativeGoogleButton'
import { OAuthButtons } from '@/components/auth/OAuthButtons'
import { useAuth } from '@/hooks/useAuth'
import { apiErrorMessage } from '@/lib/api-response'
import { GOOGLE_CLIENT_ID, getGoogleAccountsId } from '@/lib/google-auth'
import { isNativeGoogleAvailable } from '@/lib/native-google-login'
import { takeOAuthErrorFromUrl, type OAuthProvider } from '@/lib/oauth'
import { cn } from '@/lib/utils'
import { ACCOUNT_ROW_CLASS } from './account-row'
import { deleteErrorKey, parseDeleteProbe, type DeleteMethod } from './delete-account'

/**
 * Zone de danger : suppression du compte (droit à l'effacement), repliée
 * derrière sa ligne. Bouton en deux temps ; preuve exigée selon le compte
 * (mot de passe, Google ou Discord / Facebook, ou la seule session d'un
 * invité).
 */
export function DeleteAccountSection() {
  const t = useTranslations('account')
  const tCommon = useTranslations('common')
  const tApiErrors = useTranslations('onlineLobby.errors')
  const locale = useLocale()
  const { user } = useAuth()
  // Les effets réseau ne dépendent que de l'identité du compte, pas de
  // l'objet `user` (nouvelle référence à chaque rafraîchissement de session).
  const userId = user?.id

  const [open, setOpen] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteArmed, setDeleteArmed] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [deletingAccount, setDeletingAccount] = useState(false)
  // Le profil /api/auth/me ne dit pas si le compte a un mot de passe : c'est
  // la route elle-même qui répond (sonde GET), déclenchée à l'ouverture de
  // la zone de danger.
  const [deleteMethod, setDeleteMethod] = useState<DeleteMethod | null>(null)
  const [deleteProviders, setDeleteProviders] = useState<OAuthProvider[]>([])

  // Refus renvoyé par le retour Discord / Facebook d'une suppression.
  useEffect(() => {
    const code = takeOAuthErrorFromUrl('delete')
    if (!code) return
    setOpen(true)
    setDeleteError(
      code === 'founder_protected'
        ? t('deleteAccount.founderProtected')
        : apiErrorMessage(code, tApiErrors, t('deleteAccount.genericError'))
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lu une fois, au montage
  }, [])

  useEffect(() => {
    if (!open || !userId || deleteMethod) return
    let cancelled = false
    fetch('/api/auth/delete-account', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return
        const probe = parseDeleteProbe(data)
        setDeleteMethod(probe.method)
        setDeleteProviders(probe.providers)
      })
      .catch(() => {
        if (!cancelled) setDeleteMethod('password')
      })
    return () => {
      cancelled = true
    }
  }, [open, userId, deleteMethod])

  const handleDeleteAccount = async (credential?: string) => {
    setDeletingAccount(true)
    setDeleteError(null)
    try {
      const res = await fetch('/api/auth/delete-account', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credential ? { credential } : { password: deletePassword }),
      })
      if (res.ok) {
        // Compte supprimé, session invalidée côté serveur : repartir de zéro.
        window.location.href = '/'
        return
      }
      const data = await res.json().catch(() => ({}))
      setDeleteError(t(`deleteAccount.${deleteErrorKey(data?.code)}`))
      setDeleteArmed(false)
    } finally {
      setDeletingAccount(false)
    }
  }

  // ── Confirmation Google (GIS, flux ID token) — même montage que AuthForm
  // et la carte de pérennisation. Dans l'app mobile (webview), GIS est
  // bloqué : fenêtre Google native. Le bouton n'est monté qu'une fois la
  // suppression armée, donc jamais en même temps que celui de
  // GuestUpgradeCard (réservé aux invités, qui n'ont pas de compte Google).
  const [nativeGoogle, setNativeGoogle] = useState(false)
  useEffect(() => {
    setNativeGoogle(isNativeGoogleAvailable())
  }, [])
  const googleButtonRef = useRef<HTMLDivElement>(null)
  const googleCallbackRef = useRef<(credential: string) => void>(() => {})
  useEffect(() => {
    googleCallbackRef.current = (credential: string) => {
      void handleDeleteAccount(credential)
    }
  })

  const googleConfirmVisible = deleteMethod === 'google' && deleteArmed
  useEffect(() => {
    if (!googleConfirmVisible || nativeGoogle) return
    let cancelled = false
    const render = () => {
      if (cancelled) return
      const gis = getGoogleAccountsId()
      const parent = googleButtonRef.current
      if (!gis || !parent) return
      gis.initialize({
        client_id: GOOGLE_CLIENT_ID,
        callback: (response) => {
          if (response.credential) googleCallbackRef.current(response.credential)
        },
      })
      parent.innerHTML = ''
      gis.renderButton(parent, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'pill',
        // Même largeur que les boutons Discord / Facebook juste dessous.
        width: 300,
        locale,
      })
    }
    if (getGoogleAccountsId()) {
      render()
      return
    }
    const src = 'https://accounts.google.com/gsi/client'
    let script = document.querySelector<HTMLScriptElement>(`script[src="${src}"]`)
    if (!script) {
      script = document.createElement('script')
      script.src = src
      script.async = true
      document.head.appendChild(script)
    }
    script.addEventListener('load', render)
    return () => {
      cancelled = true
      script?.removeEventListener('load', render)
    }
  }, [locale, googleConfirmVisible, nativeGoogle])

  return (
    <section>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={cn(ACCOUNT_ROW_CLASS, 'text-red-300')}
      >
        <Trash2 className="h-5 w-5 shrink-0" strokeWidth={2.2} aria-hidden />
        {t('deleteAccount.title')}
        <ChevronDown
          className={cn('ml-auto h-5 w-5 shrink-0 text-ink transition-transform', open && 'rotate-180')}
          strokeWidth={2.4}
          aria-hidden
        />
      </button>
      <div className={cn('mt-2.5 space-y-3 rounded-[18px] border-[2.5px] border-red-700 bg-red-500/10 p-4', !open && 'hidden')}>
        <p className="text-base font-semibold leading-snug">{t('deleteAccount.warning')}</p>
        {/* Champ mot de passe UNIQUEMENT pour un compte qui en a un : sur un
            compte Google (ou invité) il resterait vide et bloquerait tout. */}
        {deleteMethod === 'password' && (
          <Input
            type="password"
            value={deletePassword}
            onChange={(e) => {
              setDeletePassword(e.target.value)
              setDeleteArmed(false)
              setDeleteError(null)
            }}
            placeholder={t('deleteAccount.passwordPlaceholder')}
            autoComplete="current-password"
            aria-label={t('deleteAccount.passwordPlaceholder')}
            className={pageField}
          />
        )}
        {deleteError && (
          <Notice tone="error" role="alert" className="bg-sheet">{deleteError}</Notice>
        )}
        {googleConfirmVisible ? (
          /* Compte Google armé : la confirmation EST la connexion Google
             (le jeton obtenu est posté à la place du mot de passe). */
          <div className="space-y-2">
            <p className="text-base font-medium leading-snug">
              {deleteProviders.length > 0
                ? t('deleteAccount.externalConfirmHint')
                : t('deleteAccount.googleConfirmHint')}
            </p>
            {nativeGoogle ? (
              <NativeGoogleButton
                disabled={deletingAccount}
                onCredential={(credential) => googleCallbackRef.current(credential)}
              />
            ) : (
              <div ref={googleButtonRef} className="flex min-h-[44px] justify-center" />
            )}
            {deleteProviders.length > 0 && (
              <OAuthButtons
                intent="delete"
                providers={deleteProviders}
                disabled={deletingAccount}
                onError={setDeleteError}
              />
            )}
            <Button type="button" variant="quiet" size="game" onClick={() => setDeleteArmed(false)} className="w-full">
              {tCommon('cancel')}
            </Button>
          </div>
        ) : (
          <Button
            type="button"
            variant={deleteArmed ? 'danger' : 'quiet'}
            size="game"
            onClick={() => {
              if (!deleteArmed) {
                setDeleteArmed(true)
                return
              }
              void handleDeleteAccount()
            }}
            disabled={!deleteMethod || deletingAccount || (deleteMethod === 'password' && !deletePassword)}
            className="h-auto min-h-[3rem] w-full whitespace-normal py-2"
          >
            {deletingAccount
              ? t('deleteAccount.deleting')
              : deleteArmed
                ? t('deleteAccount.confirm')
                : t('deleteAccount.button')}
          </Button>
        )}
      </div>
    </section>
  )
}
