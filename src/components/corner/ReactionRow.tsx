"use client"

import { useTranslations } from 'next-intl'
import type { CornerLook } from '@/lib/corner/characters'
import type { NoteCode } from '@/lib/corner/notes'
import { REACTIONS, reactionAct, type Reaction } from '@/lib/corner/reactions'
import { cn } from '@/lib/utils'
import { PawnHead } from './PawnFace'
import { useSpeech } from './useSpeech'

/** Les huit réactions : à chaque fois son propre pion, qui en fait la tête. `wrap` : sur plusieurs rangs, sinon la rangée défile. */
export function ReactionRow({
  look,
  chosen,
  onReact,
  wrap = false,
  className,
}: {
  look: CornerLook
  chosen?: NoteCode | null
  onReact: (reaction: Reaction) => void
  wrap?: boolean
  className?: string
}) {
  const t = useTranslations('corner')
  const speech = useSpeech()
  return (
    <div role="group" aria-label={t('react')} className={cn('flex', wrap ? 'flex-wrap gap-x-3 gap-y-2' : 'corner-row shrink-0 gap-1 overflow-x-auto px-2.5 [&>:first-child]:ml-auto [&>:last-child]:mr-auto', className)}>
      {REACTIONS.map((reaction) => (
        <button
          key={reaction}
          type="button"
          aria-pressed={chosen === undefined ? undefined : chosen === reaction}
          onClick={() => onReact(reaction)}
          className="flex h-[92px] w-20 shrink-0 flex-col items-center rounded-2xl pt-0.5 transition-transform active:scale-95 focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-focus"
        >
          <PawnHead look={look} size={60} face={reactionAct(reaction).face} className={cn(chosen === reaction && 'border-4 border-gold')} />
          <span className="mt-1.5 whitespace-nowrap text-sm font-bold leading-[18px]">{speech.reaction(reaction)}</span>
        </button>
      ))}
    </div>
  )
}
