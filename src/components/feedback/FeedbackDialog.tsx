"use client"

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { usePathname } from '@/i18n/navigation'
import { Bug, Lightbulb, MessageCircle, ImagePlus, X } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { Button } from '@/components/ui/button'
import { Input, fieldLabel, pageField } from '@/components/ui/input'
import { Notice } from '@/components/ui/Notice'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  compressImageFile,
  MAX_FEEDBACK_MESSAGE,
  MAX_SCREENSHOTS,
  type FeedbackType,
} from '@/lib/feedback'
import { cn } from '@/lib/utils'

const FEEDBACK_TYPES: FeedbackType[] = ['bug', 'improvement', 'comment']

const TYPE_ICONS: Record<FeedbackType, React.ComponentType<{ className?: string }>> = {
  bug: Bug,
  improvement: Lightbulb,
  comment: MessageCircle,
}

type FeedbackDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function FeedbackDialog({ open, onOpenChange }: FeedbackDialogProps) {
  const t = useTranslations('feedback')
  const tAuth = useTranslations('auth')
  const tCommon = useTranslations('common')
  const { user } = useAuth()
  const pathname = usePathname()

  const [type, setType] = useState<FeedbackType>('comment')
  const [message, setMessage] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [screenshots, setScreenshots] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const resetForm = () => {
    setType('comment')
    setMessage('')
    setContactEmail(user?.email ?? '')
    setScreenshots([])
    setError(null)
    setSuccess(false)
  }

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setContactEmail(user?.email ?? '')
    } else {
      resetForm()
    }
    onOpenChange(next)
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = ''
    if (files.length === 0) return

    setError(null)
    const remaining = MAX_SCREENSHOTS - screenshots.length
    const toProcess = files.slice(0, remaining)

    try {
      const compressed = await Promise.all(toProcess.map((f) => compressImageFile(f)))
      setScreenshots((prev) => [...prev, ...compressed].slice(0, MAX_SCREENSHOTS))
    } catch {
      setError(t('imageError'))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!message.trim()) {
      setError(t('emptyMessage'))
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          type,
          message: message.trim(),
          contactEmail: contactEmail.trim() || undefined,
          screenshots: type === 'bug' ? screenshots : [],
          pageUrl: pathname,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? tCommon('error'))
      setSuccess(true)
      setTimeout(() => handleOpenChange(false), 1800)
    } catch (err) {
      setError(err instanceof Error ? err.message : tCommon('error'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="pr-12">{t('dialogTitle')}</DialogTitle>
          <DialogDescription>{t('dialogDescription')}</DialogDescription>
        </DialogHeader>

        {success ? (
          <Notice tone="success" role="status">
            {t('success')}
          </Notice>
        ) : (
          <form onSubmit={handleSubmit} className="mt-1 space-y-4">
            <div className="grid grid-cols-3 gap-[2.5px] overflow-hidden rounded-2xl border-[2.5px] border-line bg-line">
              {FEEDBACK_TYPES.map((value) => {
                const Icon = TYPE_ICONS[value]
                const chosen = type === value
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={chosen}
                    onClick={() => setType(value)}
                    className={cn(
                      'flex flex-col items-center gap-1 px-1.5 py-3 text-center transition-colors',
                      'focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-4 focus-visible:outline-focus',
                      chosen ? 'bg-gold text-coal' : 'bg-sheet hover:bg-gold/30'
                    )}
                  >
                    <Icon className="h-6 w-6" />
                    <span className="text-[15px] font-bold leading-tight">{t(`types.${value}.label`)}</span>
                    <span className="hidden text-sm font-medium leading-tight sm:block">
                      {t(`types.${value}.description`)}
                    </span>
                  </button>
                )
              })}
            </div>

            <label className="block">
              <span className={fieldLabel}>{t('messageLabel')}</span>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t(`placeholders.${type}`)}
                required
                maxLength={MAX_FEEDBACK_MESSAGE}
                rows={4}
                className={cn(pageField, 'block h-auto w-full resize-none py-3 leading-snug')}
              />
              <span className="mt-1 block text-right text-sm font-semibold tabular-nums text-ink/75">
                {message.length}/{MAX_FEEDBACK_MESSAGE}
              </span>
            </label>

            {type === 'bug' && (
              <div>
                <p className={fieldLabel}>{t('screenshots', { max: MAX_SCREENSHOTS })}</p>
                <div className="flex flex-wrap gap-2.5">
                  {screenshots.map((src, i) => (
                    <div key={i} className="relative h-20 w-20">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={src}
                        alt={`Capture ${i + 1}`}
                        className="h-full w-full rounded-xl border-2 border-line object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setScreenshots((prev) => prev.filter((_, idx) => idx !== i))}
                        className="absolute -right-2 -top-2 grid h-8 w-8 place-items-center rounded-full border-2 border-line bg-sheet"
                        aria-label={t('removeScreenshot')}
                      >
                        <X className="h-4 w-4" strokeWidth={3} />
                      </button>
                    </div>
                  ))}
                  {screenshots.length < MAX_SCREENSHOTS && (
                    <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border-2 border-dashed border-line transition-colors focus-within:outline focus-within:outline-[3px] focus-within:outline-focus hover:bg-gold/30">
                      <ImagePlus className="h-6 w-6" />
                      <span className="text-sm font-bold leading-tight">{t('addScreenshot')}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        className="sr-only"
                        onChange={handleFileChange}
                      />
                    </label>
                  )}
                </div>
              </div>
            )}

            <label className="block">
              <span className={fieldLabel}>{t('contactEmail')}</span>
              <Input
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder={tAuth('emailPlaceholder')}
                className={pageField}
              />
            </label>

            {error && (
              <Notice tone="error" role="alert">
                {error}
              </Notice>
            )}

            <Button type="submit" variant="primary" size="page" className="w-full" disabled={loading}>
              {loading ? t('sending') : t('send')}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

// Le bouton du tiroir (FeedbackMenuButton) vit dans son propre fichier : la
// barre l'importe en dur, et ce module ne doit être téléchargé qu'à la
// première ouverture du dialogue (cf. Navbar).
