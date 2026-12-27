import { cn } from '@/lib/utils'

/** Le monogramme : la carte au carreau. Barre du site, tuto, TV. Hors du site (icônes, partage) : brand-mark.ts. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 40"
      className={cn('h-full w-full', className)}
      role="img"
      aria-label="Le Pillaveur"
      stroke="var(--coal)"
      strokeWidth="2"
    >
      <rect x="9" y="3" width="20" height="29" rx="3.5" transform="rotate(9 19 17)" fill="var(--gold)" />
      <rect x="4" y="6" width="20" height="29" rx="3.5" transform="rotate(-6 14 20)" fill="var(--cream)" />
      <path
        d="M14 13.5 19 20.5 14 27.5 9 20.5Z"
        transform="rotate(-6 14 20)"
        fill="var(--suit-red)"
        stroke="none"
      />
    </svg>
  )
}
