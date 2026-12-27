"use client"

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Check, Download, Share, SquarePlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { isCapacitorApp } from '@/lib/native-app'
import {
  heldInstallPrompt,
  holdInstallPrompt,
  installSurface,
  type BeforeInstallPromptEvent,
} from '@/lib/pwa-install'

/**
 * Carte « Ajouter à l'écran d'accueil » de la page /application.
 *
 * Elle ne s'affiche que quand elle a quelque chose de VRAI à proposer :
 * - Chrome, Edge, Samsung Internet… ont levé `beforeinstallprompt` → le
 *   bouton, qui rejoue l'invite native du navigateur ;
 * - Safari sur iOS → le court guide Partager → « Sur l'écran d'accueil »
 *   (Safari ne lève jamais l'événement) ;
 * - la coquille Capacitor → le mot qui dit qu'il n'y a rien à installer ;
 * - déjà en plein écran (installé) ou navigateur sans rien de tout ça →
 *   RIEN, plutôt qu'un bouton qui ne ferait rien.
 *
 * Rendu vide côté serveur et au premier rendu client : tout dépend du
 * navigateur, connu seulement après montage.
 */

type InstallState =
  /** Avant montage, ou navigateur sans proposition : rien à afficher. */
  | 'silent'
  | 'in-app'
  | 'prompt'
  | 'ios-safari'
  | 'accepted'

/*
 * L'événement part en général AVANT que la carte soit montée — sur la page
 * d'entrée, une fois par document, bien avant qu'on navigue ici. Le script
 * inline du layout de langue le retient sur `window` (INSTALL_PROMPT_CAPTURE,
 * src/lib/pwa-install.ts) ; la carte le retrouve là au montage, et écoute
 * elle-même les levées suivantes.
 */

const IOS_STEPS = [
  { key: 'iosStep1', Icon: Share },
  { key: 'iosStep2', Icon: SquarePlus },
] as const

export function InstallButton() {
  const t = useTranslations('mobileApp')
  const [state, setState] = useState<InstallState>('silent')
  const [prompting, setPrompting] = useState(false)

  useEffect(() => {
    if (isCapacitorApp()) {
      setState('in-app')
      return
    }
    const nav = window.navigator as Navigator & { standalone?: boolean }
    const surface = installSurface({
      userAgent: nav.userAgent,
      standalone: window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true,
      maxTouchPoints: nav.maxTouchPoints,
    })
    if (surface === 'installed') return
    if (surface === 'ios-safari') {
      setState('ios-safari')
      return
    }
    if (heldInstallPrompt(window)) setState('prompt')

    // Levé pendant que la carte est affichée : c'est son bouton qui propose,
    // pas le bandeau du navigateur.
    const onPrompt = (event: Event) => {
      event.preventDefault()
      holdInstallPrompt(window, event as BeforeInstallPromptEvent)
      setState('prompt')
    }
    // Installé depuis l'invite (la nôtre ou celle du navigateur) : l'icône est
    // sur l'écran d'accueil, on le dit — et l'événement retenu ne vaut plus.
    const onInstalled = () => {
      holdInstallPrompt(window, null)
      setState('accepted')
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const install = async () => {
    const event = heldInstallPrompt(window)
    if (!event || prompting) return
    setPrompting(true)
    try {
      await event.prompt()
      const { outcome } = await event.userChoice
      // Un événement ne se rejoue pas : refusé, le bouton s'efface jusqu'à ce
      // que le navigateur en lève un autre (il attend en général quelques jours).
      holdInstallPrompt(window, null)
      setState(outcome === 'accepted' ? 'accepted' : 'silent')
    } catch {
      holdInstallPrompt(window, null)
      setState('silent')
    } finally {
      setPrompting(false)
    }
  }

  if (state === 'silent') return null

  if (state === 'in-app' || state === 'accepted') {
    return (
      <p className="flex items-start gap-3 rounded-[18px] border-[2.5px] border-line bg-gold p-4 text-base font-bold leading-snug text-coal">
        <Check aria-hidden className="mt-0.5 h-6 w-6 shrink-0" strokeWidth={3} />
        {state === 'in-app' ? t('alreadyInApp') : t('install.done')}
      </p>
    )
  }

  return (
    <section className="rounded-[18px] border-[2.5px] border-line bg-gold p-4 text-coal sm:p-5">
      <h2 className="text-balance font-poster text-[34px] leading-[0.95]">{t('install.title')}</h2>
      <p className="mt-2 text-pretty text-base font-semibold leading-[1.35]">{t('install.hint')}</p>

      {state === 'prompt' ? (
        <Button
          type="button"
          variant="primary"
          size="gameLg"
          onClick={() => void install()}
          disabled={prompting}
          className="mt-4 w-full gap-2.5"
        >
          <Download aria-hidden className="h-6 w-6" strokeWidth={2.6} />
          {t('install.button')}
        </Button>
      ) : (
        // Safari iOS : pas d'invite, deux gestes à faire soi-même.
        <ol className="mt-4 space-y-3">
          {IOS_STEPS.map(({ key, Icon }, i) => (
            <li key={key} className="flex items-start gap-3 text-base font-semibold leading-[1.35]">
              <span aria-hidden className="w-5 shrink-0 text-center font-poster text-[34px] leading-[0.85]">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">{t(`install.${key}`)}</span>
              <Icon aria-hidden className="h-7 w-7 shrink-0" strokeWidth={2.3} />
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
