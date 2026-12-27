"use client"

import { useEffect, useId, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { Link } from '@/i18n/navigation'
import { Button } from '@/components/ui/button'
import { Input, fieldLabel, pageField } from '@/components/ui/input'
import { Notice } from '@/components/ui/Notice'
import { PageTitle } from '@/components/layout/PageTitle'
import { useAuth } from '@/components/providers/AuthProvider'
import { GOOGLE_CLIENT_ID, getGoogleAccountsId } from '@/lib/google-auth'
import { enterLocalPlay } from '@/lib/local-play-client'
import { isNativeGoogleAvailable } from '@/lib/native-google-login'
import { NativeGoogleButton } from '@/components/auth/NativeGoogleButton'
import { Checkbox } from '@/components/ui/checkbox'
import { validateAccountDisplayName, nameValidationI18nKey } from '@/lib/name-moderation'
import { apiErrorMessage } from '@/lib/api-response'
import { reportProfanityIfNeeded } from '@/lib/name-moderation-attempt-client'
import { readLocalAmbianceMode } from '@/lib/ambiance-mode'
import { impliesOnlineMode, safeAuthRedirect } from '@/lib/auth-redirect'
import { OAuthButtons } from '@/components/auth/OAuthButtons'
import { takeOAuthErrorFromUrl } from '@/lib/oauth'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export type AuthFormMode = 'login' | 'register'

const TEXT_LINK = 'font-bold underline decoration-line/40 decoration-2 underline-offset-4 transition-colors hover:decoration-line'

/**
 * Sans props : la page /compte. La feuille de connexion (AuthSheet) passe
 * `compact` (son en-tête porte le titre, pas de « Jouer en local »), sa
 * destination et, si elle s'est ouverte pour jouer en ligne, `intent`.
 */
export type AuthFormProps = {
  /** Chemin interne sans langue ; prime sur ?redirect=. */
  redirectTo?: string
  /** 'online' : le mode en ligne est posé après la connexion comme après l'inscription. */
  intent?: 'online'
  compact?: boolean
  initialMode?: AuthFormMode
  onModeChange?: (mode: AuthFormMode) => void
}

export function AuthForm({ redirectTo: redirectProp, intent, compact = false, initialMode, onModeChange }: AuthFormProps = {}) {
  const t = useTranslations('auth')
  const tCommon = useTranslations('common')
  // Les routes /api/auth ne renvoient plus de phrase française mais un CODE
  // stable : c'est ici qu'il redevient une phrase, dans la langue du visiteur.
  const tApiErrors = useTranslations('onlineLobby.errors')
  const locale = useLocale()
  const tNav = useTranslations('nav.legal')
  const { login, register, refresh, setPlayMode } = useAuth()
  const searchParams = useSearchParams()
  const redirectTo = safeAuthRedirect(redirectProp ?? searchParams?.get('redirect') ?? null)
  const fieldId = useId()

  // Navigation DOCUMENT (pas SPA) après établissement de session : le cache
  // de préchargement du routeur peut contenir la redirection « pas de
  // session » mémorisée AVANT l'auth (préchargée depuis /jeux, invisible en
  // dev où le prefetch est coupé) — un router.push consommerait cette entrée
  // et rebondirait sur /compte malgré le cookie. Le rechargement complet
  // repart d'un routeur vierge et le middleware voit la session fraîche.
  const goToApp = () => {
    window.location.assign(`/${locale}${redirectTo}`)
  }

  // Sans `intent`, seulement à la création d'un compte : le mode choisi par
  // un joueur qui revient lui appartient. Avec `intent` 'online', il vient de
  // demander à jouer en ligne : la connexion le pose aussi. Un échec réseau
  // est sans gravité — la bascule de la vitrine reste là.
  const applyIntendedPlayMode = async (created: boolean) => {
    if (intent !== 'online' && !(created && impliesOnlineMode(redirectTo))) return
    try {
      await setPlayMode('online')
    } catch {
      // mode non posé : le joueur bascule lui-même, le parcours reste praticable
    }
  }

  const [mode, setMode] = useState<AuthFormMode>(initialMode ?? 'login')
  const [email, setEmail] = useState('')

  // Premier passage sur cet appareil (flag « lp-has-logged-in » jamais posé) :
  // le visiteur du funnel est un NOUVEAU — on ouvre sur l'inscription plutôt
  // que la connexion (bascule toujours possible d'un clic). En useEffect pour
  // rester SSR-safe ; le flag est posé à chaque auth réussie ci-dessous. Un
  // onglet demandé par l'appelant prime.
  useEffect(() => {
    if (initialMode) return
    try {
      if (!window.localStorage.getItem('lp-has-logged-in')) setMode('register')
    } catch {
      // stockage indisponible — on garde la connexion par défaut
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lu une fois, au montage
  }, [])

  useEffect(() => {
    onModeChange?.(mode)
  }, [mode, onModeChange])

  // Mémorise qu'une session a déjà existé sur cet appareil (voir ci-dessus).
  const rememberHasLoggedIn = () => {
    try {
      window.localStorage.setItem('lp-has-logged-in', '1')
    } catch {
      // stockage indisponible — au pire, le prochain passage rouvrira l'inscription
    }
  }
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [localLoading, setLocalLoading] = useState(false)

  const [forgotOpen, setForgotOpen] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotLoading, setForgotLoading] = useState(false)
  const [forgotMessage, setForgotMessage] = useState<string | null>(null)
  const [forgotError, setForgotError] = useState<string | null>(null)
  const [acceptedTerms, setAcceptedTerms] = useState(false)

  // Refus renvoyé par le retour Discord / Facebook (la route ne peut que
  // rediriger ici, le code dans l'URL).
  useEffect(() => {
    const code = takeOAuthErrorFromUrl('login')
    if (code) setError(tApiErrors(code))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lu une fois, au montage
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (mode === 'register' && !acceptedTerms) {
      setError(t('register.termsRequired'))
      return
    }
    if (mode === 'register') {
      const validation = validateAccountDisplayName(displayName)
      if (!validation.ok) {
        void reportProfanityIfNeeded(displayName, validation.reason, 'register')
        setError(tCommon(`nameValidation.${nameValidationI18nKey(validation.reason)}`))
        return
      }
    }
    setLoading(true)
    try {
      const err = mode === 'login'
        ? await login(email, password)
        : await register(email, password, displayName, locale)
      if (err) {
        setError(apiErrorMessage(err, tApiErrors, t('errors.generic')))
      } else {
        await applyIntendedPlayMode(mode === 'register')
        rememberHasLoggedIn()
        goToApp()
      }
    } finally {
      setLoading(false)
    }
  }

  // ── Connexion Google (Google Identity Services, flux ID token) ──
  // Le bouton officiel est rendu par le script GIS dans ce conteneur ; le
  // callback est stocké dans une ref pour éviter les fermetures périmées
  // (initialize n'est appelé qu'une fois par montage).
  const googleButtonRef = useRef<HTMLDivElement>(null)
  const googleCallbackRef = useRef<(credential: string) => void>(() => {})

  // Dans l'app mobile, Google bloque le bouton GIS (webview) : on bascule
  // sur la fenêtre Google native. Détection après montage (SSR-safe).
  const [nativeGoogle, setNativeGoogle] = useState(false)
  useEffect(() => {
    setNativeGoogle(isNativeGoogleAvailable())
  }, [])

  useEffect(() => {
    googleCallbackRef.current = async (credential: string) => {
      setError(null)
      setLoading(true)
      try {
        const res = await fetch('/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          // Ambiance de l'appareil : la route ne s'en sert que si ce clic CRÉE
          // le compte — un compte existant garde son réglage.
          body: JSON.stringify({ credential, locale, ambianceMode: readLocalAmbianceMode() }),
        })
        const data = await res.json().catch(() => null)
        if (!res.ok) {
          // `code` d'abord : le 429 du quota garde une phrase dans `error`.
          setError(apiErrorMessage(data?.code ?? data?.error, tApiErrors, t('errors.generic')))
          return
        }
        // `created` distingue l'inscription de la reconnexion : sans
        // `intent`, on ne repose le mode de jeu que pour un compte tout neuf.
        await applyIntendedPlayMode(Boolean(data?.created))
        await refresh()
        rememberHasLoggedIn()
        goToApp()
      } catch {
        setError(t('errors.generic'))
      } finally {
        setLoading(false)
      }
    }
  })

  useEffect(() => {
    if (nativeGoogle) return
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
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'pill',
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
      script.defer = true
      document.head.appendChild(script)
    }
    script.addEventListener('load', render)
    return () => {
      cancelled = true
      script?.removeEventListener('load', render)
    }
  }, [locale, nativeGoogle])

  const handleLocalPlay = async () => {
    setLocalLoading(true)
    setError(null)
    try {
      const res = await enterLocalPlay()
      if (!res.ok) throw new Error(t('localPlay.errorActivate'))
      goToApp()
    } catch {
      setError(t('localPlay.errorRetry'))
    } finally {
      setLocalLoading(false)
    }
  }

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setForgotError(null)
    setForgotMessage(null)
    setForgotLoading(true)
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: forgotEmail.trim().toLowerCase() }),
      })
      if (res.status >= 500) {
        setForgotError(t('errors.serviceUnavailable'))
        return
      }
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        setForgotError(apiErrorMessage(data?.code ?? data?.error, tApiErrors, t('errors.generic')))
        return
      }
      setForgotMessage(t('forgot.success'))
    } catch {
      setForgotError(t('errors.network'))
    } finally {
      setForgotLoading(false)
    }
  }

  const switchMode = (tab: AuthFormMode) => {
    setMode(tab)
    setError(null)
  }

  const tabs = (
    <div className="grid grid-cols-2 gap-[2.5px] overflow-hidden rounded-2xl border-[2.5px] border-line bg-line">
      {(['login', 'register'] as const).map((tab) => (
        <button
          key={tab}
          type="button"
          aria-pressed={mode === tab}
          onClick={() => switchMode(tab)}
          className={cn(
            'flex h-[3.25rem] items-center justify-center px-2 font-poster text-2xl leading-none transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-[5px] focus-visible:outline-focus',
            mode === tab ? 'bg-gold text-coal' : 'bg-sheet text-ink hover:bg-paper'
          )}
        >
          {t(`${tab}.tab`)}
        </button>
      ))}
    </div>
  )

  // Google D'ABORD : c'est le chemin sans friction (zéro champ) — le
  // formulaire email reste dessous pour qui n'a pas de compte Google.
  const providers = (
    <div className="space-y-4">
      <div className="space-y-2">
        {nativeGoogle ? (
          <NativeGoogleButton
            disabled={loading}
            onCredential={(credential) => googleCallbackRef.current(credential)}
          />
        ) : (
          <div ref={googleButtonRef} className="flex min-h-[44px] justify-center" />
        )}
        <OAuthButtons
          intent="login"
          redirect={redirectTo}
          disabled={loading}
          onError={setError}
        />
      </div>
      <div className="flex items-center gap-3" aria-hidden>
        <span className="flex-1 border-t-2 border-dashed border-line/40" />
        <span className="font-poster text-xl leading-none">{t('orDivider')}</span>
        <span className="flex-1 border-t-2 border-dashed border-line/40" />
      </div>
    </div>
  )

  return (
    <div className={compact ? 'w-full space-y-5' : 'mx-auto w-full max-w-md space-y-6'}>
      {!compact && (
        <PageTitle
          size="long"
          title={mode === 'login' ? t('login.title') : t('register.title')}
          lead={mode === 'login' ? t('login.subtitle') : t('register.subtitle')}
        />
      )}

      {/* Dans la feuille, son titre dit déjà Connexion ou Inscription : les
          fournisseurs (valables pour les deux) passent devant les onglets. */}
      {compact ? (
        <>
          {providers}
          {tabs}
        </>
      ) : (
        <>
          {tabs}
          {providers}
        </>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === 'register' && (
          <div>
            <label htmlFor={`${fieldId}-name`} className={fieldLabel}>{t('register.displayNameLabel')}</label>
            <Input
              id={`${fieldId}-name`}
              autoComplete="nickname"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t('register.displayNamePlaceholder')}
              maxLength={30}
              required
              className={pageField}
            />
          </div>
        )}
        <div>
          <label htmlFor={`${fieldId}-email`} className={fieldLabel}>{t('emailLabel')}</label>
          <Input
            id={`${fieldId}-email`}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={t('emailPlaceholder')}
            required
            className={pageField}
          />
        </div>
        <div>
          <label htmlFor={`${fieldId}-password`} className={fieldLabel}>{t('passwordLabel')}</label>
          <Input
            id={`${fieldId}-password`}
            type="password"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === 'register' ? t('register.passwordPlaceholder') : t('passwordPlaceholderLogin')}
            required
            minLength={mode === 'register' ? 8 : 1}
            className={pageField}
          />
          {mode === 'login' && (
            <button
              type="button"
              onClick={() => {
                setForgotEmail(email)
                setForgotOpen(true)
                setForgotMessage(null)
                setForgotError(null)
              }}
              className={cn(TEXT_LINK, 'mt-1 inline-flex min-h-[2.75rem] items-center text-[15px]')}
            >
              {t('login.forgotPassword')}
            </button>
          )}
        </div>

        {error && <Notice tone="error" role="alert">{error}</Notice>}

        {mode === 'register' && (
          <label className="flex cursor-pointer items-start gap-3">
            <Checkbox
              checked={acceptedTerms}
              onCheckedChange={(v) => setAcceptedTerms(v === true)}
              className="h-7 w-7 rounded-lg border-[2.5px]"
            />
            <span className="pt-0.5 text-[15px] font-medium leading-snug">
              {t('register.termsPrefix')}{' '}
              <Link href="/legal/cgu" className={TEXT_LINK}>
                {tNav('cgu')}
              </Link>{' '}
              {t('register.termsAnd')}{' '}
              <Link href="/legal/confidentialite" className={TEXT_LINK}>
                {tNav('confidentialite')}
              </Link>
              {t('register.termsSuffix')}
            </span>
          </label>
        )}

        <Button
          type="submit"
          variant="primary"
          size="page"
          disabled={loading || (mode === 'register' && !acceptedTerms)}
          className="w-full"
        >
          {loading
            ? tCommon('loading')
            : mode === 'login'
              ? t('login.submit')
              : t('register.submit')}
        </Button>
      </form>

      {!compact && (
        <section className="space-y-3 border-t-2 border-dashed border-line/40 pt-5">
          <p className="text-[16px] font-semibold leading-snug">{t('localPlay.hint')}</p>
          <Button
            type="button"
            variant="quiet"
            size="gameLg"
            disabled={localLoading}
            onClick={handleLocalPlay}
            className="w-full"
          >
            {localLoading ? tCommon('loading') : t('localPlay.button')}
          </Button>
          <p className="text-sm font-medium leading-snug text-ink/80">
            {t('localPlay.termsPrefix')}{' '}
            <Link href="/legal/cgu" className={TEXT_LINK}>
              {tNav('cgu')}
            </Link>{' '}
            {t('localPlay.termsAnd')}{' '}
            <Link href="/legal/confidentialite" className={TEXT_LINK}>
              {tNav('confidentialite')}
            </Link>
            {t('localPlay.termsSuffix')}
          </p>
        </section>
      )}

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('forgot.title')}</DialogTitle>
            <DialogDescription>{t('forgot.description')}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <Input
              type="email"
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              placeholder={t('emailPlaceholder')}
              aria-label={t('emailLabel')}
              required
              className={pageField}
            />
            {forgotError && <Notice tone="error" role="alert">{forgotError}</Notice>}
            {forgotMessage && <Notice tone="success" role="status">{forgotMessage}</Notice>}
            <DialogFooter>
              <Button
                type="submit"
                variant="primary"
                size="game"
                disabled={forgotLoading || Boolean(forgotMessage)}
              >
                {forgotLoading ? tCommon('sending') : t('forgot.submit')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
