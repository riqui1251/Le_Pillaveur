"use client"

import { useMemo } from 'react'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { accountLook } from '@/lib/corner/visit'

/** Le pion du compte connecté, tel que les tables le montrent. */
export function AccountPawn({ account, height, className }: { account: Parameters<typeof accountLook>[0]; height: number; className?: string }) {
  const look = useMemo(() => accountLook(account).pawn, [account])
  return <PlayerPawn look={look} height={height} className={className} />
}
