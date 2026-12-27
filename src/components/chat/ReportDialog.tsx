"use client"

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { motion } from 'framer-motion'
import { Loader2, X } from 'lucide-react'
import { panelIconButton, panelTitle } from '@/components/layout/BarPanel'
import { Button } from '@/components/ui/button'
import { fieldLabel } from '@/components/ui/input'
import { Notice } from '@/components/ui/Notice'
import { cn } from '@/lib/utils'

/**
 * Boîte de signalement — le seul chemin par lequel une victime peut faire
 * remonter un abus. Volontairement courte : un motif, une précision
 * facultative, envoyer. Le contexte du canal est ajouté côté serveur, le
 * signalant n'a rien à copier-coller.
 */

/** Doit rester aligné sur REPORT_REASONS (src/lib/moderation/reports.ts). */
const REASONS = ['harassment', 'hate', 'sexual', 'threat', 'spam', 'cheating', 'other'] as const
type Reason = (typeof REASONS)[number]

export type ReportTarget = {
  /** Message précis visé, ou null pour signaler le joueur en général. */
  messageId: string | null
  reportedUserId: string
  displayName: string
  /** Canal d'origine, repris tel quel dans la requête (mêmes droits qu'une lecture). */
  scope: 'room' | 'friend'
  friendUserId?: string
}

type Props = {
  target: ReportTarget
  onClose: () => void
}

export function ReportDialog({ target, onClose }: Props) {
  const t = useTranslations('chat')
  const tCommon = useTranslations('common')
  const [reason, setReason] = useState<Reason>('harassment')
  const [comment, setComment] = useState('')
  const [sending, setSending] = useState(false)
  const [result, setResult] = useState<'sent' | 'already' | 'failed' | null>(null)

  const submit = async () => {
    if (sending) return
    setSending(true)
    setResult(null)
    try {
      const res = await fetch('/api/chat/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          scope: target.scope,
          friendUserId: target.friendUserId,
          messageId: target.messageId,
          reportedUserId: target.messageId ? undefined : target.reportedUserId,
          reason,
          comment: comment.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setResult('failed')
        return
      }
      setResult(data?.status === 'already-reported' ? 'already' : 'sent')
    } catch {
      setResult('failed')
    } finally {
      setSending(false)
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 z-10 flex flex-col bg-sheet text-ink"
      role="dialog"
      aria-modal="true"
      aria-label={target.messageId ? t('reportTitle') : t('reportPlayerTitle')}
    >
      <div className="flex items-center gap-2 border-b-2 border-dashed border-line/40 py-1 pl-4 pr-1">
        <h3 className={cn(panelTitle, 'flex-1')}>
          {target.messageId ? t('reportTitle') : t('reportPlayerTitle')}
        </h3>
        <button type="button" onClick={onClose} aria-label={tCommon('cancel')} className={panelIconButton}>
          <X className="h-5 w-5" strokeWidth={2.6} aria-hidden />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
        <p className="text-[17px] font-bold">{target.displayName}</p>

        {result === 'sent' || result === 'already' ? (
          <Notice tone="success" role="status">
            {result === 'sent' ? t('reportSent') : t('reportAlready')}
          </Notice>
        ) : (
          <>
            <fieldset>
              <legend className={fieldLabel}>{t('reportReason')}</legend>
              {REASONS.map((value) => (
                <label
                  key={value}
                  className="flex min-h-[46px] cursor-pointer items-center gap-3 border-t-2 border-dashed border-line/40 py-1.5 text-base font-semibold transition-colors first-of-type:border-t-0 hover:text-pop"
                >
                  <input
                    type="radio"
                    name="report-reason"
                    value={value}
                    checked={reason === value}
                    onChange={() => setReason(value)}
                    className="h-5 w-5 shrink-0 accent-action"
                  />
                  {t(`reportReasons.${value}`)}
                </label>
              ))}
            </fieldset>

            <label className="block">
              <span className={cn(fieldLabel, 'mb-1.5 block')}>{t('reportComment')}</span>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={500}
                rows={3}
                className="w-full rounded-xl border-[2.5px] border-line bg-paper px-3 py-2 text-base font-medium text-ink placeholder:text-ink/75"
              />
            </label>

            {result === 'failed' && (
              <Notice tone="error" role="status">{t('reportFailed')}</Notice>
            )}
          </>
        )}
      </div>

      <div className="flex gap-2 border-t-[2.5px] border-line p-3">
        {result === 'sent' || result === 'already' ? (
          <Button type="button" variant="quiet" size="game" onClick={onClose} className="flex-1">
            {t('back')}
          </Button>
        ) : (
          <>
            <Button type="button" variant="quiet" size="game" onClick={onClose} className="flex-1">
              {tCommon('cancel')}
            </Button>
            <Button
              type="button"
              variant="danger"
              size="game"
              onClick={() => void submit()}
              disabled={sending}
              className="flex-1 gap-1.5"
            >
              {sending && <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden />}
              {t('reportSubmit')}
            </Button>
          </>
        )}
      </div>
    </motion.div>
  )
}
