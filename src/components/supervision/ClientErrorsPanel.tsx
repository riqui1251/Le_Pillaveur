'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { AlertTriangle, Bug, Check, CheckCheck, Loader2, Monitor, RotateCcw, Smartphone, Tablet } from 'lucide-react'
import { EmptyState, ErrorState, SectionCard, SkeletonRows } from '@/components/supervision/SupervisionLayout'
import type { ClientErrorKey, ClientErrorsSummary } from '@/lib/client-errors-server'
import { PARIS_TIME_ZONE } from '@/lib/paris-time'

/**
 * « Plantages côté joueur » : ce que les écrans d'erreur React ont attrapé
 * dans les navigateurs, tel que POST /api/client-error l'a enregistré.
 *
 * Panneau AUTONOME, hors de la boucle de rafraîchissement de 15 s (F40),
 * comme le journal des parties : il se charge à l'ouverture de l'onglet, et
 * l'exploitant le recharge à la main. Un plantage d'il y a une heure n'a pas
 * besoin d'être relu toutes les 15 secondes.
 *
 * Les colonnes sont exactement ce que la table porte — nom, message tronqué,
 * page, occurrences, dernière série, version, appareil. Rien à masquer ici :
 * la route n'enregistre déjà aucune donnée personnelle.
 *
 * Un admin acquitte un défaut corrigé : il sort de la liste (toutes versions
 * et tous appareils), « Annuler » le remet, et s'il se reproduit il revient,
 * marqué « Revenu » avec la date de l'acquittement.
 */

/** Longueur du message affiché dans la cellule ; le texte complet est dans `title`. */
const MESSAGE_PREVIEW_LENGTH = 120

const DEVICE_ICONS = { mobile: Smartphone, tablet: Tablet, desktop: Monitor } as const

type DeviceFamily = keyof typeof DEVICE_ICONS

function isDeviceFamily(value: string): value is DeviceFamily {
  return value in DEVICE_ICONS
}

/** Réponse de /api/admin/client-errors : le résumé, et le droit d'acquitter du compte. */
type PanelData = ClientErrorsSummary & { canAcknowledge: boolean }

/** Dernier acquittement fait depuis ce panneau, celui que « Annuler » défait. */
type LastAcknowledgement = { key: ClientErrorKey; acknowledgedAt: string }

function keyId(key: ClientErrorKey): string {
  return `${key.name}\n${key.message}\n${key.path}`
}

function toPanelData(data: Partial<PanelData> | null): PanelData {
  return { total24h: data?.total24h ?? 0, groups: data?.groups ?? [], canAcknowledge: data?.canAcknowledge === true }
}

export function ClientErrorsPanel() {
  const t = useTranslations('supervision.clientErrors')
  const tStates = useTranslations('supervision.states')
  const format = useFormatter()
  const [summary, setSummary] = useState<PanelData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [lastAck, setLastAck] = useState<LastAcknowledgement | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const tRef = useRef(t)
  tRef.current = t

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await fetch('/api/admin/client-errors', { credentials: 'include' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? tRef.current('loadError'))
      setSummary(toPanelData(data))
    } catch (e) {
      setError(e instanceof Error ? e.message : tRef.current('loadError'))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Une action à la fois ; le résumé rendu par la route remplace la liste.
  const act = async (body: Record<string, string>, busy: string) => {
    setBusyKey(busy)
    setActionError(null)
    try {
      const res = await fetch('/api/admin/client-errors', {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = (await res.json().catch(() => null)) as (Partial<PanelData> & { acknowledgedAt?: string }) | null
      if (!res.ok || !data) throw new Error('action')
      setSummary(toPanelData(data))
      return data
    } catch {
      setActionError(t('actionError'))
      return null
    } finally {
      setBusyKey(null)
    }
  }

  const acknowledge = async (key: ClientErrorKey) => {
    const data = await act({ action: 'acknowledge', ...key }, keyId(key))
    if (data?.acknowledgedAt) setLastAck({ key, acknowledgedAt: data.acknowledgedAt })
  }

  const undo = async () => {
    if (!lastAck) return
    const data = await act({ action: 'undo', ...lastAck.key, acknowledgedAt: lastAck.acknowledgedAt }, keyId(lastAck.key))
    if (data) setLastAck(null)
  }

  // Langue de la Supervision et heure de Paris, comme le reste de la page.
  const formatDate = (iso: string) =>
    format.dateTime(new Date(iso), { dateStyle: 'short', timeStyle: 'short', timeZone: PARIS_TIME_ZONE })

  return (
    <SectionCard
      icon={Bug}
      title={t('title')}
      description={
        <>
          {t('desc')}
          {summary && (
            <span className="mt-0.5 block font-medium text-amber-200/80">
              {t('last24h', { count: summary.total24h })}
            </span>
          )}
        </>
      }
    >
      {lastAck && (
        <div
          role="status"
          className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/[0.35] bg-emerald-500/10 px-3 py-2 text-xs text-emerald-100"
        >
          <span className="min-w-0 break-words">{t('acknowledged', { name: lastAck.key.name })}</span>
          <button
            type="button"
            onClick={() => void undo()}
            disabled={busyKey !== null}
            className="inline-flex items-center gap-1 rounded-lg border border-white/[0.15] bg-white/5 px-2.5 py-1 font-semibold text-white/80 transition-colors hover:bg-white/10 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/50"
          >
            {busyKey === keyId(lastAck.key) ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RotateCcw className="h-3.5 w-3.5" />
            )}
            {t('undo')}
          </button>
        </div>
      )}
      {actionError && (
        <p role="alert" className="mb-3 text-xs text-red-300">
          {actionError}
        </p>
      )}
      {error ? (
        <ErrorState icon={AlertTriangle} message={error} retryLabel={tStates('retry')} onRetry={() => void load()} />
      ) : !summary ? (
        <SkeletonRows rows={3} />
      ) : summary.groups.length === 0 ? (
        <EmptyState icon={CheckCheck} title={t('empty')} hint={t('emptyHint')} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className={`w-full text-left text-sm ${summary.canAcknowledge ? 'min-w-[840px]' : 'min-w-[720px]'}`}>
            <thead className="border-b border-white/10 bg-white/[0.04] text-xs uppercase tracking-wide text-white/45">
              <tr>
                <th className="px-3 py-2">{t('colError')}</th>
                <th className="px-3 py-2">{t('colPage')}</th>
                <th className="px-3 py-2 text-right">{t('colCount')}</th>
                <th className="px-3 py-2" title={t('lastSeenHint')}>
                  {t('colLastSeen')}
                </th>
                <th className="px-3 py-2">{t('colBuild')}</th>
                <th className="px-3 py-2">{t('colDevice')}</th>
                {summary.canAcknowledge && (
                  <th className="px-3 py-2">
                    <span className="sr-only">{t('colActions')}</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {summary.groups.map((group) => {
                const DeviceIcon = isDeviceFamily(group.device) ? DEVICE_ICONS[group.device] : Monitor
                const preview =
                  group.message.length > MESSAGE_PREVIEW_LENGTH
                    ? `${group.message.slice(0, MESSAGE_PREVIEW_LENGTH)}…`
                    : group.message
                const key: ClientErrorKey = { name: group.name, message: group.message, path: group.path }
                return (
                  <tr
                    key={`${group.name}|${group.message}|${group.path}|${group.buildSha ?? ''}|${group.device}`}
                    className="border-b border-white/5 align-top text-white/85"
                  >
                    <td className="max-w-md px-3 py-2">
                      <span className="font-mono text-xs text-amber-200">{group.name}</span>
                      {group.lastAcknowledgedAt && (
                        <span className="ml-2 rounded-full border border-red-400/40 bg-red-500/10 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-red-300">
                          {t('reopened')}
                        </span>
                      )}
                      {/* Message complet au survol : la cellule n'en montre que le début. */}
                      <p className="mt-0.5 break-words text-xs text-white/65" title={group.message}>
                        {preview || '—'}
                      </p>
                      {group.lastAcknowledgedAt && (
                        <p className="mt-0.5 text-[11px] text-red-300/80">
                          {t('reopenedHint', { date: formatDate(group.lastAcknowledgedAt) })}
                        </p>
                      )}
                    </td>
                    <td className="max-w-[16rem] break-all px-3 py-2 font-mono text-xs text-white/70">{group.path}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">×{group.count}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-white/55">{formatDate(group.lastSeenAt)}</td>
                    <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-white/55">{group.buildSha ?? '—'}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-xs text-white/55">
                      <span className="inline-flex items-center gap-1.5">
                        <DeviceIcon className="h-3.5 w-3.5 shrink-0 text-white/40" />
                        {isDeviceFamily(group.device) ? t(`device.${group.device}`) : group.device}
                      </span>
                    </td>
                    {summary.canAcknowledge && (
                      <td className="whitespace-nowrap px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => void acknowledge(key)}
                          disabled={busyKey !== null}
                          title={t('acknowledgeHint')}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/[0.35] bg-emerald-500/10 px-2.5 py-1 text-xs font-bold text-emerald-200 transition-colors hover:bg-emerald-500/20 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50"
                        >
                          {busyKey === keyId(key) ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          {t('acknowledge')}
                        </button>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  )
}
