import { cn } from '@/lib/utils'

/**
 * Jeton de casino en aplats : tranche à huit liserés cernée d'encre, filet
 * pointillé, médaillon central à la valeur. Une couleur par valeur, comme
 * au casino : carton liseré bleu (1), rouge liseré crème (2), encre liseré
 * jaune (3). Dessiné en CSS : net à toutes les tailles, de la case de mise
 * au lobby TV.
 */

type ChipStyle = { base: string; stripe: string; ink: string }

const CHIP_STYLES: Record<number, ChipStyle> = {
  1: { base: '#fffaf0', stripe: '#3352cc', ink: '#1a100b' },
  2: { base: '#bd2c37', stripe: '#fdeccb', ink: '#fdeccb' },
  3: { base: '#1a100b', stripe: '#fcbb28', ink: '#fcbb28' },
}

export type CasinoChipSize = 'xs' | 'sm' | 'md' | 'lg'

const SIZE_PX: Record<CasinoChipSize, number> = { xs: 22, sm: 28, md: 40, lg: 52 }

function styleFor(value: number): ChipStyle {
  return CHIP_STYLES[value] ?? CHIP_STYLES[3]
}

/** Longueur en px, ou en rem quand le jeton grandit avec l'écran (TV). */
const length = (px: number, rem?: number) => (rem ? `${px / 16}rem` : `${px}px`)

export function CasinoChip({
  value,
  size = 'md',
  rem,
  className,
}: {
  value: number
  size?: CasinoChipSize
  /** Diamètre en rem, à la place de `size` : le jeton suit alors l'échelle de l'écran. */
  rem?: number
  className?: string
}) {
  const px = rem ? rem * 16 : SIZE_PX[size]
  const s = styleFor(value)
  return (
    <span
      aria-hidden
      className={cn('relative inline-block shrink-0 rounded-full', className)}
      style={{
        width: length(px, rem),
        height: length(px, rem),
        // Huit liserés sur la tranche : 30° de couleur, 15° de liseré.
        background: `repeating-conic-gradient(from 7.5deg, ${s.base} 0deg 30deg, ${s.stripe} 30deg 45deg)`,
        border: `${length(px > 30 ? 2.5 : 2, rem)} solid #1a100b`,
      }}
    >
      <span
        className="absolute grid place-items-center rounded-full font-poster leading-none"
        style={{
          inset: '13%',
          background: s.base,
          border: `${length(px > 30 ? 2 : 1, rem)} dashed ${s.stripe}`,
          color: s.ink,
          fontSize: length(Math.round(px * 0.5), rem),
        }}
      >
        {value}
      </span>
    </span>
  )
}

/**
 * Pile de jetons (mise doublée = deux jetons) : chaque jeton se pose un peu
 * plus haut que le précédent, comme une pile vue de face sur le feutre.
 */
export function CasinoChipStack({
  value,
  count = 1,
  size = 'md',
  rem,
  className,
}: {
  value: number
  count?: number
  size?: CasinoChipSize
  rem?: number
  className?: string
}) {
  const px = rem ? rem * 16 : SIZE_PX[size]
  const step = Math.max(3, Math.round(px * 0.14))
  const n = Math.max(1, count)
  return (
    <span aria-hidden className={cn('relative inline-block shrink-0', className)} style={{ width: length(px, rem), height: length(px + step * (n - 1), rem) }}>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className="absolute left-0" style={{ bottom: length(i * step, rem), zIndex: i }}>
          <CasinoChip value={value} size={size} rem={rem} />
        </span>
      ))}
    </span>
  )
}
