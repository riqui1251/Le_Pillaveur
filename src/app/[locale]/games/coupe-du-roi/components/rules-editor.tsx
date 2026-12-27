"use client"

import { useId } from 'react'
import { useTranslations } from 'next-intl'
import type { AmbianceMode } from '@/lib/ambiance-mode'
import { Button } from '@/components/ui/button'
import { useConfirmAction } from '@/components/game/ConfirmActionDialog'
import { cn } from '@/lib/utils'
import {
  COUPE_RANKS,
  COUPE_RULE_MAX_LENGTH,
  cleanCoupeOverrides,
  cleanCoupeText,
  type CoupeCupMode,
  type CoupeOverrides,
  type CoupeRank,
} from '@/lib/coupe-du-roi/engine'
import { useCoupeRuleText } from './coupe-ui'

/**
 * Les 13 règles d'origine, chacune avec un champ pour la version de la table.
 * Un champ vide garde la règle d'origine ; le tout est gardé sur l'appareil
 * par la page (lp-coupe-du-roi-rules).
 */
export function RulesEditor({
  drafts,
  onChange,
  cup,
  ambiance,
}: {
  drafts: CoupeOverrides
  onChange: (next: CoupeOverrides) => void
  cup: CoupeCupMode
  ambiance: AmbianceMode
}) {
  const t = useTranslations('games.coupe-du-roi')
  const ruleText = useCoupeRuleText(ambiance)
  const [confirmDialog, confirm] = useConfirmAction()
  const baseId = useId()
  const modified = Object.keys(cleanCoupeOverrides(drafts)).length
  const originals = { cup, overrides: {} }

  const setDraft = (rank: CoupeRank, value: string) => {
    const next: CoupeOverrides = { ...drafts }
    next[rank] = value
    onChange(next)
  }

  // Effacer jusqu'à 13 règles écrites à la main d'un seul toucher : on demande.
  const askReset = async () => {
    const ok = await confirm({
      title: t('page.resetConfirm.title'),
      description: t('page.resetConfirm.description', { count: modified }),
      confirmLabel: t('page.resetConfirm.confirm'),
      cancelLabel: t('page.resetConfirm.cancel'),
      tone: 'danger',
    })
    if (ok) onChange({})
  }

  return (
    <div className="space-y-3">
      {confirmDialog}
      <p className="text-pretty text-base font-medium leading-snug">{t('page.customizeHint')}</p>
      <ul>
        {COUPE_RANKS.map((rank, index) => {
          const original = ruleText(rank, originals)
          const inputId = `${baseId}-${rank}`
          const nextRank: CoupeRank | undefined = COUPE_RANKS[index + 1]
          const changed = Boolean(cleanCoupeText(drafts[rank]))
          return (
            <li
              key={rank}
              className={cn(
                'border-t-2 border-dashed border-line/40 py-3 first:border-t-0',
                changed && '-mx-2 rounded-xl bg-gold/30 px-2'
              )}
            >
              <div className="flex items-start gap-3">
                <span
                  aria-hidden
                  className="flex h-11 w-8 shrink-0 items-center justify-center rounded-md border-2 border-coal bg-carton font-poster text-[22px] leading-none text-coal"
                >
                  {rank}
                </span>
                <div className="min-w-0 flex-1">
                  <label htmlFor={inputId} className="block text-base font-bold leading-snug">
                    {t('page.rankRule', { rank: t(`ranks.${rank}`), title: original.title })}
                  </label>
                  <p className="mt-0.5 text-pretty text-[15px] font-medium leading-snug">{original.text}</p>
                </div>
              </div>
              <input
                id={inputId}
                type="text"
                value={drafts[rank] ?? ''}
                maxLength={COUPE_RULE_MAX_LENGTH}
                autoComplete="off"
                enterKeyHint={nextRank ? 'next' : 'done'}
                placeholder={t('page.customPlaceholder')}
                onChange={(e) => setDraft(rank, e.target.value)}
                onKeyDown={(e) => {
                  // Hors formulaire, « Suivant » du clavier ne fait rien (iPhone) : on passe nous-mêmes au rang suivant.
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                  e.preventDefault()
                  if (nextRank) document.getElementById(`${baseId}-${nextRank}`)?.focus()
                  else e.currentTarget.blur()
                }}
                className="mt-2 h-12 w-full min-w-0 rounded-xl border-2 border-line bg-paper px-4 text-base font-semibold text-ink placeholder:font-medium placeholder:text-ink/75"
              />
            </li>
          )
        })}
      </ul>
      <Button
        type="button"
        variant="quiet"
        size="game"
        className="w-full"
        disabled={modified === 0}
        onClick={() => void askReset()}
      >
        {t('page.reset')}
      </Button>
    </div>
  )
}
