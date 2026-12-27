"use client"

import { Button } from '@/components/ui/button'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import type { RoomDto } from '@/lib/online-room'
import { cn } from '@/lib/utils'

const TONE = {
  blue: 'bg-chip-blue text-cream',
  red: 'bg-suit-red text-cream',
  gold: 'bg-gold text-coal',
} as const

export interface LobbyTeam {
  id: 'A' | 'B'
  name: string
  tone: keyof typeof TONE
  members: RoomDto['members']
}

/** Les deux équipes avant la partie : qui est où, les places libres, et de quoi changer de camp. */
export function LobbyTeams({
  teams,
  mine,
  seats = 1,
  emptyLabel,
  joinLabel,
  onJoin,
}: {
  teams: readonly LobbyTeam[]
  /** Mon équipe, si j'en ai choisi une. */
  mine: string | undefined
  /** Places montrées même vides, par équipe. */
  seats?: number
  emptyLabel: string
  joinLabel: string
  onJoin: (team: LobbyTeam['id']) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {teams.map(({ id, name, tone, members }) => (
        <div key={id} className="flex flex-col overflow-hidden rounded-2xl border-[2.5px] border-line bg-sheet">
          <p className={cn('text-balance border-b-[2.5px] border-line px-2 pb-1.5 pt-2 text-center font-poster text-[24px] leading-none', TONE[tone])}>
            {name}
          </p>
          <ul className="flex-1 px-2.5 py-1">
            {members.map((member) => (
              <li
                key={member.userId}
                className="flex items-center gap-1.5 border-t-2 border-dashed border-line/40 py-1.5 text-[15px] font-bold first:border-t-0"
              >
                {member.preferences?.icon && (
                  <span aria-hidden className="shrink-0">
                    <PlayerAvatarGlyph value={member.preferences.icon} />
                  </span>
                )}
                <span className="truncate">{member.displayName}</span>
              </li>
            ))}
            {Array.from({ length: Math.max(0, seats - members.length) }, (_, seat) => (
              <li
                key={`libre-${seat}`}
                className="border-t-2 border-dashed border-line/40 py-1.5 text-[15px] font-medium leading-snug text-ink/75 first:border-t-0"
              >
                {emptyLabel}
              </li>
            ))}
          </ul>
          {mine !== id && (
            <Button variant="quiet" size="game" className="mx-2 mb-2 px-1" onClick={() => onJoin(id)}>
              {joinLabel}
            </Button>
          )}
        </div>
      ))}
    </div>
  )
}
