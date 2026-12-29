"use client"

import { useRef, type CSSProperties, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { Pencil } from 'lucide-react'
import { AwningFringe } from '@/components/layout/AwningFringe'
import type { CornerLook } from '@/lib/corner/characters'
import type { CornerLayout, RoomGeometry } from '@/lib/corner/geometry'
import type { Act } from '@/lib/corner/temperaments'
import { wallPaint, type WallId } from '@/lib/corner/walls'
import { textWidth } from '@/lib/moods/lettering'
import type { AchievementType } from '@/lib/online/achievements'
import { cn } from '@/lib/utils'
import { PAWN_FEET, PAWN_RATIO, PosedPawn } from './PosedPawn'
import {
  Counter,
  Crest,
  Garland,
  Lamp,
  LampLight,
  Nail,
  Plate,
  ShelfBoard,
  ShelfPerson,
  Slate,
  Spotlight,
  TOUCH,
  type PlateView,
  type ShelfPersonView,
  type SlatePage,
} from './room-parts'

/** L'image d'un pion de cette largeur, debout sur `feet`. */
export function standing(x: number, feet: number, width: number): CSSProperties {
  const height = width * PAWN_RATIO
  return { left: x - width / 2, top: feet - ((PAWN_FEET + 12) * width) / 100, width, height }
}

export type RoomView = {
  name: string
  look: CornerLook
  /** La tête qu'il fait, et ses mains. */
  act?: Partial<Act>
  wall: WallId
  lampOff: boolean
  /** Il règle son caractère : le noir se fait autour de lui. */
  spot?: boolean
  slate: { pages: readonly SlatePage[]; index: number; label: string }
  nails: readonly { achievement: AchievementType | null; label: string }[]
  shelf: readonly ShelfPersonView[]
  plates: readonly [PlateView, PlateView]
  labels: { wall: string; lamp: string; sign: string; icon: string; pawn: string }
}

export type RoomTouch = {
  wall: () => void
  lamp: () => void
  slate: () => void
  nail: (nail: number) => void
  person: (id: string) => void
  sign: () => void
  icon: () => void
  pawn: () => void
}

/** L'enseigne en cours d'écriture : on tape directement dessus. */
export type SignWriting = { value: string; max: number; onChange: (value: string) => void; onCommit: () => void; onFocus: (focused: boolean) => void }

/**
 * La pièce : un mur, une étagère, un comptoir, et quelqu'un derrière. La même
 * chez soi et chez les autres ; ce que répond chaque objet vient de l'appelant.
 */
export function CornerRoom({
  layout,
  geo,
  view,
  touch,
  writing,
  close,
  aside,
  visitor,
  visitorAct,
  pawnRef,
  visitorRef,
  children,
  overlay,
}: {
  layout: CornerLayout
  geo: RoomGeometry
  view: RoomView
  touch: RoomTouch
  writing?: SignWriting
  /** Bouton de sortie posé sur le store (téléphone : sur ordinateur, il est dans le panneau). */
  close?: ReactNode
  /** À l'autre bout du store : le compte. */
  aside?: ReactNode
  /** Celui qui passe, accoudé à côté de l'hôte. */
  visitor?: CornerLook | null
  visitorAct?: Partial<Act>
  pawnRef?: React.Ref<HTMLImageElement>
  visitorRef?: React.Ref<HTMLImageElement>
  /** Posé sur le comptoir, derrière le pion : le mot, la cloche. */
  children?: ReactNode
  /** Devant tout : la bulle, la lettre, « TCHIN ! ». */
  overlay?: ReactNode
}) {
  const lit = !view.lampOff && !view.spot
  const host = visitor ? standing(geo.pair.host, geo.pawn.feet, geo.pair.width) : standing(geo.cx, geo.pawn.feet, geo.pawn.width)
  return (
    <div
      className="absolute left-0 top-0 origin-top-left select-none overflow-hidden"
      style={{ width: geo.w, height: geo.h, transform: layout.zoom === 1 ? undefined : `scale(${layout.zoom})` }}
    >
      <div aria-hidden className="absolute inset-x-0 top-[60px]" style={{ height: geo.wall - 60, ...wallPaint(view.wall, view.look.specialEffect) }} />
      <button type="button" aria-label={view.labels.wall} onClick={touch.wall} className={cn(TOUCH, 'inset-x-0 top-[82px] focus-visible:-outline-offset-4')} style={{ height: geo.counter - 82 }} />
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-[60px] h-[34px] bg-coal/20" />
      {lit && <LampLight geo={geo} />}
      {!view.spot && <Lamp geo={geo} lit={lit} label={view.labels.lamp} onTouch={touch.lamp} />}
      <Slate
        geo={geo}
        page={view.slate.pages[view.slate.index % view.slate.pages.length]}
        index={view.slate.index % view.slate.pages.length}
        count={view.slate.pages.length}
        label={view.slate.label}
        onTouch={touch.slate}
      />
      {view.nails.map(({ achievement, label }, nail) => (
        <Nail key={nail} geo={geo} nail={nail} achievement={achievement} label={label} onTouch={() => touch.nail(nail)} />
      ))}
      {geo.shelf && (
        <>
          <ShelfBoard geo={geo} top={geo.shelf.top} />
          {geo.shelf.places.map((left, i) => {
            const person = view.shelf[i]
            return person && <ShelfPerson key={i} person={person} left={left} top={geo.shelf!.people} onTouch={() => touch.person(person.id)} />
          })}
        </>
      )}
      <Counter geo={geo} />
      {!lit && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 top-[60px] animate-[corner-fade_.3s] motion-reduce:animate-none"
          style={{ background: view.spot ? 'rgba(20, 14, 34, .66)' : 'rgba(20, 14, 34, .58)' }}
        />
      )}
      {view.spot && (
        <>
          <Spotlight geo={geo} />
          <Lamp geo={geo} lit />
        </>
      )}
      <Garland geo={geo} lit={!lit} />

      <div aria-hidden className="absolute inset-x-0 top-0 h-[62px] bg-action" />
      <AwningFringe compact className="absolute inset-x-0 top-[60px]" />
      <Sign geo={geo} view={view} writing={writing} onTouch={touch.sign} />
      {aside && <div className="absolute left-1.5 top-2 z-10">{aside}</div>}
      {close && <div className="absolute right-1.5 top-2 z-10">{close}</div>}

      {children}
      <Plate geo={geo} side={0} plate={view.plates[0]} />
      <Plate geo={geo} side={1} plate={view.plates[1]} />
      <Crest geo={geo} look={view.look} label={view.labels.icon} onTouch={touch.icon} />

      {visitor && (
        <span aria-hidden className="pointer-events-none absolute" style={standing(geo.pair.self, geo.pawn.feet, geo.pair.width)}>
          <span className="relative block h-full w-full animate-[corner-arrive_.45s_cubic-bezier(.2,1.1,.35,1)] motion-reduce:animate-none">
            <PosedPawn look={visitor.pawn} act={visitorAct} imgRef={visitorRef} />
          </span>
        </span>
      )}
      <span aria-hidden className="pointer-events-none absolute transition-[left] duration-300 motion-reduce:transition-none" style={host}>
        <PosedPawn look={view.look.pawn} act={view.act} imgRef={pawnRef} />
      </span>
      <button
        type="button"
        aria-label={view.labels.pawn}
        onClick={touch.pawn}
        className={cn(TOUCH, 'rounded-3xl')}
        style={{ left: Number(host.left) + Number(host.width) * 0.12, top: Number(host.top) + 6, width: Number(host.width) * 0.76, height: Number(host.height) - 10 }}
      />
      {overlay}
    </div>
  )
}

/** Les lettres de l'enseigne ; un petit écran n'en laisse pas autant entre les deux boutons du store. */
const SIGN_ROOM = 214
const SIGN_AROUND = 150

/** Largeur d'un texte en capitales, comme l'enseigne l'écrit. */
const capitals = (text: string) => textWidth(text.toUpperCase())

/** L'enseigne au-dessus de la porte : « Chez Lina », ou « Lina » seule quand le nom prend toute la place. */
function Sign({ geo, view, writing, onTouch }: { geo: RoomGeometry; view: RoomView; writing?: SignWriting; onTouch: () => void }) {
  const t = useTranslations('corner')
  const input = useRef<HTMLInputElement>(null)
  const name = writing ? writing.value : view.name
  const shown = name.trim() || t('signName')
  const full = t.markup('sign', { name: shown, n: (chunks) => chunks })
  const room = Math.min(SIGN_ROOM, geo.w - SIGN_AROUND)
  const size = Math.min(42, room / capitals(full))
  const alone = size < 21
  const fontSize = alone ? Math.max(16, Math.min(28, room / capitals(shown))) : size
  const effect = view.look.specialEffect

  const written = (
    <span className="relative inline-block min-w-[24px]">
      <span className={cn('on-fx', effect && `on-fx-${effect}`, writing && !name.trim() && 'opacity-40')}>{shown}</span>
      {writing && (
        <input
          ref={input}
          type="text"
          aria-label={t('signName')}
          value={writing.value}
          maxLength={writing.max}
          autoComplete="nickname"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="done"
          onChange={(event) => writing.onChange(event.target.value)}
          onFocus={() => writing.onFocus(true)}
          onBlur={() => {
            writing.onFocus(false)
            writing.onCommit()
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            input.current?.blur()
          }}
          className="absolute -inset-y-1 -left-[5px] w-[calc(100%+22px)] rounded border-0 bg-transparent px-[5px] uppercase text-transparent caret-coal outline-none selection:bg-gold/60 focus-visible:ring-2 focus-visible:ring-coal/50"
          style={{ font: 'inherit' }}
        />
      )}
    </span>
  )

  return (
    <div
      className="absolute left-1/2 top-[9px] z-10 flex h-[58px] min-w-[150px] -translate-x-1/2 items-center justify-center whitespace-pre rounded-[13px] border-[2.5px] border-coal bg-carton px-[18px] font-poster uppercase leading-[1.1] text-coal"
      style={{ fontSize }}
    >
      {alone ? written : <span>{t.rich('sign', { name: shown, n: () => written })}</span>}
      {writing ? (
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-3 -right-3.5 grid h-8 w-8 place-items-center rounded-full border-[2.5px] border-coal bg-gold"
        >
          <Pencil className="h-4 w-4" strokeWidth={2.6} />
        </span>
      ) : (
        <button type="button" aria-label={view.labels.sign} onClick={onTouch} className={cn(TOUCH, '-inset-[3px] rounded-[13px]')} />
      )}
    </div>
  )
}
