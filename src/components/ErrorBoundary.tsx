"use client"

import React from 'react'
import { useTranslations } from 'next-intl'
import { Button, buttonVariants } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { reportClientError } from '@/lib/client-error-report'
import { isStaleBundleError, reloadOnStaleBundle } from '@/lib/stale-bundle'

interface Props {
  children: React.ReactNode
  fallback?: React.ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

function ErrorBoundaryFallback({
  error,
  onRetry,
}: {
  error: Error
  onRetry: () => void
}) {
  const t = useTranslations('errors.boundary')

  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-lg flex-1 flex-col justify-center p-6 text-ink">
      <h2 className="font-poster text-[46px] leading-[0.92]">{t('title')}</h2>
      <p className="mt-3 break-all font-mono text-sm text-ink/80">{error.message}</p>
      <div className="mt-6 grid gap-2.5">
        <Button variant="primary" size="page" onClick={onRetry}>
          {t('retry')}
        </Button>
        <Link href="/jeux" className={buttonVariants({ variant: 'quiet', size: 'gameLg' })}>
          {t('backToGames')}
        </Link>
      </div>
    </div>
  )
}

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo)
    // En plus de la console : le plantage remonte au serveur (Supervision).
    // Pas de digest ici, Next n'en calcule que pour ses propres écrans.
    reportClientError(error)
    reloadOnStaleBundle(error)
  }

  render() {
    if (this.state.hasError && this.state.error) {
      if (this.props.fallback) {
        return this.props.fallback
      }
      return (
        <ErrorBoundaryFallback
          error={this.state.error}
          onRetry={() => {
            // next/dynamic garde l'échec d'un morceau en mémoire : re-rendre
            // retomberait sur la même erreur, seul un rechargement en sort.
            if (isStaleBundleError(this.state.error)) window.location.reload()
            else this.setState({ hasError: false, error: null })
          }}
        />
      )
    }
    return this.props.children
  }
}
