"use client"

import { useTranslations } from 'next-intl'
import { DoorOpen, Hourglass, Lock, LogOut, Mic } from 'lucide-react'
import { useAccountSheets } from '@/components/account/AccountSheets'
import { PlusIcon } from '@/components/hub/moods/icons'
import { LobbyPoster, LobbySeats, LobbyTicket, type LobbySeat } from '@/components/online/LobbyTable'
import { TableReactions } from '@/components/online/TableReactions'
import { useTableTalk } from '@/components/online/useTableTalk'
import { JoinQR } from '@/components/tv/JoinQR'
import { VoiceDockButton } from '@/components/voice/VoiceDockButton'
import { answerVoicePrompt, useVoiceDockStatus } from '@/components/voice/voice-dock-store'
import { useCopyFeedback, type CopyFeedback } from '@/hooks/useCopyFeedback'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { useWaitingTablePawns } from '@/hooks/useTablePawns'
import { drawnTemper } from '@/lib/corner/temperaments'
import { voiceOf } from '@/lib/corner/characters'
import { memberVisit } from '@/lib/corner/visit'
import { soloBotsCount, type GameMeta } from '@/lib/games'
import { copyText } from '@/lib/native-share'
import type { RoomDto } from '@/lib/online-room'
import { defaultPawnLook } from '@/lib/pawns/look'

function MicQuestion() {
  const t = useTranslations('voice.prompt')
  return (
    <div role="group" aria-label={t('title')} className="lobby-seat-card">
      <span>{t('title')}</span>
      <button type="button" onClick={() => answerVoicePrompt(true)}>
        <Mic aria-hidden />
        {t('enable')}
        <span className="sr-only">{t('micHint')}</span>
      </button>
      <button type="button" onClick={() => answerVoicePrompt(false)}>
        {t('later')}
      </button>
    </div>
  )
}

/**
 * Le haut du salon tant que la table attend : qui est là, combien il en manque,
 * et comment faire entrer les autres.
 */
export function WaitingTable({
  room,
  game,
  title,
  isHost,
  bots,
  onRemoveBot,
  missing,
  waitingFor,
  ranks,
  shared,
  onShare,
  onQuit,
  gameSwitchOpen,
  onSwitchGame,
}: {
  room: RoomDto
  game: GameMeta
  /** Le nom du jeu, traduit. */
  title: string
  isHost: boolean
  /** Les sièges des bots (useBotSeats). */
  bots: readonly number[]
  onRemoveBot: (bot: number) => void
  /** Joueurs qu'il manque pour lancer. */
  missing: number
  /** Qui n'est pas prêt, en une phrase ; null : on n'attend personne. */
  waitingFor: string | null
  /** Les cinq premiers du classement de ce jeu. */
  ranks: ReadonlyMap<string, number>
  shared: CopyFeedback
  onShare: () => void
  onQuit: () => void
  gameSwitchOpen: boolean
  onSwitchGame: () => void
}) {
  const t = useTranslations('onlineLobby')
  const tWho = useTranslations('hub.table.who')
  const tCorner = useTranslations('corner')
  const { updateSettings } = useOnlineRoom()
  const { asking } = useVoiceDockStatus()
  const { openCorner } = useAccountSheets()
  const [codeCopy, setCodeCopy] = useCopyFeedback()

  const looks = useWaitingTablePawns(room.id, room.members, bots)
  const memberOf = new Map(room.members.map((m) => [m.userId, m]))
  const seats = [
    ...room.members.map((m) => {
      const look = looks.get(m.userId) ?? defaultPawnLook(m.displayName)
      return {
        id: m.userId,
        name: m.isSelf ? t('seat.you') : m.displayName,
        look,
        voice: voiceOf(memberVisit(m, look).look, m.userId),
        // L'hôte compte prêt : c'est lui qui lance.
        ready: m.isReady || m.isHost,
        rank: ranks.get(m.userId),
      }
    }),
    ...bots.map((bot) => ({
      id: `bot-${bot}`,
      name: t('seat.bot'),
      look: looks.get(`bot-${bot}`) ?? defaultPawnLook(`bot-${bot}`),
      voice: { temper: drawnTemper(`${room.id} bot-${bot}`) },
      ready: true,
    })),
  ] satisfies LobbySeat[]
  // On s'entend arriver avant les autres.
  const self = room.members.findIndex((m) => m.isSelf)
  const { talk, announced } = useTableTalk(room.id, self > 0 ? [seats[self], ...seats.filter((_, i) => i !== self)] : seats, missing)

  const openToAll = room.visibility === 'public'
  const freeSeats = Math.max(0, (game.maxPlayers ?? 12) - seats.length)
  // Seul à table, l'hôte reçoit la table solo du jeu (soloBots), la même que
  // « Essayer avec des bots » — pas un duel au minimum de joueurs.
  const wanted = room.members.length === 1 ? Math.max(missing, soloBotsCount(game) - bots.length) : missing
  const botsToAdd = Math.min(freeSeats, Math.max(1, wanted))

  const copyCode = () => {
    // copyText ne rejette jamais : un refus s'affiche au-dessus du code, que
    // le joueur peut alors dicter.
    void copyText(room.code).then((ok) => setCodeCopy(ok ? 'copied' : 'failed'))
  }

  return (
    <LobbyPoster
      gameId={game.id}
      title={seats.length === 1 ? t('table.alone') : tWho('titleMany', { count: seats.length })}
      text={
        <>
          {t('table.hint', { game: title, min: game.minPlayers ?? 2 })}
          {isHost && (
            <>
              {' '}
              <button
                type="button"
                className="lobby-table-link"
                aria-haspopup="dialog"
                aria-expanded={gameSwitchOpen}
                onClick={onSwitchGame}
              >
                {t('gameSwitch.cta')}
              </button>
            </>
          )}
        </>
      }
      tools={
        <>
          <button type="button" className="lobby-table-quit" onClick={onQuit}>
            <LogOut aria-hidden />
            {t('quit')}
          </button>
          <VoiceDockButton onPoster />
        </>
      }
    >
      <div className="lobby-table-side">
        <LobbySeats
          seats={seats}
          missing={missing}
          talk={talk}
          renderSeat={(seat, figure) => {
            const member = memberOf.get(seat.id)
            if (!member) {
              return isHost ? (
                <button
                  type="button"
                  data-pawn
                  aria-label={t('table.removeBot')}
                  onClick={() => onRemoveBot(Number(seat.id.slice('bot-'.length)))}
                >
                  {figure}
                </button>
              ) : (
                <span data-pawn className="lobby-seat">{figure}</span>
              )
            }
            return (
              <button
                type="button"
                data-pawn
                aria-haspopup="dialog"
                onClick={() => openCorner({ from: 'table', visit: member.isSelf ? undefined : memberVisit(member, seat.look) })}
              >
                {figure}
                <span className="sr-only">
                  {t(seat.ready ? 'seat.ready' : 'seat.notReady')}. {t(member.isSelf ? 'seat.customize' : 'seat.visit')}
                </span>
              </button>
            )
          }}
          renderEmpty={(figure) => (
            <button type="button" aria-label={t('table.emptySeat')} onClick={onShare}>
              {figure}
            </button>
          )}
        />

        <p role="status" className="sr-only">
          {announced && tCorner('said', announced)}
        </p>
        {seats.length > 1 && <TableReactions roomId={room.id} />}

        {asking ? (
          <MicQuestion />
        ) : (
          <div className="lobby-table-note">
            {waitingFor ? (
              <>
                <Hourglass aria-hidden />
                <p>{waitingFor}</p>
              </>
            ) : (
              <p>{t(room.members.length > 1 ? 'seat.visitHint' : 'seat.customizeHint')}</p>
            )}
          </div>
        )}
      </div>

      <LobbyTicket
        code={room.code}
        qr={<JoinQR url={`${typeof window !== 'undefined' ? window.location.origin : ''}/invite/${room.code}`} size={136} />}
        note={t(codeCopy === 'copied' ? 'table.copied' : codeCopy === 'failed' ? 'table.copyFailed' : 'table.scan')}
        onCopy={copyCode}
        action={
          <button type="button" className="lobby-ticket-send" onClick={onShare}>
            <span aria-live="polite">
              {t(shared === 'copied' ? 'share.linkCopied' : shared === 'failed' ? 'share.copyFailed' : 'table.send')}
            </span>
          </button>
        }
      />
      {/* Ouverte depuis l'affiche d'un jeu, une table naît privée : personne ne la
          voit dans la liste. L'hôte doit le savoir, et pouvoir la montrer d'un geste. */}
      {isHost && (
        <div className="lobby-table-access">
          <p role="status">
            {openToAll ? <DoorOpen aria-hidden /> : <Lock aria-hidden />}
            {t(openToAll ? 'table.access.public' : room.visibility === 'invite' ? 'table.access.invite' : 'table.access.private')}
          </p>
          <button
            type="button"
            className="lobby-table-link"
            onClick={() => void updateSettings({ visibility: openToAll ? 'private' : 'public' })}
          >
            {t(openToAll ? 'table.access.makePrivate' : 'table.access.openToAll')}
          </button>
        </div>
      )}
      {isHost && game.botsFillable && freeSeats > 0 && (
        <button type="button" className="lobby-table-bot" onClick={() => void updateSettings({ botsCount: bots.length + botsToAdd })}>
          <PlusIcon />
          {botsToAdd > 1 || bots.length === 0 ? t('table.addBots', { count: botsToAdd }) : t('table.oneMoreBot')}
        </button>
      )}
    </LobbyPoster>
  )
}
