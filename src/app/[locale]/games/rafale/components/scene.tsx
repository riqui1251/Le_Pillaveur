"use client"

import { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { usePawnImage } from '@/hooks/usePawnImage'
import type { PotatoFlight, RafaleRound, RafaleState } from '@/lib/rafale/engine'
import { BALLOON_SHAKES_AT, balloonScale } from '@/lib/rafale/display'
import { COMPTE_ANSWER_MS, PILE_VISIBLE_MS, RAFALE_ROUND_POINTS, type RafaleThrow } from '@/lib/rafale/rounds'
import type { ArenaSeat } from './bench'
import type { Point } from './fx'
import { BalloonArt, CardArt, CardBackArt, DieArt, GlassArt, PotatoArt } from './pieces'
import type { RafaleText } from './use-rafale-text'

/** Un titre plus long se réduit pour tenir sur sa carte : c'est le mot le plus long qui commande. */
function fit(title: string): number {
  const longest = Math.max(6, ...title.split(/\s+/).map((word) => word.length))
  return Math.min(1.15, Math.max(0.55, 8 / longest))
}

/** Titre sur plus de deux lignes, ou texte plus haut que la carte (marges de 8 px comprises). */
function overflows(card: Element): boolean {
  const title = card.firstElementChild
  const last = card.lastElementChild
  if (!(title instanceof HTMLElement) || !(last instanceof HTMLElement)) return false
  if (title.offsetHeight > 2.5 * parseFloat(getComputedStyle(title).fontSize)) return true
  return last.offsetTop + last.offsetHeight - title.offsetTop > card.clientHeight - 16
}

/** La grande carte posée au milieu. */
export function TableCard({
  fitTo,
  scale = 1,
  tone,
  children,
}: {
  /** Texte qui commande la taille du titre. */
  fitTo: string
  scale?: number
  tone?: 'fire'
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  const size = fit(fitTo) * scale
  // Petit écran ou langue bavarde : le titre rétrécit encore jusqu'à tenir.
  useLayoutEffect(() => {
    const card = ref.current
    if (!card) return
    const shrink = () => {
      let k = size
      do card.style.setProperty('--k', String(k))
      while (overflows(card) && (k *= 0.94) > size * 0.5)
    }
    shrink()
    window.addEventListener('resize', shrink)
    return () => window.removeEventListener('resize', shrink)
  }, [size, fitTo])
  return (
    <div ref={ref} className="rf-card" data-tone={tone} style={{ '--k': size } as CSSProperties}>
      {children}
    </div>
  )
}

export function Plan({ children, instant = false }: { children: ReactNode; instant?: boolean }) {
  return (
    <div className="rf-plan" data-instant={instant ? '' : undefined}>
      {children}
    </div>
  )
}

/**
 * Temps qui reste. Animation du navigateur et pas CSS : le bloc « mouvement réduit » du site coupe
 * les animations CSS, et cette barre est une information.
 */
export function TimeBar({ ms }: { ms: number }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const animation = ref.current?.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], {
      duration: ms,
      fill: 'forwards',
    })
    return () => animation?.cancel()
  }, [ms])
  return (
    <div className="rf-time" aria-hidden>
      <i ref={ref} />
    </div>
  )
}

/** Chrono de Pile Poil, écrit à chaque image sans rendu React, puis effacé. */
function ClockDigits({ startedAt, format }: { startedAt: number; format: (ms: number) => string }) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    let frame = 0
    const draw = () => {
      const elapsed = performance.now() - startedAt
      if (elapsed >= PILE_VISIBLE_MS) {
        node.textContent = '?'
        node.setAttribute('data-hidden', '')
        return
      }
      node.textContent = format(Math.max(0, elapsed))
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(frame)
  }, [startedAt, format])
  return <b ref={ref} className="rf-big rf-clock" />
}

function Dice({ roll }: { roll: RafaleThrow }) {
  return (
    <div className="rf-dice">
      {roll.dice.map((face, i) => (
        <span
          key={i}
          style={{ '--a': `${roll.tilt[i]}deg`, '--from': i ? '60px' : '-60px', '--spin': i ? '200deg' : '-200deg' } as CSSProperties}
        >
          <DieArt face={face} />
        </span>
      ))}
    </div>
  )
}

type RoundOf<Id extends RafaleRound['id']> = Extract<RafaleRound, { id: Id }>

/** Le joueur court dans le couloir du bas, le plus près de son pouce. */
const LANES = [1, 2, 3, 0] as const

function Race({ round, seats, settled, text }: { round: RoundOf<'coups'>; seats: readonly ArenaSeat[]; settled: boolean; text: RafaleText }) {
  return (
    <div className="rf-race" aria-hidden>
      {LANES.filter((seat) => seat < round.taps.length).map((seat) => {
        const n = round.taps[seat]
        const done = round.done[seat]
        const mark = done !== null ? text.time(done) : seat === 0 || settled ? `${n} / ${round.goal}` : null
        return <Lane key={seat} runner={seats[seat]} me={seat === 0} run={n / round.goal} home={done !== null} mark={mark} />
      })}
    </div>
  )
}

function Lane({ runner, me, run, home, mark }: { runner: ArenaSeat; me: boolean; run: number; home: boolean; mark: string | null }) {
  const src = usePawnImage(runner.look)
  return (
    <div
      className="rf-lane"
      data-me={me ? '' : undefined}
      data-home={home ? '' : undefined}
      style={{ '--c': runner.color, '--run': run } as CSSProperties}
    >
      <span>{runner.name}</span>
      <b>{mark}</b>
      <span className="rf-track">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG généré sur l'appareil (data URI) */}
        <img src={src} alt="" draggable={false} />
      </span>
    </div>
  )
}

/** Où se pose la patate ; `scale` : plus petite chez les pions d'en face, quand la table est grande. */
export type PotatoPlace = Point & { scale?: number }

/** La patate en l'air, ou posée devant celui qui la tient. */
export function Potato({
  seat,
  flight,
  still,
  place,
  centre,
}: {
  /** Chez qui elle est, ou vers qui elle vole. */
  seat: number
  /** Le même objet pendant tout le vol. */
  flight: PotatoFlight | null
  still: boolean
  place: (seat: number, half?: number) => PotatoPlace
  centre: () => Point
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const put = ({ x, y, scale = 1 }: PotatoPlace, turn = 0) =>
      `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${turn}deg) scale(${scale})`
    const half = node.offsetHeight / 2
    const to = place(seat, half)
    if (!flight) {
      node.style.transform = put(to)
      return
    }
    const from: PotatoPlace = flight.from === null ? centre() : place(flight.from, half)
    // Sans mouvement, elle reste où elle est jusqu'à l'instant où elle se pose : l'œil et le jeu sont d'accord.
    node.style.transform = put(still ? from : to)
    if (still) return
    // D'un bot à l'autre elle passe sous eux, côté scène ; sinon elle monte un peu.
    const lift = flight.from === null ? -120 : flight.from > 0 && seat > 0 ? 46 : -46
    const frames = Array.from({ length: 13 }, (_, step) => {
      const k = step / 12
      return {
        transform: put(
          {
            x: from.x + (to.x - from.x) * k,
            y: from.y + (to.y - from.y) * k + Math.sin(k * Math.PI) * lift,
            scale: (from.scale ?? 1) + ((to.scale ?? 1) - (from.scale ?? 1)) * k,
          },
          k * 360
        ),
      }
    })
    const animation = node.animate(frames, { duration: flight.ms, easing: 'linear' })
    // Partie avant ce rendu (image en retard, téléphone qu'on rouvre) : elle se posera quand même à l'heure.
    animation.currentTime = Math.max(0, performance.now() - flight.at)
    return () => animation.cancel()
  }, [flight, seat, still, place, centre])
  return (
    <div ref={ref} className="rf-potato" aria-hidden>
      <PotatoArt />
    </div>
  )
}

type SceneProps = {
  state: RafaleState
  /** Le joueur, puis les bots. */
  seats: readonly ArenaSeat[]
  text: RafaleText
  onPoke: (timeStamp: number) => void
}

/** Ce qui se passe au milieu de l'écran. */
export function Scene(props: SceneProps) {
  const { phase, index } = props.state
  // L'épreuve et son résultat partagent la même clé : la carte retournée ou les verres découverts
  // restent en place pendant que les pions réagissent.
  const key = phase === 'settle' ? `play-${index}` : `${phase}-${index}`
  return (
    <div className="rf-scene">
      <SceneContent key={key} {...props} />
    </div>
  )
}

function SceneContent(props: SceneProps) {
  const t = useTranslations('games.rafale')
  const { state, seats, text } = props
  switch (state.phase) {
    case 'gather': {
      // Le pion est prêt mais la série n'est pas encore arrivée du serveur.
      const waiting = state.readyAt !== null && state.seed === null
      return (
        <Plan>
          <TableCard fitTo={t('gather.title')} scale={0.86}>
            <b className="rf-big">{t('gather.title')}</b>
            <span className="rf-sub">{t(waiting ? 'gather.waiting' : 'gather.sub')}</span>
          </TableCard>
        </Plan>
      )
    }
    case 'count':
      return (
        <Plan instant>
          <span key={state.beat} className="rf-digit">
            {state.beat}
          </span>
        </Plan>
      )
    case 'brief': {
      if (!state.plan) return null
      const { title, sub } = text.brief(state.plan)
      return (
        <Plan>
          <TableCard fitTo={title}>
            <b className="rf-big">{title}</b>
            <span className="rf-sub">{sub}</span>
          </TableCard>
        </Plan>
      )
    }
    case 'play':
    case 'settle':
      return state.round ? <Round {...props} round={state.round} settled={state.phase === 'settle'} /> : null
    case 'verdict': {
      const { result } = state
      if (!result) return null
      return (
        <Plan instant>
          <div className="rf-score">
            <b>{result.points}</b>
            <span>{t('solo.outOf', { max: RAFALE_ROUND_POINTS })}</span>
          </div>
          {result.note && <p className="rf-why">{text.note(result.note, seats.slice(1).map((seat) => seat.name))}</p>}
        </Plan>
      )
    }
    case 'end':
      return null
  }
}

function Round({ round, settled, seats, text, onPoke }: SceneProps & { round: RafaleRound; settled: boolean }) {
  const t = useTranslations('games.rafale')
  switch (round.id) {
    case 'degaine': {
      const fire = round.signalAt !== null
      const word = fire ? t('fire') : t(`decoys.${round.decoys[round.step].word}`)
      return (
        <Plan key={round.step} instant>
          <TableCard fitTo={word} tone={fire ? 'fire' : undefined}>
            <b className="rf-big">{word}</b>
          </TableCard>
        </Plan>
      )
    }
    case 'trois':
      return (
        <Plan key={round.step} instant>
          <Dice roll={round.signalAt !== null ? round.target : round.decoys[round.step].roll} />
        </Plan>
      )
    case 'pile':
      return (
        <Plan instant>
          <TableCard fitTo="">
            <ClockDigits startedAt={round.startedAt} format={text.clock} />
          </TableCard>
          <p className="rf-note">{t('rounds.pile.note')}</p>
        </Plan>
      )
    case 'patate': {
      const mine = round.flight === null && round.route[round.step] === 0
      const cue = round.boomed !== null ? 'boom' : mine ? 'mine' : 'wait'
      return (
        <Plan instant>
          <p className="rf-cue" data-tone={cue}>
            {t(`rounds.patate.${cue}`)}
          </p>
        </Plan>
      )
    }
    case 'ballon': {
      const fill = round.pumps.reduce((a, b) => a + b, 0) / round.limit
      return (
        <Plan instant>
          <div
            className="rf-balloon"
            data-popped={round.popped !== null ? '' : undefined}
            data-shaking={!settled && fill > BALLOON_SHAKES_AT ? '' : undefined}
            style={{ transform: `scale(${balloonScale(fill)})` }}
          >
            <BalloonArt />
          </div>
        </Plan>
      )
    }
    case 'hilo':
      return (
        <Plan instant>
          <div className="rf-duo">
            <CardArt card={round.card} />
            <span className="rf-flip" data-open={round.revealedAt !== null ? '' : undefined}>
              <CardBackArt />
              <CardArt card={round.next} />
            </span>
          </div>
          <TimeBar ms={round.durationMs} />
          <p className="rf-note">{t('rounds.hilo.note')}</p>
        </Plan>
      )
    case 'rien': {
      const id = round.step > 0 ? round.temptations[round.step - 1] : null
      return (
        <Plan instant>
          {/* Un piège : le bouton n'a rien à dire au lecteur d'écran, la consigne a déjà parlé. */}
          <button
            type="button"
            tabIndex={-1}
            className="rf-tempt"
            onPointerDown={(event) => onPoke(event.timeStamp)}
            onContextMenu={(event) => event.preventDefault()}
          >
            <span key={round.step}>{id ? t(`temptations.${id}.title`) : t('rounds.rien.button')}</span>
          </button>
          <p className="rf-cue" data-small="">
            {id ? t(`temptations.${id}.sub`) : t('rounds.rien.cue')}
          </p>
        </Plan>
      )
    }
    case 'compte': {
      const covered = round.coveredAt !== null && !settled
      return (
        <Plan instant>
          <div className="rf-cloth" data-covered={covered ? '' : undefined}>
            {round.glasses.map((glass, i) => (
              <span
                key={i}
                className="rf-glass"
                style={{ left: `${glass.x}%`, top: `${glass.y}%`, '--r': `${glass.tilt}deg` } as CSSProperties}
              >
                <GlassArt />
              </span>
            ))}
            {covered && (
              <>
                <b className="rf-big">{t('rounds.compte.cue')}</b>
                <TimeBar ms={COMPTE_ANSWER_MS} />
              </>
            )}
            {settled && <b className="rf-count">{round.glasses.length}</b>}
          </div>
        </Plan>
      )
    }
    case 'coups':
      return (
        <Plan instant>
          <Race round={round} seats={seats} settled={settled} text={text} />
        </Plan>
      )
  }
}

/** La patate vit hors de la scène : elle passe par-dessus les pions. */
export function FlyingPotato({
  state,
  still,
  place,
  centre,
}: {
  state: RafaleState
  still: boolean
  place: (seat: number, half?: number) => Point
  centre: () => Point
}) {
  const { round } = state
  if (state.phase !== 'play' || round?.id !== 'patate') return null
  return <Potato key={state.index} seat={round.route[round.step]} flight={round.flight} still={still} place={place} centre={centre} />
}
