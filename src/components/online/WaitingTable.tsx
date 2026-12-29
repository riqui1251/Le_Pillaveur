"use client"

import { useEffect, useId, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { DoorOpen, Hourglass, Lock, LogOut, Mic, Pencil, UserMinus, UserPlus, Users, X } from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { PlusIcon } from '@/components/hub/moods/icons'
import { LobbyPoster, LobbySeats, LobbyTicket, type LobbySeat } from '@/components/online/LobbyTable'
import { OnlineCollection } from '@/components/online/OnlineCollection'
import { JoinQR } from '@/components/tv/JoinQR'
import { VoiceDockButton } from '@/components/voice/VoiceDockButton'
import { answerVoicePrompt, useVoiceDockStatus } from '@/components/voice/voice-dock-store'
import { useCopyFeedback, type CopyFeedback } from '@/hooks/useCopyFeedback'
import type { useFriends } from '@/hooks/useFriends'
import { useOnlineProgression } from '@/hooks/useOnlineProgression'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { useSaveOnlinePreferences } from '@/hooks/useSaveOnlinePreferences'
import { useWaitingTablePawns } from '@/hooks/useTablePawns'
import { soloBotsCount, type GameMeta } from '@/lib/games'
import { copyText } from '@/lib/native-share'
import type { RoomDto } from '@/lib/online-room'
import { DEFAULT_ONLINE_PREFERENCES } from '@/lib/online-preferences'
import { defaultPawnLook } from '@/lib/pawns/look'
import { accountPawn } from '@/lib/pawns/players'

/**
 * Fenêtre du second toucher qui confirme le retrait d'un joueur. Assez
 * courte pour qu'un pouce qui tremble ne vide pas la table, assez longue
 * pour ne pas avoir à viser deux fois de suite.
 */
const KICK_CONFIRM_MS = 3000
/**
 * Un second toucher plus tôt que ça n'est pas une confirmation mais le
 * rebond du premier (double-tap involontaire, doigt qui glisse) : ignoré.
 */
const KICK_BOUNCE_MS = 250

/**
 * La collection de la fiche compte (icône, effet de pseudo, cadre), ouverte
 * depuis son siège. Composant À PART, monté au premier toucher seulement (puis
 * gardé, pour que la modale se referme en douceur) : un abonné à la progression
 * lance une lecture à son montage. Monté avec le salon, il en coûtait une à
 * chaque page de jeu en ligne et à chaque retour à la table.
 *
 * Au-dessus du dock vocal (z-90), sur le même plan que la feuille « Changer de
 * jeu » : une modale dont un bouton du dock recouvrirait le coin perdrait son
 * « Enregistrer » sur mobile. La collection se ferme dès « Enregistrer » :
 * l'issue remonte à la table (onSaved / onSaveFailed), qui l'affiche.
 */
function SeatCollection({
  open,
  onOpenChange,
  onSaved,
  onSaveFailed,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved: () => void
  onSaveFailed: () => void
}) {
  const { user } = useAuth()
  const { progression } = useOnlineProgression()
  const { save } = useSaveOnlinePreferences()
  if (!user) return null
  return (
    <OnlineCollection
      open={open}
      onOpenChange={onOpenChange}
      displayName={user.onlineDisplayName ?? user.displayName}
      role={user.role}
      // Couleur forcée comme sur la fiche compte : le catalogue en ligne n'en a qu'une.
      preferences={{
        ...DEFAULT_ONLINE_PREFERENCES,
        ...user.onlinePreferences,
        color: DEFAULT_ONLINE_PREFERENCES.color,
      }}
      progression={progression}
      onSave={(preferences) => {
        void save(preferences).then((ok) => (ok ? onSaved() : onSaveFailed()))
      }}
      contentClassName="z-[100]"
      overlayClassName="z-[100]"
    />
  )
}

/** Sur un écran bas, la fiche s'ouvrirait sous la barre de lancement. */
const showCard = (card: HTMLElement | null) => card?.scrollIntoView({ block: 'nearest' })

/** La fiche du joueur touché : amitié et, pour l'hôte, son retrait de la table. */
function PlayerCard({
  member,
  isHost,
  social,
  onClose,
}: {
  member: RoomDto['members'][number]
  isHost: boolean
  social: ReturnType<typeof useFriends>
  onClose: () => void
}) {
  const t = useTranslations('onlineLobby')
  const tFriends = useTranslations('account.friends')
  const { kickMember } = useOnlineRoom()
  // « Retirer » s'ARME au premier toucher et n'agit qu'au second : une
  // confirmation qui ne demande rien à lire à minuit.
  const [armed, setArmed] = useState(false)
  const armedAt = useRef(0)
  useEffect(() => {
    if (!armed) return
    const timer = setTimeout(() => setArmed(false), KICK_CONFIRM_MS)
    return () => clearTimeout(timer)
  }, [armed])
  const kick = () => {
    if (!armed) {
      armedAt.current = Date.now()
      setArmed(true)
      return
    }
    if (Date.now() - armedAt.current < KICK_BOUNCE_MS) return
    setArmed(false)
    void kickMember(member.userId)
  }
  const { friends, incoming, outgoing, acceptRequest, sendRequestToUser } = social
  const request = incoming.find((r) => r.userId === member.userId)
  return (
    <div ref={showCard} data-player className="lobby-seat-card">
      <span>{member.displayName}</span>
      <button type="button" aria-label={t('close')} onClick={onClose}>
        <X aria-hidden />
      </button>
      {friends.some((f) => f.userId === member.userId) ? (
        <em>
          <Users aria-hidden />
          {tFriends('alreadyFriend')}
        </em>
      ) : request ? (
        <button type="button" onClick={() => void acceptRequest(request.id)}>
          <UserPlus aria-hidden />
          {tFriends('accept')}
        </button>
      ) : outgoing.some((r) => r.userId === member.userId) ? (
        <em>{tFriends('requestSent')}</em>
      ) : (
        <button type="button" onClick={() => void sendRequestToUser(member.userId)}>
          <UserPlus aria-hidden />
          {tFriends('sendRequest')}
        </button>
      )}
      {isHost && (
        <button
          type="button"
          data-armed={armed || undefined}
          aria-label={t(armed ? 'seat.kickConfirmLabel' : 'seat.kick', { name: member.displayName })}
          onClick={kick}
        >
          <UserMinus aria-hidden />
          {t(armed ? 'seat.kickConfirm' : 'seat.kickAction')}
        </button>
      )}
    </div>
  )
}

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
  social,
  shared,
  onShare,
  onQuit,
  gameSwitchOpen,
  onSwitchGame,
  onEditPawn,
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
  social: ReturnType<typeof useFriends>
  shared: CopyFeedback
  onShare: () => void
  onQuit: () => void
  gameSwitchOpen: boolean
  onSwitchGame: () => void
  onEditPawn: () => void
}) {
  const t = useTranslations('onlineLobby')
  const tWho = useTranslations('hub.table.who')
  const tPawns = useTranslations('pawns')
  const tXp = useTranslations('onlineXp')
  const { user } = useAuth()
  const { updateSettings, refreshRoom } = useOnlineRoom()
  const { asking } = useVoiceDockStatus()
  const [codeCopy, setCodeCopy] = useCopyFeedback()
  const [selected, setSelected] = useState<string | null>(null)
  const [collection, setCollection] = useState<'never' | 'open' | 'closed'>('never')
  // La collection s'est déjà refermée : l'échec se dit ici, sous le pion.
  const [lookSaveFailed, setLookSaveFailed] = useState(false)
  const customizeId = useId()

  const looks = useWaitingTablePawns(room.id, room.members, bots)
  const memberOf = new Map(room.members.map((m) => [m.userId, m]))
  const seats: LobbySeat[] = [
    ...room.members.map((m) => ({
      id: m.userId,
      name: m.isSelf ? t('seat.you') : m.displayName,
      look: looks.get(m.userId) ?? defaultPawnLook(m.displayName),
      // L'hôte compte prêt : c'est lui qui lance.
      ready: m.isReady || m.isHost,
      rank: ranks.get(m.userId),
    })),
    ...bots.map((bot) => ({
      id: `bot-${bot}`,
      name: t('seat.bot'),
      look: looks.get(`bot-${bot}`) ?? defaultPawnLook(`bot-${bot}`),
      ready: true,
    })),
  ]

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

  const self = selected === user?.id
  const other = selected && !self ? memberOf.get(selected) : undefined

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
      <LobbySeats
        seats={seats}
        missing={missing}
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
              aria-expanded={selected === seat.id}
              aria-describedby={member.isSelf ? customizeId : undefined}
              onClick={() => setSelected((open) => (open === seat.id ? null : seat.id))}
            >
              {figure}
              <span className="sr-only">{t(seat.ready ? 'seat.ready' : 'seat.notReady')}</span>
            </button>
          )
        }}
        renderEmpty={(figure) => (
          <button type="button" aria-label={t('table.emptySeat')} onClick={onShare}>
            {figure}
          </button>
        )}
      />
      {/* Masqué mais lu comme description (aria-describedby suit aussi un élément caché). */}
      <span id={customizeId} hidden>
        {t('seat.customize')}
      </span>

      {self ? (
        <div ref={showCard} className="lobby-seat-card">
          <button type="button" onClick={onEditPawn}>
            <Pencil aria-hidden />
            {tPawns('entry.account')}
          </button>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => {
              setLookSaveFailed(false)
              setCollection('open')
            }}
          >
            {t('seat.icon')}
          </button>
          <button type="button" aria-label={t('close')} onClick={() => setSelected(null)}>
            <X aria-hidden />
          </button>
        </div>
      ) : other ? (
        <PlayerCard key={other.userId} member={other} isHost={isHost} social={social} onClose={() => setSelected(null)} />
      ) : asking ? (
        <MicQuestion />
      ) : (
        <div className="lobby-table-note">
          {lookSaveFailed ? (
            <p role="alert">{tXp('lookSaveFailed')}</p>
          ) : waitingFor ? (
            <>
              <Hourglass aria-hidden />
              <p>{waitingFor}</p>
            </>
          ) : user && !accountPawn(user.onlinePreferences) ? (
            <p>{t('seat.customizeHint')}</p>
          ) : null}
        </div>
      )}
      {collection !== 'never' && (
        <SeatCollection
          open={collection === 'open'}
          onOpenChange={(open) => setCollection(open ? 'open' : 'closed')}
          // Le look se lit dans le DTO de la salle : relu tout de suite, sans attendre le prochain sondage.
          onSaved={() => void refreshRoom(room.id)}
          onSaveFailed={() => setLookSaveFailed(true)}
        />
      )}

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
