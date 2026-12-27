"use client"

import { useEffect, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input, pageField } from '@/components/ui/input'
import { Notice } from '@/components/ui/Notice'
import { useAuth } from '@/components/providers/AuthProvider'
import { apiErrorMessage } from '@/lib/api-response'
import { useOnlineProgression } from '@/hooks/useOnlineProgression'
import { GOOGLE_CLIENT_ID, getGoogleAccountsId } from '@/lib/google-auth'
import { isNativeGoogleAvailable } from '@/lib/native-google-login'
import { NativeGoogleButton } from '@/components/auth/NativeGoogleButton'
import { OAuthButtons } from '@/components/auth/OAuthButtons'
import { takeOAuthErrorFromUrl } from '@/lib/oauth'

/**
 * Pérennisation d'un compte INVITÉ depuis la page Compte : le joueur garde
 * son compte (pseudo, XP, cosmétiques, amis) et lui attache un email + mot
 * de passe OU une connexion Google — il sort ainsi de la purge automatique
 * des invités inactifs.
 */
export function GuestUpgradeCard() {
  const t = useTranslations('account.guestUpgrade')
  // La route /api/auth/guest/upgrade ne renvoie plus de phrase française mais
  // un CODE stable : c'est ici qu'il redevient une phrase, dans la langue du
  // visiteur. Sans ça, le joueur lisait « not_guest » ou « email_taken ».
  const tApiErrors = useTranslations('onlineLobby.errors')
  const locale = useLocale()
  const { user, refresh } = useAuth()
  // Le capital concret de l'invité (niveau, XP, cosmétiques) : montrer ce
  // qu'il perdrait à la purge vaut mieux qu'une intro générique.
  const { progression } = useOnlineProgression()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  // Retour de Discord / Facebook : réussite (?guestSaved=1, le compte n'est
  // déjà plus invité) ou refus (code dans l'URL).
  useEffect(() => {
    const code = takeOAuthErrorFromUrl('upgrade')
    if (code) setError(tApiErrors(code))
    const url = new URL(window.location.href)
    if (url.searchParams.get('guestSaved') === '1') {
      setSaved(true)
      url.searchParams.delete('guestSaved')
      window.history.replaceState(window.history.state, '', url.toString())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lu une fois, au montage
  }, [])

  const upgrade = async (body: Record<string, unknown>) => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch('/api/auth/guest/upgrade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        const refus = data as { error?: string; code?: string } | null
        setError(apiErrorMessage(refus?.code ?? refus?.error, tApiErrors, t('genericError')))
        return
      }
      setSaved(true)
      await refresh()
    } catch {
      setError(t('genericError'))
    } finally {
      setBusy(false)
    }
  }

  // ── Bouton Google (GIS, flux ID token) — même montage que AuthForm. ──
  // Dans l'app mobile (webview), GIS est bloqué : fenêtre Google native.
  const [nativeGoogle, setNativeGoogle] = useState(false)
  useEffect(() => {
    setNativeGoogle(isNativeGoogleAvailable())
  }, [])
  const googleButtonRef = useRef<HTMLDivElement>(null)
  const googleCallbackRef = useRef<(credential: string) => void>(() => {})
  useEffect(() => {
    googleCallbackRef.current = (credential: string) => {
      void upgrade({ credential })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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
  }, [locale, nativeGoogle])

  // La carte se gère seule : visible pour les invités, bannière de succès
  // conservée après le refresh (qui fait passer isGuest à false), invisible
  // pour les comptes déjà enregistrés.
  if (saved) {
    return (
      <Notice tone="success" icon={Check} role="status">{t('success')}</Notice>
    )
  }
  if (!user?.isGuest) return null

  return (
    <div className="rounded-[18px] border-[2.5px] border-line bg-gold p-4 text-coal sm:p-5">
      <p className="text-balance font-poster text-[32px] leading-[0.95]">{t('title')}</p>
      {progression ? (
        <>
          <p className="mt-2 text-base font-bold leading-snug tabular-nums">
            {t('capital', {
              level: progression.level,
              xp: progression.xp,
              count: progression.unlockedKeys.length,
            })}
          </p>
          <p className="mt-1 text-base font-medium leading-snug">{t('capitalRule')}</p>
        </>
      ) : (
        <p className="mt-2 text-base font-medium leading-snug">{t('intro')}</p>
      )}

      {/* Le chemin le plus COURT d'abord : un seul geste, aucun mot de passe
          à inventer sur un téléphone. Le formulaire email reste
          juste en dessous pour qui n'a pas de compte Google. */}
      <div className="mt-3 space-y-2">
        {nativeGoogle ? (
          <NativeGoogleButton
            disabled={busy}
            onCredential={(credential) => googleCallbackRef.current(credential)}
          />
        ) : (
          <div ref={googleButtonRef} className="flex min-h-[44px] justify-center" />
        )}
        <OAuthButtons intent="upgrade" disabled={busy} onError={setError} />
      </div>

      <div className="my-3 flex items-center gap-3" aria-hidden>
        <span className="flex-1 border-t-2 border-dashed border-coal/50" />
        <span className="font-poster text-xl leading-none">{t('orDivider')}</span>
        <span className="flex-1 border-t-2 border-dashed border-coal/50" />
      </div>

      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (!busy && email.trim() && password) void upgrade({ email, password, locale })
        }}
      >
        <Input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={t('emailPlaceholder')}
          disabled={busy}
          className={pageField}
        />
        <Input
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t('passwordPlaceholder')}
          disabled={busy}
          className={pageField}
        />
        {error && <Notice tone="error" role="alert" className="border-suit-red bg-sheet">{error}</Notice>}
        <Button
          type="submit"
          variant="primary"
          size="gameLg"
          disabled={busy || !email.trim() || !password}
          className="h-auto min-h-[3.5rem] w-full whitespace-normal py-2"
        >
          {t('submit')}
        </Button>
      </form>
    </div>
  )
}
