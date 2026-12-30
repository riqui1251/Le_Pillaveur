"use client"

import '@/styles/online-cosmetics.css'
import '@/styles/corner.css'
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { useTranslations } from 'next-intl'
import { useAuth, type AuthUser } from '@/hooks/useAuth'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { usePathname } from '@/i18n/navigation'
import type { CornerSection } from '@/lib/corner/choices'
import type { CornerVisit } from '@/lib/corner/visit'
import { isOnlineGameFinished, parseOnlineGameState } from '@/lib/online-game-state'
import { OwnCorner, type CornerOrigin } from './OwnCorner'
import { useNeighbours } from './useNeighbours'
import { VisitCorner } from './VisitCorner'

/** Ce qui s'ouvre : son coin (à telle rubrique), ou celui d'un autre. */
export type CornerStart = { visit?: CornerVisit; section?: CornerSection; from?: CornerOrigin }

export type CornerScreenProps = {
  open: boolean
  start: CornerStart
  onOpenChange: (open: boolean) => void
  onAccount: () => void
}

/** Marque des entrées d'historique ouvertes d'ici : leur profondeur, un écran par entrée. */
const MARK = 'lpCorner'
const depthNow = () => Number(window.history.state?.[MARK] ?? 0)

/** Un élément, puis tout ce qui le contient. */
function lineage(element: Element | null): HTMLElement[] {
  const line: HTMLElement[] = []
  for (let at = element; at instanceof HTMLElement; at = at.parentElement) line.push(at)
  return line
}

/**
 * Le coin, par-dessus la page : quitter la salle d'attente ou l'écran de fin
 * pour lui coûterait son siège et la revanche. Au-dessus des écrans de fin (z-110).
 */
export function CornerScreen({ open, start, onOpenChange, onAccount }: CornerScreenProps) {
  const { user } = useAuth()
  const box = useRef<HTMLDivElement>(null)
  const back = useRef<() => void>(() => undefined)
  /** Le bouton qui a ouvert le coin, et les blocs qui le contiennent. */
  const opener = useRef<HTMLElement[]>([])

  // Refermé, de quelque façon que ce soit : l'historique redevient ce qu'il était.
  const opened = useRef(false)
  useEffect(() => {
    if (!open && opened.current && depthNow() > 0) window.history.go(-depthNow())
    opened.current = open
  }, [open])

  return (
    <DialogPrimitive.Root open={open && user !== null} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        {/* Rien à voir, mais c'est lui qui empêche la page de défiler derrière. */}
        <DialogPrimitive.Overlay className="fixed inset-0 z-[120]" />
        <DialogPrimitive.Content
          ref={box}
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            opener.current = lineage(document.activeElement)
            box.current?.focus({ preventScroll: true })
          }}
          onCloseAutoFocus={(event) => {
            // Radix ne rend le focus qu'à un `Trigger`. Le bouton d'ouverture a pu
            // disparaître entre-temps (étape faite, récompense équipée) : son
            // bloc prend alors la suite, sinon le clavier repart du haut de la page.
            event.preventDefault()
            const [button, ...around] = opener.current
            const next = button?.isConnected ? button : around.find((el) => el.isConnected && el.hasAttribute('tabindex'))
            next?.focus({ preventScroll: true })
          }}
          onEscapeKeyDown={(event) => {
            event.preventDefault()
            // La première touche Échap sort de l'enseigne, la suivante sort du coin.
            if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
            else back.current()
          }}
          className="fixed inset-0 z-[120] animate-[corner-open_.32s_cubic-bezier(.2,1,.3,1)] bg-carton text-coal outline-none motion-reduce:animate-none"
          style={{
            paddingTop: 'env(safe-area-inset-top)',
            paddingBottom: 'env(safe-area-inset-bottom)',
            paddingLeft: 'env(safe-area-inset-left)',
            paddingRight: 'env(safe-area-inset-right)',
          }}
        >
          <div aria-hidden className="absolute inset-x-0 top-0 bg-action" style={{ height: 'env(safe-area-inset-top)' }} />
          {user && <CornerStage user={user} start={start} backRef={back} onClosed={() => onOpenChange(false)} onAccount={onAccount} />}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

/** `backFrom` : son coin tel qu'on l'a quitté pour passer chez ce joueur, la liste des autres ouverte. */
type Place = { visit?: CornerVisit; section?: CornerSection; backFrom?: string }

/**
 * Les écrans empilés : son coin, puis celui de qui on va voir. Le bouton
 * retour du téléphone en referme un, comme la croix.
 */
function useCornerStack(start: Place, onClosed: () => void) {
  const [stack, setStack] = useState<Place[]>([start])
  const closed = useRef(onClosed)
  useEffect(() => {
    closed.current = onClosed
  })
  useEffect(() => {
    if (depthNow() === 0) window.history.pushState({ [MARK]: 1 }, '')
    const onPop = () => {
      const depth = depthNow()
      if (depth === 0) closed.current()
      else setStack((places) => places.slice(0, depth))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const leave = useCallback(() => closed.current(), [])
  const back = useCallback(() => {
    if (depthNow() > 1) window.history.back()
    else leave()
  }, [leave])
  /** `left` : ce qu'on retrouvera en revenant. */
  const push = useCallback((place: Place, left?: Place) => {
    window.history.pushState({ [MARK]: depthNow() + 1 }, '')
    setStack((places) => [...(left ? [...places.slice(0, -1), left] : places), place])
  }, [])
  const swap = useCallback((place: Place) => setStack((places) => [...places.slice(0, -1), place]), [])
  return { place: stack[stack.length - 1], nested: stack.length > 1, leave, back, push, swap }
}

/** La place qu'il y a, figée tant que le clavier est ouvert sur l'enseigne. */
function useStageSize(frozen: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  const held = useRef(frozen)
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const measure = useCallback(() => {
    const box = ref.current
    if (!box || held.current) return
    const next = { width: box.clientWidth, height: box.clientHeight }
    setSize((current) => (current && current.width === next.width && current.height === next.height ? current : next))
  }, [])
  useEffect(() => {
    held.current = frozen
    measure()
  }, [frozen, measure])
  useEffect(() => {
    if (!ref.current) return
    const observer = new ResizeObserver(measure)
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [measure])
  return { ref, size }
}

/** La table joue : une partie finie, écran de fin compris, ne compte pas. */
function useGameRunning(): boolean {
  const { room } = useOnlineRoom()
  const { status, gameId, gameStateJson } = room ?? {}
  return useMemo(() => {
    if (status === 'briefing') return true
    if (status !== 'playing') return false
    const state = gameId ? parseOnlineGameState(gameId, gameStateJson ?? null) : null
    return !(gameId && state && isOnlineGameFinished(gameId, state))
  }, [status, gameId, gameStateJson])
}

function CornerStage({
  user,
  start,
  backRef,
  onClosed,
  onAccount,
}: {
  user: AuthUser
  start: CornerStart
  /** Ce que fait la touche Échap. */
  backRef: MutableRefObject<() => void>
  onClosed: () => void
  onAccount: () => void
}) {
  const t = useTranslations('corner')
  const { place, nested, leave, back, push, swap } = useCornerStack(start, onClosed)
  const [writing, setWriting] = useState(false)
  const { ref, size } = useStageSize(writing)
  // Tenue ici : la liste survit au temps passé chez quelqu'un.
  const neighbours = useNeighbours()

  // Une partie commence (revanche comprise), ou la page change : le coin s'efface.
  const running = useGameRunning()
  const wasRunning = useRef(running)
  useEffect(() => {
    if (running && !wasRunning.current) leave()
    wasRunning.current = running
  }, [running, leave])
  const path = usePathname()
  const openedOn = useRef(path)
  useEffect(() => {
    if (path !== openedOn.current) leave()
  }, [path, leave])
  useEffect(() => {
    backRef.current = back
  }, [backRef, back])

  const { visit } = place
  const home = () => (nested ? back() : swap({}))
  return (
    <>
      <DialogPrimitive.Title className="sr-only">
        {visit ? t.markup('sign', { name: visit.name, n: (chunks) => chunks }) : t('title')}
      </DialogPrimitive.Title>
      <div ref={ref} className="relative h-full w-full overflow-hidden">
        {size &&
          (visit ? (
            <VisitCorner
              key={visit.userId}
              user={user}
              size={size}
              visit={visit}
              closeLabel={nested ? t('visit.home') : undefined}
              onClose={back}
              onVisit={(next) => swap({ visit: next })}
              onHome={home}
            />
          ) : (
            <OwnCorner
              user={user}
              size={size}
              start={place.section}
              backFrom={place.backFrom}
              neighbours={neighbours}
              from={start.from ?? 'site'}
              onClose={back}
              onVisit={(next, listed) => push({ visit: next }, listed ? { backFrom: next.userId } : undefined)}
              onAccount={() => {
                leave()
                onAccount()
              }}
              onWriting={setWriting}
            />
          ))}
      </div>
    </>
  )
}
