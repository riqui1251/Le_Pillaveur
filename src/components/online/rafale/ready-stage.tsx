"use client"

import { useCallback, useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { PlayerSeat } from '@/app/[locale]/games/rafale/components/bench'
import { Plan, TableCard, TimeBar } from '@/app/[locale]/games/rafale/components/scene'
import { useArenaInput } from '@/app/[locale]/games/rafale/components/use-arena-input'
import { playSeatNote } from '@/lib/sound/game-sounds'
import { Crowd } from './crowd'
import type { StageProps } from './stage'

/** Avant la première manche : la table au complet, et chacun essaie son pion (ce toucher ouvre aussi le son). */
export function ReadyStage({ view, me, others, body, serverNow, say }: StageProps) {
  const t = useTranslations('games.rafale')
  const { root, register, sink, hop } = body
  const [leftMs] = useState(() => Math.max(0, (view.phaseEndsAt ?? 0) - serverNow()))
  const [touched, setTouched] = useState(false)

  const press = useCallback(() => {
    sink(0)
    hop(0)
    playSeatNote(0)
    setTouched(true)
  }, [sink, hop])
  const { onPress, onAssistedPress } = useArenaInput(root, press)

  const title = t(me ? 'gather.title' : 'title')
  const sub = t(me ? 'online.try' : 'online.watching')
  useEffect(() => say(`${title}. ${sub}`), [say, title, sub])

  return (
    <>
      <Crowd seats={others} register={register} />
      <div className="rf-scene">
        <Plan>
          <TableCard fitTo={title} scale={0.86}>
            <b className="rf-big">{title}</b>
            <span className="rf-sub">{sub}</span>
            <TimeBar ms={leftMs} />
          </TableCard>
        </Plan>
      </div>
      {me && (
        <div className="rf-bench" data-row="player">
          <PlayerSeat
            seat={me}
            index={0}
            bubble={null}
            tone="neutral"
            down={false}
            glow={false}
            ok={touched}
            register={register}
            label={t('arena.mySeat')}
            onPress={onPress}
            onAssistedPress={onAssistedPress}
          />
        </div>
      )}
    </>
  )
}
