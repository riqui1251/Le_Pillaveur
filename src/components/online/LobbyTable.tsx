"use client"

import type { CSSProperties, ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { Check } from 'lucide-react'
import { Mascot } from '@/components/hub/moods/Mascot'
import { PawnFigure, TableScene, type TablePawn } from '@/components/table-scene/TableScene'
import { OwnPhone } from '@/components/table-scene/phones'
import { gamePoster, posterBackground } from '@/lib/moods'
import { letteringWidth } from '@/lib/moods/lettering'
import '@/styles/lobby-table.css'

/**
 * Le haut d'une salle d'attente : l'affiche du jeu continue, chacun arrive avec
 * son pion derrière son propre téléphone, et le billet dit comment entrer.
 *
 * Ces pièces ne font qu'afficher : le salon (GameOnlineLobby) y branche ses
 * gestes, le guide des nouveaux joueurs (TourDemoScreens) les montre en exemple.
 */

/** Au-delà, une seule rangée de téléphones ne se touche plus au doigt : la table passe en lignes de quatre. */
const SCENE_MAX_SEATS = 8

export type LobbySeat = TablePawn & {
  ready: boolean
  /** Rang dans le classement du jeu, pour les cinq premiers. */
  rank?: number
}

/** Le fond et les couleurs de l'affiche du jeu, pour ce qui la prolonge (panneau, barre de lancement). */
export function lobbyPosterStyle(gameId: string): CSSProperties {
  const poster = gamePoster(gameId)
  return { '--poster-color': poster.color, '--poster-ink': poster.ink } as CSSProperties
}

export function LobbyPoster({
  gameId,
  title,
  text,
  tools,
  children,
}: {
  gameId: string
  title: string
  text: ReactNode
  tools: ReactNode
  children: ReactNode
}) {
  return (
    <section
      className="lobby-table"
      style={
        {
          ...lobbyPosterStyle(gameId),
          background: posterBackground(gamePoster(gameId)),
          '--title-em': letteringWidth(title, -0.02).toFixed(3),
        } as CSSProperties
      }
    >
      <div className="lobby-table-in">
        <div className="lobby-table-tools">
          {tools}
          <Mascot id={gameId} className="lobby-table-hero" />
        </div>
        <header className="lobby-table-head">
          <h1 aria-live="polite" className="lobby-table-title">
            {title}
          </h1>
          <p className="lobby-table-text">{text}</p>
        </header>
        {children}
      </div>
    </section>
  )
}

/** Ceux qui sont là, chacun derrière son téléphone, et les places qu'il reste à prendre. */
export function LobbySeats({
  seats,
  missing,
  renderSeat,
  renderEmpty,
}: {
  seats: readonly LobbySeat[]
  missing: number
  renderSeat: (seat: LobbySeat, figure: ReactNode) => ReactNode
  renderEmpty?: (figure: ReactNode) => ReactNode
}) {
  const figureOf = (seat: LobbySeat) => (
    <>
      <PawnFigure look={seat.look} />
      <SeatName seat={seat} />
    </>
  )
  if (seats.length + missing > SCENE_MAX_SEATS) {
    return (
      <ul className="lobby-crowd">
        {seats.map((seat) => (
          <li key={seat.id}>
            <OwnPhone className="table-own" />
            {renderSeat(seat, figureOf(seat))}
          </li>
        ))}
      </ul>
    )
  }
  const seatOf = new Map(seats.map((seat) => [seat.id, seat]))
  return (
    <div className="lobby-table-scene">
      <TableScene
        way="chacun"
        pawns={seats}
        missing={missing}
        names={false}
        renderSeat={(pawn) => {
          const seat = seatOf.get(pawn.id) as LobbySeat
          return renderSeat(seat, figureOf(seat))
        }}
        renderEmpty={renderEmpty}
      />
    </div>
  )
}

/** Le nom sous le pion : coché quand le joueur est prêt, en pointillé tant qu'on l'attend. */
function SeatName({ seat }: { seat: LobbySeat }) {
  const t = useTranslations('onlineLobby')
  return (
    <span className="table-name" data-late={!seat.ready || undefined}>
      {seat.ready && <Check aria-hidden strokeWidth={4} />}
      <span>{seat.name}</span>
      {seat.rank !== undefined && (
        <b title={t('top5Badge', { rank: seat.rank })}>
          <span aria-hidden>#{seat.rank}</span>
        </b>
      )}
    </span>
  )
}

/** Comment entrer : à scanner, à taper, ou à envoyer. */
export function LobbyTicket({
  code,
  qr,
  note,
  action,
  onCopy,
  anchor,
}: {
  code: string
  qr: ReactNode
  /** La phrase au-dessus du code : le mode d'emploi, ou le résultat de la copie. */
  note: string
  action: ReactNode
  onCopy?: () => void
  /** Attribut `data-tour`, pour le guide des nouveaux joueurs. */
  anchor?: string
}) {
  const t = useTranslations('onlineLobby.table')
  // En deux morceaux, un code se dicte et se retient ; copié, il reste d'un seul tenant.
  const spelled = (
    <>
      <span>{code.slice(0, 3)}</span>
      <span>{code.slice(3)}</span>
    </>
  )
  return (
    <div data-tour={anchor} className="lobby-ticket">
      {qr}
      <div>
        <p role="status">{note}</p>
        {onCopy ? (
          <button type="button" className="lobby-ticket-code" aria-label={t('copyCode', { code })} onClick={onCopy}>
            {spelled}
          </button>
        ) : (
          <p className="lobby-ticket-code">{spelled}</p>
        )}
        {action}
      </div>
    </div>
  )
}
