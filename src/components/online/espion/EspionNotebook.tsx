"use client"

import { useTranslations } from 'next-intl'
import { ChevronDown } from 'lucide-react'
import { ESPION_ANY, type EspionQuestionId } from '@/lib/espion/data/questions'
import { espionRoundSpeech, type EspionSpeech } from '@/lib/espion/engine'

/**
 * Carnet des réponses de la manche, regroupées par question dans l'ordre où
 * elles ont été posées : de quoi comparer d'un coup d'œil. Tiré du journal,
 * sans état ; seule l'ouverture du volet est locale (<details>).
 */
export function EspionNotebook({
  speech,
  round,
  nameOf,
}: {
  speech: readonly EspionSpeech[]
  round: number
  nameOf: (id: string) => string
}) {
  const t = useTranslations('games.espion.game')
  const answers = espionRoundSpeech({ round, speech: [...speech] }).filter(
    (sp) => sp.kind === 'answer' && sp.questionId && sp.value
  )
  const byQuestion = new Map<EspionQuestionId, EspionSpeech[]>()
  for (const sp of answers) byQuestion.set(sp.questionId!, [...(byQuestion.get(sp.questionId!) ?? []), sp])

  return (
    <details className="group rounded-[18px] border-[2.5px] border-line bg-sheet px-4 text-base font-medium">
      {/* En flex, le résumé perd le triangle natif : le chevron dit qu'il s'ouvre. */}
      <summary className="flex min-h-[3rem] cursor-pointer list-none items-center justify-between gap-2 rounded-xl [&::-webkit-details-marker]:hidden">
        <span className="font-poster text-[23px] leading-none">{t('notebook.title')}</span>
        <ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      {byQuestion.size === 0 ? (
        <p className="pb-3">{t('notebook.empty')}</p>
      ) : (
        <dl className="pb-2">
          {[...byQuestion].map(([questionId, list]) => (
            <div key={questionId} className="border-t-2 border-dashed border-line/40 py-2">
              <dt className="font-bold text-pop first-letter:uppercase">{t(`qa.${questionId}.q`)}</dt>
              {list.map((sp) => (
                <dd key={`${sp.playerId}-${sp.at}`}>
                  <span className="font-bold">{nameOf(sp.playerId)}</span>{' '}
                  {t(sp.value === ESPION_ANY ? 'qa.any' : `qa.${questionId}.${sp.value}`)}
                </dd>
              ))}
            </div>
          ))}
        </dl>
      )}
    </details>
  )
}
