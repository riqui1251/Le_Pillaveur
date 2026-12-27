import { useTranslations } from 'next-intl'
import { RAFALE_ROUND_POINTS, type RafaleRoundId } from '@/lib/rafale/rounds'

/** Les huit manches d'une série et leurs points, sur cent. */
export function RoundBars({ order, points }: { order: readonly RafaleRoundId[]; points: readonly number[] }) {
  const t = useTranslations('games.rafale')
  return (
    <ol className="space-y-1.5">
      {order.map((id, i) => {
        const value = points[i] ?? 0
        return (
          <li key={id} className="grid grid-cols-[minmax(0,8rem)_1fr_2.25rem] items-center gap-3 text-base font-semibold leading-tight">
            <span className="truncate">{t(`rounds.${id}.name`)}</span>
            <span aria-hidden className="h-4 overflow-hidden rounded-full border-2 border-line bg-sheet">
              {value > 0 && (
                <span
                  className="block h-full border-r-2 border-line bg-gold"
                  style={{ width: `${Math.max(6, (value / RAFALE_ROUND_POINTS) * 100)}%` }}
                />
              )}
            </span>
            <span className="text-right font-poster text-[26px] leading-none">{value}</span>
          </li>
        )
      })}
    </ol>
  )
}
