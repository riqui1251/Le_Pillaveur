"use client"

import { useId } from 'react'
import { useTranslations } from 'next-intl'
import type { AmbianceMode } from '@/lib/ambiance-mode'
import type { Player } from '@/lib/players'
import { Button } from '@/components/ui/button'
import { PlayingCard, PlayingCardBack, suitGlyph, suitIsRed } from '@/components/ui/PlayingCard'
import { PlayerCoaster } from '@/components/ui/PlayerCoaster'
import { PlayerName } from '@/components/ui/PlayerName'
import { cn } from '@/lib/utils'
import {
  COUPE_KINGS_TO_FINISH,
  COUPE_RULE_MAX_LENGTH,
  coupeHasInForce,
  coupeRuleFor,
  type CoupeCard,
  type CoupeRank,
  type CoupeSettings,
  type CoupeState,
} from '@/lib/coupe-du-roi/engine'

export type CoupeRuleText = { custom: boolean; title: string; text: string }

/**
 * Titre et texte d'un rang pour cette table : la version maison si la table
 * en a écrit une, sinon l'originale selon la coupe choisie et l'ambiance
 * (figée au clic « Commencer »).
 */
export function useCoupeRuleText(ambiance: AmbianceMode) {
  const t = useTranslations('games.coupe-du-roi')
  return (rank: CoupeRank, settings: CoupeSettings): CoupeRuleText => {
    const rule = coupeRuleFor(rank, settings.overrides)
    if (rule.kind === 'custom') return { custom: true, title: t('game.customTag'), text: rule.text }
    const variant = ambiance === 'soft' ? 'soft' : rank === 'K' && settings.cup === 'solo' ? 'solo' : 'text'
    return { custom: false, title: t(`rules.${rank}.title`), text: t(`rules.${rank}.${variant}`) }
  }
}

/** « 5 de cœur », « Roi de pique » : le nom lu par le lecteur d'écran. */
export function useCoupeCardName() {
  const t = useTranslations('games.coupe-du-roi')
  return (card: CoupeCard) => t('game.cardName', { rank: t(`ranks.${card.rank}`), suit: t(`suits.${card.suit}`) })
}

/**
 * Face de carte, rang AU CENTRE et en grand : on la lit depuis l'autre bout
 * de la table, les coins de 11 px n'y suffisent pas.
 */
export function CoupeCardFace({
  card,
  size,
  label,
  className,
}: {
  card: CoupeCard
  size: 'mini' | 'large'
  label?: string
  className?: string
}) {
  const ink = suitIsRed(card.suit) ? 'text-suit-red' : 'text-coal'
  const large = size === 'large'
  return (
    <PlayingCard
      suit={card.suit}
      rank={card.rank}
      corners={large}
      className={cn('flex flex-col items-center justify-center', large ? 'gap-1' : 'gap-0', className)}
    >
      {label && <span className="sr-only">{label}</span>}
      <span
        aria-hidden
        className={cn('font-poster', large ? 'text-[length:min(7rem,12dvh)] leading-[0.9]' : 'text-[19px] leading-none', ink)}
      >
        {card.rank}
      </span>
      <span aria-hidden className={cn(large ? 'text-[length:min(4rem,7dvh)]' : 'text-sm', 'leading-none', ink)}>
        {suitGlyph(card.suit)}
      </span>
    </PlayingCard>
  )
}

/** Les quatre rois : ceux qui sont sortis, face visible, puis les dos de ceux qui restent. */
export function KingsRow({ kings, className }: { kings: CoupeCard[]; className?: string }) {
  const t = useTranslations('games.coupe-du-roi')
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <span className="font-poster text-[26px] leading-none text-pop">{t('game.kings')}</span>
      <span aria-hidden className="dots-leader" />
      <div aria-hidden className="flex shrink-0 gap-1.5">
        {Array.from({ length: COUPE_KINGS_TO_FINISH }, (_, i) =>
          i < kings.length ? (
            <CoupeCardFace key={i} card={kings[i]} size="mini" className="h-12 w-[2.125rem] rounded-md" />
          ) : (
            <PlayingCardBack key={i} className="h-12 w-[2.125rem] rounded-md" />
          )
        )}
      </div>
      <span className="shrink-0 font-poster text-[30px] leading-none tabular-nums">
        {t('game.kingsCount', { count: kings.length, total: COUPE_KINGS_TO_FINISH })}
      </span>
    </div>
  )
}

function RoleRow({ label, player }: { label: string; player: Player | undefined }) {
  return (
    <li className="flex items-end gap-2 border-t-2 border-dashed border-line/40 py-2 first:border-t-0">
      <span className="min-w-0 text-base font-semibold leading-snug">{label}</span>
      {player && (
        <>
          <span aria-hidden className="dots-leader mb-1.5 min-w-[1rem]" />
          <span className="flex max-w-[55%] shrink-0 items-center gap-2">
            <PlayerCoaster player={player} className="h-8 w-8 text-base" />
            <span className="min-w-0 truncate font-poster text-[26px] leading-[1.15]">
              <PlayerName player={player} className="text-ink" />
            </span>
          </span>
        </>
      )}
    </li>
  )
}

/**
 * Ce que la table doit retenir : maître du pouce, maître des questions,
 * binômes et règles inventées. C'est tout l'intérêt de l'appli : plus
 * personne n'oublie qui a le pouce.
 */
export function InForceList({
  state,
  players,
  title,
  emptyText,
  className,
}: {
  state: CoupeState
  players: Player[]
  title: string
  /** Sans texte vide, le panneau ne s'affiche pas tant qu'il n'y a rien à retenir. */
  emptyText?: string
  className?: string
}) {
  const t = useTranslations('games.coupe-du-roi')
  const byId = (id: string | null) => (id ? players.find((p) => p.id === id) : undefined)
  const nameOf = (id: string) => byId(id)?.name ?? ''
  const pairs = state.playerIds.filter((id) => state.pairs[id] !== undefined)
  const empty = !coupeHasInForce(state)
  if (empty && !emptyText) return null

  return (
    <section className={cn('rounded-[18px] border-[2.5px] border-line bg-sheet px-4 pb-2 pt-4', className)}>
      <h3 className="font-poster text-[28px] leading-none text-pop">{title}</h3>
      {empty ? (
        <p className="py-2 text-base font-medium leading-snug">{emptyText}</p>
      ) : (
        <ul className="mt-1">
          {state.thumbMaster !== null && <RoleRow label={t('game.thumb')} player={byId(state.thumbMaster)} />}
          {state.questionMaster !== null && <RoleRow label={t('game.questions')} player={byId(state.questionMaster)} />}
          {pairs.map((id) => (
            <RoleRow key={`pair-${id}`} label={t('game.pairOf', { name: nameOf(id) })} player={byId(state.pairs[id])} />
          ))}
          {state.customRules.map((rule, i) => (
            <li key={`rule-${i}`} className="border-t-2 border-dashed border-line/40 py-2 first:border-t-0">
              <p className="text-[15px] font-bold text-pop">{t('game.ruleBy', { name: nameOf(rule.playerId) })}</p>
              <p className="break-words text-base font-semibold leading-snug">{rule.text}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Le joueur du 8 choisit son binôme : sélection ici, validation dans la barre du bas. */
export function PairPicker({
  chooser,
  candidates,
  selectedId,
  onSelect,
  ambiance,
}: {
  chooser: Player
  candidates: Player[]
  selectedId: string | null
  onSelect: (playerId: string) => void
  ambiance: AmbianceMode
}) {
  const t = useTranslations('games.coupe-du-roi')
  const titleId = useId()
  return (
    <section aria-labelledby={titleId} className="rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
      <h3 id={titleId} className="text-balance font-poster text-[30px] leading-[0.95]">
        {t('game.pair.title', { name: chooser.name })}
      </h3>
      <p className="mt-2 text-pretty text-base font-medium leading-snug">{ambiance === 'soft' ? t('game.pair.hintSoft') : t('game.pair.hint')}</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {candidates.map((player) => {
          const active = selectedId === player.id
          return (
            <button
              key={player.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(player.id)}
              className={cn(
                'flex min-h-[3.5rem] min-w-0 items-center gap-2 rounded-xl border-2 border-line px-2.5 py-2 text-left transition-colors',
                active ? 'bg-gold text-coal' : 'bg-sheet hover:bg-gold/40'
              )}
            >
              <PlayerCoaster player={player} className="h-10 w-10 text-xl" />
              {/* Nom entier, sur deux lignes s'il le faut : « Jean-Bapti… » ne dit pas qui on choisit. */}
              <span className="min-w-0 break-words font-poster text-[24px] leading-[1.05]">
                <PlayerName player={player} />
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

/** Le joueur du Valet écrit sa règle, ou en tire une au sort ; « Ajouter » vit dans la barre du bas. */
export function RuleComposer({
  author,
  value,
  onChange,
  onIdea,
  onSubmit,
}: {
  author: Player
  value: string
  onChange: (value: string) => void
  onIdea: () => void
  /** Reçoit l'instant de la touche Entrée : la barre ne prend qu'une action par double appui. */
  onSubmit: (timeStamp: number) => void
}) {
  const t = useTranslations('games.coupe-du-roi')
  const inputId = useId()
  return (
    <section className="rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
      <h3 className="text-balance font-poster text-[30px] leading-[0.95]">
        {t('game.newRule.title', { name: author.name })}
      </h3>
      <p className="mt-2 text-pretty text-base font-medium leading-snug">{t('game.newRule.hint')}</p>
      <label htmlFor={inputId} className="sr-only">
        {t('game.newRule.label')}
      </label>
      <textarea
        id={inputId}
        value={value}
        rows={2}
        maxLength={COUPE_RULE_MAX_LENGTH}
        enterKeyHint="done"
        placeholder={t('game.newRule.placeholder')}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          // Une règle tient sur une ligne : Entrée l'ajoute au lieu d'aller à la ligne.
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            onSubmit(e.timeStamp)
          }
        }}
        className="mt-3 block w-full resize-none rounded-xl border-2 border-line bg-paper px-4 py-3 text-base font-semibold text-ink placeholder:font-medium placeholder:text-ink/75"
      />
      <Button type="button" variant="quiet" size="game" className="mt-2 w-full" onClick={onIdea}>
        {t('game.newRule.idea')}
      </Button>
    </section>
  )
}
