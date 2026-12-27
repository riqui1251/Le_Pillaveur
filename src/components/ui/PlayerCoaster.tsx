import type { Player } from '@/lib/players'
import { CoasterDisc } from '@/components/pawns/PawnCoaster'
import { getColorFromClass } from '@/lib/playerUtils'
import { cn } from '@/lib/utils'

/** Un joueur du téléphone : son icône sur un sous-verre à sa couleur. La taille du texte est celle de l'icône. */
export function PlayerCoaster({
  player,
  className,
}: {
  player: Pick<Player, 'name'> & { preferences?: Partial<Player['preferences']> }
  className?: string
}) {
  return (
    <span aria-hidden className={cn('relative grid shrink-0 select-none place-items-center leading-none', className)}>
      <CoasterDisc color={getColorFromClass(player.preferences?.color ?? 'bg-yellow-500')} className="absolute inset-0 h-full w-full" />
      <span className="relative">{player.preferences?.icon || player.name.charAt(0).toUpperCase()}</span>
    </span>
  )
}
