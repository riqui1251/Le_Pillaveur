"use client"

import { useTranslations } from 'next-intl'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { NEIGHBOUR_GROUPS, visitOf, type CornerVisit } from '@/lib/corner/visit'
import { wallPalette } from '@/lib/corner/walls'
import { BlankCards, CARD_GRID, CARD_HEIGHT, Card } from './ChoiceCards'
import { quietFace } from './PawnFace'
import type { NeighbourList } from './useNeighbours'

/** Chez qui passer, groupe par groupe : à la file au téléphone, en grilles quand il y a la place (`roomy`). */
export function NeighbourCards({
  neighbours: { people, failed, load },
  roomy,
  last,
  onVisit,
}: {
  neighbours: NeighbourList
  roomy: boolean
  /** De chez qui on revient. */
  last: string | null
  onVisit: (visit: CornerVisit) => void
}) {
  const t = useTranslations('corner')
  if (!people) {
    if (!failed) return roomy ? <div className={CARD_GRID}><BlankCards /></div> : <BlankCards />
    return (
      <Alone roomy={roomy}>
        {t('calls.failed')}
        <button
          type="button"
          onClick={() => void load()}
          className="min-h-[44px] px-2 font-bold underline decoration-action decoration-[3px] underline-offset-4 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus"
        >
          {t('retry')}
        </button>
      </Alone>
    )
  }

  const groups = NEIGHBOUR_GROUPS.filter((group) => people[group].length > 0)
  if (groups.length === 0) return <Alone roomy={roomy}>{t('calls.empty')}</Alone>
  return groups.map((group) => {
    const heading = t(`calls.${group}`)
    const cards = people[group].map((one) => (
      <Card
        key={one.userId}
        label={t('note.visit', { name: one.name })}
        text={one.name}
        tint={wallPalette(one.look.specialEffect).base}
        kept={one.userId === last}
        onTouch={() => onVisit(visitOf(one))}
      >
        <PlayerPawn look={one.look.pawn} height={72} face={quietFace(one.look)} className="mt-0.5" />
      </Card>
    ))
    return roomy ? (
      <section key={group} aria-label={heading} className="pb-5">
        <h3 className="mb-2 font-poster text-[27px] leading-[1.1]">{heading}</h3>
        <div className={CARD_GRID}>{cards}</div>
      </section>
    ) : (
      <section key={group} aria-label={heading} className="flex shrink-0 gap-2">
        <h3 className="flex w-[78px] shrink-0 items-center justify-center text-balance text-center font-poster text-[21px] leading-[0.95]">{heading}</h3>
        {cards}
      </section>
    )
  })
}

/** Une phrase à la place des cartes, dans la même hauteur. */
function Alone({ roomy, children }: { roomy: boolean; children: React.ReactNode }) {
  return (
    <p
      role="status"
      className={roomy ? 'text-pretty text-[17px] font-medium leading-6' : 'flex w-full flex-col items-center justify-center text-balance px-3 text-center text-[15px] font-medium leading-5'}
      style={roomy ? undefined : { height: CARD_HEIGHT }}
    >
      {children}
    </p>
  )
}
