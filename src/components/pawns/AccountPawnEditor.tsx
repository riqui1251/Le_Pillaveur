"use client"

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { PawnEditor } from '@/components/pawns/PawnEditor'
import { accountStartLook, pawnHeaderChip, pawnTotalCount, pawnUnlockContext } from '@/components/pawns/pawn-screen'
import { Spinner } from '@/components/ui/Spinner'
import { useAuth, type AuthUser } from '@/hooks/useAuth'
import { useOnlineProgression } from '@/hooks/useOnlineProgression'
import { levelForXp } from '@/lib/online/cosmetics'
import type { PawnLook } from '@/lib/pawns/look'
import { accountPawn } from '@/lib/pawns/players'

/** « Mon pion » d'un compte (page /pion, et salle d'attente d'une table) : pièces selon sa progression. */
export function AccountPawnEditor({ user, onBack, onSaved }: { user: AuthUser; onBack: () => void; onSaved?: () => void }) {
  const t = useTranslations('pawns')
  const { refresh } = useAuth()
  const { progression, loading } = useOnlineProgression()
  const ctx = useMemo(() => pawnUnlockContext(user.role, progression), [user.role, progression])

  if (loading && !progression) return <PawnLoading />

  const total = pawnTotalCount(ctx)
  const chip = pawnHeaderChip(ctx)
  const save = async (look: PawnLook) => {
    try {
      const res = await fetch('/api/auth/online-preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ pawn: look }),
      })
      if (!res.ok) return false
      await refresh()
      onSaved?.()
      return true
    } catch {
      return false
    }
  }

  return (
    <PawnEditor
      ctx={ctx}
      initialLook={accountStartLook(user.onlinePreferences, user.displayName, ctx)}
      stored={accountPawn(user.onlinePreferences) !== null}
      subtitle={t('subtitle.account', { level: levelForXp(ctx.xp), unlocked: total.unlocked, total: total.total })}
      chip={t(chip.key, chip.values)}
      onBack={onBack}
      onSave={save}
      savedMessage={t('toast.saved')}
    />
  )
}

export function PawnLoading() {
  const t = useTranslations('pawns')
  return <Spinner label={t('loading')} className="py-20" />
}
