"use client"

import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { PhaseCountdown } from '../PhaseCountdown'
import { ESPION_ANY, espionQuestionValues, type EspionAnswer, type EspionQuestionId } from '@/lib/espion/data/questions'
import { ESPION_QUESTION_TIMEOUT_MS } from '@/lib/espion/engine'

/**
 * « Mila te demande : on y va plutôt le jour ou la nuit ? » — la carte
 * de l'interrogé : une touche par réponse possible, plus « ça dépend », et le
 * temps restant (barre + chiffre) des 25 s au bout desquelles la question
 * n'attend plus. `questionKey` : la tournure tirée pour la bulle du fil
 * (espionExchangeKeys), pour que la carte reprenne mot pour mot la question
 * que la table vient de lire.
 */
export function QuestionCard({
  askerName,
  questionId,
  questionKey = `qa.${questionId}.q`,
  askedAt,
  disabled,
  onAnswer,
}: {
  askerName: string
  questionId: EspionQuestionId
  questionKey?: string
  askedAt: number
  disabled: boolean
  onAnswer: (value: EspionAnswer) => void
}) {
  const t = useTranslations('games.espion.game')
  const answers: EspionAnswer[] = [...espionQuestionValues(questionId), ESPION_ANY]
  const labelOf = (value: EspionAnswer) => t(value === ESPION_ANY ? 'qa.any' : `qa.${questionId}.${value}`)
  const endsAt = askedAt + ESPION_QUESTION_TIMEOUT_MS

  return (
    <div className="space-y-3 rounded-[22px] border-[3px] border-line bg-sheet p-4">
      <p>
        <span className="block text-[15px] font-bold text-pop">{t('askedYou', { name: askerName })}</span>{' '}
        <span className="block text-balance font-poster text-[32px] leading-[0.95]">{t(questionKey)}</span>
      </p>
      <div className="grid grid-cols-2 gap-2">
        {answers.map((value) => (
          <Button
            key={value}
            type="button"
            variant="quiet"
            size="game"
            onClick={() => onAnswer(value)}
            disabled={disabled}
            className={cn('h-auto min-h-[3.5rem] whitespace-normal py-2 leading-[0.95]', value === ESPION_ANY && 'col-span-2 border-dashed')}
          >
            <span className="block first-letter:uppercase">{labelOf(value)}</span>
          </Button>
        ))}
      </div>
      <PhaseCountdown
        variant="bar"
        showDigits
        endsAt={endsAt}
        total={ESPION_QUESTION_TIMEOUT_MS}
        dangerMs={8_000}
        colorClassName="bg-gold"
      />
    </div>
  )
}
