"use client"

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import { usePawnImage } from '@/hooks/usePawnImage'
import type { PawnLook } from '@/lib/pawns/look'
import type { RafaleState } from '@/lib/rafale/engine'
import { miniPoints, type MiniMeasure, type MiniPlan, type RafaleMiniId } from '@/lib/rafale/mini'
import { clamp } from '@/lib/rafale/mini/kit'
import { RAFALE_ROUND_POINTS } from '@/lib/rafale/rounds'
import { RAFALE_GOOD_POINTS } from '@/lib/rafale/solo'
import type { ArenaSeat } from '../bench'
import { Chip } from '../chip'
import { burst } from '../fx'
import type { ArenaBody } from '../use-arena-body'
import type { RafaleText } from '../use-rafale-text'
import { GestureDemo } from './gesture-demo'
import { MiniArena, type MiniScene } from './mini-arena'
import { MINI_SCENES } from './scenes'
import '@/styles/rafale-mini.css'

/** Le bouquet d'une manche presque parfaite. */
const CHEER = { points: 90, colors: ['#efc872', '#fff2cf', '#d9a441'], count: 34 }

/** TypeScript ne voit pas que l'id d'un plan désigne toujours sa propre scène. */
const sceneOf = (id: RafaleMiniId) => MINI_SCENES[id] as unknown as MiniScene<RafaleMiniId>

/** Un titre court se lit de loin, un long mot tient quand même sur la carte. */
const titleScale = (title: string) => clamp(9 / Math.max(7, ...title.split(/\s+/).map((word) => word.length)), 0.72, 1.1)

/** Un texte où « sous-bock » et « au-dessus » ne se coupent pas en bout de ligne. */
const Welded = ({ text }: { text: string }) =>
  text.split(/([^\s-]+(?:-[^\s-]+)+)/).map((part, i) =>
    i % 2 ? (
      <span key={i} className="rfm-weld">
        {part}
      </span>
    ) : (
      part
    )
  )

/** Une main sur « Tiens debout » : la flèche regarde à gauche, le CSS retourne celle de droite. */
const Side = ({ side }: { side: 'left' | 'right' }) => (
  <span className="rfm-plaque rfm-side" data-side={side} aria-hidden>
    <span className="rfm-face">
      <svg className="rfm-arrow" viewBox="0 0 60 52">
        <path d="M27 5 6 26l21 21V34h27V18H27Z" />
      </svg>
    </span>
  </span>
)

/** La feuille du verdict cache le bas de la scène, ou son côté droit : la scène s'écarte d'autant. */
function makeRoom(arena: MiniArena, stage: HTMLElement, sheet: HTMLElement) {
  const svg = stage.querySelector<SVGSVGElement>('.rfm-scene')
  if (!svg) return
  const { clientWidth: width, clientHeight: height } = stage
  if (sheet.offsetWidth < width) {
    const shown = svg.getBoundingClientRect().width
    svg.style.transform = `translateX(${-(sheet.offsetWidth - (width - shown)) / 2}px)`
    return
  }
  const box = stage.getBoundingClientRect()
  const top = svg.getBoundingClientRect().top - box.top
  const [from, to] = arena.view.map((y) => arena.heightOf(y))
  const ceiling = top + 4
  const floor = height - sheet.offsetHeight - 10
  const k = Math.min(1, (floor - ceiling) / (to - from))
  svg.style.transform = `translateY(${Math.min(0, floor - top - k * (to - top))}px) scale(${k})`
}

/**
 * Une manche dessinée, de la carte de consigne au verdict : elle prend tout l'écran sous la barre.
 * Le moteur garde la main sur les phases ; la scène, elle, ne lui rend que sa mesure.
 */
export function MiniStage({
  state,
  plan,
  seat,
  companions,
  text,
  body,
  atTable = false,
  onFinish,
}: {
  state: RafaleState
  plan: MiniPlan
  seat: ArenaSeat
  /** Trois pions pour tenir compagnie au joueur. */
  companions: readonly PawnLook[]
  text: RafaleText
  body: ArenaBody
  atTable?: boolean
  onFinish: (measure: MiniMeasure) => void
}) {
  const t = useTranslations('games.rafale')
  const pawn = usePawnImage(seat.look)
  const stage = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)
  const arena = useRef<MiniArena | null>(null)
  const { root, fx, calm } = body
  const { phase, round, result } = state
  const scene = sceneOf(plan.id)

  // Figé au premier rendu : une table relue en cours de manche ne remonte pas la scène.
  const [setup] = useState(() => ({
    look: seat.look,
    color: seat.color,
    companions,
    text: (key: string, values?: Record<string, number>) => text.scene(plan.id, key, values),
  }))
  const [first] = useState(plan)
  useEffect(() => {
    if (!root.current || !stage.current) return
    const made = new MiniArena({ ...setup, root: root.current, stage: stage.current, fx: fx.current, calm, atTable })
    made.open(sceneOf(first.id), first)
    arena.current = made
    return () => {
      arena.current = null
      made.destroy()
    }
  }, [setup, first, root, fx, calm, atTable])

  const startedAt = phase === 'play' ? round?.startedAt : undefined
  useEffect(() => {
    if (startedAt === undefined) return
    void arena.current?.run(startedAt, (measure) => {
      onFinish(measure)
      return miniPoints(first, measure)
    })
  }, [startedAt, first, onFinish])
  useEffect(() => {
    if (phase === 'settle') arena.current?.settle()
    if (phase !== 'verdict' || !result || !arena.current || !stage.current || !sheet.current) return
    makeRoom(arena.current, stage.current, sheet.current)
    if (calm || !fx.current || result.points < CHEER.points) return
    // La feuille glisse encore : sa place se lit dans la mise en page, pas à l'écran.
    const podium = sheet.current.firstElementChild as HTMLElement
    const x = sheet.current.offsetLeft + podium.offsetLeft + podium.offsetWidth / 2
    const y = stage.current.offsetTop + sheet.current.offsetTop + podium.offsetTop + podium.offsetHeight * 0.4
    burst(fx.current, { x, y }, CHEER.colors, CHEER.count)
  }, [phase, result, calm, fx])

  const { title, sub } = text.brief(plan)
  return (
    <div
      ref={stage}
      className="rfm-stage"
      data-game={plan.id}
      data-pad={scene.pad}
      data-phase={phase === 'settle' ? 'play' : phase}
      style={{ '--c': seat.color } as CSSProperties}
    >
      <div className="rfm-decor" aria-hidden />
      <svg
        className="rfm-scene"
        viewBox="0 0 360 480"
        preserveAspectRatio={scene.align === 'middle' ? 'xMidYMid meet' : 'xMidYMax meet'}
        aria-hidden
      />
      <div className="rfm-time" aria-hidden hidden>
        <i />
      </div>
      <p className="rfm-said" aria-hidden hidden />
      <div className="rfm-bench">
        <Chip />
        {scene.pad === 'two' && (
          <>
            <Side side="left" />
            <Side side="right" />
          </>
        )}
        {scene.pad === 'one' && (
          <button type="button" tabIndex={-1} className="rfm-plaque rfm-pad">
            <span className="rfm-face">
              <b>{t(`rounds.${plan.id}.verb`)}</b>
            </span>
          </button>
        )}
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG généré sur l'appareil (data URI) */}
        <img src={pawn} alt="" draggable={false} className="rfm-stand" />
      </div>
      {phase !== 'verdict' && (
        <div className="rfm-brief">
          <div className="rfm-card">
            <GestureDemo demo={scene.demo} />
            <b className="rfm-title" style={{ '--k': titleScale(title) } as CSSProperties}>
              {title}
            </b>
            <span className="rfm-sub">
              <Welded text={sub} />
            </span>
          </div>
        </div>
      )}
      {phase === 'verdict' && result && (
        <div ref={sheet} className="rfm-verdict">
          <div className="rfm-podium" data-mood={result.points >= RAFALE_GOOD_POINTS ? 'up' : result.points < 30 ? 'down' : undefined}>
            <Chip />
            {/* eslint-disable-next-line @next/next/no-img-element -- SVG généré sur l'appareil (data URI) */}
            <img src={pawn} alt="" draggable={false} />
          </div>
          <div>
            <div className="rfm-points">
              <b>{result.points}</b>
              <span>{t('solo.outOf', { max: RAFALE_ROUND_POINTS })}</span>
            </div>
            {result.note && (
              <p className="rfm-word">
                <Welded text={text.note(result.note, [])} />
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
