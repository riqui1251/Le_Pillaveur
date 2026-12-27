"use client"

import { Suspense, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Link, useRouter } from '@/i18n/navigation'
import { PageTitle } from '@/components/layout/PageTitle'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input, fieldLabel, pageField } from '@/components/ui/input'
import { Notice } from '@/components/ui/Notice'
import { Spinner } from '@/components/ui/Spinner'
import { apiErrorMessage } from '@/lib/api-response'

function ResetPasswordForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams?.get('token') ?? ''
  const t = useTranslations('account.reset')
  const tErrors = useTranslations('errors')
  // /api/auth/reset-password ne renvoie plus de phrase française mais un CODE
  // stable (`invalid_reset_token`, `invalid_password`) : c'est ici qu'il
  // redevient une phrase, dans la langue du visiteur.
  const tApiErrors = useTranslations('onlineLobby.errors')

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!token) {
      setError(t('invalidLink'))
      return
    }
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      setError(t('passwordRules'))
      return
    }
    if (password !== confirm) {
      setError(t('passwordMismatch'))
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(apiErrorMessage(data.code ?? data.error, tApiErrors, tErrors('generic')))
      }
      setSuccess(true)
      setTimeout(() => router.push('/compte?reset=success'), 2000)
    } catch (err) {
      setError(err instanceof Error ? err.message : tErrors('generic'))
    } finally {
      setLoading(false)
    }
  }

  if (!token) {
    return (
      <div className="space-y-3">
        <Notice tone="error" role="alert">{t('invalidLink')}</Notice>
        <Link href="/compte" className={buttonVariants({ variant: 'primary', size: 'page', className: 'w-full' })}>
          {t('backToLogin')}
        </Link>
      </div>
    )
  }

  if (success) {
    return <Notice tone="success" role="status">{t('success')}</Notice>
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label htmlFor="new-password" className={fieldLabel}>{t('newPassword')}</label>
        <Input
          id="new-password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t('passwordPlaceholder')}
          required
          minLength={8}
          className={pageField}
        />
      </div>
      <div>
        <label htmlFor="confirm-password" className={fieldLabel}>{t('confirmPassword')}</label>
        <Input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          placeholder="••••••••"
          required
          minLength={8}
          className={pageField}
        />
      </div>
      {error && <Notice tone="error" role="alert">{error}</Notice>}
      <Button
        type="submit"
        variant="primary"
        size="page"
        disabled={loading}
        className="h-auto min-h-[4rem] w-full whitespace-normal py-3"
      >
        {loading ? t('updating') : t('submit')}
      </Button>
    </form>
  )
}

export default function ResetPasswordPage() {
  const t = useTranslations('account.reset')
  const tCommon = useTranslations('common')

  return (
    <main className="mx-auto min-h-[70vh] w-full max-w-lg px-4 pb-16 pt-6 text-ink sm:pt-10">
      <PageTitle size="long" title={t('title')} lead={t('subtitle')} className="mb-6" />
      <Suspense fallback={<Spinner label={tCommon('loading')} />}>
        <ResetPasswordForm />
      </Suspense>
    </main>
  )
}
