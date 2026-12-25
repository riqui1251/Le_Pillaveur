"use client"

import { useEffect, useState, type CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import { usePawnImage } from '@/hooks/usePawnImage'
import { rafaleRunMs } from '@/lib/rafale/online-clock'
import type { RafaleReveal, RafaleRevealRow } from '@/lib/rafale/online-view'
import { RAFALE_ROUND_POINTS } from '@/lib/rafale/rounds'
import type { RafaleTableSeat } from '@/lib/rafale/table-seats'
import { playGameSound } from '@/lib/sound/game-sounds'
import { useRafaleTableText } from './use-table-text'
import type { StageProps } from './stage'

/** Les résultats : chaque pion court jusqu'à ses points, le dernier boit. `onArrived` : les totaux peuvent monter. */
export function RevealStage({
  view,
  reveal,
  me,
  others,
  text,
  soft,
  serverNow,
  say,
  arrived,
  onArrived,
}: StageProps & { reveal: RafaleReveal; soft: boolean; arrived: boolean; onArrived: () => void }) {
  const t = useTranslations('games.rafale')
  const phrases = useRafaleTableText(text, soft)
  const [runMs] = useState(() => rafaleRunMs(view, serverNow()))
  useEffect(() => {
    if (runMs === 0) return onArrived()
    const timer = window.setTimeout(onArrived, runMs)
    return () => window.clearTimeout(timer)
  }, [runMs, onArrived])

  const seats = me ? [me, ...others] : others
  const nameOf = (id: string) => seats.find((seat) => seat.id === id)?.name ?? ''
  const mine = reveal.rows.find((row) => row.playerId === me?.id)
  // À plusieurs derniers, chacun lit d'abord que c'est à lui de boire : les couloirs rouges montrent les autres.
  const verdict = mine?.drinks && !reveal.rows.every((row) => row.drinks) ? phrases.meLast : phrases.last(reveal.rows, nameOf)
  const answer = reveal.answer && phrases.answer(reveal.answer)
  const missed = reveal.rows.some(({ label }) => 'misses' in label && Boolean(label.misses))

  const leaders = view.ranking.filter((row) => row.rank === 1)
  const lead = phrases.lead(leaders.map((row) => nameOf(row.playerId)), leaders[0]?.score ?? 0)
  const rank = view.ranking.find((row) => row.playerId === me?.id)?.rank

  useEffect(() => {
    if (!arrived) return
    if (mine?.best) playGameSound('correct')
    else if (mine?.drinks) playGameSound('skip')
  }, [arrived, mine?.best, mine?.drinks])
  const points = mine && t('solo.points', { points: mine.points })
  useEffect(() => {
    if (arrived) say([points, verdict, answer].filter(Boolean).join('. '))
  }, [arrived, say, points, verdict, answer])

  return (
    <div className="rf-results" data-arrived={arrived ? '' : undefined}>
      <h2 className="rf-results-title">{view.roundId && t(`rounds.${view.roundId}.name`)}</h2>
      <ol className="rf-board" data-misses={missed ? '' : undefined} style={{ '--n': reveal.rows.length, '--run-ms': `${runMs}ms` } as CSSProperties}>
        {reveal.rows.map((row) => {
          const seat = seats.find(({ id }) => id === row.playerId)
          return seat && <Row key={row.playerId} row={row} seat={seat} mine={row === mine} label={text.label(row.label)} arrived={arrived} />
        })}
      </ol>
      {/* La place est prise d'avance : rien ne saute quand le verdict tombe. */}
      <div className="rf-outcome">
        <p className="rf-verdict" data-me={mine?.drinks ? '' : undefined}>
          {verdict}
        </p>
        {answer && <p className="rf-answer">{answer}</p>}
        <p className="rf-lead">
          {lead}
          {rank !== undefined && <> · {t('claim.rank', { position: rank, total: view.ranking.length })}</>}
        </p>
      </div>
    </div>
  )
}

function Row({ row, seat, mine, label, arrived }: { row: RafaleRevealRow; seat: RafaleTableSeat; mine: boolean; label: string; arrived: boolean }) {
  const src = usePawnImage(seat.look)
  return (
    <li
      className="rf-row"
      data-me={mine ? '' : undefined}
      data-best={arrived && row.best ? '' : undefined}
      data-out={arrived && row.drinks ? '' : undefined}
      style={{ '--c': seat.color, '--run': row.points / RAFALE_ROUND_POINTS } as CSSProperties}
    >
      <span className="rf-row-name">{seat.name}</span>
      <span className="rf-track">
        {/* eslint-disable-next-line @next/next/no-img-element -- SVG généré sur l'appareil (data URI) */}
        <img src={src} alt="" draggable={false} />
      </span>
      <span className="rf-row-label">{label}</span>
      <b>{row.points}</b>
    </li>
  )
}
