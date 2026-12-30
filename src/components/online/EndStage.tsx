"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { useReducedMotion } from 'framer-motion'
import { useTranslations } from 'next-intl'
import { useAccountSheets } from '@/components/account/AccountSheets'
import { PAWN_RATIO, PosedPawn } from '@/components/corner/PosedPawn'
import { SpeechBubble } from '@/components/corner/SpeechBubble'
import { useCornerFx } from '@/components/corner/useCornerFx'
import { useSpeech } from '@/components/corner/useSpeech'
import { useAuth } from '@/components/providers/AuthProvider'
import { useElementSize } from '@/hooks/useElementSize'
import { voiceOf } from '@/lib/corner/characters'
import { onStage, stageLayout, stageLines, stageSeats, strangerVoice, type Finisher } from '@/lib/corner/end-stage'
import { speechOf } from '@/lib/corner/temperaments'
import { memberVisit } from '@/lib/corner/visit'
import type { RoomMemberDto } from '@/lib/online-room'
import { gamePoster, posterBackground } from '@/lib/moods'
import { defaultPawnLook } from '@/lib/pawns/look'
import { pawnArtKey, pawnArtState, subscribePawnArt } from '@/lib/pawns/render'
import { onlineTablePawns } from '@/lib/table-pawns'
import { cn } from '@/lib/utils'
import '@/styles/corner.css'

/** L'écran finit d'entrer, et les pions d'être dessinés (sans les attendre toute la soirée) ; puis chacun parle. */
const OPENING_MS = 700
const PATIENCE_MS = 2500
const TURN_MS = 2400

const RAYS = posterBackground({ ...gamePoster('cap-ou-pas-cap'), pattern: 'rays' })

/** Qui parle ; `round` : la table fait son tour, du premier au dernier. */
type Turn = { id: string; round: boolean; count: number }

/** Ceux qui ont fini la partie, avec leur pion et leur voix ; `visit` : leur coin, qu'un bot n'a pas. */
export function stagePeople(finishers: readonly Finisher[], members: readonly RoomMemberDto[]) {
  const { looks } = onlineTablePawns(finishers, members)
  return finishers.map((one) => {
    const look = looks.get(one.id) ?? defaultPawnLook(one.name)
    const member = one.isBot ? undefined : members.find((m) => m.userId === one.id)
    const visit = member && memberVisit(member, look)
    return { ...one, look, visit, voice: visit ? voiceOf(visit.look, visit.userId) : strangerVoice(one) }
  })
}

const STEP = 'absolute bottom-0 flex flex-col overflow-hidden rounded-t-[8px] border-[2.5px] border-b-0 border-coal pt-[8px] text-center font-poster leading-[.92]'

/**
 * L'estrade de fin : chacun sur sa marche, avec la tête et le mot de son
 * caractère. Toucher un pion le fait parler ; toucher un nom mène à son coin.
 */
export function EndStage({ people, className }: { people: ReturnType<typeof stagePeople>; className?: string }) {
  const t = useTranslations('corner')
  const you = useTranslations('onlineLobby')('seat.you')
  const speech = useSpeech()
  const reduced = useReducedMotion() ?? false
  const { user } = useAuth()
  const { openCorner } = useAccountSheets()

  const { stageRef, canvasRef, playWin, playMood } = useCornerFx(1)
  const size = useElementSize(stageRef)
  const seats = size?.width ? stageSeats(size.width) : 0
  const cast = useMemo(() => (seats > 0 ? onStage(people, user?.id, seats) : []), [people, user?.id, seats])
  const lines = useMemo(() => stageLines(cast, speech), [cast, speech])
  const layout = useMemo(
    () => (size && cast.length > 0 ? stageLayout(size.width, size.height, cast, cast.map(({ id, name }) => (id === user?.id ? you : name))) : null),
    [size, cast, user?.id, you]
  )
  const drawn = useSyncExternalStore(
    subscribePawnArt,
    () => cast.every(({ look }) => pawnArtState(pawnArtKey(look)) !== 'waiting'),
    () => false
  )

  const [turn, setTurn] = useState<Turn | null>(null)
  const speak = useCallback((id: string, round: boolean) => setTurn((last) => ({ id, round, count: (last?.count ?? 0) + 1 })), [])
  const first = cast[0]?.id
  const opened = turn !== null
  useEffect(() => {
    if (opened || !first) return
    const timer = setTimeout(() => speak(first, !reduced), drawn ? OPENING_MS : PATIENCE_MS)
    return () => clearTimeout(timer)
  }, [opened, first, drawn, reduced, speak])
  useEffect(() => {
    const next = turn?.round ? cast[cast.findIndex(({ id }) => id === turn.id) + 1] : undefined
    if (!next) return
    const timer = setTimeout(() => speak(next.id, true), TURN_MS)
    return () => clearTimeout(timer)
  }, [turn, cast, speak])

  const images = useRef(new Map<string, HTMLImageElement>())
  useEffect(() => {
    const speaker = turn && people.find(({ id }) => id === turn.id)
    const image = turn && images.current.get(turn.id)
    if (!speaker || !image) return
    if (speaker.moment === 'gagne') playWin(speaker.look.win, image)
    else playMood(speaker.moment === 'perd' ? 'penaud' : 'saut', image)
  }, [turn, people, playWin, playMood])

  const speaking = cast.findIndex(({ id }) => id === turn?.id)
  return (
    <section
      ref={stageRef}
      aria-label={t('stage')}
      className={cn(
        'relative mx-auto aspect-[362/290] max-h-[min(340px,62vh)] min-h-[230px] w-full max-w-md shrink-0 select-none overflow-hidden rounded-[20px] border-[2.5px] border-coal',
        className
      )}
      style={{ background: RAYS, '--poster-x': layout ? `${layout.spots[0].cx}px` : '50%', '--poster-y': '40%' } as CSSProperties}
    >
      {layout?.spots.map(({ left, width, height, ground, ink, label }, i) => {
        const { id, visit } = cast[i]
        const style = { left, width, height, background: ground, color: ink, fontSize: label.size }
        const words = label.lines.map((line) => (
          <span key={line} className="block truncate px-1">
            {line}
          </span>
        ))
        if (!visit) {
          return (
            <span key={id} aria-hidden className={STEP} style={style}>
              {words}
            </span>
          )
        }
        const mine = id === user?.id
        return (
          <button
            key={id}
            type="button"
            aria-haspopup="dialog"
            aria-label={mine ? t('title') : t('note.visit', { name: visit.name })}
            onClick={() => openCorner({ from: 'end', visit: mine ? undefined : visit })}
            className={cn(STEP, 'underline decoration-2 underline-offset-[3px] focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-4 focus-visible:outline-focus')}
            style={style}
          >
            {words}
          </button>
        )
      })}
      {layout?.spots.map(({ cx, left, width, height }, i) => {
        const { id, name, look, voice, moment, place, visit } = cast[i]
        const who = id === user?.id ? you : name
        const tall = layout.pawn * PAWN_RATIO
        // Un bot n'a pas de coin : sa marche aussi le fait parler.
        const step = visit ? height - 3 : 0
        return (
          <button
            key={id}
            type="button"
            aria-label={t('said', { name: place === undefined ? who : `${place}. ${who}`, text: lines.get(id) ?? '' })}
            onClick={() => speak(id, false)}
            className="absolute block focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-4 focus-visible:outline-focus"
            style={{ left, width, bottom: step, height: height - 3 - step + tall, zIndex: i === speaking ? 4 : moment === 'gagne' ? 3 : 2 }}
          >
            <span className="absolute top-0 block" style={{ left: cx - left - layout.pawn / 2, width: layout.pawn, height: tall }}>
              <PosedPawn
                look={look}
                act={speechOf(voice, moment)}
                imgRef={(image) => {
                  if (image) images.current.set(id, image)
                  else images.current.delete(id)
                }}
              />
            </span>
          </button>
        )
      })}
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 z-[5] h-full w-full" />
      {layout && turn && speaking >= 0 && <SpeechBubble key={turn.count} box={layout.bubble(speaking, lines.get(turn.id) ?? '')} />}
    </section>
  )
}
