"use client"

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { Check, ChevronLeft } from 'lucide-react'
import { BrandMark } from '@/components/brand/BrandLogo'
import { buttonVariants } from '@/components/ui/button'
import { TOUR_CHAPTERS, type ChapterProgress } from '@/lib/tour/steps'
import { cn } from '@/lib/utils'

/**
 * Pièces visuelles du tuto, communes à ses deux temps (vrais écrans et
 * démonstration) : la bulle d'une étape, l'anneau d'or posé sur
 * l'élément visé, et la carte centrée des écrans d'accueil, de pause et de fin.
 */

export type Box = { top: number; left: number; width: number; height: number }

/** Premier élément `data-tour` de ce nom réellement rendu (un jumeau masqué ne compte pas). */
export function findAnchor(name: string, root: ParentNode = document): HTMLElement | null {
  for (const el of root.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) return el
  }
  return null
}

/**
 * Boîte de l'élément visé, dans le repère de la fenêtre, tenue à jour : la
 * page défile, le clavier s'ouvre, une carte s'ajoute — l'anneau suit.
 */
export function useAnchorBox(name: string | null, root?: ParentNode | null): Box | null {
  const [box, setBox] = useState<Box | null>(null)

  useEffect(() => {
    if (!name) {
      setBox(null)
      return
    }
    let frame = 0
    const read = () => {
      const el = findAnchor(name, root ?? document)
      if (!el) {
        setBox((prev) => (prev === null ? prev : null))
        return
      }
      const r = el.getBoundingClientRect()
      setBox((prev) =>
        prev &&
        Math.abs(prev.top - r.top) < 0.5 &&
        Math.abs(prev.left - r.left) < 0.5 &&
        Math.abs(prev.width - r.width) < 0.5 &&
        Math.abs(prev.height - r.height) < 0.5
          ? prev
          : { top: r.top, left: r.left, width: r.width, height: r.height }
      )
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(read)
    }
    read()
    const timer = window.setInterval(read, 200)
    window.addEventListener('scroll', schedule, true)
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.clearInterval(timer)
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
    }
  }, [name, root])

  return box
}

/** Taille de la fenêtre, tenue à jour. */
export function useViewport(): { width: number; height: number } {
  const [size, setSize] = useState(() =>
    typeof window === 'undefined' ? { width: 375, height: 667 } : { width: window.innerWidth, height: window.innerHeight }
  )
  useEffect(() => {
    const read = () => setSize({ width: window.innerWidth, height: window.innerHeight })
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [])
  return size
}

const PAD = 5
const EDGE = 12

export type Dock = 'top' | 'bottom'

/**
 * Voile + anneau d'or. Le voile arrête tous les touchers, sauf dans la boîte
 * de l'élément visé quand l'étape est `interactive` : le doigt atteint alors
 * le vrai bouton. Sans boîte, tout l'écran est voilé.
 *
 * `limit` borne l'anneau du côté de la bulle (cible plus haute que la place
 * libre, sur un petit téléphone) : il s'arrête au bord de la bulle.
 */
export function TourSpot({
  box,
  interactive,
  dock,
  bubbleHeight,
  viewport,
  frame,
  onHit,
  hitLabel,
}: {
  box: Box | null
  interactive: boolean
  dock: Dock
  bubbleHeight: number
  viewport: { width: number; height: number }
  /** Cadre dans lequel le tuto s'affiche (la démonstration, sur grand écran) ; par défaut la fenêtre. */
  frame?: Box
  /** Démonstration : toucher l'élément entouré d'or vaut « Suivant ». */
  onHit?: () => void
  hitLabel?: string
}) {
  const area = frame ?? { top: 0, left: 0, width: viewport.width, height: viewport.height }
  if (!box) {
    return <div className="pointer-events-auto fixed inset-0 bg-coal/50" />
  }

  let top = Math.max(area.top + 4, box.top - PAD)
  let bottom = Math.min(area.top + area.height - 4, box.top + box.height + PAD)
  const left = Math.max(area.left + 4, box.left - PAD)
  const right = Math.min(area.left + area.width - 4, box.left + box.width + PAD)
  if (dock === 'bottom') bottom = Math.min(bottom, area.top + area.height - EDGE - bubbleHeight - 10)
  else top = Math.max(top, area.top + EDGE + bubbleHeight + 10)
  const width = Math.max(0, right - left)
  const height = Math.max(0, bottom - top)

  const hole = interactive
    ? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${left}px ${top}px, ${left}px ${bottom}px, ${right}px ${bottom}px, ${right}px ${top}px, ${left}px ${top}px)`
    : undefined

  return (
    <>
      <div className="pointer-events-auto fixed inset-0" style={hole ? { clipPath: hole } : undefined} />
      <div
        aria-hidden
        className="pointer-events-none fixed rounded-[14px]"
        // Le voile : tout l’écran moins la boîte.
        style={{ top, left, width, height, boxShadow: '0 0 0 200vmax rgb(26 16 11 / 0.5)' }}
      />
      <div
        aria-hidden
        className="pointer-events-none fixed rounded-[14px] border-[4px] border-gold outline outline-[2.5px] outline-coal"
        style={{ top, left, width, height }}
      >
        <span className="absolute -inset-3 rounded-[20px] border-[3px] border-gold motion-safe:animate-pulse" />
      </div>
      {onHit && (
        <button
          type="button"
          aria-label={hitLabel}
          onClick={onHit}
          className="pointer-events-auto fixed rounded-[14px]"
          style={{ top, left, width, height }}
        />
      )}
    </>
  )
}

/** Barre de progression en sept segments, un par chapitre ; celui en cours se remplit étape par étape. */
function Segments({ progress }: { progress: ChapterProgress }) {
  const t = useTranslations('tour')
  return (
    <div
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={TOUR_CHAPTERS.length}
      aria-valuenow={progress.chapter + 1}
      aria-label={t('progressAria', {
        n: progress.chapter + 1,
        total: TOUR_CHAPTERS.length,
        step: progress.step,
        steps: progress.steps,
      })}
      className="flex gap-1"
    >
      {TOUR_CHAPTERS.map((chapter, k) => (
        <span key={chapter} className="h-2.5 flex-1 overflow-hidden rounded-full border-[1.5px] border-coal bg-paper">
          <span
            className="block h-full bg-gold"
            style={{
              width: `${k < progress.chapter ? 100 : k > progress.chapter ? 0 : Math.round((progress.step / progress.steps) * 100)}%`,
            }}
          />
        </span>
      ))}
    </div>
  )
}

export type TourBubbleProps = {
  /** Rang du chapitre et de l'étape ; absent : ni pastille ni progression (dernier rappel, après le tuto). */
  progress?: ChapterProgress
  title: string
  body: string
  /** Rappel sous le texte quand « Suivant » ne peut pas encore avancer. */
  nudge?: string | null
  hint?: string | null
  nextLabel?: string
  onNext: () => void
  /** Absent : pas de bouton « Retour ». */
  onBack?: () => void
  backDisabled?: boolean
  /** Absent : pas de « Passer le tuto » (dernier rappel). */
  onSkip?: () => void
  box: Box | null
  dock: Dock
  viewport: { width: number; height: number }
  frame?: Box
  onHeight: (height: number) => void
}

/**
 * La bulle d'une étape : chapitre, progression, « Passer le tuto », titre,
 * texte, « Retour » et « Suivant ». Amarrée en bas de l'écran, ou en haut
 * quand l'élément visé est en bas — jamais dessus.
 */
export function TourBubble({
  progress,
  title,
  body,
  nudge,
  hint,
  nextLabel,
  onNext,
  onBack,
  backDisabled,
  onSkip,
  box,
  dock,
  viewport,
  frame,
  onHeight,
}: TourBubbleProps) {
  const t = useTranslations('tour')
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    onHeight(el.offsetHeight)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => onHeight(el.offsetHeight))
    observer.observe(el)
    return () => observer.disconnect()
  }, [onHeight])

  const area = frame ?? { top: 0, left: 0, width: viewport.width, height: viewport.height }
  const wide = area.width >= 640
  const width = wide ? 380 : area.width - EDGE * 2
  const center = box ? box.left + box.width / 2 : area.left + area.width / 2
  const left = wide
    ? Math.min(Math.max(center - width / 2, area.left + EDGE), area.left + area.width - width - EDGE)
    : area.left + EDGE

  const height = ref.current?.offsetHeight ?? 0
  const bubbleTop = dock === 'bottom' ? area.top + area.height - EDGE - height : area.top + EDGE
  const gap = box
    ? dock === 'bottom'
      ? bubbleTop - (box.top + box.height + PAD)
      : box.top - PAD - (bubbleTop + height)
    : Infinity
  const arrow = box && height > 0 && gap >= 4 && gap <= 64
  const arrowLeft = Math.min(Math.max(center - left, 24), width - 24)

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={t('dialogLabel')}
      aria-live="polite"
      className="on-paper pointer-events-auto fixed select-text rounded-[20px] border-[2.5px] border-coal bg-carton px-4 pb-3.5 pt-1.5 text-left text-coal"
      style={{
        left,
        width,
        ...(dock === 'bottom'
          ? { bottom: `max(${viewport.height - (area.top + area.height) + EDGE}px, env(safe-area-inset-bottom))` }
          : { top: `max(${area.top + EDGE}px, env(safe-area-inset-top))` }),
      }}
    >
      {arrow && (
        <span
          aria-hidden
          className={cn(
            'absolute h-4 w-4 -translate-x-1/2 rotate-45 border-coal bg-carton',
            dock === 'bottom' ? '-top-[10px] border-l-[2.5px] border-t-[2.5px]' : '-bottom-[10px] border-b-[2.5px] border-r-[2.5px]'
          )}
          style={{ left: arrowLeft }}
        />
      )}
      {(progress || onSkip) && (
        <div className="flex min-h-[36px] items-center justify-between gap-2">
          {progress ? (
            <span className="min-w-0 truncate text-[15px] font-bold text-pop">
              {t('chapterLabel', {
                n: progress.chapter + 1,
                total: TOUR_CHAPTERS.length,
                name: t(`chapters.${TOUR_CHAPTERS[progress.chapter]}`),
              })}
            </span>
          ) : (
            <span />
          )}
          {onSkip && <SkipLink onClick={onSkip} />}
        </div>
      )}
      {progress && <Segments progress={progress} />}
      <h3 className="mt-3 text-balance font-poster text-[30px] leading-[0.95]">{title}</h3>
      <p className="mt-1 text-pretty text-[15px] font-medium leading-snug">{body}</p>
      {nudge && (
        <p role="status" className="mt-1.5 text-[15px] font-bold text-suit-red">
          {nudge}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            disabled={backDisabled}
            aria-label={t('back')}
            className={buttonVariants({ variant: 'quiet', size: 'game', className: 'shrink-0 px-3.5' })}
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={3} aria-hidden />
          </button>
        )}
        <button type="button" onClick={onNext} className={buttonVariants({ variant: 'primary', size: 'game', className: 'flex-1' })}>
          {nextLabel ?? t('next')}
        </button>
      </div>
      {hint && (
        <p className="mt-2 flex items-center gap-2 text-sm font-medium">
          <span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-[4px] border-[3px] border-gold outline outline-[1.5px] outline-coal" />
          {hint}
        </p>
      )}
    </div>
  )
}

export function SkipLink({ onClick, className }: { onClick: () => void; className?: string }) {
  const t = useTranslations('tour')
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        '-my-1 -mr-2 flex min-h-[44px] shrink-0 items-center rounded-lg px-2 text-[15px] font-bold underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line',
        className
      )}
    >
      {t('skip')}
    </button>
  )
}

export type TourModalAction = { label: string; onClick: () => void; primary?: boolean }

/** Carte centrée : accueil, pause à mi-chemin, fin, confirmation de « Passer le tuto ». */
export function TourModal({
  kicker,
  title,
  body,
  items,
  note,
  actions,
  onSkip,
  mark = false,
}: {
  kicker: string
  title: string
  body?: string
  /** Liste cochée (écran de fin). */
  items?: string[]
  note?: string
  actions: TourModalAction[]
  onSkip?: () => void
  /** Le monogramme de la marque en tête (accueil). */
  mark?: boolean
}) {
  const primary = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    primary.current?.focus({ preventScroll: true })
  }, [title])

  return (
    <div className="pointer-events-auto fixed inset-0 flex items-center justify-center bg-coal/60 p-3">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="on-paper relative max-h-full w-full max-w-[380px] select-text overflow-y-auto rounded-[22px] border-[3px] border-coal bg-carton px-5 pb-5 pt-5 text-center text-coal"
      >
        {onSkip && <SkipLink onClick={onSkip} className="absolute right-3 top-2" />}
        {mark && (
          <div className="mx-auto mb-3 h-[76px] w-[60px]">
            <BrandMark />
          </div>
        )}
        <p className={cn('text-[15px] font-bold text-pop', onSkip && 'mt-6')}>
          {kicker}
        </p>
        <h3 className="mt-1 text-balance font-poster text-[40px] leading-[0.92]">{title}</h3>
        {body && <p className="mt-2.5 text-pretty text-base font-medium leading-snug">{body}</p>}
        {items && (
          <ul className="mt-3 text-left">
            {items.map((item) => (
              <li key={item} className="flex items-start gap-2.5 border-t-2 border-dashed border-line/40 py-2 text-base font-medium leading-snug first:border-t-0">
                <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" strokeWidth={3} aria-hidden />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-col gap-2.5">
          {actions.map((action, k) => (
            <button
              key={action.label}
              ref={k === 0 ? primary : undefined}
              type="button"
              onClick={action.onClick}
              className={buttonVariants(action.primary ? { variant: 'primary', size: 'page' } : { variant: 'quiet', size: 'game' })}
            >
              {action.label}
            </button>
          ))}
        </div>
        {note && <p className="mt-3 text-pretty text-sm font-medium leading-snug text-ink/80">{note}</p>}
      </div>
    </div>
  )
}

/** Conteneur du tuto : au-dessus de tout le site, sans capter ce que ses enfants ne captent pas. */
export function TourStage({ children }: { children: ReactNode }) {
  return <div className="pointer-events-none fixed inset-0 z-[130] font-sans">{children}</div>
}
