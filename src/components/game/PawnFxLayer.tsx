"use client"

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useReducedMotion } from 'framer-motion'
import { useTranslations } from 'next-intl'
import { PawnFx, emitPawnTrail, playPawnWin, showPawnBanner } from '@/components/pawns/pawn-fx'
import { pawnTrailMoves, pawnWinBannerKey, type TrailPawn } from './pawn-celebration'

/* L'image du pion fait 1,82 unité de pion de haut (viewBox 0 -12 100 142), comme dans « Mon pion ». */
const UNITS_PER_IMAGE = 1.82
/** Pieds du pion : centre de l'anneau, à 90 % de la hauteur de l'image. */
const FEET = 0.9
/** Un pion suivi est arrivé quand il ne bouge plus depuis autant d'images (~130 ms). */
const STILL_FRAMES = 8
/** Le suivi d'un pion s'arrête au plus tard après… (pas de boucle oubliée). */
const TRACK_MAX_MS = 2500
/** Pion posé sans glisser (mouvement réduit, saut instantané) : une bouffée de tant de secondes de traînée. */
const PUFF_SECONDS = 0.4
/** Plus de tant de hauteurs de pion d'une image à l'autre : le pion a sauté sur sa case, il n'a pas glissé. */
const JUMP_HEIGHTS = 0.6
/** L'écran de fin finit d'entrer avant que le gagnant ne joue sa victoire. */
const WIN_DELAY_MS = 900

type PawnFxApi = {
  /** Victoire du pion dont `img` est l'image ; rend une fonction d'arrêt. */
  playWin: (img: HTMLElement, win: string, soft: boolean) => () => void
  /** Suit le pion `id` ([data-pawn-id] sous `root`) le temps de son déplacement, traînée à ses pieds. */
  track: (root: HTMLElement, id: string, trail: string) => void
  /** Clés des victoires déjà jouées sur cet écran (d'une étape de fin à l'autre). */
  played: Set<string>
}

const PawnFxContext = createContext<PawnFxApi | null>(null)

type Tracked = {
  root: HTMLElement
  id: string
  trail: string
  start: number
  until: number
  lastT: number
  last: { x: number; y: number } | null
  still: number
  moved: boolean
}

const noop = () => {}

function onScreen(r: DOMRect): boolean {
  return r.width > 0 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth
}

function pawnImage(root: HTMLElement, id: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-pawn-id="${CSS.escape(id)}"] img`)
}

/**
 * Effets des pions d'un écran de jeu (traînées, victoires) : UN canvas pour
 * tout l'écran, plein cadre et sous aucun clic, rendu dans <body> (un ancêtre
 * transformé piégerait le `fixed`). Par-dessus les fenêtres de fin et l'overlay
 * du dé (z-[110], z-[120]) : le pion qui saute y est. Aucune boucle quand rien
 * ne bouge : PawnFx s'arrête sans particule, le suivi des traînées sans pion
 * en mouvement. `tv` : bannière à l'échelle de la toile TV (rem).
 */
export function PawnFxLayer({ tv = false, children }: { tv?: boolean; children: ReactNode }) {
  const reduced = useReducedMotion() ?? false
  const t = useTranslations('pawns')
  const [mounted, setMounted] = useState(false)
  const hostRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fxRef = useRef<PawnFx | null>(null)
  const tracked = useRef(new Map<string, Tracked>())
  const frame = useRef(0)
  const textRef = useRef({ t, reduced, tv })
  textRef.current = { t, reduced, tv }

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!mounted || !canvas) return
    const fx = new PawnFx(canvas, { reducedMotion: reduced })
    fxRef.current = fx
    const map = tracked.current
    return () => {
      cancelAnimationFrame(frame.current)
      frame.current = 0
      map.clear()
      fx.destroy()
      fxRef.current = null
    }
  }, [mounted, reduced])

  const api = useMemo<PawnFxApi>(() => {
    const tick = (now: number) => {
      const fx = fxRef.current
      const canvas = canvasRef.current
      const map = tracked.current
      if (!fx || !canvas) {
        map.clear()
        frame.current = 0
        return
      }
      const origin = canvas.getBoundingClientRect()
      const visible = document.visibilityState === 'visible'
      for (const [key, tr] of map) {
        const img = tr.root.isConnected ? pawnImage(tr.root, tr.id) : null
        if (!img) {
          map.delete(key)
          continue
        }
        const r = img.getBoundingClientRect()
        const x = r.left - origin.left + r.width / 2
        const y = r.top - origin.top + r.height * FEET
        const unit = r.height / UNITS_PER_IMAGE
        const dt = Math.min(0.05, Math.max(0, (now - tr.lastT) / 1000))
        tr.lastT = now
        const seen = visible && onScreen(r)
        const step = tr.last ? Math.hypot(x - tr.last.x, y - tr.last.y) : 0
        const moving = step > 0.5 && step < r.height * JUMP_HEIGHTS
        tr.last = { x, y }
        if (moving) {
          tr.moved = true
          tr.still = 0
          if (seen) emitPawnTrail(fx, tr.trail, x, y, unit, dt)
        } else {
          tr.still += 1
        }
        if (tr.still >= STILL_FRAMES && now - tr.start > 150) {
          if (!tr.moved && seen) emitPawnTrail(fx, tr.trail, x, y, unit, PUFF_SECONDS)
          map.delete(key)
        } else if (now > tr.until) {
          // Onglet en arrière-plan (images suspendues) : le déplacement est passé, rien à rattraper.
          map.delete(key)
        }
      }
      frame.current = map.size > 0 ? requestAnimationFrame(tick) : 0
    }

    return {
      played: new Set<string>(),
      track: (root, id, trail) => {
        if (!fxRef.current) return
        const now = performance.now()
        const key = `${id}\u0000${trail}`
        const current = tracked.current.get(key)
        if (current && current.root === root) {
          current.until = now + TRACK_MAX_MS
          current.still = 0
        } else {
          tracked.current.set(key, { root, id, trail, start: now, until: now + TRACK_MAX_MS, lastT: now, last: null, still: 0, moved: false })
        }
        if (!frame.current) frame.current = requestAnimationFrame(tick)
      },
      playWin: (img, win, soft) => {
        const fx = fxRef.current
        const canvas = canvasRef.current
        const host = hostRef.current
        if (!fx || !canvas || !host || document.visibilityState !== 'visible') return noop
        const r = img.getBoundingClientRect()
        if (!onScreen(r)) return noop
        const origin = canvas.getBoundingClientRect()
        img.style.transformOrigin = '50% 88%'
        const stop = playPawnWin({
          fx,
          img,
          win,
          x: r.left - origin.left + r.width / 2,
          y: r.top - origin.top + r.height * FEET,
          unit: r.height / UNITS_PER_IMAGE,
        })
        const key = pawnWinBannerKey(win, soft)
        if (key) {
          const { t: translate, reduced: still, tv: big } = textRef.current
          // Plusieurs gagnants à bannière : les bannières s'empilent au lieu de se couvrir.
          const shown = host.childElementCount - 1
          const banner = showPawnBanner(host, translate(key), still)
          // Télé : le vainqueur et son nom tiennent le haut de l'écran, la bannière passe au pied.
          banner.style.top = big ? `${88 - shown * 9}%` : `${14 + shown * 9}%`
          if (big) banner.style.fontSize = '3rem'
        }
        return stop
      },
    }
  }, [])

  return (
    <PawnFxContext.Provider value={api}>
      {children}
      {mounted &&
        createPortal(
          <div ref={hostRef} aria-hidden className="pointer-events-none fixed inset-0 z-[125]">
            <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
          </div>,
          document.body
        )}
    </PawnFxContext.Provider>
  )
}

/**
 * Pion sur l'écran de fin : s'il a gagné (`win`, pièce de victoire ; null
 * sinon), il joue sa victoire (pose, particules, bannière du champagne et de
 * la maison) une fois, quand l'écran a fini d'entrer. `playKey` : déjà jouée
 * sur cet écran (étape de fin suivante, même course) = rien. N'enveloppe
 * aucune boîte (display: contents).
 */
export function WinPawn({
  win,
  soft,
  playKey,
  children,
}: {
  win: string | null
  soft: boolean
  playKey?: string
  children: ReactNode
}) {
  const fx = useContext(PawnFxContext)
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!fx || !win || (playKey && fx.played.has(playKey))) return
    let stop = noop
    const timer = setTimeout(() => {
      const img = ref.current?.querySelector<HTMLElement>('img')
      if (!img) return
      if (playKey) fx.played.add(playKey)
      stop = fx.playWin(img, win, soft)
    }, WIN_DELAY_MS)
    return () => {
      clearTimeout(timer)
      stop()
    }
  }, [fx, playKey, win, soft])
  return (
    <span ref={ref} className="contents">
      {children}
    </span>
  )
}

/**
 * Traînées d'un plateau : quand la case affichée d'un pion change, ses
 * particules partent de ses pieds tant qu'il glisse vers sa case (le pion,
 * [data-pawn-id] sous `root`, est suivi image par image) ; posé d'un coup,
 * une courte bouffée à l'arrivée.
 */
export function PawnTrails({ root, pawns }: { root: RefObject<HTMLElement | null>; pawns: readonly TrailPawn[] }) {
  const fx = useContext(PawnFxContext)
  const before = useRef<Map<string, number> | null>(null)
  const key = JSON.stringify(pawns.map((p) => [p.id, p.position, p.trail]))
  useEffect(() => {
    const rows = (JSON.parse(key) as [string, number, string][]).map(([id, position, trail]) => ({ id, position, trail }))
    const moves = pawnTrailMoves(before.current, rows)
    before.current = new Map(rows.map((p) => [p.id, p.position]))
    const el = root.current
    if (!fx || !el) return
    for (const m of moves) fx.track(el, m.id, m.trail)
  }, [key, fx, root])
  return null
}
