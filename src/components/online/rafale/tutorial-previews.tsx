import type { ReactNode } from 'react'
import { PotatoArt } from '@/app/[locale]/games/rafale/components/pieces'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { DEFAULT_PAWN_LOOK, type PawnLook } from '@/lib/pawns/look'
import { RAFALE_SEAT_COLORS } from '@/lib/rafale/display'
import { cn } from '@/lib/utils'

/** Les trois vignettes du tutoriel, avec les vrais pions. Sans un mot : elles servent dans toutes les langues. */

const pawn = (style: string, shape: string, finish: string): PawnLook => ({ ...DEFAULT_PAWN_LOOK, style, shape, finish })
const TRIO = [pawn('dessin', 'pion', 'bleu'), pawn('email', 'chope', 'ambre'), pawn('bois', 'de', 'rouge')] as const

const BOX = 'flex h-28 items-center justify-center'

/** Le bas d'un téléphone : là où se trouve le pion. */
function Phone({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={cn(
        'relative flex h-24 flex-col items-center justify-end rounded-b-2xl border-[3px] border-t-0 border-coal bg-felt pb-1.5',
        className
      )}
    >
      {children}
    </div>
  )
}

/** La consigne en haut, le pion à toucher en bas. */
export function PawnButtonPreview() {
  return (
    <div className={BOX}>
      <Phone className="w-32">
        <span className="absolute left-1/2 top-1.5 flex h-6 w-20 -translate-x-1/2 flex-col items-center justify-center gap-1 rounded-md border-2 border-coal bg-carton">
          <span className="h-[3px] w-10 rounded-full bg-coal" />
          <span className="h-0.5 w-14 rounded-full bg-coal/30" />
        </span>
        <PlayerPawn look={TRIO[0]} height={54} ringColor={RAFALE_SEAT_COLORS[1]} active />
      </Phone>
    </div>
  )
}

/** Une patate pour toute la table : elle saute d'un écran à l'autre. */
export function PotatoHopPreview() {
  return (
    <div className={BOX}>
      <div className="relative flex gap-2">
        {TRIO.map((look, i) => (
          <Phone key={look.shape} className="w-16">
            <PlayerPawn look={look} height={44} ringColor={RAFALE_SEAT_COLORS[i]} active={i === 2} />
          </Phone>
        ))}
        <svg viewBox="0 0 208 96" className="absolute inset-0 h-full w-full" aria-hidden>
          <path d="M36 44C70 4 130 0 172 40" fill="none" stroke="var(--gold)" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 8" />
        </svg>
        <span className="absolute left-1/2 top-1 h-9 w-9 -translate-x-1/2 -rotate-12 [&>svg]:h-full [&>svg]:w-full [&>svg]:overflow-visible">
          <PotatoArt />
        </span>
      </div>
    </div>
  )
}

const LANES = [92, 64, 18] as const

/** La fin d'une manche : celui qui s'arrête le premier est le dernier. */
export function LastPlacePreview() {
  return (
    <div className={BOX}>
      <div className="flex w-56 flex-col gap-1">
        {LANES.map((points, i) => {
          const last = i === LANES.length - 1
          return (
            <div key={points} className={cn('flex h-7 items-center gap-2 rounded-md pr-2', last ? 'bg-suit-red text-cream' : 'text-coal')}>
              <span
                className={cn('relative h-full flex-1 overflow-hidden rounded-md border-b-2', last ? 'bg-paper' : 'bg-coal/10')}
                style={{ borderColor: RAFALE_SEAT_COLORS[i] }}
              >
                <span className="absolute bottom-0 block" style={{ left: `${points}%`, transform: `translateX(-${points}%)` }}>
                  <PlayerPawn look={TRIO[i]} height={25} className="block" imgClassName={last ? 'translate-x-1 rotate-[70deg]' : undefined} />
                </span>
              </span>
              <b className="w-6 text-right font-poster text-xl leading-none">{points}</b>
            </div>
          )
        })}
      </div>
    </div>
  )
}
