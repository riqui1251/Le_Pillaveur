"use client"

import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'
import { PAWN_RATIO } from '@/components/pawns/PlayerPawn'
import { MAX_RIDERS_SHOWN, splitRiders } from '@/lib/race-riders'

/** Proportions du dessin (viewBox 100 × 78) : la hauteur se déduit de la largeur. */
export const HORSE_RATIO = 78 / 100
/** Hauteur d'un pion qui suit son cheval, en fraction de la largeur du cheval. */
export const HORSE_RIDER_SCALE = 0.38
/** Chevauchement de deux pions voisins de la file, en fraction de la largeur d'un pion. */
const RIDER_OVERLAP = 0.3
/** Le premier pion se glisse sous la queue, à ras du sol (fraction de la largeur du cheval). */
const TRAIL_TUCK = 0.08
/** Distance couverte par une foulée (un cycle du galop), en largeurs de cheval. */
export const STRIDE_WIDTHS = 0.12
/** Sans avancer d'au moins MOVE_PX pendant STILL_MS, le cheval se remet debout. */
const STILL_MS = 600
const MOVE_PX = 0.5

const INK = '#1d1914'
const CREAM = '#F3EAD3'
const SW = 1.5
/** Sol du dessin (ombre en y = 76,4 sur 78), en % de la boîte depuis le bas : les pions y courent. */
const GROUND_FROM_BOTTOM_PCT = ((78 - 76.4) / 78) * 100

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const darken = (c: string, t: number) =>
  '#' + rgb(c).map((v) => Math.round(v * (1 - t)).toString(16).padStart(2, '0')).join('')
const lighten = (c: string, t: number) =>
  '#' + rgb(c).map((v) => Math.round(v + (255 - v) * t).toString(16).padStart(2, '0')).join('')

type Coat = { body: string; mane: string; points: string; hoof: string; dapple?: boolean; blaze?: boolean }

// Dans l'ordre des numéros : chaque robe tranche sur le tapis de son cheval (rouge, bleu, vert, ambre).
const COATS: readonly Coat[] = [
  { body: '#c9c3b8', mane: '#5f5a53', points: '#8c867d', hoof: '#4a423a', dapple: true },
  { body: '#b4632c', mane: '#6f3313', points: '#b4632c', hoof: '#4a3426', blaze: true },
  { body: '#8f4f2b', mane: '#2a1d16', points: '#2a1d16', hoof: '#3a2e26' },
  { body: '#38322d', mane: '#161311', points: '#38322d', hoof: '#1d1914' },
]

/** Robe d'un cheval : gris pommelé, alezan, bai, noir, selon son numéro. */
export function horseCoatIndex(number: number): number {
  return (((Math.round(number) - 1) % COATS.length) + COATS.length) % COATS.length
}

const BODY =
  'M31,29.6 C38.5,28.6 45,32.2 50.5,32.2 C55.5,32.2 59,29.8 62.5,28.2 C70,30.6 75.6,37.8 75.2,44.6 C74.8,49.6 71.4,52.6 66.5,53.4 C59,54.8 50,55.6 43.5,54 C39.5,53 36.6,52.4 34,50.6 C27,49.2 21.4,43.4 21.8,37.4 C22.2,32.6 25.6,29.8 31,29.6 Z'
const NECK =
  'M56,36 L60.5,30 C61.5,24 66,17.6 73.2,14.6 L75,7.4 L77.8,12.8 C82,14 87,18 91.4,22 C94,24.2 94.2,27.6 91.8,28.8 C90,29.6 87.6,29.2 86.2,28.2 C82.6,28.8 79.2,27 78.6,23.8 C76.6,27.6 75,33 74.2,39.6 L66,42 L56,38 Z'
const MANE =
  'M74.6,13.2 C70.4,11.2 65.6,12.2 63,15.6 C64.8,15.4 66,15.8 66.8,16.6 C62.4,17.2 59.4,20 58.2,23.6 C59.8,23.2 61,23.4 61.8,24.2 C58.6,25.2 56.4,27.8 55.8,31 C57.4,30.2 59,30.2 60.2,31 L61.4,30.4 C63.4,24.4 67.4,18.4 74.6,13.2 Z'
const MANE_STRANDS = 'M71.4,14.4 C67.4,15.4 64.6,18 63,21 M66.4,19.4 C63.2,21.2 61.2,24 60.4,27'
const FORELOCK = 'M76.6,12.4 C79.4,11.8 81.8,13.4 82.6,16 C80.6,15.4 78.6,15.2 76.8,15 Z'
const FAR_EAR = 'M70.8,16 L71.8,8.4 L75.2,14 Z'
const TAIL =
  'M23.6,32.2 C18,30.4 11.6,32.2 8.4,36.4 C5.6,40.2 4.8,45.4 6,50.6 C7.2,48.4 8.8,47 10.6,46.4 C10.2,49.6 11.2,52.8 13.4,55.2 C14,50 16.4,44.8 20.4,41 C21.6,39.8 22.8,38.8 24,38 Z'
const TAIL_STRANDS = 'M21.4,34.4 C15.6,34.8 11,38.8 8.8,44.6 M20.4,37.6 C16.6,40.6 14.2,45 13.4,50.4'
const CLOTH =
  'M40.5,31.6 C46,32.8 54,33 61,30.6 L62.2,45.6 C62.4,48 61,49.6 58.6,49.8 L44.4,50 C42,50 40.6,48.6 40.4,46.2 Z'
const CLOTH_PIPING =
  'M42.2,33.6 C47,34.6 53.6,34.8 59.4,32.8 L60.4,45.4 C60.5,47 59.6,48 58,48.1 L44.8,48.3 C43.2,48.3 42.3,47.4 42.2,45.8 Z'

type LegShape = { up: string; low: string; hoof: string; kx: number; ky: number }

/* Membres en deux pièces (bras puis canon) : le canon pivote au genou ou au jarret. */
const FRONT: LegShape = {
  up: 'M63.6,44 C66.6,43.2 69.6,43.4 71.4,44.8 C70.8,50.6 69.4,56.4 68.9,61.6 L65.5,61.6 C65.1,56.4 64.5,50 63.6,44 Z',
  low: 'M65.8,61.6 L68.6,61.6 L68.2,69.6 C69.1,70.4 69.2,71.8 68.6,72.8 L66.2,72.8 C65.9,71.6 65.8,70.4 66,69.6 Z',
  hoof: 'M66,72.4 L68.8,72.4 L69.8,76.2 L65.6,76.2 Z',
  kx: 67.2,
  ky: 61.6,
}
const HIND: LegShape = {
  up: 'M24.4,42.6 C28.6,41 33.8,41.6 37,43.6 C34.4,50 31.2,55.6 29.8,61.6 L26.4,61.6 C25.2,55.8 23.8,49 24.4,42.6 Z',
  low: 'M26.7,61.6 L29.5,61.6 L30,69.6 C30.9,70.4 31,71.8 30.4,72.8 L28,72.8 C27.6,71.6 27.5,70.4 27.6,69.6 Z',
  hoof: 'M27.8,72.4 L30.6,72.4 L31.6,76.2 L27.4,76.2 Z',
  kx: 28.1,
  ky: 61.6,
}
/** Décalage des membres du côté opposé, et classe qui porte leur pivot (globals.css). */
const LEGS = {
  hindNear: { shape: HIND, dx: 0, cls: 'rh-hn' },
  frontNear: { shape: FRONT, dx: 0, cls: 'rh-fn' },
  hindFar: { shape: HIND, dx: 4.5, cls: 'rh-hf' },
  frontFar: { shape: FRONT, dx: -4.5, cls: 'rh-ff' },
} as const

type LegTone = { upper: string; lower: string; hoof: string }

/** Un membre ; sans `tone`, sa passe de contour (trait épais à l'encre, recouvert ensuite par les aplats). */
function Leg({ leg, tone }: { leg: (typeof LEGS)[keyof typeof LEGS]; tone?: LegTone }) {
  const { shape, dx, cls } = leg
  const shift = dx ? `translate(${dx} 0)` : undefined
  const part = (d: string, fill: string | undefined) =>
    tone ? <path d={d} fill={fill} /> : <path d={d} fill={INK} stroke={INK} strokeWidth={SW * 2} strokeLinejoin="round" />
  return (
    <g className={cn('rh-leg', cls)}>
      <g transform={shift}>
        {part(shape.up, tone?.upper)}
        {tone ? (
          <circle cx={shape.kx} cy={shape.ky} r={1.8} fill={tone.upper} />
        ) : (
          <circle cx={shape.kx} cy={shape.ky} r={1.8} fill={INK} stroke={INK} strokeWidth={SW * 2} />
        )}
      </g>
      <g className="rh-low">
        <g transform={shift}>
          {part(shape.low, tone?.lower)}
          {part(shape.hoof, tone?.hoof)}
        </g>
      </g>
    </g>
  )
}

/** Silhouette d'un cheval de profil, tournée vers la droite (sens de la course). */
function HorseDrawing({ coat, number, color }: { coat: Coat; number: number; color: string }) {
  const near: LegTone = { upper: coat.body, lower: coat.points, hoof: coat.hoof }
  const far: LegTone = { upper: darken(coat.body, 0.28), lower: darken(coat.points, 0.28), hoof: darken(coat.hoof, 0.2) }
  const outline = (d: string) => <path d={d} fill={INK} stroke={INK} strokeWidth={SW * 2} strokeLinejoin="round" />
  const strands = lighten(coat.mane, 0.2)
  return (
    <>
      <ellipse className="rh-shadow" cx={48} cy={76.4} rx={29} ry={2} fill="#000" opacity={0.3} />
      <g className="rh-body">
        <g className="rh-tail">
          <path d={TAIL} fill={coat.mane} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
          <path d={TAIL_STRANDS} fill="none" stroke={strands} strokeWidth={0.8} strokeLinecap="round" />
        </g>
        <Leg leg={LEGS.hindFar} />
        <Leg leg={LEGS.hindFar} tone={far} />
        <Leg leg={LEGS.frontFar} />
        <Leg leg={LEGS.frontFar} tone={far} />
        <g className="rh-head">
          <path d={FAR_EAR} fill={far.upper} stroke={INK} strokeWidth={SW} strokeLinejoin="round" />
        </g>

        {/* Silhouette fusionnée : tous les contours d'abord, puis les aplats par-dessus,
            pour que le corps, l'encolure et les membres proches ne forment qu'une pièce. */}
        {outline(BODY)}
        <g className="rh-head">{outline(NECK)}</g>
        <Leg leg={LEGS.hindNear} />
        <Leg leg={LEGS.frontNear} />
        <path d={BODY} fill={coat.body} />
        <Leg leg={LEGS.hindNear} tone={near} />
        <Leg leg={LEGS.frontNear} tone={near} />

        <path d="M24.6,36.6 C25.6,32.6 30,30.6 35.4,31.2 C31,32.4 27.4,34.4 24.6,36.6 Z" fill="#fff" opacity={0.2} />
        <path d="M44,33.6 C48,34.4 53,34.4 57.4,32.8 C53.4,35 48.4,35.4 44,33.6 Z" fill="#fff" opacity={0.14} />
        <path
          d="M30,48 C40,52.4 58,52.8 72.6,47.4 C71.6,51.2 68.6,53 64,53.6 C55,55 46,55.2 39.6,53.4 C35.4,52.4 32,50.6 30,48 Z"
          fill="#000"
          opacity={0.18}
        />
        <path
          d="M66.6,33.4 C69,37 69.4,41.4 67.8,45.4 M36.6,40.4 C37.6,44 37,47.6 35,50.4"
          fill="none"
          stroke={INK}
          strokeWidth={0.8}
          strokeLinecap="round"
          opacity={0.26}
        />
        {coat.dapple && (
          <g fill="#fff" opacity={0.22}>
            <circle cx={30} cy={40} r={2} />
            <circle cx={35} cy={45} r={1.6} />
            <circle cx={27.5} cy={45.5} r={1.3} />
            <circle cx={66} cy={38} r={1.5} />
            <circle cx={70} cy={43} r={1.2} />
          </g>
        )}

        <g className="rh-head">
          <path d={NECK} fill={coat.body} />
          <path d="M77.6,15.4 C81.4,15.8 85.6,18.6 89,22.2 C85,21 81,19.6 77.6,17.8 Z" fill="#fff" opacity={0.15} />
          {coat.blaze && (
            <path d="M81,15 C84,16.4 88.4,20 91.2,24 C91,24.8 90.2,25.2 89.6,25 C87,21.8 83.6,19 80.6,16.6 Z" fill={CREAM} />
          )}
          <path d="M80,22 C82,23.4 83,25.4 83,27.4" fill="none" stroke={INK} strokeWidth={0.8} strokeLinecap="round" opacity={0.32} />
          <path d="M75.4,10.2 L76.4,13" stroke={darken(coat.body, 0.45)} strokeWidth={1} strokeLinecap="round" />
          <path d={MANE} fill={coat.mane} stroke={INK} strokeWidth={SW * 0.8} strokeLinejoin="round" />
          <path d={MANE_STRANDS} fill="none" stroke={strands} strokeWidth={0.7} strokeLinecap="round" />
          <path d={FORELOCK} fill={coat.mane} stroke={INK} strokeWidth={SW * 0.8} strokeLinejoin="round" />
          <ellipse cx={81.8} cy={18.4} rx={1.35} ry={1.3} fill={INK} />
          <circle cx={82.25} cy={17.9} r={0.45} fill="#fff" />
          <path d="M89.8,23.8 Q90.9,23.2 91.5,24.3" fill="none" stroke={INK} strokeWidth={1} strokeLinecap="round" />
          <path d="M92.2,27.4 Q90.8,27.9 89.2,27.3" fill="none" stroke={INK} strokeWidth={0.8} strokeLinecap="round" opacity={0.7} />
        </g>

        <path d={CLOTH} fill={color} stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
        <path d={CLOTH_PIPING} fill="none" stroke={CREAM} strokeWidth={0.8} opacity={0.75} />
        <circle cx={51.3} cy={41.6} r={8.2} fill={CREAM} stroke={INK} strokeWidth={1.1} />
        <text
          x={51.3}
          y={41.6}
          dy="0.36em"
          textAnchor="middle"
          className="font-display"
          fontWeight={800}
          fontSize={number > 9 ? 10 : 13}
          fill={INK}
        >
          {number}
        </text>
      </g>
    </>
  )
}

const len = (value: number, unit: 'px' | 'rem') => `${Math.round(value * 1000) / 1000}${unit}`

/**
 * Place que prend, derrière un cheval, la file des pions de `riders` joueurs
 * (trois au plus, le reste en « +N » au-dessus), dans l'unité de `width`. Le
 * parent décale le départ du couloir d'autant : au départ, toute la file se
 * voit. Même valeur pour tous les couloirs, sinon les chevaux ne partent pas
 * de la même ligne.
 */
export function horseTrailWidth(riders: number, width: number): number {
  const shown = Math.min(Math.max(0, Math.floor(riders)), MAX_RIDERS_SHOWN)
  if (shown === 0) return 0
  const riderWidth = width * HORSE_RIDER_SCALE * PAWN_RATIO
  return Math.max(0, riderWidth * (1 + (shown - 1) * (1 - RIDER_OVERLAP)) - width * TRAIL_TUCK)
}

/**
 * Avance du galop (en ms de l'animation, dont un cycle dure `cycleMs`) pour un
 * déplacement de `dx` à l'écran : chaque foulée couvre la même distance. Un
 * recul (nouvelle course) ou un saut plus grand que le cheval (fenêtre
 * redimensionnée, onglet revenu au premier plan) ne fait pas galoper.
 */
export function gallopAdvance(dx: number, width: number, cycleMs: number): number {
  if (!(width > 0) || !(dx > 0) || dx >= width) return 0
  return (dx / (width * STRIDE_WIDTHS)) * cycleMs
}

/**
 * Cale le galop sur l'avancée du cheval à l'écran (le ressort du téléphone, la
 * transition de la TV), mesurée à chaque image : un cheval qui accélère
 * galope plus vite, un cheval qui ralentit galope plus lentement, et un cheval
 * qui n'avance plus se remet debout (`setMoving(false)`). Les animations CSS
 * du dessin et des pions sont mises en pause et avancées à la main. Sans Web
 * Animations (vieux navigateurs de télé), le galop CSS garde sa cadence de base.
 */
function useGroundLockedGallop({
  rootRef,
  live,
  galloping,
  cycleMs,
  riderCount,
  setMoving,
}: {
  rootRef: RefObject<HTMLSpanElement | null>
  live: boolean
  galloping: boolean
  cycleMs: number
  riderCount: number
  setMoving: (moving: boolean) => void
}) {
  const phase = useRef(0)
  const animations = useRef<Animation[]>([])

  useEffect(() => {
    animations.current = []
    const root = rootRef.current
    if (!galloping || !root || typeof root.getAnimations !== 'function') return
    const list = root.getAnimations({ subtree: true })
    for (const animation of list) {
      animation.pause()
      animation.currentTime = phase.current
    }
    animations.current = list
  }, [rootRef, galloping, riderCount])

  useEffect(() => {
    const root = rootRef.current
    if (!live || !root) return
    let lastX: number | null = null
    let anchorX = 0
    let anchorAt = 0
    let moving: boolean | null = null
    let raf = 0
    const frame = (now: number) => {
      const box = root.getBoundingClientRect()
      if (lastX === null) {
        anchorX = box.left
        anchorAt = now
      } else {
        const advance = gallopAdvance(box.left - lastX, box.width, cycleMs)
        if (advance > 0) {
          phase.current += advance
          for (const animation of animations.current) animation.currentTime = phase.current
        }
      }
      lastX = box.left
      if (box.left < anchorX) anchorX = box.left
      if (box.left - anchorX >= MOVE_PX) {
        anchorX = box.left
        anchorAt = now
        if (moving !== true) {
          moving = true
          setMoving(true)
        }
      } else if (moving !== false && now - anchorAt > STILL_MS) {
        moving = false
        setMoving(false)
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [rootRef, live, cycleMs, setMoving])
}

/**
 * Cheval de course : galope tant que `running` et qu'il avance (pattes calées
 * sur son avancée, voir useGroundLockedGallop), debout sinon, et jamais quand
 * le système demande de réduire les animations — il avance quand même sur son
 * couloir, c'est le parent qui le déplace. Son tapis de selle porte la couleur
 * et le numéro du cheval du jeu ; les pions de ses joueurs le suivent en file,
 * derrière lui (trois au plus, puis « +N »), en trottinant à son rythme.
 */
export function RaceHorse<T>({
  number,
  color,
  running = false,
  width,
  unit = 'px',
  riders = [],
  riderKey,
  renderRider,
  className,
}: {
  number: number
  /** Couleur du cheval dans le jeu : celle de son tapis de selle. */
  color: string
  running?: boolean
  /** Largeur, dans `unit` (px au téléphone, rem à la TV) ; la hauteur suit les proportions du dessin. */
  width: number
  unit?: 'px' | 'rem'
  riders?: readonly T[]
  riderKey?: (rider: T, index: number) => string
  /** Pion d'un joueur à la hauteur demandée, dans la même unité que `width`. */
  renderRider?: (rider: T, height: number) => ReactNode
  className?: string
}) {
  const reduced = useReducedMotion() ?? false
  const live = running && !reduced
  const [moving, setMoving] = useState(true)
  const galloping = live && moving
  const rootRef = useRef<HTMLSpanElement>(null)
  const coat = COATS[horseCoatIndex(number)]
  // Cadence de base (vieux navigateurs de télé, sinon unité de la foulée) et
  // départ propres à chaque cheval : la course ne galope pas au pas cadencé.
  const duration = 0.62 + (horseCoatIndex(number) % 4) * 0.03
  const timing = {
    '--rh-dur': `${duration}s`,
    '--rh-delay': `${-((Math.abs(number) * 0.29) % duration).toFixed(3)}s`,
  } as CSSProperties
  const { shown, extra } = renderRider ? splitRiders(riders) : { shown: [], extra: 0 }
  useGroundLockedGallop({ rootRef, live, galloping, cycleMs: duration * 1000, riderCount: shown.length, setMoving })
  const riderHeight = width * HORSE_RIDER_SCALE
  const riderWidth = riderHeight * PAWN_RATIO
  // De gauche à droite : le dernier de la file d'abord, le premier contre le cheval.
  const file = shown.map((rider, i) => ({ rider, i })).reverse()
  return (
    <span
      ref={rootRef}
      aria-hidden
      className={cn('relative inline-block shrink-0', className)}
      style={{ width: len(width, unit), height: len(width * HORSE_RATIO, unit) }}
    >
      {/* Avant le dessin : la queue du cheval passe devant le premier pion. */}
      {file.length > 0 && renderRider && (
        <span
          className={cn('rh-trail pointer-events-none absolute flex items-end', galloping && 'rh-run')}
          style={{
            ...timing,
            right: `calc(100% - ${len(width * TRAIL_TUCK, unit)})`,
            bottom: `${GROUND_FROM_BOTTOM_PCT.toFixed(2)}%`,
          }}
        >
          {file.map(({ rider, i }, k) => (
            <span
              key={riderKey ? riderKey(rider, i) : i}
              className="rh-pawn relative block"
              style={{ '--rh-step': i, marginLeft: k > 0 ? len(-riderWidth * RIDER_OVERLAP, unit) : undefined } as CSSProperties}
            >
              {renderRider(rider, riderHeight)}
            </span>
          ))}
          {extra > 0 && (
            <span
              className="absolute bottom-full left-0 whitespace-nowrap rounded-full bg-cream font-bold leading-none tabular-nums text-[#1d1914] shadow ring-1 ring-[#1d1914]/40"
              style={{
                marginBottom: len(riderHeight * 0.04, unit),
                // Sous 10 px, « +2 » ne se lit plus sur un téléphone.
                fontSize: len(unit === 'px' ? Math.max(10, riderHeight * 0.32) : riderHeight * 0.32, unit),
                padding: `${len(riderHeight * 0.08, unit)} ${len(riderHeight * 0.12, unit)}`,
              }}
            >
              +{extra}
            </span>
          )}
        </span>
      )}
      <svg
        viewBox="0 0 100 78"
        focusable="false"
        className={cn('rh-svg absolute inset-0 h-full w-full overflow-visible', galloping && 'rh-run')}
        style={timing}
      >
        <HorseDrawing coat={coat} number={number} color={color} />
      </svg>
    </span>
  )
}
