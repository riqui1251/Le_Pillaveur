"use client"

import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { CORNER_TABS, SECTIONS, type CornerSection, type CornerTab } from '@/lib/corner/choices'
import type { Moment } from '@/lib/corner/temperaments'
import { textWidth } from '@/lib/moods/lettering'
import { cn } from '@/lib/utils'
import { CARD_GRID } from './ChoiceCards'
import { CloseCorner } from './CornerFrame'
import { PaperButton } from './room-parts'
import { useCornerNames } from './useCornerNames'

const ring = 'focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-focus'

type DrawerProps = {
  /** null : aucun, le tiroir montre chez qui passer. */
  tab: CornerTab | null
  section: CornerSection
  /** Change à chaque objet touché dans la pièce : la rubrique vient sous les yeux. */
  jump: number
  onTab: (tab: CornerTab) => void
  onSection: (section: CornerSection) => void
  onClose: () => void
  cards: (section: CornerSection) => ReactNode
  /** Sous les onglets, quand il n'y a qu'une rubrique : ce qu'on fait ici, ou ce qui vient de se passer. */
  hint: ReactNode
  /** Ceux chez qui passer, à la place des rubriques. */
  neighbours: ReactNode
}

const several = (tab: CornerTab | null): tab is CornerTab => tab !== null && SECTIONS[tab].length > 1

/** Ce que les onglets prennent sans leurs mots : trois intervalles, et huit pixels de chaque côté de chacun. */
const TABS_AIR = 3 * 6 + 4 * 16

/** Les onglets, en lettres aussi grandes que la place le permet ; en dessous de `smallest`, ils passent sur deux rangs. */
function Tabs({ tab, onTab, smallest, className }: { tab: CornerTab | null; onTab: (tab: CornerTab) => void; smallest: number; className?: string }) {
  const t = useTranslations('corner')
  const letters = textWidth(CORNER_TABS.map((id) => t(`tabs.${id}`)).join(''))
  return (
    <div className={className} style={{ containerType: 'inline-size' }}>
      <div
        role="group"
        aria-label={t('change')}
        className="flex flex-wrap gap-1.5 font-poster text-[20px] leading-none text-coal"
        style={{ fontSize: `clamp(${smallest}px, calc((100cqw - ${TABS_AIR + 1}px) / ${letters.toFixed(2)}), 22px)` }}
      >
        {CORNER_TABS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === tab}
            onClick={() => onTab(id)}
            className={cn('h-11 flex-auto whitespace-nowrap rounded-[14px] px-2 transition-colors', ring, id === tab ? 'bg-gold' : 'bg-cream')}
          >
            {t(`tabs.${id}`)}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Au téléphone : une rubrique à la fois, en une rangée qui défile. */
export function DrawerBelow({ tab, section, jump, onTab, onSection, onClose, cards, hint, neighbours, done }: DrawerProps & { done: boolean }) {
  const t = useTranslations('corner')
  const names = useCornerNames()
  const row = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)

  // Ce qui est porté se voit d'emblée, même au bout d'une longue rangée.
  useEffect(() => {
    for (const line of [row.current, bar.current]) {
      const chosen = line?.querySelector<HTMLElement>('[aria-pressed="true"], [data-kept]')
      if (line) line.scrollLeft = chosen ? chosen.offsetLeft - (line.clientWidth - chosen.offsetWidth) / 2 : 0
    }
  }, [tab, section, jump])

  return (
    <div className="flex h-full flex-col">
      <Tabs tab={tab} onTab={onTab} smallest={14} className="mx-3 mt-2 h-11 shrink-0" />
      {several(tab) ? (
        <div ref={bar} role="group" aria-label={t(`tabs.${tab}`)} className="corner-row relative flex shrink-0 gap-0.5 overflow-x-auto px-2.5">
          {SECTIONS[tab].map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === section}
              onClick={() => onSection(id)}
              className={cn(
                'h-11 flex-auto whitespace-nowrap border-b-[3px] px-2 text-[15px] font-bold transition-colors',
                ring,
                id === section ? 'border-action' : 'border-transparent'
              )}
            >
              {names.section(id)}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex h-11 shrink-0 items-center gap-3 px-3.5 text-[15px] font-semibold">{hint}</div>
      )}
      <div ref={row} className="corner-row relative flex shrink-0 gap-2 overflow-x-auto overscroll-x-contain px-3 py-1">
        {tab ? cards(section) : neighbours}
      </div>
      {done && (
        <PaperButton onClick={onClose} className="mx-3.5 mt-1 h-[54px] rounded-2xl bg-gold text-[30px]">
          {t('done')}
        </PaperButton>
      )}
    </div>
  )
}

/** Sur grand écran : toutes les rubriques de l'onglet, l'une sous l'autre. `cross` : la sortie est ici, pas sur le store. */
export function DrawerBeside({
  tab,
  section,
  jump,
  onTab,
  onSection,
  onClose,
  cards,
  hint,
  neighbours,
  lines,
  done,
  cross,
}: DrawerProps & {
  /** Ce que dit le pion, moment par moment : tout tient à l'écran, on choisit celui qu'on règle. */
  lines: readonly { moment: Moment; name: string; text: string }[]
  done: boolean
  cross: boolean
}) {
  const t = useTranslations('corner')
  const names = useCornerNames()
  const list = useRef<HTMLDivElement>(null)
  const heads = useRef(new Map<CornerSection, HTMLElement>())
  const target = useRef(section)
  useEffect(() => {
    target.current = section
  })

  useEffect(() => {
    const box = list.current
    const kept = box?.querySelector<HTMLElement>('[data-kept]')
    const head = heads.current.get(target.current)
    if (kept) kept.scrollIntoView({ block: 'nearest' })
    else if (box) box.scrollTop = head ? head.offsetTop - 4 : 0
  }, [jump, tab])

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-3.5 pb-2.5 pt-3.5">
        <Tabs tab={tab} onTab={onTab} smallest={16} className="min-w-0 flex-1" />
        {cross && <CloseCorner onTouch={onClose} />}
      </div>
      <div ref={list} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4 pt-1" style={{ scrollbarWidth: 'thin', scrollbarColor: 'var(--coal) transparent' }}>
        {!several(tab) && <div className="pb-3 text-[17px] font-semibold leading-[22px]">{hint}</div>}
        {!tab && neighbours}
        {tab === 'car' && (
          <>
            <p className="pb-3 text-[17px] font-semibold leading-[22px]">{t('hintTemper')}</p>
            <div className={CARD_GRID}>{cards(section)}</div>
            <div role="group" aria-label={t('hintTemper')} className="mt-6 grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(260px,40%)),1fr))] gap-2.5">
              {lines.map(({ moment, name, text }) => (
                <button
                  key={moment}
                  type="button"
                  aria-pressed={moment === section}
                  onClick={() => onSection(moment)}
                  className={cn('flex min-h-[66px] items-center gap-3 rounded-2xl border-[2.5px] px-3.5 py-1.5 text-left transition-colors', ring, moment === section ? 'border-coal bg-gold' : 'border-coal/40 bg-cream')}
                >
                  <span className="w-[74px] shrink-0 text-base font-bold leading-[18px]">{name}</span>
                  <b className="min-w-0 flex-1 text-balance font-poster text-[25px] leading-[0.95]">{text}</b>
                </button>
              ))}
            </div>
          </>
        )}
        {tab && tab !== 'car' && SECTIONS[tab].map((id) => (
          <section
            key={id}
            aria-label={names.section(id)}
            ref={(node) => {
              if (node) heads.current.set(id, node)
              else heads.current.delete(id)
            }}
            className="pb-5"
          >
            {several(tab) && <h3 className="mb-2 font-poster text-[27px] leading-[1.1]">{names.section(id)}</h3>}
            <div className={CARD_GRID}>{cards(id)}</div>
          </section>
        ))}
      </div>
      {done && (
        <div className="border-t-[2.5px] border-coal px-5 py-3">
          <PaperButton onClick={onClose} className="h-[58px] w-full rounded-[18px] bg-gold text-[34px]">
            {t('done')}
          </PaperButton>
        </div>
      )}
    </div>
  )
}
