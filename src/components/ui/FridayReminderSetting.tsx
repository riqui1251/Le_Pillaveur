"use client"

import { useId } from 'react'
import { useTranslations } from 'next-intl'
import { BellRing } from 'lucide-react'
import { useFridayReminder } from '@/hooks/useFridayReminder'
import { cn } from '@/lib/utils'

/**
 * Page Compte : l'interrupteur du rappel « On remet ça ? » du vendredi
 * (src/lib/reminder-server.ts). Monté par AccountInfo pour un compte qui a
 * une adresse e-mail — un invité n'a nulle part où recevoir le rappel.
 *
 * Le seul autre endroit où l'accord se donne est la carte de fin de partie ;
 * ici, il se donne ET se retire. Le texte dit ce qu'on accepte (un e-mail le
 * vendredi vers 17 h, heure de Paris, au plus un par semaine) et comment
 * l'arrêter : un accord éclairé, pas une case cochée à l'aveugle. Adresse
 * pas encore prouvée : l'accord passe par un e-mail de confirmation (état
 * « en attente », interrupteur éteint — rien ne part avant le clic) ; le
 * retoucher renvoie l'e-mail, au plus une fois par jour (serveur). Envoi
 * d'e-mails non configuré sur le serveur : 'unavailable', rien n'est affiché.
 *
 * Gabarit de l'interrupteur de la fiche compte de la Supervision
 * (AccountFile) : désactivé tant que l'état réel n'est pas connu, zone
 * tactile agrandie à 44 px par un pseudo-élément.
 */
export function FridayReminderSetting() {
  const t = useTranslations('account.reminder')
  const labelId = useId()
  const hintId = useId()
  const { state, pending, failed, setReminder } = useFridayReminder({ enabled: true })

  // Envoi d'e-mails non configuré, ou compte que le serveur juge sans
  // adresse (le parent filtre déjà les invités) : rien à régler, rien à
  // promettre.
  if (state === 'unavailable') return null

  const on = state === 'on'
  const known = state === 'on' || state === 'off' || state === 'pending'

  return (
    <div className="rounded-2xl border-[2.5px] border-line bg-sheet px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p id={labelId} className="flex min-w-0 items-center gap-2 text-[17px] font-bold leading-tight text-ink">
            <BellRing aria-hidden className="h-5 w-5 shrink-0" strokeWidth={2.3} />
            <span className="min-w-0 break-words">{t('title')}</span>
          </p>
          <p aria-live="polite" className="mt-1 text-[15px] font-medium leading-snug">
            {state === 'loading'
              ? t('loading')
              : state === 'error'
                ? t('loadError')
                : on
                  ? t('on')
                  : state === 'pending'
                    ? t('pending')
                    : t('off')}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby={labelId}
          aria-describedby={hintId}
          disabled={!known || pending}
          aria-busy={pending || undefined}
          onClick={() => void setReminder(!on)}
          className={cn(
            "relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border-[2.5px] border-line transition-colors before:absolute before:-inset-2 before:content-[''] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none",
            on ? 'bg-gold' : 'bg-paper'
          )}
        >
          <span
            aria-hidden
            className={cn(
              'inline-block h-5 w-5 rounded-full bg-coal transition-transform motion-reduce:transition-none',
              on ? 'translate-x-[26px]' : 'translate-x-1'
            )}
          />
        </button>
      </div>
      <p id={hintId} className="mt-2 text-sm font-medium leading-snug text-ink/80">
        {t('hint')}
      </p>
      {failed && (
        <p role="alert" className="mt-1.5 text-[15px] font-bold text-red-300">
          {t('saveError')}
        </p>
      )}
    </div>
  )
}
