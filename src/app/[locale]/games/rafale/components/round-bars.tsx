import { useTranslations } from 'next-intl'
import { RAFALE_ROUND_POINTS, type RafaleRoundId } from '@/lib/rafale/rounds'

/** Les huit manches d'une série et leurs points, sur cent. */
export function RoundBars({ order, points }: { order: readonly RafaleRoundId[]; points: readonly number[] }) {
  const t = useTranslations('games.rafale')
  return (
    <ol className="space-y-2">
      {order.map((id, i) => {
        const value = points[i] ?? 0
        return (
          <li key={id} className="grid grid-cols-[minmax(0,8rem)_1fr_2rem] items-center gap-2.5 text-[15px] leading-tight">
            <span className="truncate text-cream/90">{t(`rounds.${id}.name`)}</span>
            <span aria-hidden className="h-3.5 overflow-hidden rounded-full bg-black/30">
              <span className="block h-full rounded-full bg-gold" style={{ width: `${Math.max(3, (value / RAFALE_ROUND_POINTS) * 100)}%` }} />
            </span>
            <span className="text-right font-bold tabular-nums">{value}</span>
          </li>
        )
      })}
    </ol>
  )
}
