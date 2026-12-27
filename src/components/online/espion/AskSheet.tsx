"use client"

import { useTranslations } from 'next-intl'
import { TargetGrid, type TargetGridPlayer } from '../TargetGrid'
import type { EspionQuestionId } from '@/lib/espion/data/questions'

/**
 * Poser une question : la cible d'abord (TargetGrid, sans celui qui vient de
 * m'interroger), puis trois questions parmi les moins posées de la manche.
 * La cible est tenue par le parent : « Retour » et « Annuler » vivent dans la
 * barre du bas, sous le pouce, et la feuille se referme quand la phase ou mes
 * propres échanges changent, pas à chaque parole de bot.
 */
export function AskSheet({
  title,
  targets,
  excludeIds,
  excludedMeta,
  iconOf,
  selfId,
  questionsFor,
  targetId,
  onTargetChange,
  disabled,
  onAsk,
}: {
  title: string
  targets: readonly TargetGridPlayer[]
  excludeIds: string[]
  /** Pourquoi une cible est grisée (« vient de t'interroger »), sous son nom. */
  excludedMeta?: string
  iconOf: (p: TargetGridPlayer) => string
  selfId: string
  /** Les questions proposées pour cette cible (trois au plus). */
  questionsFor: (targetId: string) => EspionQuestionId[]
  targetId: string | null
  onTargetChange: (targetId: string | null) => void
  disabled: boolean
  onAsk: (targetId: string, questionId: EspionQuestionId) => void
}) {
  const t = useTranslations('games.espion.game')
  const target = targets.find((p) => p.id === targetId)

  return (
    <div className="space-y-3 border-t-2 border-dashed border-line/40 pt-3 text-center">
      <p className="text-[15px] font-bold text-pop">{title}</p>
      {!target ? (
        <>
          <p className="text-balance font-poster text-[34px] leading-[0.95]">{t('askWho')}</p>
          <TargetGrid
            players={targets}
            iconOf={iconOf}
            onPick={onTargetChange}
            disabled={disabled}
            excludeIds={excludeIds}
            meta={excludedMeta ? (p) => (excludeIds.includes(p.id) ? excludedMeta : null) : undefined}
            youLabel={t('you')}
            selfId={selfId}
          />
        </>
      ) : (
        <>
          <p className="text-balance font-poster text-[34px] leading-[0.95]">{t('askWhich', { name: target.name })}</p>
          <div className="space-y-2">
            {questionsFor(target.id).map((questionId) => (
              <button
                key={questionId}
                type="button"
                onClick={() => onAsk(target.id, questionId)}
                disabled={disabled}
                className="flex min-h-[3.5rem] w-full items-center rounded-xl border-2 border-line bg-sheet px-4 py-2 text-left text-[17px] font-semibold leading-snug transition-colors hover:bg-gold/40 active:scale-[0.98] disabled:opacity-50"
              >
                <span className="block first-letter:uppercase">{t(`qa.${questionId}.q`)}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
