"use client"

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { useReducedMotion } from 'framer-motion'
import { useTranslations } from 'next-intl'
import { PAWN_RATIO, PosedPawn } from '@/components/corner/PosedPawn'
import { SpeechBubble } from '@/components/corner/SpeechBubble'
import { useCornerFx } from '@/components/corner/useCornerFx'
import { useSpeech } from '@/components/corner/useSpeech'
import { useAuth } from '@/components/providers/AuthProvider'
import { useElementSize } from '@/hooks/useElementSize'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { voiceOf } from '@/lib/corner/characters'
import { onStage, stageLayout, stageLines, stageSeats, strangerVoice, type Finisher } from '@/lib/corner/end-stage'
import { speechOf } from '@/lib/corner/temperaments'
import { memberVisit } from '@/lib/corner/visit'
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

/** L'estrade de fin : chacun sur sa marche, avec la tête et le mot de son caractère. Toucher quelqu'un le fait parler. */
export function EndStage({ finishers, className }: { finishers: readonly Finisher[]; className?: string }) {
  const t = useTranslations('corner')
  const you = useTranslations('onlineLobby')('seat.you')
  const speech = useSpeech()
  const reduced = useReducedMotion() ?? false
  const { user } = useAuth()
  const { room } = useOnlineRoom()

  // La table telle qu'elle a fini : qui s'en va ensuite n'y perd ni son pion ni sa place.
  const [people] = useState(() => {
    const members = room?.members ?? []
    const { looks } = onlineTablePawns(finishers, members)
    return finishers.map((one) => {
      const look = looks.get(one.id) ?? defaultPawnLook(one.name)
      const member = one.isBot ? undefined : members.find((m) => m.userId === one.id)
      return { ...one, look, voice: member ? voiceOf(memberVisit(member, look).look, member.userId) : strangerVoice(one) }
    })
  })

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
      {layout?.spots.map(({ left, width, height, ground, ink, label }, i) => (
        <span
          key={cast[i].id}
          aria-hidden
          className="absolute bottom-0 block overflow-hidden rounded-t-[8px] border-[2.5px] border-b-0 border-coal pt-[8px] text-center font-poster leading-[.92]"
          style={{ left, width, height, background: ground, color: ink, fontSize: label.size }}
        >
          {label.lines.map((line) => (
            <span key={line} className="block truncate px-1">
              {line}
            </span>
          ))}
        </span>
      ))}
      {layout?.spots.map(({ cx, left, width, height }, i) => {
        const { id, name, look, voice, moment, place } = cast[i]
        const who = id === user?.id ? you : name
        const tall = layout.pawn * PAWN_RATIO
        return (
          <button
            key={id}
            type="button"
            aria-label={t('said', { name: place === undefined ? who : `${place}. ${who}`, text: lines.get(id) ?? '' })}
            onClick={() => speak(id, false)}
            className="absolute bottom-0 block focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-4 focus-visible:outline-focus"
            style={{ left, width, height: height - 3 + tall, zIndex: i === speaking ? 4 : moment === 'gagne' ? 3 : 2 }}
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
