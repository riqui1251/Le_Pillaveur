"use client"

import { memo, useMemo, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { PlayerIconById } from '@/components/icons/PlayerIcons'
import { PawnPicto } from '@/components/pawns/pawn-pictos'
import { pawnThumbLook } from '@/components/pawns/pawn-screen'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import type { CornerLook } from '@/lib/corner/characters'
import { ACHIEVEMENT_ICONS, isMoment, isPawnSection, optionsOf, type CornerSection } from '@/lib/corner/choices'
import { isReworked, speechOf, type Temper, type Voice } from '@/lib/corner/temperaments'
import { wallPaint, wallPalette, type WallId } from '@/lib/corner/walls'
import { ACHIEVEMENT_TYPES, type AchievementType } from '@/lib/online/achievements'
import type { UnlockContext } from '@/lib/online/cosmetics'
import type { PawnSlot } from '@/lib/pawns/catalog'
import type { PawnLook } from '@/lib/pawns/look'
import { cn } from '@/lib/utils'
import { PawnFaceImage, quietFace } from './PawnFace'
import { Medallion } from './room-parts'
import { useCornerNames } from './useCornerNames'

/** Hauteur d'une carte, et de la rangée qui les porte. */
export const CARD_HEIGHT = 104
/** Les cartes quand il y a la place de plusieurs rangs. */
export const CARD_GRID = 'grid grid-cols-[repeat(auto-fill,82px)] justify-between gap-x-2.5 gap-y-[11px]'

export type TryOn = { section: CornerSection; id: string | null; level: number }

/** Une carte : ce que c'est, en image ; son nom, ou le niveau qui l'ouvre. Sans `text`, l'image prend tout. */
export function Card({
  label,
  text,
  on,
  trying,
  locked = false,
  kept,
  tint,
  children,
  onTouch,
}: {
  label: string
  text: string | null
  /** Portée ou non ; absent : la carte ne se porte pas, elle mène ailleurs. */
  on?: boolean
  trying?: boolean
  locked?: boolean
  /** Celle qu'on doit retrouver sous les yeux, sans qu'elle soit portée. */
  kept?: boolean
  tint?: string
  children: ReactNode
  onTouch: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      data-kept={kept || undefined}
      onClick={onTouch}
      className={cn(
        'relative block w-[82px] shrink-0 overflow-hidden rounded-[14px] border-[2.5px] border-coal text-coal transition-transform active:scale-[0.97] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-1 focus-visible:outline-focus',
        on && text === null ? 'bg-gold' : 'bg-cream'
      )}
      style={{ height: CARD_HEIGHT, background: tint }}
    >
      <span className={cn('absolute inset-x-0 top-0 grid place-items-center', text === null ? 'h-full' : 'h-[77px]', locked && 'opacity-50')}>{children}</span>
      {text !== null && (
        <span
          className={cn(
            'absolute inset-x-0 bottom-0 flex min-h-[23px] items-center justify-center px-0.5 pb-[3px] pt-0.5',
            on ? 'bg-gold' : trying ? 'bg-[#fdc9c4]' : 'bg-carton'
          )}
        >
          <span className="line-clamp-2 min-w-0 hyphens-auto text-balance break-words text-center text-[13px] font-bold leading-[14px]">{text}</span>
        </span>
      )}
    </button>
  )
}

/** Tant que le coin n'a pas répondu : des cartes blanches plutôt que des niveaux faux. */
export function BlankCards() {
  return Array.from({ length: 6 }, (_, i) => (
    <span key={i} aria-hidden className="block w-[82px] shrink-0 rounded-[14px] border-[2.5px] border-coal/25 bg-cream" style={{ height: CARD_HEIGHT }} />
  ))
}

/** Une pièce du pion, seule sur sa silhouette. */
const PieceThumb = memo(function PieceThumb({ slot, id, style, shape, finish, base }: { slot: PawnSlot; id: string } & Pick<PawnLook, 'style' | 'shape' | 'finish' | 'base'>) {
  const look = useMemo(() => pawnThumbLook({ style, shape, finish, base } as PawnLook, slot, id), [slot, id, style, shape, finish, base])
  if ((slot === 'trail' || slot === 'win') && id !== 'none') return <PawnPicto slot={slot} id={id} size={58} />
  return <PlayerPawn look={look} height={68} className="mb-1.5" />
})

/** Les cartes d'une rubrique. */
export function ChoiceCards({
  section,
  ctx,
  look,
  voice,
  who,
  lookOf,
  wall,
  earned,
  hung,
  tryOn,
  onPick,
}: {
  section: CornerSection
  ctx: UnlockContext
  /** Ce que porte le pion, sans l'essai en cours. */
  look: CornerLook
  voice: Voice
  who: string
  lookOf: (id: string) => CornerLook
  wall: WallId
  earned: readonly AchievementType[]
  /** Succès au mur. */
  hung: readonly AchievementType[]
  tryOn: TryOn | null
  onPick: (section: CornerSection, id: string | null, lockedAt: number | null) => void
}) {
  const t = useTranslations('corner')
  const names = useCornerNames()
  const options = useMemo(() => optionsOf(section, ctx, who), [section, ctx, who])

  return options.map(({ id, lockedAt }) => {
    const locked = lockedAt !== null
    const trying = tryOn?.section === section && tryOn.id === id
    const name = section === 'gens' ? names.person(id ?? who) : names.option(section, id)
    const card = {
      trying,
      locked,
      label: locked ? t('locked', { name, level: lockedAt }) : name,
      // Une icône parle d'elle-même, et n'a de nom qu'en français.
      text: locked ? t('level', { level: lockedAt }) : section === 'icone' ? null : names.option(section, id),
      onTouch: () => onPick(section, id, lockedAt),
    }
    const worn = (value: string | null) => value === id && tryOn?.section !== section
    const key = `${section}-${id}`

    if (isMoment(section)) {
      const his = id === voice.temper
      const { face } = speechOf(his ? voice : { temper: id as Temper }, section)
      return (
        <Card key={key} {...card} on={his && !tryOn} text={his && isReworked(voice) ? t('yourWay') : card.text} tint={wallPalette(look.specialEffect).base}>
          <PawnFaceImage look={look.pawn} face={face} className="h-[77px] w-[77px]" />
        </Card>
      )
    }
    if (isPawnSection(section) && id) {
      return (
        <Card key={key} {...card} on={worn(look.pawn[section])}>
          <PieceThumb slot={section} id={id} style={look.pawn.style} shape={look.pawn.shape} finish={look.pawn.finish} base={look.pawn.base} />
        </Card>
      )
    }
    switch (section) {
      case 'gens': {
        const person = lookOf(id!)
        return (
          <Card key={key} {...card} on={id === who} tint={wallPalette(person.specialEffect).base}>
            <PlayerPawn look={person.pawn} height={72} face={locked ? undefined : quietFace(person)} className="mt-0.5" />
          </Card>
        )
      }
      case 'mur':
        return (
          <Card key={key} {...card} on={worn(wall)}>
            <span className="h-full w-full" style={wallPaint(id as WallId, look.specialEffect)} />
          </Card>
        )
      case 'enseigne':
        return (
          <Card key={key} {...card} on={worn(look.specialEffect)}>
            <span className="h-full w-full" style={wallPaint('rayures', id)} />
          </Card>
        )
      case 'bord':
        return (
          <Card key={key} {...card} on={worn(look.iconFrame)}>
            <Medallion look={{ ...look, iconFrame: id }} size={42} />
          </Card>
        )
      case 'icone':
        return (
          <Card key={key} {...card} on={worn(look.icon)}>
            <PlayerIconById id={id} className="h-[52px] w-[52px]" />
          </Card>
        )
      default: {
        const type = ACHIEVEMENT_TYPES.find((known) => known === id)
        if (!type) return null
        const won = earned.includes(type)
        const onWall = hung.includes(type)
        return (
          <Card
            key={key}
            {...card}
            on={onWall}
            text={t(`frameStates.${onWall ? 'hung' : won ? 'earned' : 'missing'}`)}
            tint={won ? 'var(--carton)' : undefined}
          >
            <PlayerIconById id={ACHIEVEMENT_ICONS[type]} className={cn('h-11 w-11', !won && 'opacity-30')} />
          </Card>
        )
      }
    }
  })
}
