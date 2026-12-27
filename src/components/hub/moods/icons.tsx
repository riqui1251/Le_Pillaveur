/** Les pictogrammes des envies : au trait épais des personnages, plus lourd que Lucide. */

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 3.2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

export function CrossIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden {...stroke}>
      <path d="M3 3l14 14M17 3 3 17" />
    </svg>
  )
}

export function BackIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden {...stroke}>
      <path d="M12.5 3 5 10l7.5 7" />
    </svg>
  )
}

export function PlusIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden {...stroke}>
      <path d="M10 3v14M3 10h14" />
    </svg>
  )
}

export function PencilIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden {...stroke} strokeWidth={2.6}>
      <path d="M3 17l1-4L13.5 3.5a2.1 2.1 0 0 1 3 3L7 16z" />
    </svg>
  )
}

export function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 8" aria-hidden {...stroke} strokeWidth={2.4} className={className}>
      <path d="M1.5 1.5 6 6l4.5-4.5" />
    </svg>
  )
}

export function DiceIcon() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className="mood-dice">
      <rect x="2" y="2" width="28" height="28" rx="7" fill="currentColor" />
      <g className="mood-dice-pips">
        <circle cx="9.5" cy="9.5" r="2.8" />
        <circle cx="22.5" cy="9.5" r="2.8" />
        <circle cx="16" cy="16" r="2.8" />
        <circle cx="9.5" cy="22.5" r="2.8" />
        <circle cx="22.5" cy="22.5" r="2.8" />
      </g>
    </svg>
  )
}
