"use client"

import '@/styles/corner.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { useLocale, useTranslations } from 'next-intl'
import { useAccountSheets } from '@/components/account/AccountSheets'
import { PAWN_MOODS, playPawnAnim } from '@/components/pawns/pawn-fx'
import { useAuth } from '@/hooks/useAuth'
import { useElementWidth } from '@/hooks/useElementSize'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { usePawnTop } from '@/hooks/usePawnImage'
import { CHARACTERS, findCharacter, sameCornerLook } from '@/lib/corner/characters'
import { takePlace } from '@/lib/corner/corner'
import { speechBox } from '@/lib/corner/speech'
import { MOMENTS, speechOf, type Moment } from '@/lib/corner/temperaments'
import { accountLook } from '@/lib/corner/visit'
import { wallPaint, wallPalette, type WallId } from '@/lib/corner/walls'
import type { AchievementType } from '@/lib/online/achievements'
import { cn } from '@/lib/utils'
import { quietFace } from './PawnFace'
import { PosedPawn } from './PosedPawn'
import { AchievementFrame, PaperButton, SHELF, SLATE_FRAME, SLATE_STONE, fitted } from './room-parts'
import { SpeechBubble } from './SpeechBubble'
import { fetchOwnCorner, sendCorner } from './useOwnCorner'
import { useSpeech } from './useSpeech'

/** Le pion sur sa planche ; `floor` : le bas de son cadre, `least` : pas plus à gauche, l'ardoise y est. */
const STAGE = 204
const PAWN = { width: 73, height: 104, floor: STAGE - 25, least: 172 }
/** Il dit ce qu'il a à dire une fois retombé sur ses pieds. */
const SPEAK_MS = 1100
const TALK_MS = 5500

/** Fin de partie, un niveau de plus : quelqu'un s'installe sur l'étagère, et on peut prendre sa place tout de suite. */
export function NewcomerCard({ id, level, achievement, className }: { id: string; level: number; achievement: AchievementType | null; className?: string }) {
  const t = useTranslations('corner')
  const tAchievements = useTranslations('achievements.items')
  const locale = useLocale()
  const speech = useSpeech()
  const reduced = useReducedMotion() ?? false
  const { user, refresh } = useAuth()
  const { room, refreshRoom } = useOnlineRoom()
  const { openCorner } = useAccountSheets()
  const [wall, setWall] = useState<WallId | null>(null)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let gone = false
    fetchOwnCorner().then(
      ({ corner }) => !gone && setWall(corner.wall),
      () => undefined
    )
    return () => {
      gone = true
    }
  }, [])

  const [stage, width] = useElementWidth()
  const image = useRef<HTMLImageElement>(null)
  const last = useRef<Moment>('arrive')
  const [talk, setTalk] = useState<{ n: number; moment: Moment } | null>({ n: 0, moment: 'arrive' })
  const [landed, setLanded] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setLanded(true), SPEAK_MS)
    return () => clearTimeout(timer)
  }, [])
  useEffect(() => {
    if (!landed || !talk) return
    const timer = setTimeout(() => setTalk(null), TALK_MS)
    return () => clearTimeout(timer)
  }, [landed, talk])

  const newcomer = findCharacter(id)
  const top = usePawnTop((newcomer ?? CHARACTERS[0]).look.pawn)
  const line = newcomer && talk && speech.line(newcomer.look.voice, talk.moment)
  const cx = Math.max(width / 2, PAWN.least)
  const box = useMemo(
    () =>
      width > 0 && line
        ? speechBox(line, {
            cx,
            bottom: PAWN.floor - ((130 - top) * PAWN.width) / 100 - 18,
            left: 136,
            right: width - 6,
            top: 4,
            max: 22,
            place: 210,
          })
        : null,
    [width, line, cx, top]
  )

  if (!user || !newcomer) return null
  const worn = accountLook(user)
  const taken = sameCornerLook(worn, newcomer.look)
  const name = t(`peopleThe.${id}` as Parameters<typeof t>[0])

  const take = async () => {
    if (busy || taken) return
    setBusy(true)
    setFailed(false)
    try {
      // Relu à l'instant : le joueur est peut-être passé par son coin entre-temps.
      const own = await fetchOwnCorner()
      if (!(await sendCorner(takePlace(own.corner, own.look, id, { xp: own.xp, role: own.role })))) throw new Error('refused')
      await Promise.all([refresh(), room && refreshRoom(room.id)])
    } catch {
      setFailed(true)
    }
    setBusy(false)
  }

  const listen = () => {
    last.current = MOMENTS[(MOMENTS.indexOf(last.current) + 1) % MOMENTS.length]
    setLanded(true)
    setTalk((now) => ({ n: (now?.n ?? 0) + 1, moment: last.current }))
    if (image.current) playPawnAnim(image.current, PAWN_MOODS[last.current === 'perd' ? 'penaud' : 'saut'], PAWN.height / 1.82, reduced)
  }

  const temper = t(`tempers.${newcomer.look.voice.temper}`).toLocaleLowerCase(locale)
  const levelLabel = t('level', { level })
  return (
    <section aria-label={name} className={cn('overflow-hidden rounded-[20px] border-[2.5px] border-coal bg-carton text-left text-coal', className)}>
      <div
        ref={stage}
        className="relative overflow-hidden border-b-[2.5px] border-coal"
        style={{ height: STAGE, ...(wall ? wallPaint(wall, worn.specialEffect) : { backgroundColor: wallPalette(worn.specialEffect).base }) }}
      >
        <div
          className="absolute left-3 top-[36px] h-[92px] w-[118px] rounded-[9px] border-[2.5px] border-coal text-center text-cream"
          style={{ background: SLATE_FRAME }}
        >
          <span className="absolute inset-[5px] rounded border-2 border-coal" style={{ background: SLATE_STONE }} />
          <b className="absolute inset-x-2 top-3.5 whitespace-nowrap font-poster leading-none" style={{ fontSize: fitted(levelLabel, 92, 32) }}>
            {levelLabel}
          </b>
          <span className="absolute inset-x-2 top-[52px] text-sm font-bold leading-[18px] text-gold">{t('arrival.since')}</span>
        </div>
        <span aria-hidden className="absolute -inset-x-1.5 top-[171px] h-5 border-[2.5px] border-coal" style={{ background: SHELF }} />
        <button
          type="button"
          aria-label={t('arrival.listen', { name, temper })}
          onClick={listen}
          className="absolute -translate-x-1/2 rounded-2xl focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus"
          style={{ left: `max(50%, ${PAWN.least}px)`, top: PAWN.floor - PAWN.height, width: PAWN.width, height: PAWN.height }}
        >
          <span aria-hidden className="absolute inset-0 origin-bottom animate-[corner-fall_.6s_cubic-bezier(.3,1.2,.4,1)_.5s_backwards] motion-reduce:animate-none">
            <PosedPawn look={newcomer.look.pawn} act={landed && talk ? speechOf(newcomer.look.voice, talk.moment) : { face: quietFace(newcomer.look) }} imgRef={image} />
          </span>
        </button>
        {achievement && (
          <span
            role="img"
            aria-label={t('room.frame', { title: tAchievements(`${achievement}.title`) })}
            className="absolute right-3.5 top-[48px] origin-top animate-[corner-swing_.9s_ease-in-out_.9s] motion-reduce:animate-none"
          >
            <AchievementFrame id={achievement} />
          </span>
        )}
        {landed && talk && box && <SpeechBubble key={talk.n} box={box} />}
        <p role="status" className="sr-only">
          {landed && line}
        </p>
      </div>
      <p role="status" className="min-h-[52px] px-3.5 pt-2 text-pretty text-base font-semibold leading-5">
        {failed
          ? t('saveFailed')
          : taken
            ? t('arrival.taken', { name, temper })
            : achievement
              ? t('arrival.movesAndFrame', { name, temper, title: tAchievements(`${achievement}.title`) })
              : t('arrival.moves', { name, temper })}
      </p>
      <div className="grid grid-cols-2 gap-2.5 px-3 pb-3 pt-1">
        <PaperButton
          onClick={() => void take()}
          aria-pressed={taken}
          aria-busy={busy || undefined}
          className={cn('h-[52px] whitespace-nowrap rounded-2xl px-2 text-[clamp(22px,7vw,27px)]', taken ? 'bg-coal text-cream active:scale-100' : 'bg-gold', busy && 'opacity-70')}
        >
          {t(taken ? 'arrival.isYou' : 'arrival.take')}
        </PaperButton>
        <PaperButton onClick={() => openCorner({ from: 'end' })} className="h-[52px] whitespace-nowrap rounded-2xl px-2 text-[clamp(22px,7vw,27px)]">
          {t('arrival.open')}
        </PaperButton>
      </div>
    </section>
  )
}
