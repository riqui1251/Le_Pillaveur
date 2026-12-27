"use client"

import { Suspense, useEffect, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { useAuth } from '@/hooks/useAuth'
import { AuthForm } from '@/components/auth/AuthForm'
import { AccountInfo } from '@/components/ui/AccountInfo'
import { Spinner } from '@/components/ui/Spinner'

export default function AccountPage() {
  const t = useTranslations('common')
  const { user, loading } = useAuth()
  const locale = useLocale()

  // Un utilisateur DÉJÀ connecté qui arrive avec ?redirect= (posé par le
  // middleware quand la session n'était pas encore visible) est reconduit
  // vers sa destination — sans ça, chaque rechargement le laissait bloqué
  // sur son profil. Mêmes règles de validation que safeRedirect (AuthForm).
  const [forwarding, setForwarding] = useState(false)
  useEffect(() => {
    if (loading || !user) return
    const target = new URLSearchParams(window.location.search).get('redirect')
    if (!target || !target.startsWith('/') || target.startsWith('//') || target.startsWith('/compte')) {
      return
    }
    setForwarding(true)
    window.location.replace(`/${locale}${target}`)
  }, [loading, user, locale])

  const waiting = <Spinner label={t('loading')} className="py-20" />

  return (
    <main className="container mx-auto w-full max-w-2xl px-4 pb-16 pt-6 text-ink sm:px-6 sm:pt-10">
      {loading || forwarding ? (
        waiting
      ) : !user ? (
        <Suspense fallback={waiting}>
          <AuthForm />
        </Suspense>
      ) : (
        <AccountInfo />
      )}
    </main>
  )
}
