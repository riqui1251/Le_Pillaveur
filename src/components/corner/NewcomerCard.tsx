"use client"

import '@/styles/corner.css'
import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useAccountSheets } from '@/components/account/AccountSheets'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { useAuth } from '@/hooks/useAuth'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { findCharacter, sameCornerLook } from '@/lib/corner/characters'
import { takePlace } from '@/lib/corner/corner'
import { accountLook } from '@/lib/corner/visit'
import { wallPaint, wallPalette, type WallId } from '@/lib/corner/walls'
import type { AchievementType } from '@/lib/online/achievements'
import { cn } from '@/lib/utils'
import { AchievementFrame, PaperButton, SHELF, SLATE_FRAME, SLATE_STONE, fitted } from './room-parts'
import { fetchOwnCorner, sendCorner } from './useOwnCorner'

/** Fin de partie, un niveau de plus : quelqu'un s'installe sur l'étagère, et on peut prendre sa place tout de suite. */
export function NewcomerCard({ id, level, achievement, className }: { id: string; level: number; achievement: AchievementType | null; className?: string }) {
  const t = useTranslations('corner')
  const tAchievements = useTranslations('achievements.items')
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

  const newcomer = findCharacter(id)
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

  const levelLabel = t('level', { level })
  return (
    <section aria-label={name} className={cn('overflow-hidden rounded-[20px] border-[2.5px] border-coal bg-carton text-left text-coal', className)}>
      <div
        className="relative h-[172px] overflow-hidden border-b-[2.5px] border-coal"
        style={wall ? wallPaint(wall, worn.specialEffect) : { backgroundColor: wallPalette(worn.specialEffect).base }}
      >
        <div
          className="absolute left-3 top-[13px] h-[92px] w-[118px] rounded-[9px] border-[2.5px] border-coal text-center text-cream"
          style={{ background: SLATE_FRAME }}
        >
          <span className="absolute inset-[5px] rounded border-2 border-coal" style={{ background: SLATE_STONE }} />
          <b className="absolute inset-x-2 top-3.5 whitespace-nowrap font-poster leading-none" style={{ fontSize: fitted(levelLabel, 92, 32) }}>
            {levelLabel}
          </b>
          <span className="absolute inset-x-2 top-[52px] text-sm font-bold leading-[18px] text-gold">{t('arrival.since')}</span>
        </div>
        <span aria-hidden className="absolute -inset-x-1.5 top-[139px] h-5 border-[2.5px] border-coal" style={{ background: SHELF }} />
        <PlayerPawn
          look={newcomer.look.pawn}
          height={104}
          className="absolute bottom-[25px] left-[max(50%,172px)] -translate-x-1/2"
          imgClassName="origin-bottom animate-[corner-fall_.6s_cubic-bezier(.3,1.2,.4,1)_.5s_backwards] motion-reduce:animate-none"
        />
        {achievement && (
          <span
            role="img"
            aria-label={t('room.frame', { title: tAchievements(`${achievement}.title`) })}
            className="absolute right-3.5 top-6 origin-top animate-[corner-swing_.9s_ease-in-out_.9s] motion-reduce:animate-none"
          >
            <AchievementFrame id={achievement} />
          </span>
        )}
      </div>
      <p role="status" className="min-h-[52px] px-3.5 pt-2 text-pretty text-base font-semibold leading-5">
        {failed
          ? t('saveFailed')
          : taken
            ? t('arrival.taken', { name })
            : achievement
              ? t('arrival.movesAndFrame', { name, title: tAchievements(`${achievement}.title`) })
              : t('arrival.moves', { name })}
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
