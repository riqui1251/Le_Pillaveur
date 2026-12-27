"use client"

import { useEffect } from 'react'
import { useRouter } from '@/i18n/navigation'
import { useAuth } from '@/components/providers/AuthProvider'
import { Spinner } from '@/components/ui/Spinner'

/** Redirige vers le hub jeux unifié en mode en ligne. */
export default function OnlineRedirectPage() {
  const router = useRouter()
  const { user, loading, setPlayMode } = useAuth()

  useEffect(() => {
    if (loading) return
    if (!user) {
      router.replace('/compte')
      return
    }
    void (async () => {
      if (user.playMode !== 'online') {
        await setPlayMode('online')
      }
      router.replace('/jeux')
    })()
  }, [loading, user, setPlayMode, router])

  return (
    <main className="flex min-h-[70vh] items-center justify-center">
      <Spinner />
    </main>
  )
}
