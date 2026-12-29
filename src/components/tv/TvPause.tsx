"use client"

import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { usePauseEnd, usePauseWords } from '@/components/online/TablePause'
import type { TablePauseView } from '@/lib/online/pause-registry'

/** La table attend un joueur coupé : le même carton que sur les téléphones, à l'échelle du salon. */
export function TvPause({ pause }: { pause: TablePauseView }) {
  const words = usePauseWords(pause)
  const endsAt = usePauseEnd(pause)
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-coal/30 pb-10">
      <div className="flex max-w-[60rem] items-center gap-8 rounded-[1.75rem] border-[0.1875rem] border-coal bg-gold px-10 py-6 text-coal">
        {/* Table vide : la partie attend un premier retour, sans limite à décompter. */}
        {pause.leftMs > 0 && (
          <PhaseCountdown
            endsAt={endsAt}
            className="min-w-[6.5rem] text-center font-poster text-[7.5rem] leading-[0.8] tabular-nums"
          />
        )}
        <div className="min-w-0">
          <p className="text-balance break-words font-poster text-[4rem] leading-[0.95]">{words?.title}</p>
          <p className="mt-2 text-2xl font-semibold">{words?.hint}</p>
        </div>
      </div>
    </div>
  )
}
