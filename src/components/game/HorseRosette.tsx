import { cn } from '@/lib/utils'

const INK = '#1d1914'
const CREAM = '#F3EAD3'

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const darken = (hex: string, t: number) =>
  '#' + rgb(hex).map((v) => Math.round(v * (1 - t)).toString(16).padStart(2, '0')).join('')

/** Douze plis autour du cœur (centre 32, 28 du dessin). */
const PLEATS = Array.from({ length: 12 }, (_, k) => {
  const a = (k * Math.PI) / 6
  return { cx: Math.round((32 + 20 * Math.cos(a)) * 100) / 100, cy: Math.round((28 + 20 * Math.sin(a)) * 100) / 100 }
})

/** Sans les rubans, le dessin se limite à la rosette : le numéro reste lisible en petit. */
const HEAD_VIEWBOX = '4.6 0.6 54.8 54.8'
const FULL_VIEWBOX = '0 0 64 64'

const len = (value: number, unit: 'px' | 'rem') => `${Math.round(value * 1000) / 1000}${unit}`

/**
 * Cocarde numérotée d'un cheval du PMU : rosette plissée à sa couleur, cœur
 * crème et numéro à l'encre, deux rubans plus sombres dès qu'elle est assez
 * grande pour les montrer (plus petite, la place va au numéro).
 */
export function HorseRosette({
  number,
  color,
  size,
  unit = 'px',
  ribbons = unit === 'px' ? size >= 48 : size >= 3,
  className,
}: {
  number: number
  /** Couleur du cheval dans le jeu (#rrggbb). */
  color: string
  /** Côté de l'icône, dans `unit` (px au téléphone, rem à la TV). */
  size: number
  unit?: 'px' | 'rem'
  ribbons?: boolean
  className?: string
}) {
  const ribbon = darken(color, 0.38)
  const pleat = darken(color, 0.14)
  return (
    <svg
      aria-hidden
      focusable="false"
      viewBox={ribbons ? FULL_VIEWBOX : HEAD_VIEWBOX}
      className={cn('shrink-0 overflow-visible', className)}
      style={{ width: len(size, unit), height: len(size, unit) }}
    >
      {ribbons && (
        <g fill={ribbon} stroke={INK} strokeWidth={1.6} strokeLinejoin="round">
          <path d="M25 38 L15 62 L21 58 L25 63 L33 42 Z" />
          <path d="M39 38 L49 62 L43 58 L39 63 L31 42 Z" />
        </g>
      )}
      {PLEATS.map(({ cx, cy }, k) => (
        <circle key={k} cx={cx} cy={cy} r={7.4} fill={k % 2 ? pleat : color} stroke={INK} strokeWidth={1.6} />
      ))}
      <circle cx={32} cy={28} r={20} fill={color} />
      <circle cx={32} cy={28} r={17.2} fill="none" stroke={CREAM} strokeWidth={1.5} strokeDasharray="2.4 2.2" opacity={0.9} />
      <circle cx={32} cy={28} r={14} fill={CREAM} stroke={INK} strokeWidth={1.6} />
      <text
        x={32}
        y={28}
        dy="0.36em"
        textAnchor="middle"
        className="font-display"
        fontWeight={800}
        fontSize={number > 9 ? 15 : 21}
        fill={INK}
      >
        {number}
      </text>
    </svg>
  )
}
