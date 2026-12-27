"use client"

import type { ReactNode } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { OwnPhone, SharedPhone } from '@/components/table-scene/phones'
import { PawnFigure, TableScene, type TablePawn } from '@/components/table-scene/TableScene'
import type { HubGame } from '@/hooks/useHubGames'
import type { TableWay } from '@/lib/moods/ways'
import { DEFAULT_PAWN_LOOK } from '@/lib/pawns/look'
import { useDevice } from './useDevice'

const figurant = (id: string, shape: string, finish: string, style: string): TablePawn => ({
  id,
  name: '',
  look: { ...DEFAULT_PAWN_LOOK, shape, finish, style },
})

/** Les pions des deux images : les trois styles, pour que chacun s'y voie. */
const FIGURANTS: Record<TableWay, TablePawn[]> = {
  ici: [
    figurant('a', 'pion', 'rouge', 'dessin'),
    figurant('b', 'boule', 'violet', 'email'),
    figurant('c', 'de', 'vert', 'dessin'),
    figurant('d', 'shooter', 'rose', 'bois'),
  ],
  chacun: [figurant('a', 'bouchon', 'bleu', 'dessin'), figurant('b', 'boule', 'rouge', 'dessin'), figurant('c', 'jeton', 'ambre', 'email')],
}

/** « Sur ce téléphone » ou « Chacun le sien » : la seule question, et seulement si le jeu existe des deux façons. */
export function WayCards({
  game,
  off,
  onPick,
}: {
  game: HubGame
  /** Façon impossible pour l'instant, et pourquoi (pas de réseau). */
  off: Partial<Record<TableWay, string>>
  onPick: (way: TableWay) => void
}) {
  const t = useTranslations('hub.table.ways')
  const device = useDevice()
  const card = (way: TableWay, label: string) => (
    <button
      key={way}
      type="button"
      data-way={way}
      data-tour={way === 'ici' ? 'hub-play' : undefined}
      aria-disabled={off[way] ? true : undefined}
      className="mood-way"
      onClick={() => !off[way] && onPick(way)}
    >
      <TableScene way={way} pawns={way === 'ici' && game.soloRanked ? FIGURANTS.ici.slice(0, 1) : FIGURANTS[way]} names={false} />
      <span className="mood-way-label">{label}</span>
      {off[way] && <span className="mood-way-off">{off[way]}</span>}
    </button>
  )
  return (
    <div role="group" aria-label={t('label')} className="mood-ways">
      {card('ici', game.soloRanked ? t('alone') : t(`here.${device}`))}
      {card('chacun', t('each'))}
    </div>
  )
}

/** Le jeu n'existe que d'une façon : on dit laquelle et pourquoi, sans rien demander. */
export function OnlyWay({ way, reason, children }: { way: TableWay; reason: string; children: ReactNode }) {
  return (
    <div className="mood-table">
      <div className="mood-table-line">
        <span className="mood-only" data-way={way}>
          {way === 'ici' ? (
            <SharedPhone />
          ) : (
            <>
              <OwnPhone />
              <OwnPhone />
              <OwnPhone />
            </>
          )}
        </span>
        <p>{reason}</p>
      </div>
      {children}
    </div>
  )
}

/** Au-delà, une liste de prénoms ne se lit plus : on dit combien. */
const NAMES_SHOWN = 3
const PAWNS_SHOWN = 6

/** La table est déjà réunie : on la montre, et on joue sans rien redemander. */
export function SetTable({
  way,
  names,
  count,
  pawns,
  onChange,
  children,
}: {
  way: TableWay
  names: readonly string[]
  count: number
  pawns: readonly TablePawn[]
  /** Rouvre la question ; null : rien à changer d'ici. */
  onChange: (() => void) | null
  children: ReactNode
}) {
  const t = useTranslations('hub.table')
  const format = useFormatter()
  const device = useDevice()
  const who = count === names.length && count <= NAMES_SHOWN ? format.list([...names]) : t('set.many', { count })
  return (
    <div className="mood-table">
      <div className="mood-table-line">
        <span aria-hidden className="mood-set-pawns" data-tight={count > 4 || undefined}>
          {pawns.slice(0, PAWNS_SHOWN).map((pawn) => (
            <span key={pawn.id}>
              <PawnFigure look={pawn.look} />
            </span>
          ))}
        </span>
        <p>{t(way === 'ici' ? 'set.here' : 'set.each', { who, one: t(`one.${device}`) })}</p>
        {onChange && (
          <button type="button" className="mood-link" onClick={onChange}>
            {t('set.change')}
          </button>
        )}
      </div>
      {children}
    </div>
  )
}
