"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { RotateCw, Smartphone } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Le Black Jack en paysage sur téléphone : la demi-lune tient bien mieux dans
 * un écran large. La mise en page bascule dès que le téléphone est tenu en
 * paysage (rotation libre, ou bouton « Paysage » qui passe en plein écran et
 * verrouille l'orientation — Android ; iPhone n'a pas d'API, on l'invite à
 * tourner le téléphone).
 */

const LANDSCAPE_PHONE = '(orientation: landscape) and (max-height: 500px)'
const ROOMY = '(min-width: 700px) and (min-height: 560px)'
const TALL = '(min-height: 760px)'
const COARSE = '(pointer: coarse)'

function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(false)
  useEffect(() => {
    const mql = window.matchMedia(query)
    const update = () => setMatches(mql.matches)
    update()
    mql.addEventListener('change', update)
    return () => mql.removeEventListener('change', update)
  }, [query])
  return matches
}

/** Téléphone tenu en paysage (écran bas et large). */
export function usePhoneLandscape(): boolean {
  return useMedia(LANDSCAPE_PHONE)
}

/** Ordinateur ou tablette : la grande table tient au-dessus de la barre d'action. */
export function useRoomyTable(): boolean {
  return useMedia(ROOMY)
}

/** Téléphone assez haut pour la table du téléphone en grand. */
export function useTallPhone(): boolean {
  return useMedia(TALL)
}

type LockableOrientation = ScreenOrientation & {
  lock?: (orientation: 'landscape' | 'portrait') => Promise<void>
  unlock?: () => void
}

function orientation(): LockableOrientation | null {
  return typeof screen !== 'undefined' && screen.orientation ? (screen.orientation as LockableOrientation) : null
}

/** Bascule : plein écran puis verrou paysage ; à défaut, un message « tourne ton téléphone ». */
export function useLandscapeSwitch() {
  const [hint, setHint] = useState(false)

  useEffect(() => {
    if (!hint) return
    const timer = setTimeout(() => setHint(false), 5000)
    return () => clearTimeout(timer)
  }, [hint])

  const enter = useCallback(async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen()
      }
      const o = orientation()
      if (!o?.lock) throw new Error('no-lock')
      await o.lock('landscape')
    } catch {
      setHint(true)
    }
  }, [])

  const exit = useCallback(async () => {
    try {
      orientation()?.unlock?.()
      if (document.fullscreenElement && document.exitFullscreen) await document.exitFullscreen()
    } catch {
      // Rien à défaire : le joueur tourne simplement son téléphone.
    }
  }, [])

  return { enter, exit, hint }
}

/** Bouton d'en-tête « passer en paysage » — seulement sur écran tactile, en portrait. */
export function BjLandscapeButton({ onClick, className }: { onClick: () => void; className?: string }) {
  const t = useTranslations('games.blackjack')
  const touch = useMedia(COARSE)
  const landscape = usePhoneLandscape()
  if (!touch || landscape) return null
  return (
    <Button
      variant="outline"
      size="gameIcon"
      onClick={onClick}
      aria-label={t('landscape.enter')}
      title={t('landscape.enter')}
      className={className}
    >
      <RotateCw aria-hidden className="h-5 w-5" />
    </Button>
  )
}

/** Message éphémère quand le verrou d'orientation n'existe pas (iPhone, navigateur intégré). */
export function BjLandscapeHint({ show }: { show: boolean }) {
  const t = useTranslations('games.blackjack')
  if (!show) return null
  return (
    <p
      role="status"
      className="fixed inset-x-4 top-20 z-50 mx-auto flex max-w-sm items-center gap-2 rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-3 text-[15px] font-semibold text-ink"
    >
      <Smartphone aria-hidden className="h-5 w-5 shrink-0 rotate-90 text-pop" />
      {t('landscape.hint')}
    </p>
  )
}

/**
 * La grande table, dessinée à sa taille puis mise à l'échelle de la place
 * restante : mêmes proportions sur ordinateur que sur un téléphone couché.
 */
function ScaledTable({ children, className }: { children: ReactNode; className?: string }) {
  const boxRef = useRef<HTMLDivElement>(null)
  const drawingRef = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0)
  useEffect(() => {
    const box = boxRef.current
    const drawing = drawingRef.current
    if (!box || !drawing) return
    const update = () => setScale(Math.min(1.25, box.clientWidth / drawing.offsetWidth, box.clientHeight / drawing.offsetHeight))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={boxRef} className={cn('relative min-w-0 overflow-hidden', className)}>
      <div
        ref={drawingRef}
        className="absolute left-1/2 top-1/2"
        style={{ transform: `translate(-50%, -50%) scale(${scale})`, visibility: scale > 0 ? undefined : 'hidden' }}
      >
        {children}
      </div>
    </div>
  )
}

/** La grande table dans la page, aussi haute que la place entre la barre du site et celle des actions. */
export function BjRoomyTable({ children }: { children: ReactNode }) {
  return <ScaledTable className="h-[calc(100dvh-var(--bar-h)-var(--fringe-h)-20.25rem)] min-h-[20rem] w-full">{children}</ScaledTable>
}

/**
 * Écran paysage : la table à gauche, aussi haute que l'écran, et une colonne
 * d'actions à droite, sous le pouce. Rendu dans un portail sur <body> : un
 * ancêtre transformé de la scène de jeu piégeait le `fixed`. z-[45] : par-dessus
 * le bandeau du site (z-40), sous les dialogues (z-50).
 */
export function BjLandscapeShell({
  table,
  status,
  actions,
  onExit,
  extra,
}: {
  table: ReactNode
  status?: ReactNode
  actions?: ReactNode
  onExit: () => void
  /** Boutons secondaires de la colonne (terminer, tutoriel…). */
  extra?: ReactNode
}) {
  const t = useTranslations('games.blackjack')
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return null
  return createPortal(
    <div
      className="fixed inset-0 z-[45] flex gap-2 bg-sheet text-ink"
      style={{
        paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(0.5rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.5rem, env(safe-area-inset-right))',
      }}
    >
      <ScaledTable className="min-h-0 flex-1">{table}</ScaledTable>
      <aside className="flex w-48 shrink-0 flex-col gap-2">
        <div className="flex items-center gap-1.5">
          <Button
            variant="quiet"
            size="game"
            onClick={onExit}
            className="h-11 min-w-0 flex-1 px-2 text-sm"
            aria-label={t('landscape.exit')}
          >
            <Smartphone aria-hidden className="mr-1.5 h-4 w-4 shrink-0" />
            {t('landscape.exit')}
          </Button>
          {extra}
        </div>
        {status && <div className="text-center text-sm font-semibold leading-snug text-ink/90">{status}</div>}
        <div className="min-h-0 flex-1" />
        {actions && <div className="flex flex-col gap-2">{actions}</div>}
      </aside>
    </div>,
    document.body
  )
}
