'use client'

import { useCallback, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { AlertTriangle, Bot, Lock, RefreshCw } from 'lucide-react'
import { GameIconById } from '@/components/hub/GameIconById'
import { useGameTitle } from '@/components/supervision/GameCatalogPanel'
import {
  ErrorState,
  KpiPlaque,
  SectionCard,
  SegmentedControl,
  SkeletonRows,
} from '@/components/supervision/SupervisionLayout'
import type { AdminAmbientTablesResponse } from '@/app/api/admin/ambient-tables/route'
import type { AmbientSetting } from '@/lib/online/ambient-server'
import { cn } from '@/lib/utils'

/**
 * « Tables simulées » : le niveau des tables calculées que le guichet mêle aux
 * vraies parties (GET/PATCH /api/admin/ambient-tables), et ce qu'elles
 * affichent à l'instant, à côté du VRAI nombre de joueurs en ligne — ailleurs
 * sur le site, rien ne distingue le simulé du réel, il faut donc un endroit où
 * l'équipe voit la différence.
 *
 * Panneau AUTONOME : chargé à l'ouverture, rechargé à la main. Après un
 * changement de niveau, la réponse du serveur remplace l'affichage.
 */

// Recopiée (et vérifiée par `satisfies`) plutôt qu'importée : le module du
// réglage lit la base, il n'a rien à faire dans le code envoyé au navigateur.
const SETTINGS = ['off', 'calm', 'lively'] as const satisfies readonly AmbientSetting[]

type FailureKey = 'loadError' | 'saveError' | 'forbidden'

export function AmbientTablesPanel() {
  const t = useTranslations('supervision.ambient')
  const tStates = useTranslations('supervision.states')
  const gameTitle = useGameTitle()
  const [data, setData] = useState<AdminAmbientTablesResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<FailureKey | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/ambient-tables', { credentials: 'include', cache: 'no-store' })
      if (!res.ok) {
        setFailure(res.status === 403 ? 'forbidden' : 'loadError')
        return
      }
      setData((await res.json()) as AdminAmbientTablesResponse)
      setFailure(null)
    } catch {
      setFailure('loadError')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const choose = async (setting: AmbientSetting) => {
    if (!data || saving || setting === data.setting) return
    setSaving(true)
    try {
      const res = await fetch('/api/admin/ambient-tables', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ setting }),
      })
      if (!res.ok) {
        setFailure(res.status === 403 ? 'forbidden' : 'saveError')
        return
      }
      setData((await res.json()) as AdminAmbientTablesResponse)
      setFailure(null)
    } catch {
      setFailure('saveError')
    } finally {
      setSaving(false)
    }
  }

  return (
    <SectionCard
      icon={Bot}
      title={t('title')}
      description={t('desc')}
      actions={
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border-[1.5px] border-line bg-paper px-3 text-xs font-medium text-ink transition-colors hover:bg-gold/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-60"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', loading && 'motion-safe:animate-spin')} aria-hidden />
          {t('refresh')}
        </button>
      }
    >
      {!data && loading && <SkeletonRows rows={2} />}
      {!data && !loading && (
        <ErrorState
          icon={AlertTriangle}
          message={t(failure ?? 'loadError')}
          retryLabel={tStates('retry')}
          onRetry={() => void load()}
        />
      )}
      {data && (
        <div className="min-w-0 space-y-4">
          <div className="space-y-1.5">
            {data.canEdit ? (
              <SegmentedControl
                label={t('levelLabel')}
                options={SETTINGS.map((value) => ({ value, label: t(`level.${value}`) }))}
                value={data.setting}
                onChange={(value) => void choose(value)}
                className={cn(saving && 'pointer-events-none opacity-60')}
              />
            ) : (
              <p className="text-sm font-semibold text-ink">
                {t('levelLabel')} : {t(`level.${data.setting}`)}
              </p>
            )}
            <p className="text-xs text-ink/80">
              {t(`levelHint.${data.setting}`)}
              {!data.canEdit && ` ${t('readOnly')}`}
            </p>
            {failure && (
              <p role="alert" className="text-xs font-semibold text-suit-red">
                {t(failure)}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            <KpiPlaque label={t('realPlayers')} value={data.realPlayers} hint={t('realPlayersHint')} />
            <KpiPlaque label={t('simulatedPlayers')} value={data.simulated.players} hint={t('simulatedPlayersHint')} />
            <KpiPlaque
              label={t('simulatedGames')}
              value={data.simulated.liveGames.length}
              hint={t('simulatedGamesHint')}
            />
            <KpiPlaque
              label={t('simulatedLaunches')}
              value={data.simulated.launchesLastHour}
              hint={t('simulatedLaunchesHint')}
            />
          </div>

          {data.setting !== 'off' && (
            <div className="min-w-0 space-y-1.5">
              <h3 className="text-sm font-semibold text-ink">{t('listTitle')}</h3>
              {data.simulated.liveGames.length === 0 ? (
                <p className="text-xs text-ink/80">{t('listEmpty')}</p>
              ) : (
                <ul className="space-y-1.5">
                  {data.simulated.liveGames.map((table) => (
                    <li
                      key={table.id}
                      className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-line/50 bg-paper px-3 py-2.5"
                    >
                      <span className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-ink">
                        <GameIconById id={table.gameId} surface="auto" className="h-5 w-5 shrink-0" />
                        <span className="min-w-0 break-words">{gameTitle(table.gameId)}</span>
                      </span>
                      {table.isPrivate && (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-ink" strokeWidth={2.6} aria-label={t('private')} />
                      )}
                      <span className="text-xs font-medium text-ink/90">
                        {t('row', { count: table.playerCount, minutes: table.openedAgoMinutes })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </SectionCard>
  )
}
