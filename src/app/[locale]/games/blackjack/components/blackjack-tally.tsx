"use client"

import type { ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import type { BjTally as BjTallyData } from '@/lib/blackjack/engine'
import { EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { useBjUnits } from './blackjack-ui'

/** Solde de points en Sans alcool : mises gagnées moins mises perdues. */
export function bjNetPoints(tally: BjTallyData | undefined): number {
  return (tally?.given ?? 0) - (tally?.drunk ?? 0)
}

/**
 * Gagnants de la partie, dont le pion fête la victoire au bilan : le meilleur
 * solde face à la banque (gagné moins perdu), ex æquo compris. Personne si
 * aucun solde n'est positif : la banque a gagné.
 */
export function bjWinnerIds(rows: readonly { id: string; tally: BjTallyData | undefined }[]): string[] {
  const best = Math.max(0, ...rows.map((r) => bjNetPoints(r.tally)))
  return best > 0 ? rows.filter((r) => bjNetPoints(r.tally) === best).map((r) => r.id) : []
}

/**
 * Bilan de fin, local comme en ligne. Avec alcool : du plus arrosé au plus
 * sobre. Sans alcool : classement aux points, le meilleur solde en tête.
 */
export function BjTally({
  rows,
}: {
  rows: { id: string; name: ReactNode; avatar?: ReactNode; tally: BjTallyData | undefined }[]
}) {
  const t = useTranslations('games.blackjack')
  const { soft } = useBjUnits()
  const sorted = [...rows].sort((a, b) =>
    soft ? bjNetPoints(b.tally) - bjNetPoints(a.tally) : (b.tally?.drunk ?? 0) - (a.tally?.drunk ?? 0)
  )
  return (
    <EndScores title={soft ? t('soft.tallyTitle') : t('tallyTitle')}>
      {sorted.map((row, i) => {
        const net = bjNetPoints(row.tally)
        return (
          <RankingRow
            key={row.id}
            figure={row.avatar && <span className="flex shrink-0 items-center text-xl leading-none">{row.avatar}</span>}
            name={row.name}
            lead={i === 0}
            value={
              soft
                ? t('soft.net', { value: net > 0 ? `+${net}` : net < 0 ? `−${-net}` : '0' })
                : t('drunk', { count: row.tally?.drunk ?? 0 })
            }
            note={
              soft
                ? t('soft.tallyLine', { wins: row.tally?.wins ?? 0, hands: row.tally?.hands ?? 0 })
                : t('tallyLine', { wins: row.tally?.wins ?? 0, hands: row.tally?.hands ?? 0, given: row.tally?.given ?? 0 })
            }
          />
        )
      })}
    </EndScores>
  )
}
