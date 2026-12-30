import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { RowName } from './row-name'

/**
 * Une ligne de classement, écrite comme un plat sur une carte de bistrot :
 * le rang, la figure, le nom, des points de conduite, la valeur, et le détail
 * dessous. Le premier passe au rouge. Sans rang, c'est une ligne de bilan :
 * `lead` dit alors qui passe au rouge.
 */
export function RankingRow({
  position,
  figure,
  name,
  mark,
  value,
  note,
  mine = false,
  lead,
  className,
  style,
}: {
  position?: number
  figure?: ReactNode
  name: ReactNode
  /** Petit mot accolé au nom : « toi ». */
  mark?: ReactNode
  value: ReactNode
  note?: ReactNode
  /** La ligne du joueur qui regarde. */
  mine?: boolean
  /** En rouge : le premier, sauf avis contraire. */
  lead?: boolean
  className?: string
  style?: CSSProperties
}) {
  const first = lead ?? position === 1
  return (
    <li
      className={cn('relative flex items-center gap-2 py-1.5', mine && '-mx-2 rounded-xl bg-[#fee1a0] px-2', className)}
      style={style}
    >
      {position !== undefined && (
        <span
          className={cn(
            'w-8 shrink-0 text-center font-poster leading-none',
            position < 10 ? 'text-[42px]' : position < 100 ? 'text-[32px]' : 'text-[24px]',
            first && 'text-pop'
          )}
        >
          {position}
        </span>
      )}
      {figure}
      <span className="min-w-0 flex-1 pl-1">
        <span className="flex items-baseline gap-2 font-poster text-[29px] leading-[1.1]">
          <span className="truncate">
            <RowName.Provider value>{name}</RowName.Provider>
          </span>
          {mark && <span className="shrink-0 font-sans text-sm font-bold text-ink/75">{mark}</span>}
          <span aria-hidden className="dots-leader" />
          <span className={cn('shrink-0', first && 'text-pop')}>{value}</span>
        </span>
        {note && <span className="block text-sm font-semibold leading-snug text-ink/75">{note}</span>}
      </span>
    </li>
  )
}

/** Entre le haut du classement et sa propre ligne, plus bas. */
export function RankingGap() {
  return (
    <li aria-hidden className="flex justify-center py-1">
      <span className="dots-top h-[5px] w-7" />
    </li>
  )
}

/** Titre d'une partie du classement : « Sur tout Le Pillaveur », un jeu… */
export function RankingHeading({
  id,
  as: Tag = 'h2',
  figure,
  title,
  lead,
  className,
}: {
  id?: string
  as?: 'h2' | 'h3'
  figure?: ReactNode
  title: string
  lead?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('text-center', className)}>
      <Tag id={id} className="flex items-center justify-center gap-2 text-balance font-poster text-[34px] leading-[0.95] text-pop">
        {figure}
        {title}
      </Tag>
      {lead && <p className="mx-auto mt-2 max-w-md text-balance text-[15px] font-medium leading-snug text-ink/75">{lead}</p>}
    </header>
  )
}

/** Rien à classer : un mot au milieu de la page. */
export function RankingEmpty({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cn('mx-auto max-w-sm text-balance py-8 text-center text-base font-semibold text-ink/80', className)}>{children}</p>
}
