"use client"

import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight, RotateCw, X } from 'lucide-react'
import { PlayerIconById } from '@/components/icons/PlayerIcons'
import { OnlinePlayerIcon } from '@/components/online/OnlinePlayerTag'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import type { CornerLook } from '@/lib/corner/characters'
import { ACHIEVEMENT_ICONS } from '@/lib/corner/choices'
import { preferencesOf } from '@/lib/corner/corner'
import type { RoomGeometry } from '@/lib/corner/geometry'
import { textWidth } from '@/lib/moods/lettering'
import type { AchievementType } from '@/lib/online/achievements'
import type { PawnFace } from '@/lib/pawns/expressions'
import { cn } from '@/lib/utils'
import { PawnHead, quietFace } from './PawnFace'

/**
 * Les objets de la pièce, dessinés dans ses unités (voir geometry.ts). Le bois,
 * l'ardoise et l'abat-jour ont leurs couleurs à eux : c'est une illustration.
 */
const WOOD = '#8a5230'
const WOOD_SEAM = '#744220'
export const SHELF = '#8f5730'
const BRACKET = '#6b3d22'
const PLANK = '#d39a58'
const PLANK_SHINE = '#efc48b'
export const SLATE_FRAME = '#b0763f'
export const SLATE_STONE = '#23302b'
const SHADE = '#17694a'
const SHADE_DARK = '#0f4a34'
const GLOW = '#fff6d0'
const BULBS = ['#ff5a4d', '#fcbb28', '#4fd08a', '#5fb4ff', '#ff8ad0']
const BULB_OFF = '#efe0c4'

/** Toute chose qui se touche dans la pièce. */
export const TOUCH =
  'absolute block focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-1 focus-visible:outline-focus'

/** Le plus grand corps qui tient dans `width` en lettre d'affiche. */
export function fitted(text: string, width: number, max: number, min = 14): number {
  const size = Math.min(max, width / Math.max(0.5, textWidth(text)))
  return Math.max(min, Math.floor(size * 10) / 10)
}

export function LampLight({ geo }: { geo: RoomGeometry }) {
  const reach = geo.counter - geo.light + 4
  return (
    <svg
      aria-hidden
      width={390}
      height={reach}
      viewBox={`0 0 390 ${reach}`}
      className="pointer-events-none absolute"
      style={{ left: geo.cx - 195, top: geo.light }}
    >
      <path d={`M157 0H233L342 ${reach}H48Z`} fill={GLOW} opacity={0.34} />
    </svg>
  )
}

/** Quand on règle son caractère : la pièce s'éteint, la lampe ne garde que le pion. */
export function Spotlight({ geo }: { geo: RoomGeometry }) {
  const reach = geo.counter - geo.light + 4
  return (
    <svg
      aria-hidden
      width={390}
      height={reach + 12}
      viewBox={`0 0 390 ${reach + 12}`}
      className="pointer-events-none absolute animate-[corner-fade_.3s] motion-reduce:animate-none"
      style={{ left: geo.cx - 195, top: geo.light }}
    >
      <path d={`M157 0H233L322 ${reach}H68Z`} fill={GLOW} opacity={0.4} />
      <ellipse cx={195} cy={reach} rx={127} ry={11} fill={GLOW} opacity={0.55} />
    </svg>
  )
}

/** Sans `onTouch`, elle éclaire seulement. */
export function Lamp({ geo, lit, label, onTouch }: { geo: RoomGeometry; lit: boolean; label?: string; onTouch?: () => void }) {
  const Tag = onTouch ? 'button' : 'span'
  return (
    <Tag
      type={onTouch ? 'button' : undefined}
      aria-hidden={onTouch ? undefined : true}
      aria-label={label}
      onClick={onTouch}
      className={TOUCH}
      style={{ left: geo.lamp[0], top: geo.lamp[1], width: 104, height: 88 }}
    >
      <svg aria-hidden width={104} height={96} viewBox="0 0 104 96" className="absolute left-0 top-0 stroke-coal" strokeLinejoin="round">
        <path d="M52 0V36" strokeWidth={3.5} />
        <path d="M41 66a11 11 0 0 0 22 0z" fill={lit ? '#fff3b8' : '#b9ad97'} strokeWidth={2.5} />
        <path d="M39 36h26l25 30H14z" fill={SHADE} strokeWidth={2.8} />
        <path d="M65 36l25 30H72L58 36z" fill={SHADE_DARK} stroke="none" />
        <path d="M39 36h26l25 30H14z" fill="none" strokeWidth={2.8} />
        <path d="M43 36v-6h18v6z" className="fill-gold" strokeWidth={2.5} />
      </svg>
    </Tag>
  )
}

const GARLAND: readonly (readonly [x: number, y: number])[] = [
  [14, 14.5], [54, 17], [94, 12.5], [134, 13.5], [175, 13], [215, 13.5], [256, 13], [296, 13.5], [336, 11], [376, 8.5],
]

/** La guirlande : éteinte sous la lampe, en couleurs quand la pièce est sombre. */
export function Garland({ geo, lit }: { geo: RoomGeometry; lit: boolean }) {
  const x = (n: number) => (n * geo.w) / 390
  const wire = `M${x(-6)} 6Q${x(34)} 30 ${x(74)} 10T${x(154)} 10T${x(236)} 10T${x(316)} 10T${x(396)} 6`
  return (
    <svg
      aria-hidden
      width={geo.w}
      height={40}
      viewBox={`0 0 ${geo.w} 40`}
      className="pointer-events-none absolute left-0 stroke-coal"
      style={{ top: geo.garland }}
    >
      <path d={wire} fill="none" strokeWidth={2} />
      {GARLAND.map(([n, y], i) => (
        <circle key={n} cx={x(n)} cy={y + 0.5} r={5.5} fill={lit ? BULBS[i % BULBS.length] : BULB_OFF} strokeWidth={2} />
      ))}
    </svg>
  )
}

export type SlatePage = { title: string; bar?: number; middle?: string; small?: string }

export function Slate({
  geo,
  page,
  index,
  count,
  label,
  onTouch,
}: {
  geo: RoomGeometry
  page: SlatePage
  index: number
  count: number
  label: string
  onTouch: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onTouch}
      className={TOUCH}
      style={{ left: geo.slate[0], top: geo.slate[1], width: 126 * geo.scale, height: 140 * geo.scale }}
    >
      <SlateBoard page={page} index={index} count={count} scale={geo.scale} />
    </button>
  )
}

function SlateBoard({ page, index, count, scale }: { page: SlatePage; index: number; count: number; scale: number }) {
  return (
    <span
      className="absolute left-0 top-0 block h-[140px] w-[126px] origin-top-left rounded-[9px] border-[2.5px] border-coal text-center text-cream"
      style={{ background: SLATE_FRAME, transform: scale === 1 ? undefined : `scale(${scale})` }}
    >
      <span className="absolute inset-[6px] rounded border-2 border-coal" style={{ background: SLATE_STONE }} />
      <b
        className="absolute inset-x-2.5 top-[15px] whitespace-nowrap font-poster leading-none"
        style={{ fontSize: fitted(page.title, 98, 32) }}
      >
        {page.title}
      </b>
      {page.bar !== undefined && (
        <span className="absolute left-[17px] top-[56px] h-[15px] w-[87px] rounded-lg border-2 border-cream p-0.5">
          <span
            className="block h-full origin-left rounded bg-gold transition-transform duration-500 motion-reduce:transition-none"
            style={{ transform: `scaleX(${Math.max(0.05, Math.min(1, page.bar))})` }}
          />
        </span>
      )}
      {page.middle && (
        <b
          className="absolute inset-x-2.5 top-[51px] whitespace-nowrap font-poster leading-[1.1] text-gold"
          style={{ fontSize: fitted(page.middle, 98, 25) }}
        >
          {page.middle}
        </b>
      )}
      {page.small && (
        <span className="absolute inset-x-2.5 top-[79px] text-balance text-sm font-semibold leading-[17px]">{page.small}</span>
      )}
      {count > 1 && (
        <span className="absolute inset-x-0 bottom-[11px] flex justify-center gap-[5px]">
          {Array.from({ length: count }, (_, i) => (
            <span key={i} className={cn('h-1.5 w-1.5 rounded-full bg-cream', i !== index && 'opacity-40')} />
          ))}
        </span>
      )}
    </span>
  )
}

/** Un clou du mur : un succès sous verre, ou la place d'un prochain. */
export function Nail({
  geo,
  nail,
  achievement,
  label,
  onTouch,
}: {
  geo: RoomGeometry
  nail: number
  achievement: AchievementType | null
  label: string
  onTouch: () => void
}) {
  const [left, top] = geo.frames[nail]
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onTouch}
      className={TOUCH}
      style={{ left, top, width: 56 * geo.frameScale, height: 66 * geo.frameScale }}
    >
      <span
        key={achievement ?? 'free'}
        className="absolute left-0 top-0 block origin-top-left"
        style={{ transform: geo.frameScale === 1 ? undefined : `scale(${geo.frameScale})` }}
      >
        {achievement ? (
          <AchievementFrame id={achievement} />
        ) : (
          <span className="grid h-[66px] w-14 place-items-center rounded-md border-[2.5px] border-dashed border-coal bg-carton/50 font-poster text-[32px] leading-none text-coal">
            ?
          </span>
        )}
      </span>
    </button>
  )
}

export function AchievementFrame({ id, className }: { id: AchievementType; className?: string }) {
  return (
    <span className={cn('relative block h-[66px] w-14 rounded-md border-[2.5px] border-coal bg-gold', className)}>
      <span className="absolute left-[4.5px] top-[4.5px] grid h-[52px] w-[42px] place-items-center border-2 border-coal bg-carton text-coal">
        <PlayerIconById id={ACHIEVEMENT_ICONS[id]} className="h-[34px] w-[34px]" />
      </span>
    </span>
  )
}

export function ShelfBoard({ geo, top }: { geo: RoomGeometry; top: number }) {
  return (
    <svg
      aria-hidden
      width={geo.w}
      height={42}
      viewBox={`0 0 ${geo.w} 42`}
      className="pointer-events-none absolute left-0 stroke-coal"
      style={{ top }}
      strokeLinejoin="round"
    >
      <path d={`M30 20v18l18-18zM${geo.w - 48} 20v18l18-18z`} fill={BRACKET} strokeWidth={2.2} />
      <rect x={6} y={2} width={geo.w - 12} height={21} rx={4} fill={SHELF} strokeWidth={2.5} />
    </svg>
  )
}

/** `face` : celle qu'il fait en parlant ; sans elle, celle de son caractère. */
export type ShelfPersonView = { id: string; look: CornerLook; name: string; label: string; fresh: boolean; face?: PawnFace }

export function ShelfPerson({ person, left, top, onTouch }: { person: ShelfPersonView; left: number; top: number; onTouch: () => void }) {
  return (
    <button type="button" aria-label={person.label} onClick={onTouch} className={TOUCH} style={{ left, top, width: 56, height: 100 }}>
      <span key={person.id} className="absolute left-0 top-0 grid h-20 w-14 animate-[corner-settle_.4s_cubic-bezier(.3,1.2,.4,1)] place-items-end justify-items-center motion-reduce:animate-none" style={{ transformOrigin: '50% 100%' }}>
        <PlayerPawn look={person.look.pawn} height={78} face={person.face ?? quietFace(person.look)} />
      </span>
      <span
        className={cn(
          'absolute -inset-x-1.5 top-[82px] whitespace-nowrap text-center font-poster text-[15px] leading-[17px] tracking-[0.01em] text-cream',
          person.fresh && 'text-gold'
        )}
      >
        {person.name}
      </span>
    </button>
  )
}

export function Counter({ geo }: { geo: RoomGeometry }) {
  const height = geo.h - geo.counter
  const boards = Math.floor(geo.w / 48) + 1
  const seams = Array.from({ length: boards }, (_, i) => `M${(((i + 0.5) * geo.w) / boards).toFixed(1)} 24V${height}`).join('')
  return (
    <svg
      aria-hidden
      width={geo.w}
      height={height}
      viewBox={`0 0 ${geo.w} ${height}`}
      className="pointer-events-none absolute left-0"
      style={{ top: geo.counter }}
    >
      <rect x={-6} y={20} width={geo.w + 12} height={height} fill={WOOD} />
      <path d={seams} stroke={WOOD_SEAM} strokeWidth={3} />
      <rect x={-6} y={height - 9} width={geo.w + 12} height={14} className="fill-coal" />
      <rect x={-6} y={3} width={geo.w + 12} height={22} rx={4} fill={PLANK} className="stroke-coal" strokeWidth={2.5} />
      <path d={`M6 9.5H${geo.w - 6}`} stroke={PLANK_SHINE} strokeWidth={3} strokeLinecap="round" />
    </svg>
  )
}

/** Sans `onTouch`, la plaque se lit seulement. `trial` : ce qu'elle montre est à l'essai, comme les cartes. */
export type PlateView = { label: string; value: string; tone?: 'on' | 'trial'; aria: string; onTouch?: () => void }

/** Une plaque de laiton sous le comptoir ; d'une ligne quand la pièce est basse. */
export function Plate({ geo, side, plate }: { geo: RoomGeometry; side: 0 | 1; plate: PlateView }) {
  const { top, height, width, x } = geo.plates
  const room = width - 18
  const Tag = plate.onTouch ? 'button' : 'div'
  return (
    <Tag
      type={plate.onTouch ? 'button' : undefined}
      role={plate.onTouch ? undefined : 'img'}
      aria-label={plate.aria}
      onClick={plate.onTouch}
      className={cn(
        TOUCH,
        'rounded-[10px] border-[2.5px] border-coal text-center text-coal transition-colors',
        plate.tone === 'on' ? 'bg-gold' : plate.tone === 'trial' ? 'bg-[#fdc9c4]' : 'bg-carton'
      )}
      style={{ left: x[side], top, width, height }}
    >
      <span aria-hidden className="absolute inset-[3px] rounded-md border-[1.5px] border-current" />
      {!geo.compact && <span className="absolute inset-x-0 top-[5px] text-[13px] font-semibold leading-[15px]">{plate.label}</span>}
      <b
        className={cn('absolute inset-x-0 whitespace-nowrap font-poster', geo.compact ? 'inset-y-0 grid place-items-center leading-none' : 'top-[20px] leading-[26px]')}
        style={{ fontSize: fitted(plate.value, room, 26) }}
      >
        {plate.value}
      </b>
    </Tag>
  )
}

/** L'icône et son bord, en blason au milieu du comptoir. */
export function Crest({ geo, look, label, onTouch }: { geo: RoomGeometry; look: CornerLook; label: string; onTouch: () => void }) {
  const { x, top, size } = geo.crest
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onTouch}
      className={cn(TOUCH, 'grid place-items-center rounded-full')}
      style={{ left: x, top, width: size, height: size }}
    >
      <Medallion look={look} size={size > 60 ? 62 : 42} />
    </button>
  )
}

export function Medallion({ look, size, className }: { look: CornerLook; size: number; className?: string }) {
  return (
    <span className={cn('block', className)} style={{ width: size, height: size }}>
      <OnlinePlayerIcon
        cosmetics={{ preferences: preferencesOf(look), level: 1, role: 'user' }}
        className={cn('h-full w-full bg-carton text-coal', !look.iconFrame && 'ring-[2.5px] ring-coal')}
      />
    </span>
  )
}

/** La cloche du comptoir : on la touche, le hasard choisit. */
export function Bell({ geo, night, rung, text, label, onTouch }: { geo: RoomGeometry; night: boolean; rung: number; text: string; label: string; onTouch: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onTouch}
      className={TOUCH}
      style={{ left: geo.bell[0], top: geo.bell[1], width: 78, height: geo.compact ? 78 : 94 }}
    >
      <span
        key={rung}
        className={cn('absolute left-3 top-0 block h-[54px] w-[54px] motion-reduce:animate-none', rung > 0 && 'animate-[corner-ring_.6s_ease-in-out]')}
        style={{ transformOrigin: '50% 12%' }}
      >
        <PlayerIconById id="cloche" className="h-full w-full" />
      </span>
      <span
        className={cn(
          'absolute -inset-x-2 whitespace-nowrap text-center font-bold',
          geo.compact ? 'top-[59px] text-[13px] leading-[17px]' : 'top-[75px] text-sm leading-[18px]',
          geo.compact && !night ? 'text-coal' : 'text-cream'
        )}
      >
        {text}
      </span>
    </button>
  )
}

/** Bas de la planche, sous son dessus. */
const BOARD_FOOT = 25

/** Un petit mot posé sur le comptoir. */
export function NoteOnCounter({ geo, look, face, text, more, label, onTouch }: { geo: RoomGeometry; look: CornerLook; face?: PawnFace; text: string; more: number; label: string; onTouch?: () => void }) {
  const Tag = onTouch ? 'button' : 'span'
  // Sous une étagère basse, la pastille descend : elle mordrait sur un nom.
  const badge = geo.shelf ? Math.max(-8, geo.shelf.top + BOARD_FOOT - geo.note[1]) : -8
  return (
    <Tag
      type={onTouch ? 'button' : undefined}
      aria-label={onTouch ? label : undefined}
      onClick={onTouch}
      className={cn(TOUCH, 'animate-[corner-settle_.45s_cubic-bezier(.3,1.2,.4,1)] motion-reduce:animate-none')}
      style={{ left: geo.note[0], top: geo.note[1], width: 108, height: 54 }}
    >
      <svg aria-hidden width={108} height={54} viewBox="0 0 108 54" className="absolute left-0 top-0">
        <path d="M10 6L102 3L105 49L4 52Z" className="fill-carton stroke-coal" strokeWidth={2.5} strokeLinejoin="round" />
      </svg>
      <PawnHead look={look} size={34} face={face} className="absolute left-2.5 top-2.5 border-2" />
      <span
        className="absolute left-[47px] top-1.5 flex h-[42px] w-[54px] -rotate-2 items-center overflow-hidden text-left font-poster leading-[.95] text-coal"
        style={{ fontSize: Math.min(18, ...text.split(' ').map((word) => fitted(word, 54, 18))) }}
      >
        <span className="line-clamp-2">{text}</span>
      </span>
      {more > 0 && (
        <span className="absolute -right-2 grid h-6 min-w-[24px] place-items-center rounded-full border-2 border-coal bg-gold px-1 text-[13px] font-bold leading-none text-coal" style={{ top: badge }}>
          +{more}
        </span>
      )}
    </Tag>
  )
}

/** « Ta tête », à la place du petit mot : la suivante à chaque toucher. */
export function FaceButton({ geo, text, onTouch }: { geo: RoomGeometry; text: string; onTouch: () => void }) {
  return (
    <button
      type="button"
      onClick={onTouch}
      className={cn(TOUCH, 'flex h-[50px] w-[106px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border-[2.5px] border-coal bg-gold font-poster leading-none text-coal transition-transform active:scale-[0.97]')}
      style={{ left: geo.note[0] + 2, top: geo.counter - 38, fontSize: fitted(text, 66, 24) }}
    >
      <RotateCw className="h-[17px] w-[17px] shrink-0" strokeWidth={3} aria-hidden />
      {text}
    </button>
  )
}

/** D'une réplique à l'autre, de part et d'autre de la bulle. */
export function LineArrow({ step, left, top, label, onTouch }: { step: 1 | -1; left: number; top: number; label: string; onTouch: () => void }) {
  const Icon = step === 1 ? ChevronRight : ChevronLeft
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onTouch}
      className={cn(TOUCH, 'z-10 grid h-[46px] w-[46px] place-items-center rounded-full border-[2.5px] border-coal bg-carton text-coal transition-transform active:scale-[0.94]')}
      style={{ left, top }}
    >
      <Icon className="h-6 w-6" strokeWidth={3.6} aria-hidden />
    </button>
  )
}

/** Le mot déplié devant le comptoir. */
export function Letter({
  geo,
  look,
  face,
  text,
  signed,
  visit,
  tidy,
  close,
}: {
  geo: RoomGeometry
  look: CornerLook
  face?: PawnFace
  text: string
  signed: string
  visit: { label: string; onTouch: () => void }
  tidy: { label: string; onTouch: () => void }
  close: { label: string; onTouch: () => void }
}) {
  const width = Math.min(326, geo.w - 24)
  const bottom = Math.max(geo.h - geo.counter - 24, geo.h - geo.speech - 178)
  return (
    <div
      className="absolute z-10 -rotate-2 animate-[corner-letter_.32s_cubic-bezier(.3,1.2,.4,1)] rounded-md border-[2.5px] border-coal bg-carton p-3 text-coal motion-reduce:animate-none"
      style={{ left: geo.cx - width / 2, bottom, width }}
    >
      <div className="flex min-h-[80px] items-start gap-3 pr-9">
        <PawnHead look={look} size={76} face={face} />
        <div className="min-w-0 pt-1">
          <p className="text-balance font-poster text-[28px] leading-none">{text}</p>
          <p className="mt-1.5 text-sm font-semibold leading-tight">{signed}</p>
        </div>
      </div>
      <button
        type="button"
        aria-label={close.label}
        onClick={close.onTouch}
        className={cn(TOUCH, 'right-0 top-0 grid h-11 w-11 place-items-center')}
      >
        <X className="h-5 w-5" strokeWidth={3} aria-hidden />
      </button>
      <div className="mt-2.5 flex gap-2">
        <PaperButton onClick={visit.onTouch} className="min-w-0 flex-1 bg-gold">
          <span className="truncate">{visit.label}</span>
        </PaperButton>
        <PaperButton onClick={tidy.onTouch}>{tidy.label}</PaperButton>
      </div>
    </div>
  )
}

/** Bouton d'affiche du coin : cerné d'encre, sans ombre. */
export function PaperButton({ className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        'inline-flex h-12 shrink-0 items-center justify-center rounded-[14px] border-[2.5px] border-coal px-4 font-poster text-[24px] leading-none text-coal transition-transform active:scale-[0.98] disabled:opacity-60 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus',
        className
      )}
    />
  )
}

/** Ce que la pièce répond, au-dessus du pion. Toujours présente : un lecteur d'écran l'entend changer. */
export function Speech({ geo, children }: { geo: RoomGeometry; children: ReactNode }) {
  return (
    <div
      role="status"
      className="pointer-events-none absolute z-10 flex justify-center"
      style={{ left: geo.cx - 145, width: 290, bottom: geo.h - geo.speech }}
    >
      {children}
    </div>
  )
}

export function Bubble({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-auto max-w-[270px] animate-[corner-bubble_.28s_cubic-bezier(.3,1.3,.4,1)] rounded-2xl border-[2.5px] border-coal bg-carton px-3.5 pb-2.5 pt-2 text-center text-[16px] font-bold leading-5 text-coal text-balance motion-reduce:animate-none">
      {children}
    </div>
  )
}

/** « TCHIN ! », par-dessus les deux pions. */
export function Cheers({ geo, text }: { geo: RoomGeometry; text: string }) {
  return (
    <span
      role="status"
      className="pointer-events-none absolute inset-x-0 z-10 animate-[corner-cheers_.5s_cubic-bezier(.3,1.5,.4,1)] whitespace-nowrap text-center font-poster leading-none text-cream motion-reduce:animate-none"
      style={{ top: Math.max(66, geo.speech - 60), fontSize: fitted(text, Math.min(geo.w - 40, 300), 84), WebkitTextStroke: '7px var(--coal)', paintOrder: 'stroke fill' }}
    >
      {text}
    </span>
  )
}
