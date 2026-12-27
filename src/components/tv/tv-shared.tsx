"use client"

import type { ReactNode } from 'react'
import { Check, Hourglass } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import { rematchCounter } from '@/components/online/end-screen'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { cn } from '@/lib/utils'

/** Une couleur par siège : assez claire pour qu'une initiale à l'encre s'y lise de loin, distincte de ses voisines. */
export const TV_PALETTE = [
  '#f283a4', '#6db9e6', '#4fc08d', '#fcbb28',
  '#b18cf0', '#f2812f', '#5fd0cf', '#e8685f',
]

/**
 * Taille en px de la toile de référence (1280×720, 1rem = 16px) vers rem :
 * l'écran TV met le rem à l'échelle de la télé (src/styles/tv.css), un px
 * fixe resterait minuscule sur une grande télé.
 */
export function tvRem(px: number): string {
  return `${px / 16}rem`
}

export { tvFit, tvFitBox } from './tv-fit'

export function tvColor(index: number): string {
  return TV_PALETTE[((index % TV_PALETTE.length) + TV_PALETTE.length) % TV_PALETTE.length]
}

/** Avatar TV : pastille colorée + initiale, lisible à distance. `size` en px de la toile de référence (1rem = 16px), rendu en rem pour suivre l'échelle de l'écran. */
export function TvAvatar({
  name,
  index,
  size = 56,
  active = false,
}: {
  name: string
  index: number
  size?: number
  active?: boolean
}) {
  const initial = (name?.trim()?.[0] ?? '?').toUpperCase()
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border-[0.1875rem] border-coal font-poster leading-none text-coal',
        active && 'ring-[0.3125rem] ring-gold',
      )}
      style={{ width: tvRem(size), height: tvRem(size), backgroundColor: tvColor(index), fontSize: tvRem(size * 0.58) }}
      aria-hidden
    >
      {initial}
    </span>
  )
}

/** Barre de temps animée — partagée entre tous les rendus TV à minuteur. */
export function TvTimeBar({
  timeLeftMs,
  totalMs,
  dangerMs,
  colorClass = 'bg-gold',
  dangerClass = 'bg-suit-red',
}: {
  timeLeftMs: number
  totalMs: number
  dangerMs: number
  colorClass?: string
  dangerClass?: string
}) {
  const reduced = useReducedMotion()
  const pct = Math.min(100, Math.max(0, (timeLeftMs / totalMs) * 100))
  return (
    <div className="h-5 flex-1 overflow-hidden rounded-full border-[0.1875rem] border-line bg-sheet">
      <motion.div
        className={cn('h-full border-r-[0.1875rem] border-line', timeLeftMs < dangerMs ? dangerClass : colorClass)}
        animate={{ width: `${pct}%` }}
        transition={{ duration: reduced ? 0 : 0.3, ease: 'linear' }}
      />
    </div>
  )
}

/**
 * Grand compte à rebours (lancement de manche), partagé entre tous les rendus
 * TV. Le chiffre remplace le précédent d'un coup : avec un fondu de sortie, il
 * passait l'essentiel de sa seconde à moitié effacé.
 */
export function TvBigCountdown({ seconds }: { seconds: number }) {
  const reduced = useReducedMotion()
  return (
    <motion.span
      key={seconds}
      initial={reduced ? false : { scale: 1.2 }}
      animate={{ scale: 1 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className="font-poster text-[17rem] leading-[0.8] tabular-nums text-pop"
    >
      {seconds}
    </motion.span>
  )
}

/** « 4:05 » : les secondes d'une longue discussion. */
export function tvMinutes(seconds: number): string {
  const s = Math.max(0, seconds)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/**
 * La barre d'une phase et ses secondes, à poser dans la rangée du repère de
 * manche : la barre prend la place libre. `digits` à faux quand le chiffre est
 * écrit ailleurs.
 */
export function TvClock({
  endsAt,
  totalMs,
  dangerMs,
  digits = true,
  format = String,
  colorClass,
}: {
  endsAt: number | null | undefined
  totalMs: number
  dangerMs: number
  digits?: boolean
  /** Écriture des secondes (`tvMinutes` pour une longue discussion). */
  format?: (seconds: number) => string
  colorClass?: string
}) {
  if (endsAt == null) return <span className="flex-1" />
  return (
    <PhaseCountdown endsAt={endsAt} tickMs={250}>
      {({ leftMs, seconds }) => (
        <>
          <TvTimeBar timeLeftMs={leftMs} totalMs={totalMs} dangerMs={dangerMs} colorClass={colorClass} />
          {digits && (
            <span className={cn('min-w-[4rem] shrink-0 text-right font-poster text-[3.5rem] leading-none tabular-nums', leftMs < dangerMs && 'text-red-300')}>
              {format(Math.min(seconds, Math.ceil(totalMs / 1000)))}
            </span>
          )}
        </>
      )}
    </PhaseCountdown>
  )
}

/** Départ d'une partie ou d'une manche : le titre, le grand chiffre, la consigne. */
export function TvCountdown({
  title,
  hint,
  endsAt,
  max,
  kicker,
  children,
}: {
  title: ReactNode
  hint?: ReactNode
  endsAt: number | null | undefined
  /** Plus grand chiffre montré, en secondes : une horloge en retard n'affiche pas « 4 » sur un départ de 3. */
  max?: number
  kicker?: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-8 text-center">
      {kicker && <p className="text-2xl font-bold text-pop">{kicker}</p>}
      <h2 className="max-w-full text-balance break-words font-poster text-[6rem] leading-[0.85]">{title}</h2>
      <PhaseCountdown endsAt={endsAt}>
        {({ seconds }) => <TvBigCountdown seconds={Math.max(1, max ? Math.min(seconds, max) : seconds)} />}
      </PhaseCountdown>
      {hint && <p className="max-w-[60rem] text-balance text-3xl font-bold leading-tight">{hint}</p>}
      {children}
    </div>
  )
}

/** Repère arrondi (thème, rôle, mode) à côté du repère de manche. */
export function TvPill({ children, active = false, className }: { children: ReactNode; active?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex min-w-0 shrink-0 items-center gap-2 rounded-full border-[0.1875rem] px-4 py-0.5 text-xl font-bold',
        active ? 'border-coal bg-gold text-coal' : 'border-line bg-sheet',
        className
      )}
    >
      {children}
    </span>
  )
}

/** Message de table (« Léa a quitté la table : 42 s pour revenir ») : jaune, deux lignes au plus. */
export function TvNotice({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        'line-clamp-2 max-w-full shrink-0 text-balance break-words rounded-2xl border-[0.1875rem] border-coal bg-gold px-5 py-1.5 text-center text-xl font-bold leading-snug text-coal',
        className
      )}
    >
      {children}
    </p>
  )
}

export type TvSeat = {
  id: string
  name: string
  icon: ReactNode
  /** A déjà joué : jaune et coché. */
  done?: boolean
  /** A quitté la table, peut encore revenir. */
  away?: boolean
  /** Désigné sans avoir joué : qui répond (jaune), qui est accusé (rouge). */
  mark?: 'gold' | 'red'
}

/**
 * La table, au bas de l'écran. `compact` ne garde que les icônes, quand
 * l'écran est déjà plein.
 */
export function TvSeats({ seats, compact = false }: { seats: readonly TvSeat[]; compact?: boolean }) {
  return (
    <ul className="flex shrink-0 flex-wrap justify-center gap-2.5">
      {seats.map((seat) => {
        const tone =
          seat.mark === 'red'
            ? 'border-coal bg-suit-red text-cream'
            : seat.done || seat.mark === 'gold'
              ? 'border-coal bg-gold text-coal'
              : seat.away
                ? 'border-line/40 text-ink/60'
                : 'border-line bg-sheet'
        return compact ? (
          <li
            key={seat.id}
            aria-label={seat.name}
            className={cn('relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-[0.1875rem] text-[1.75rem] leading-none', tone)}
          >
            <span aria-hidden>{seat.icon}</span>
            {seat.done && (
              <span className="absolute -bottom-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full border-[0.125rem] border-coal bg-emerald-600 text-cream">
                <Check aria-hidden className="h-4 w-4" strokeWidth={4} />
              </span>
            )}
          </li>
        ) : (
          <li
            key={seat.id}
            className={cn('inline-flex min-w-0 max-w-[18rem] items-center gap-2 rounded-full border-[0.1875rem] px-4 py-0.5 text-xl font-bold', tone)}
          >
            <span aria-hidden className="shrink-0 leading-none">{seat.icon}</span>
            <span className="min-w-0 truncate">{seat.name}</span>
            {seat.done && <Check aria-hidden className="h-6 w-6 shrink-0" strokeWidth={4} />}
            {seat.away && <Hourglass aria-hidden className="h-6 w-6 shrink-0" strokeWidth={2.4} />}
          </li>
        )
      })}
    </ul>
  )
}

/** Combien veulent rejouer, même quorum que les téléphones : les bots et les absents ne votent jamais. */
export function TvRematch({ room, votes }: { room: TvRoomDto; votes: readonly string[] | null | undefined }) {
  const t = useTranslations('tv')
  const { count, total } = rematchCounter(room.members, votes ?? [], null)
  if (total <= 1 || count === 0) return null
  return (
    <p className="shrink-0 text-2xl font-bold">
      {t('rematchPending')} <span className="tabular-nums">{count}/{total}</span>
    </p>
  )
}
