"use client"

import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { CORNER_TABS, SECTIONS, tabOf, type CornerSection, type CornerTab } from '@/lib/corner/choices'
import { cn } from '@/lib/utils'
import { CloseCorner } from './CornerFrame'
import { PaperButton } from './room-parts'
import { useCornerNames } from './useCornerNames'

/** Ce que demande le tiroir sous la pièce : sans, puis avec « C'est bon ». */
export const DRAWER_HEIGHT = 212
export const DRAWER_HEIGHT_DONE = 276

const ring = 'focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-focus'

type DrawerProps = {
  section: CornerSection
  /** Change à chaque objet touché dans la pièce : la rubrique vient sous les yeux. */
  jump: number
  onTab: (tab: CornerTab) => void
  onSection: (section: CornerSection) => void
  onClose: () => void
  cards: (section: CornerSection) => ReactNode
}

function Tabs({ tab, onTab, className }: { tab: CornerTab; onTab: (tab: CornerTab) => void; className?: string }) {
  const t = useTranslations('corner')
  return (
    <div role="group" aria-label={t('change')} className={cn('flex gap-1.5', className)}>
      {CORNER_TABS.map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === tab}
          onClick={() => onTab(id)}
          className={cn(
            'h-11 min-w-0 flex-auto whitespace-nowrap rounded-[14px] px-2 font-poster text-[22px] leading-none text-coal transition-colors',
            ring,
            id === tab ? 'bg-gold' : 'bg-cream'
          )}
        >
          {t(`tabs.${id}`)}
        </button>
      ))}
    </div>
  )
}

/** Au téléphone : une rubrique à la fois, en une rangée qui défile. */
export function DrawerBelow({ section, jump, onTab, onSection, onClose, cards, done }: DrawerProps & { done: boolean }) {
  const t = useTranslations('corner')
  const names = useCornerNames()
  const tab = tabOf(section)
  const row = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)

  // Ce qui est porté se voit d'emblée, même au bout d'une longue rangée.
  useEffect(() => {
    for (const line of [row.current, bar.current]) {
      const chosen = line?.querySelector<HTMLElement>('[aria-pressed="true"]')
      if (line) line.scrollLeft = chosen ? chosen.offsetLeft - (line.clientWidth - chosen.offsetWidth) / 2 : 0
    }
  }, [section, jump])

  return (
    <div className="flex h-full flex-col">
      <Tabs tab={tab} onTab={onTab} className="px-3 pt-2" />
      {SECTIONS[tab].length > 1 ? (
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
        <p className="flex h-11 shrink-0 items-center truncate px-3.5 text-[15px] font-semibold">{t('hint')}</p>
      )}
      <div ref={row} className="corner-row relative flex shrink-0 gap-2 overflow-x-auto overscroll-x-contain px-3 py-1">
        {cards(section)}
      </div>
      {done && (
        <PaperButton onClick={onClose} className="mx-3.5 mt-1 h-[54px] rounded-2xl bg-gold text-[30px]">
          {t('done')}
        </PaperButton>
      )}
    </div>
  )
}

/** Sur grand écran : toutes les rubriques de l'onglet, l'une sous l'autre. */
export function DrawerBeside({ section, jump, onTab, onClose, cards, done }: Omit<DrawerProps, 'onSection'> & { done: boolean }) {
  const t = useTranslations('corner')
  const names = useCornerNames()
  const tab = tabOf(section)
  const list = useRef<HTMLDivElement>(null)
  const heads = useRef(new Map<CornerSection, HTMLElement>())
  const target = useRef(section)
  useEffect(() => {
    target.current = section
  })

  useEffect(() => {
    const box = list.current
    const head = heads.current.get(target.current)
    if (box) box.scrollTop = head ? head.offsetTop - 4 : 0
  }, [jump, tab])

  const several = SECTIONS[tab].length > 1
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-3.5 pb-2.5 pt-3.5">
        <Tabs tab={tab} onTab={onTab} className="min-w-0 flex-1" />
        <CloseCorner onTouch={onClose} />
      </div>
      <div ref={list} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4 pt-1" style={{ scrollbarWidth: 'thin', scrollbarColor: 'var(--coal) transparent' }}>
        {!several && <p className="pb-3 text-[17px] font-semibold leading-[22px]">{t('hint')}</p>}
        {SECTIONS[tab].map((id) => (
          <section
            key={id}
            aria-label={names.section(id)}
            ref={(node) => {
              if (node) heads.current.set(id, node)
              else heads.current.delete(id)
            }}
            className="pb-5"
          >
            {several && <h3 className="mb-2 font-poster text-[27px] leading-[1.1]">{names.section(id)}</h3>}
            <div className="grid grid-cols-[repeat(auto-fill,82px)] justify-between gap-x-2.5 gap-y-[11px]">{cards(id)}</div>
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
