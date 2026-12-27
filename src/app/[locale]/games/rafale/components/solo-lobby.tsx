"use client"

import { useEffect, useState } from 'react'
import { useTranslations } from 'next-intl'
import { PrelobbyDisclosure, PrelobbySection } from '@/components/game/LocalGamePrelobby'
import { OtherWay } from '@/components/rafale/OtherWay'
import { RafaleLeaderboard } from '@/components/rafale/RafaleLeaderboard'
import { useRafaleSubmission } from '@/hooks/useRafaleSubmission'
import { readDeviceBest, readPendingRafale, type RafaleBest } from '@/lib/rafale/device'
import { RAFALE_MAX_POINTS } from '@/lib/rafale/rounds'
import { RoundBars } from './round-bars'
import { ScoreStatus } from './score-claim'
import { useRafaleDates, useRafaleWeek } from './use-rafale-week'

const RULES = ['series', 'bots', 'points', 'best', 'leave'] as const

/** Avant de jouer : la série de la semaine, son meilleur score, et le classement en ligne. `onTable` : jouer à plusieurs. */
export function SoloLobby({ onTable }: { onTable: () => void }) {
  const t = useTranslations('games.rafale')
  const { week, order } = useRafaleWeek()
  const dates = useRafaleDates()
  const [best, setBest] = useState<RafaleBest | null>(null)
  const [showRules, setShowRules] = useState(false)

  // Série jouée juste avant de se connecter (la connexion recharge la page) : elle part maintenant.
  const [pending] = useState(() => readPendingRafale(Date.now()))
  const submission = useRafaleSubmission(pending)

  useEffect(() => setBest(readDeviceBest(week.key)), [week.key])

  return (
    <>
      {pending && submission.status !== 'idle' && <ScoreStatus submission={submission} points={pending.points} />}

      <OtherWay title={t('table.title')} text={t('table.text')} cta={t('table.cta')} onClick={onTable} />

      <PrelobbySection label={t('solo.series', { date: dates.series(week.key) })}>
        <p className="text-pretty text-base font-medium leading-snug">{t('solo.lead')}</p>
        {best ? (
          <>
            <p className="my-3 flex items-baseline justify-center gap-2.5">
              <span className="font-poster text-[80px] leading-[0.85] text-pop">{best.points}</span>
              <span className="text-lg font-bold">{t('solo.outOf', { max: RAFALE_MAX_POINTS })}</span>
            </p>
            <RoundBars order={order} points={best.rounds} />
          </>
        ) : (
          <ol className="mt-2 grid grid-cols-2 gap-x-4">
            {order.map((id, i) => (
              <li
                key={id}
                className="flex items-center gap-2 border-t-2 border-dashed border-line/40 py-1.5 text-base font-semibold leading-tight [&:nth-child(-n+2)]:border-t-0"
              >
                <span className="w-5 shrink-0 text-center font-poster text-[28px] leading-none text-pop">{i + 1}</span>
                {t(`rounds.${id}.name`)}
              </li>
            ))}
          </ol>
        )}
        <p className="mt-3 text-[15px] font-medium text-ink/80">
          {t('solo.change', { day: dates.changeDay(week.endsAt), hour: dates.changeHour(week.endsAt) })}
        </p>
      </PrelobbySection>

      <PrelobbySection label={t('solo.board')}>
        {/* Nouvelle série : le classement repart de zéro, il se recharge avec elle. */}
        <RafaleLeaderboard key={week.key} initial={submission.status === 'sent' ? submission.response.board : null} />
      </PrelobbySection>

      <PrelobbyDisclosure label={t('page.rulesTitle')} open={showRules} onToggle={() => setShowRules((open) => !open)}>
        <ul className="list-disc space-y-1.5 pl-5 text-base font-medium leading-snug marker:text-pop">
          {RULES.map((rule) => (
            <li key={rule}>{t(`page.rules.${rule}`)}</li>
          ))}
        </ul>
      </PrelobbyDisclosure>
    </>
  )
}
