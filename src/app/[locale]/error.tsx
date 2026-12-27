'use client'

import { useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { RotateCcw } from 'lucide-react'
import { PageTitle } from '@/components/layout/PageTitle'
import { Button, buttonVariants } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { reportClientError } from '@/lib/client-error-report'
import { isStaleBundleError } from '@/lib/stale-bundle'

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const t = useTranslations('errors.page')

  useEffect(() => {
    console.error(t('logPrefix'), error)
    // En plus de la console : le plantage remonte au serveur (Supervision),
    // avec le digest affiché au joueur. Déclaré AVANT l'effet de rechargement
    // ci-dessous : sur un chunk périmé, le rapport part (sendBeacon survit au
    // rechargement) et dit à l'exploitant combien de joueurs un déploiement a
    // coupés.
    reportClientError(error, { digest: error?.digest })
  }, [error, t])

  // Version périmée après un redéploiement (fichier JS/CSS disparu, ou module
  // ancien resté en mémoire, voir isStaleBundleError). Un rechargement suffit
  // — on le fait automatiquement, avec une garde sessionStorage pour ne
  // jamais boucler si l'erreur persiste. Un morceau qui n'a fait que rater
  // son téléchargement n'arrive ici qu'après deux nouvelles tentatives
  // (src/lib/chunk-load-retry.ts).
  useEffect(() => {
    if (!isStaleBundleError(error)) return
    // Sans réseau (jeux locaux servis par le service worker) : recharger ne
    // ramènera pas le fichier manquant — on laisse l'écran, avec sa sortie
    // vers les jeux, plutôt qu'un rechargement qui clignote pour rien.
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return
    try {
      const KEY = 'lp-chunk-reload-at'
      const last = Number(window.sessionStorage.getItem(KEY) ?? 0)
      if (Date.now() - last < 30_000) return // déjà tenté : on laisse l'écran s'afficher
      window.sessionStorage.setItem(KEY, String(Date.now()))
    } catch {
      return
    }
    window.location.reload()
  }, [error])

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-lg flex-1 flex-col justify-center px-4 py-12 text-ink">
      <PageTitle size="long" title={t('title')} lead={t('description')} />

      <div className="mt-7 space-y-2.5">
        <Button type="button" variant="primary" size="page" onClick={reset} className="w-full gap-3">
          <RotateCcw aria-hidden className="h-7 w-7" strokeWidth={2.6} />
          {t('retry')}
        </Button>
        <div className="grid grid-cols-2 gap-2.5">
          <Link href="/" className={buttonVariants({ variant: 'quiet', size: 'game' })}>
            {t('home')}
          </Link>
          <Link href="/jeux" className={buttonVariants({ variant: 'quiet', size: 'game' })}>
            {t('games')}
          </Link>
        </div>
      </div>

      <div className="mt-8 border-t-2 border-dashed border-line/40 pt-5">
        <h2 className="font-poster text-[26px] leading-none">{t('tipsTitle')}</h2>
        <ul className="mt-2 list-disc space-y-1 pl-6 text-base font-medium marker:text-pop">
          <li>{t('tipRefresh')}</li>
          <li>{t('tipCache')}</li>
          <li>{t('tipConnection')}</li>
        </ul>
        {error?.digest ? <p className="mt-4 text-sm font-medium text-ink/75">{t('digest', { digest: error.digest })}</p> : null}
      </div>
    </main>
  )
}
