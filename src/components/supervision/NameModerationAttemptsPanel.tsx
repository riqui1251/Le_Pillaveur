'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { UserSearch } from 'lucide-react'
import { SectionCard } from '@/components/supervision/SupervisionLayout'
import { PARIS_TIME_ZONE } from '@/lib/paris-time'
import { AlertTriangle } from 'lucide-react'

type AttemptRow = {
  id: string
  attemptedName: string
  reason: string
  context: string
  visitorId: string | null
  createdAt: string
  user: {
    id: string
    displayName: string | null
    email: string | null
    accountCode: string | null
    warnedAt: string | null
  } | null
}

type FlaggedUser = {
  user: {
    id: string
    displayName: string | null
    email: string | null
    accountCode: string | null
    nameModerationWarnedAt: string | null
  }
  profanityAttemptCount: number
  showWarning: boolean
}

export function NameModerationAttemptsPanel() {
  const t = useTranslations('supervision.moderation')
  const format = useFormatter()
  const [attempts, setAttempts] = useState<AttemptRow[]>([])
  const [flaggedUsers, setFlaggedUsers] = useState<FlaggedUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const tRef = useRef(t)
  tRef.current = t

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch('/api/admin/name-moderation-attempts', {
        credentials: 'include',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? tRef.current('attemptsLoadError'))
      setAttempts(data.attempts ?? [])
      setFlaggedUsers(data.flaggedUsers ?? [])
    } catch (err) {
      setError(err instanceof Error ? err.message : tRef.current('attemptsLoadError'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Langue de la Supervision et heure de Paris, comme le reste de la page
  // (toLocaleString suivait la langue ET le fuseau du navigateur).
  const formatDate = (iso: string) =>
    format.dateTime(new Date(iso), {
      dateStyle: 'short',
      timeStyle: 'short',
      timeZone: PARIS_TIME_ZONE,
    })

  return (
    <SectionCard icon={UserSearch} title={t('attemptsTitle')} description={t('attemptsDescription')} bodyClassName="space-y-6">
        {loading ? (
          <p className="text-sm text-ink/70">{t('loading')}</p>
        ) : error ? (
          <p className="text-sm text-red-400">{error}</p>
        ) : (
          <>
            {flaggedUsers.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-pop">
                  {t('flaggedUsersTitle')}
                </p>
                <div className="space-y-2">
                  {flaggedUsers.map(({ user, profanityAttemptCount }) => (
                    <div
                      key={user.id}
                      className="flex flex-wrap items-center gap-2 rounded-xl border-[1.5px] border-line bg-gold/30 px-3 py-2 text-sm text-ink"
                    >
                      <AlertTriangle className="h-4 w-4 shrink-0 text-pop" />
                      <span className="font-medium">
                        {user.displayName ?? user.email ?? user.accountCode ?? user.id}
                      </span>
                      {user.accountCode && (
                        <span className="font-mono text-xs text-ink/80">{user.accountCode}</span>
                      )}
                      <span className="text-xs text-ink/90">
                        {t('attemptCount', { count: profanityAttemptCount })}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {attempts.length === 0 ? (
              <p className="text-sm text-ink/70">{t('attemptsEmpty')}</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-line/40">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="border-b border-line/50 bg-paper text-xs text-ink/60">
                    <tr>
                      <th className="px-3 py-2">{t('attemptsColDate')}</th>
                      <th className="px-3 py-2">{t('attemptsColName')}</th>
                      <th className="px-3 py-2">{t('attemptsColUser')}</th>
                      <th className="px-3 py-2">{t('attemptsColContext')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attempts.map((row) => (
                      <tr key={row.id} className="border-b border-line/20 text-ink/90">
                        <td className="whitespace-nowrap px-3 py-2 text-xs text-ink/70">
                          {formatDate(row.createdAt)}
                        </td>
                        <td className="px-3 py-2 font-mono text-ink">{row.attemptedName}</td>
                        <td className="px-3 py-2">
                          {row.user ? (
                            <span>
                              {row.user.displayName ?? row.user.email ?? '—'}
                              {row.user.warnedAt && (
                                <AlertTriangle className="ml-1 inline h-3.5 w-3.5 text-pop" />
                              )}
                            </span>
                          ) : (
                            <span className="text-ink/60">{t('attemptsAnonymous')}</span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-xs text-ink/70">{row.context}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
    </SectionCard>
  )
}
