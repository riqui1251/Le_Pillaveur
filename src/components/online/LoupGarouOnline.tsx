"use client"

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import {
  ArrowRight,
  Ban,
  Beer,
  Bird,
  BookOpen,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  FlaskConical,
  Ghost,
  Handshake,
  Heart,
  Hourglass,
  Loader2,
  Medal,
  Megaphone,
  MessageCircle,
  Moon,
  Scale,
  Send,
  Shield,
  Skull,
  Sparkles,
  Sun,
  Target,
  Wheat,
  X,
} from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { usePagePresence } from '@/hooks/usePagePresence'
import { sided } from '@/lib/corner/end-stage'
import { chatCursorQuery, mergeMessages } from '@/lib/chat-delta'
import { GameOnlineLobby } from './GameOnlineLobby'
import { OnlineEndScreen } from './OnlineEndScreen'
import { OnlineActionBar, onlineActionBarPadding } from './OnlineActionBar'
import { PhaseHeader } from './PhaseHeader'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import { PlayingCard, PlayingCardBack } from '@/components/ui/PlayingCard'
import { Spinner } from '@/components/ui/Spinner'
import { WolfIcon } from '@/components/icons/GameIcons'
import { GameIconById } from '@/components/hub/GameIconById'
import { cn } from '@/lib/utils'
import {
  lgTeamOf,
  LG_SIPS_DEATH,
  LG_SPEECH_CAP,
  type LGClientView,
  type LGPlayerView,
  type LGRole,
} from '@/lib/loup-garou/engine'
import type { LGSpeakKind } from '@/lib/loup-garou/server-adapter'
import { lgPhaseDisplay } from '@/lib/loup-garou/phase-display'
import { useAdvanceTick, useBotReferee } from '@/hooks/useBotReferee'
import { useGameAction } from '@/hooks/useGameAction'
import { playGameSound } from '@/lib/sound/game-sounds'
import { GameTutorialModal, TutorialReopenButton, useGameTutorial } from './GameTutorialModal'
import { OnlinePlayerName, RankCrest, useMemberCosmetics } from './OnlinePlayerTag'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { XpGainBanner } from './XpGainBanner'
import { DebateFeed } from './loup-garou/DebateFeed'
import { TargetGrid, type TargetGridProps } from './TargetGrid'
import { lgPlayerIcon } from './loup-garou/debate-feed'
import { genreOf, genreOfId } from './bot-speech/bot-speech-feed'

/**
 * LOUP-GAROU en ligne. La vue reçue est déjà filtrée par le serveur selon QUI
 * regarde (villageois / loup / fantôme omniscient) — ce composant ne fait
 * qu'afficher ce qu'on lui donne. Pendant la nuit, les joueurs SANS action
 * voient tous exactement le même écran « le village dort » (anti-leak).
 *
 * Anti-fuite à l'ŒIL aussi : la nuit, tous les téléphones montrent la même
 * silhouette — même îlot bleu nuit, une grille de cartes du village (à
 * toucher pour l'acteur, posée pour le dormeur), la même ligne d'état dans la
 * barre du bas, au-dessus d'une même rangée bleu nuit. Une grille crème vive
 * face à un panneau sombre désignait l'acteur au voisin de canapé.
 *
 * Gestes irréversibles (le moteur refuse tout second vote, toute seconde
 * potion, tout second tir) : on CHOISIT dans la grille, on VALIDE dans la
 * barre du bas, avec le nom écrit sur le bouton. Seul le vote des loups,
 * modifiable jusqu'au bout, part au premier toucher.
 */

function parseView(json: string | null | undefined): LGClientView | null {
  if (!json) return null
  try {
    const v = JSON.parse(json) as LGClientView
    return Array.isArray(v.players) && typeof v.phase === 'string' ? v : null
  } catch {
    return null
  }
}

/**
 * Icône SVG + couleurs de chaque rôle : `color` suit son support (foncée sur
 * le papier, claire sur l'îlot de nuit), `ink` reste foncée, pour le carton
 * d'une carte.
 */
const ROLE_META: Record<
  LGRole,
  { Icon: ComponentType<{ className?: string }>; color: string; ink: string }
> = {
  loup: { Icon: WolfIcon, color: 'text-red-300', ink: 'text-suit-red' },
  voyante: { Icon: Sparkles, color: 'text-purple-300', ink: 'text-purple-800' },
  sorciere: { Icon: FlaskConical, color: 'text-emerald-300', ink: 'text-emerald-800' },
  chasseur: { Icon: Target, color: 'text-amber-300', ink: 'text-amber-900' },
  salvateur: { Icon: Shield, color: 'text-cyan-300', ink: 'text-cyan-800' },
  corbeau: { Icon: Bird, color: 'text-ink', ink: 'text-coal' },
  ancien: { Icon: Hourglass, color: 'text-orange-300', ink: 'text-orange-800' },
  villageois: { Icon: Wheat, color: 'text-sky-300', ink: 'text-sky-800' },
}

/** Ordre d'affichage de la légende. */
const LEGEND_ROLES: LGRole[] = [
  'loup',
  'voyante',
  'sorciere',
  'chasseur',
  'salvateur',
  'corbeau',
  'ancien',
  'villageois',
]

const PHASE_TOTAL_MS: Record<string, number> = {
  'reveal-role': 10_000,
  'mayor-election': 30_000,
  'night-guard': 25_000,
  'night-seer': 30_000,
  'night-raven': 25_000,
  'night-wolves': 45_000,
  'night-witch': 30_000,
  dawn: 10_000,
  'hunter-shot': 20_000,
  'day-vote': 60_000,
  'day-revote': 45_000,
}

const NIGHT_PHASES = new Set([
  'night-guard',
  'night-seer',
  'night-raven',
  'night-wolves',
  'night-witch',
])

/** Paroles du débat qui chargent un joueur : l'accusation, et le « bien vu » qui s'y rallie. */
const ACCUSING_KINDS = new Set(['suspect', 'rally'])

/** Cadence conservée : une relève en delta ne coûte presque rien au repos. */
const GAME_CHAT_POLL_MS = 3000

/**
 * L'îlot de nuit, le même pour les acteurs et les dormeurs (anti-fuite) : le
 * bleu de l'affiche du jeu (src/lib/moods), en aplat (`.on-night`, globals.css).
 */
const NIGHT_PANEL = 'on-felt on-night space-y-3 rounded-[22px] border-[3px] border-coal bg-paper p-3.5 text-cream'

/** La rangée de la barre, la nuit : du même bleu que l'îlot, bouton chez l'acteur ou inerte chez le dormeur. */
const NIGHT_ROW = 'on-felt on-night border-coal bg-paper text-cream'

/** Un bouton qui attend une cible : l'emplacement en pointillé, l'invite en pleine encre. */
const EMPTY_SLOT = 'disabled:border-dashed disabled:bg-transparent disabled:opacity-100'

/** La consigne du moment. */
const PROMPT = 'text-balance text-center font-poster text-[30px] leading-[0.95]'

type WitchChoice = 'save' | 'kill' | 'none'

type GameChatMessage = {
  id: string
  senderId: string
  senderName: string
  senderIcon: string | null
  body: string
  createdAt: string
  self: boolean
}

/**
 * Chat de partie repliable — deux usages :
 *  - `scope="wolves"` (ton rouge) : canal privé des loups, gardé côté
 *    serveur (le viewer doit avoir role==='loup' dans l'état RÉEL) ;
 *  - `scope="room"` (ton or) : chat du village pendant les phases de jour —
 *    même canal que le chat de salle du header. `canWrite=false` pour les
 *    fantômes (vue omnisciente : lecture seule, pas de spoil).
 * Le composant se fie au serveur (404/403 = rien ne s'affiche).
 * Sondé déplié, ou replié quand `poll` le demande (les loups, la nuit : la
 * pastille du bandeau signale un message de la meute) — onglet au premier
 * plan seulement ; chaque relève ne demande que le delta derrière le dernier
 * message connu. Il reste monté replié : la liste ne repart pas de zéro à
 * chaque ouverture. `scope` est fixe par point de montage.
 */
function GameChatPanel({
  open,
  poll = false,
  scope,
  title,
  tone,
  canWrite = true,
  onUnreadChange,
}: {
  open: boolean
  poll?: boolean
  scope: 'wolves' | 'room'
  title: string
  tone: 'red' | 'gold'
  canWrite?: boolean
  /** Un message d'un autre est arrivé depuis la dernière ouverture (panneau replié). */
  onUnreadChange?: (unread: boolean) => void
}) {
  const tChat = useTranslations('chat')
  const visible = usePagePresence()
  const [messages, setMessages] = useState<GameChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  // Messages déjà vus : tout ce qui est arrivé panneau ouvert, plus
  // l'historique de la première relève (une pastille pour la nuit d'hier
  // n'apprendrait rien).
  const [seen, setSeen] = useState(0)
  const listRef = useRef<HTMLDivElement | null>(null)
  const inFlightRef = useRef(false)
  const baselineRef = useRef(false)
  const openRef = useRef(open)
  openRef.current = open
  // Miroir de `messages` : le curseur se lit au moment de la requête sans
  // recréer `fetchMessages` (et relancer l'intervalle) à chaque message.
  const messagesRef = useRef<GameChatMessage[]>([])

  const fetchMessages = useCallback(async () => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    try {
      const res = await fetch(`/api/chat/messages?scope=${scope}${chatCursorQuery(messagesRef.current)}`, {
        credentials: 'include',
      })
      if (!res.ok) return
      const data = await res.json()
      const incoming: GameChatMessage[] = Array.isArray(data?.messages) ? data.messages : []
      const first = !baselineRef.current
      baselineRef.current = true
      // Rien de neuf : pas de rendu — le cas courant d'une relève.
      if (incoming.length === 0) return
      const merged = mergeMessages(messagesRef.current, incoming)
      // Tout déjà connu (recouvrement du curseur, cf. la route) : idem.
      if (merged === messagesRef.current) return
      messagesRef.current = merged
      setMessages(merged)
      if (first && !openRef.current) setSeen(merged.length)
    } finally {
      inFlightRef.current = false
    }
  }, [scope])

  useEffect(() => {
    // Replié (sans relève demandée) ou onglet caché : pas de sondage. Au
    // retour, relève immédiate qui ne coûte que le delta accumulé pendant
    // l'absence (voir usePagePresence).
    if (!(open || poll) || !visible) return
    void fetchMessages()
    const timer = setInterval(fetchMessages, GAME_CHAT_POLL_MS)
    return () => clearInterval(timer)
  }, [open, poll, visible, fetchMessages])

  useEffect(() => {
    if (open) setSeen(messages.length)
  }, [open, messages.length])

  const unread = !open && messages.slice(seen).some((m) => !m.self)
  useEffect(() => {
    onUnreadChange?.(unread)
  }, [unread, onUnreadChange])

  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length, open])

  const send = async () => {
    const body = draft.trim()
    if (!body || sending) return
    setSending(true)
    try {
      const res = await fetch('/api/chat/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ scope, body }),
      })
      if (res.ok) {
        setDraft('')
        await fetchMessages()
      }
    } finally {
      setSending(false)
    }
  }

  const red = tone === 'red'

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="overflow-hidden"
        >
          <div
            className={cn(
              'space-y-2.5 rounded-[18px] border-[2.5px] bg-sheet p-3.5',
              red ? 'border-suit-red' : 'border-line'
            )}
          >
            <p
              className={cn(
                'flex items-center gap-2 font-poster text-[24px] leading-none',
                red ? 'text-red-300' : 'text-pop'
              )}
            >
              {red ? (
                <GameIconById id="loup-garou" surface="auto" className="h-5 w-5 shrink-0" />
              ) : (
                <MessageCircle aria-hidden className="h-5 w-5 shrink-0" />
              )}
              {title}
            </p>
            <div ref={listRef} className="max-h-40 min-h-[3rem] space-y-1.5 overflow-y-auto overscroll-contain">
              {messages.length === 0 ? (
                <p className="py-3 text-center text-[15px] font-medium">{tChat('empty')}</p>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className={cn('flex', m.self ? 'justify-end' : 'justify-start')}>
                    <div
                      className={cn(
                        'max-w-[80%] rounded-2xl border-2 px-3 py-1.5',
                        m.self
                          ? red
                            ? 'rounded-br-sm border-coal bg-suit-red text-cream'
                            : 'rounded-br-sm border-coal bg-gold text-coal'
                          : 'rounded-bl-sm border-line bg-paper text-ink'
                      )}
                    >
                      {!m.self && (
                        <p
                          className="mb-0.5 flex items-center gap-1 text-[15px] font-bold leading-tight"
                        >
                          {m.senderIcon && (
                            <span aria-hidden>
                              <PlayerAvatarGlyph value={m.senderIcon} />
                            </span>
                          )}
                          {m.senderName}
                        </p>
                      )}
                      <p className="whitespace-pre-wrap break-words text-base font-medium leading-snug">{m.body}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
            {canWrite && (
              <div className="flex items-center gap-2">
                {/* 16 px : sous cette taille, iOS zoome la page au focus. */}
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      void send()
                    }
                  }}
                  maxLength={500}
                  placeholder={tChat('placeholder')}
                  aria-label={tChat('placeholder')}
                  className="h-12 min-w-0 flex-1 rounded-2xl border-2 border-line bg-paper px-3.5 text-base font-medium text-ink placeholder:text-ink/75"
                />
                <button
                  type="button"
                  onClick={() => {
                    void send()
                  }}
                  disabled={!draft.trim() || sending}
                  aria-label={tChat('send')}
                  className={cn(
                    'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-line transition-colors disabled:opacity-40',
                    red ? 'bg-suit-red text-cream hover:bg-red-700' : 'bg-gold text-coal hover:bg-gold-strong'
                  )}
                >
                  <Send aria-hidden className="h-5 w-5" />
                </button>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Bouton icône de 44 px du bandeau de phase (légende, chats). */
function HeaderToggle({
  label,
  active,
  tone = 'gold',
  dot = false,
  onClick,
  children,
}: {
  label: string
  active: boolean
  tone?: 'gold' | 'red'
  /** Pastille « nouveau » (message de la meute arrivé panneau replié). */
  dot?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-expanded={active}
      className={cn(
        'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-line transition-colors',
        active
          ? tone === 'red'
            ? 'bg-suit-red text-cream'
            : 'bg-gold text-coal'
          : 'bg-sheet text-ink hover:bg-gold/40'
      )}
    >
      {children}
      {dot && (
        <span
          aria-hidden
          className="absolute -right-1.5 -top-1.5 h-4 w-4 rounded-full border-2 border-coal bg-suit-red"
        />
      )}
    </button>
  )
}

/**
 * La grille de cibles aux couleurs de la table : la carte choisie passe au
 * jaune, une carte interdite garde son texte plein sous un trait en pointillé.
 * Une fois le vote parti, ou pour un spectateur, elle se lit encore en entier ;
 * `fades` l'estompe quand il n'y a plus rien à y faire (paroles épuisées).
 */
function Targets({ fades = false, ...props }: TargetGridProps & { fades?: boolean }) {
  return (
    <div
      className={cn(
        '[&_button]:gap-1.5 [&_button]:px-2.5',
        '[&_button[aria-pressed=true]]:translate-y-0 [&_button[aria-pressed=true]]:border-coal [&_button[aria-pressed=true]]:bg-gold [&_button[aria-pressed=true]]:ring-0',
        '[&_button[aria-disabled=true]]:border-dashed [&_button[aria-disabled=true]]:bg-cream [&_button[aria-disabled=true]]:opacity-100',
        !fades && '[&_button:disabled]:opacity-100'
      )}
    >
      <TargetGrid {...props} />
    </div>
  )
}

export function LoupGarouOnline() {
  const { user } = useAuth()
  const isSoft = user?.ambianceMode === 'soft'
  const { room, voteRematch, leaveRoom, fetchRoom } = useOnlineRoom()
  const t = useTranslations('games.loup-garou.game')
  const tc = useTranslations('common')
  const tTargets = useTranslations('gameUi.targets')
  const { busy, actionError, sendAction: postAction } = useGameAction(room?.id)
  const [hideRole, setHideRole] = useState(false)
  const [showRoleDetails, setShowRoleDetails] = useState(false)
  const reducedMotion = useReducedMotion()
  const [showLegend, setShowLegend] = useState(false)
  const [showWolfChat, setShowWolfChat] = useState(false)
  const [wolfUnread, setWolfUnread] = useState(false)
  const [showDayChat, setShowDayChat] = useState(false)
  const [showDebateReview, setShowDebateReview] = useState(false)
  // Choisir puis valider : la cible touchée dans la grille (pas encore
  // envoyée), et celle dont l'envoi attend le serveur.
  const [pick, setPick] = useState<string | null>(null)
  const [sending, setSending] = useState<string | null>(null)
  const [witchChoice, setWitchChoice] = useState<WitchChoice | null>(null)
  // Débat : grille de cibles ouverte par « Accuser » ou « Faire équipe ».
  const [speakMode, setSpeakMode] = useState<'suspect' | 'ally' | null>(null)

  const inGame = room?.gameId === 'loup-garou' && room.status === 'playing'
  const view = useMemo(() => (inGame ? parseView(room?.gameStateJson) : null), [inGame, room?.gameStateJson])
  const tutorial = useGameTutorial('loup-garou', inGame)
  const cosmetics = useMemberCosmetics(room)

  // La grille du débat se referme quand MA parole est passée ou que la phase
  // change — pas à chaque version : les bots parlent toutes les 2,5-5,5 s et
  // fermeraient la grille sous le doigt du joueur.
  const mySpeechCount =
    view && user
      ? view.debateSpeech.filter((sp) => sp.round === view.round && sp.playerId === user.id).length
      : 0
  const phaseKeyOfView = view?.phaseKey
  useEffect(() => {
    setSpeakMode(null)
  }, [phaseKeyOfView, mySpeechCount])

  // Sélection et potion choisie valent pour UNE phase. Pas de remise à zéro à
  // chaque version : un bot qui vote ferait sauter la cible sous le doigt.
  useEffect(() => {
    setPick(null)
    setWitchChoice(null)
  }, [phaseKeyOfView])

  // Sting du Chasseur : son dramatique + vibration à l'ENTRÉE de la phase
  // (une seule fois par phase, pour tous les joueurs — c'est LE highlight).
  const hunterStingRef = useRef<string | null>(null)
  useEffect(() => {
    if (!view || view.phase !== 'hunter-shot') return
    if (hunterStingRef.current === view.phaseKey) return
    hunterStingRef.current = view.phaseKey
    playGameSound('hunter')
    try {
      navigator.vibrate?.([90, 60, 90, 60, 200])
    } catch {
      // vibration indisponible — tant pis
    }
  }, [view])

  // ÉCHÉANCE DE PHASE : tick « advance » arbitré par rang (cf. useAdvanceTick).
  // Un arbitre unique ne suffisait pas (téléphone verrouillé = timers gelés =
  // partie bloquée) ; tous en même temps non plus (rafale de 409) : le rang 0
  // tire à l'échéance, les suivants 4 s plus tard chacun, coupés dès que la
  // version bouge.
  useAdvanceTick({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    advance:
      view && view.phaseEndsAt !== null ? { phaseKey: view.phaseKey, dueAt: view.phaseEndsAt } : null,
  })

  // Ticks « arbitre » (bots + remplacement), avec secours par rang : tout
  // humain RESTANT arbitre — vivant OU fantôme (un mort pilote les ticks).
  // Tick bot « au cas où » : NOT_BOT_TURN (409) si aucun bot concerné.
  useBotReferee({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    botTick: view?.players.some((p) => p.isBot)
      ? { body: { action: 'bot' }, delayMs: 2500 + Math.random() * 3000 }
      : null,
    replaceLeft: Boolean(view?.players.some((p) => !p.isBot && p.leftAt)),
  })

  if (!inGame) {
    return <GameOnlineLobby gameId="loup-garou" />
  }

  if (!view || !user || !room) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <Spinner />
      </div>
    )
  }

  const me = view.players.find((p) => p.id === user.id)
  const myRole = view.myRole
  const finished = view.phase === 'finished'
  const isNight = NIGHT_PHASES.has(view.phase)
  const phaseDisplay = lgPhaseDisplay(view, user.id)
  const isDebate = view.phase === 'day-debate'
  const isVotePhase = view.phase === 'day-vote' || view.phase === 'day-revote'
  // Chat du village : ouvert pendant les phases de jour (débat + votes).
  const isDayChatPhase = isDebate || isVotePhase
  const alive = view.players.filter((p) => p.alive)
  const dead = view.players.filter((p) => !p.alive)

  const nameOf = (id: string | null | undefined) =>
    view.players.find((p) => p.id === id)?.name ?? '—'
  const genreOfPlayer = (id: string | null | undefined) => genreOfId(view.players, id)
  const iconOf = (p: { id: string; name: string; isBot: boolean }) => lgPlayerIcon(p, room.members)
  const roleName = (role: LGRole) => t(`roles.${role}.name`)

  const sendAction = async (body: Record<string, unknown>) => {
    const res = await postAction({ ...body, expectedVersion: room.stateVersion })
    if (res?.status === 409) {
      // Version périmée (ex: un loup coéquipier ou un bot a agi entre-temps) —
      // resynchronise puis retente une fois avec la version fraîche, sinon un
      // changement de cible loup pouvait silencieusement ne rien faire. Le 409
      // reste muet côté joueur : c'est la retentative qui parlera si elle échoue.
      const fresh = await fetchRoom()
      if (fresh) return postAction({ ...body, expectedVersion: fresh.stateVersion })
    }
    return res
  }

  /** Geste à un toucher sur une carte (vote des loups, parole) : roue sur la carte le temps de l'envoi. */
  const sendOnCard = async (body: Record<string, unknown>, targetId: string) => {
    setSending(targetId)
    await sendAction({ ...body, targetId })
    setSending(null)
  }

  /** Validation de la cible choisie ; un échec garde la sélection (on peut réessayer). */
  const confirmPick = async (body: Record<string, unknown>) => {
    if (!pick) return
    const target = pick
    setSending(target)
    const res = await sendAction({ ...body, targetId: target })
    setSending(null)
    if (res?.ok) setPick(null)
  }

  const totalPhaseMs =
    view.phase === 'day-debate' ? view.debateMs : PHASE_TOTAL_MS[view.phase] ?? 60_000

  const myPeek = view.seerPeeks?.find((p) => p.round === view.round) ?? null
  const iAmActingSeer = Boolean(myRole === 'voyante' && me?.alive && view.phase === 'night-seer')
  const iAmActingWolf = Boolean(myRole === 'loup' && me?.alive && view.phase === 'night-wolves')
  const iAmActingWitch = Boolean(
    myRole === 'sorciere' && me?.alive && view.phase === 'night-witch'
  )
  const iAmActingGuard = Boolean(
    myRole === 'salvateur' && me?.alive && view.phase === 'night-guard'
  )
  const iAmActingRaven = Boolean(
    myRole === 'corbeau' && me?.alive && view.phase === 'night-raven'
  )
  const iAmHunter = view.phase === 'hunter-shot' && view.pendingHunterId === user.id
  const wolves = view.players.filter((p) => p.role === 'loup')
  const accompliceNames = wolves.filter((w) => w.id !== user.id).map((w) => w.name).join(', ')

  // Débat : paroles de la manche (bots ET humains), les miennes, et le
  // dernier VIVANT qui m'accuse (cible de « Me défendre »).
  const roundSpeech = view.debateSpeech.filter((sp) => sp.round === view.round)
  const myAccusers = roundSpeech.filter(
    (sp) =>
      sp.kind === 'suspect' && sp.targetId === user.id && alive.some((p) => p.id === sp.playerId)
  )
  const lastAccuserId = myAccusers.length > 0 ? myAccusers[myAccusers.length - 1].playerId : null
  // Interpellation « tu votes qui ? » encore sans réponse : un `ask` qui me
  // vise, après lequel je n'ai ni parlé ni passé au vote.
  let askedById: string | null = null
  if (!view.debateSkips.includes(user.id)) {
    for (let i = roundSpeech.length - 1; i >= 0; i -= 1) {
      const sp = roundSpeech[i]
      if (sp.playerId === user.id) break
      if (sp.kind === 'ask' && sp.targetId === user.id) {
        askedById = sp.playerId
        break
      }
    }
  }
  /** La grille de cibles du débat : ouverte par « Accuser » ou « Faire équipe », ou par une question qu'on m'a posée. */
  const speaking = !me?.alive ? null : speakMode ?? (askedById !== null ? ('answer' as const) : null)
  const speechLeft = Math.max(0, LG_SPEECH_CAP - mySpeechCount)
  const canSpeak = Boolean(me?.alive) && !busy && speechLeft > 0
  const speak = (kind: LGSpeakKind, targetId: string) =>
    void sendOnCard({ action: 'debate-speak', kind }, targetId)

  // Au vote, le débat se relit sur les cartes : « accusé 3× », compté sur les
  // paroles de la manche.
  const accusations = new Map<string, number>()
  for (const sp of roundSpeech) {
    if (sp.targetId && ACCUSING_KINDS.has(sp.kind)) {
      accusations.set(sp.targetId, (accusations.get(sp.targetId) ?? 0) + 1)
    }
  }

  // ── Écran de fin ─────────────────────────────────────────────────────────
  if (finished) {
    const villageWon = view.winnerTeam === 'village'
    // Victoire du joueur local : son camp (celui de son rôle final) a gagné.
    const meFinal = view.players.find((p) => p.id === user.id)
    const won = Boolean(
      meFinal?.role && view.winnerTeam !== null && lgTeamOf(meFinal.role) === view.winnerTeam
    )
    return (
      <OnlineEndScreen
        confetti
        won={won}
        rematchVotes={view.rematchVotes ?? []}
        onRematch={voteRematch}
        onLeave={leaveRoom}
        stage={sided(view.players, (p) => p.role !== null && lgTeamOf(p.role) === view.winnerTeam)}
        header={
          <EndHeading title={villageWon ? t('victory.village') : t('victory.loups')} className="soiree-pop">
            {!isSoft && <p>{villageWon ? t('victory.villageDrinks') : t('victory.loupsDrinks')}</p>}
          </EndHeading>
        }
        ranking={
          <EndScores title={t('victory.fullReveal')}>
            {view.players.map((p) => {
              const RoleIcon = p.role ? ROLE_META[p.role].Icon : null
              const note = [!isSoft && tc('sipsCount', { count: p.sips }), !p.alive && tTargets('dead')].filter(Boolean).join(', ')
              return (
                <RankingRow
                  key={p.id}
                  figure={
                    <>
                      <RankCrest role={cosmetics.get(p.id)?.role} />
                      {/* Mort : seul l'avatar s'estompe ; le crâne, le nom barré et le « hors jeu » portent l'état. */}
                      <span className={cn('flex w-8 shrink-0 justify-center text-[28px] leading-none', !p.alive && 'opacity-50')} aria-hidden>
                        <PlayerAvatarGlyph value={iconOf(p)} />
                      </span>
                    </>
                  }
                  name={
                    <>
                      <OnlinePlayerName
                        name={p.name}
                        cosmetics={cosmetics.get(p.id)}
                        className={cn(!p.alive && 'line-through decoration-2')}
                      />
                      {!p.alive && <Skull aria-hidden className="ml-1 inline-block h-5 w-5 align-[-2px]" />}
                    </>
                  }
                  mark={p.id === user.id ? t('victory.you') : undefined}
                  value={
                    p.role && RoleIcon ? (
                      <span className={cn(p.role === 'loup' && 'text-red-300')}>
                        <RoleIcon aria-hidden className={cn('mr-1.5 inline-block h-6 w-6 align-[-3px] max-[379px]:hidden', ROLE_META[p.role].color)} />
                        {roleName(p.role)}
                      </span>
                    ) : null
                  }
                  note={note || undefined}
                  mine={p.id === user.id}
                  lead={false}
                />
              )
            })}
          </EndScores>
        }
        xp={<XpGainBanner won={won} playerIds={view.players.map((p) => p.id)} className="w-full max-w-md" />}
      />
    )
  }

  // ── Cartes du village ────────────────────────────────────────────────────
  /**
   * Un vivant de la grille posée : la carte de TargetGrid, trait pour trait.
   * La nuit, le dormeur voit la même grille que l'acteur, posée au lieu
   * d'être à toucher — sans les rôles qu'il connaît (complices d'un loup, vue
   * du fantôme), ni écharpe ni gorgées, que les cartes à toucher n'ont pas.
   */
  const restingCard = (p: LGPlayerView) => (
    <div
      key={p.id}
      className="flex min-h-[52px] items-center gap-1.5 rounded-xl border-2 border-coal bg-carton px-2.5 py-2 text-coal"
    >
      <span className="shrink-0 text-lg" aria-hidden><PlayerAvatarGlyph value={iconOf(p)} /></span>
      <span className="line-clamp-2 min-w-0 flex-1 break-words text-[15px] font-bold leading-tight">
        {p.name}
        {p.id === user.id && <span className="font-semibold text-coal/80"> {t('you')}</span>}
      </span>
    </div>
  )

  /** Une ligne du panneau « Le village », pour les phases sans grille. */
  const villageRow = (p: LGPlayerView) => {
    const RoleIcon = p.role ? ROLE_META[p.role].Icon : null
    return (
      <li
        key={p.id}
        className="flex min-h-[44px] min-w-0 items-center gap-2 border-t-2 border-dashed border-line/40 py-1 [&:nth-child(-n+2)]:border-t-0"
      >
        {p.alive ? (
          <span className="shrink-0 text-xl leading-none" aria-hidden><PlayerAvatarGlyph value={iconOf(p)} /></span>
        ) : (
          <Skull aria-hidden className="h-5 w-5 shrink-0" />
        )}
        <span className={cn('min-w-0 flex-1 truncate text-[15px] font-bold', !p.alive && 'text-ink/75 line-through')}>
          {p.name}
          {p.id === user.id && <span className="font-semibold"> {t('you')}</span>}
        </span>
        {view.mayorId === p.id && (
          <>
            <Medal aria-hidden className="h-5 w-5 shrink-0 text-amber-300" />
            <span className="sr-only">{t('mayorBadge', { genre: genreOf(p) })}</span>
          </>
        )}
        {/* Mon rôle est déjà en haut de l'écran. Masqué, rien n'en paraît chez
            mes complices non plus (un loup est le seul à voir des loups). Les
            rôles des morts sont publics. */}
        {p.role && RoleIcon && p.id !== user.id && (!hideRole || !p.alive) && (
          <>
            <RoleIcon className={cn('h-5 w-5 shrink-0', ROLE_META[p.role].color)} />
            <span className="sr-only">{roleName(p.role)}</span>
          </>
        )}
        {!isSoft && p.sips > 0 && (
          <span className="flex shrink-0 items-center gap-0.5 text-[15px] font-bold">
            <Beer aria-hidden className="h-4 w-4 text-amber-300" />
            {p.sips}
          </span>
        )}
      </li>
    )
  }

  /** Les vivants en cartes posées : la grille du dormeur, ou de l'acteur qui a déjà joué. */
  const restingVillage = (
    <div className="grid grid-cols-2 gap-2.5">{alive.map(restingCard)}</div>
  )

  /** Les morts, en une ligne, sous une grille qui ne montre que les vivants. */
  const deadLine =
    dead.length > 0 ? (
      <p className="flex items-start gap-2 text-[15px] font-semibold leading-snug">
        <Skull aria-hidden className="mt-px h-[18px] w-[18px] shrink-0" />
        {t('deadList', { names: dead.map((p) => p.name).join(', ') })}
      </p>
    ) : null

  /** Deux lignes réservées : une consigne courte ou longue pose la grille à la même hauteur. */
  const nightTitle = (icon: ReactNode, text: ReactNode) => (
    <p className="flex min-h-[60px] items-center justify-center gap-2.5 font-poster text-[30px] leading-[0.95] [@media(max-height:700px)]:min-h-0">
      {icon}
      <span className="min-w-0 text-balance">{text}</span>
    </p>
  )

  const roleIcon = (role: LGRole) => {
    const RoleIcon = ROLE_META[role].Icon
    return <RoleIcon className={cn('h-8 w-8 shrink-0', ROLE_META[role].color)} />
  }

  /** La marque du Corbeau, dite à toute la table. */
  const ravenNotice = (text: ReactNode) => (
    <Notice icon={Bird} className="font-semibold">
      {text}
    </Notice>
  )

  // Les cartes candidates SONT le village : le panneau du bas ne double pas
  // la grille au moment d'agir.
  const gridShown =
    view.phase === 'mayor-election' ||
    isNight ||
    isVotePhase ||
    iAmHunter ||
    (isDebate && speaking !== null)

  // ── Barre du bas : l'action du moment, sous le pouce ─────────────────────
  /** Valider, la cible nommée sur le bouton ; annuler n'apparaît qu'avec une cible. */
  const pickBar = (variant: 'primary' | 'danger' | 'night', label: string, onConfirm: () => Promise<void>) => (
    <div className="flex gap-2">
      {pick && (
        <Button variant="quiet" size="gameLg" className="shrink-0 px-4" disabled={busy} onClick={() => setPick(null)}>
          {tc('cancel')}
        </Button>
      )}
      <Button
        // La nuit, pas de rouge ni de jaune : un bouton qui s'allume
        // désignerait l'acteur aux voisins. Le bleu de la rangée du dormeur.
        variant={variant === 'night' || !pick ? 'quiet' : variant}
        size="gameLg"
        className={cn(
          'min-w-0 flex-1',
          variant === 'night' ? cn(NIGHT_ROW, 'hover:bg-sheet disabled:opacity-100') : !pick && EMPTY_SLOT
        )}
        disabled={!pick || busy}
        onClick={() => void onConfirm()}
      >
        {sending && <Loader2 aria-hidden className="mr-2 h-5 w-5 shrink-0 animate-spin" />}
        <span className="truncate">{label}</span>
      </Button>
    </div>
  )

  let barStatus: ReactNode = null
  let barActions: ReactNode = null
  if (view.phase === 'mayor-election') {
    const n = alive.filter((p) => view.hasVotedMayor[p.id]).length
    barStatus = view.myMayorVote
      ? t('votedStatus', { n, total: alive.length })
      : t('votedCount', { n, total: alive.length })
    if (me?.alive && !view.myMayorVote) {
      barActions = pickBar('primary', pick ? t('mayorElect', { name: nameOf(pick) }) : t('pickPlayer'), () =>
        confirmPick({ action: 'mayor-vote' })
      )
    }
  } else if (isNight) {
    // La même ligne sur tous les téléphones, acteur ou dormeur.
    barStatus = t('sleepHint')
    if (iAmActingGuard && !view.guardProtectedId) {
      barActions = pickBar('night', pick ? t('guardConfirm', { name: nameOf(pick) }) : t('pickPlayer'), () =>
        confirmPick({ action: 'guard-protect' })
      )
    } else if (iAmActingRaven && !view.ravenTargetId) {
      barActions = pickBar('night', pick ? t('ravenConfirm', { name: nameOf(pick) }) : t('pickPlayer'), () =>
        confirmPick({ action: 'raven-mark' })
      )
    } else if (iAmActingSeer && !myPeek) {
      barActions = pickBar('night', pick ? t('seerConfirm', { name: nameOf(pick) }) : t('pickPlayer'), () =>
        confirmPick({ action: 'seer-peek' })
      )
    } else if (iAmActingWitch && !view.witchActed) {
      const ready = witchChoice === 'kill' ? Boolean(pick) : witchChoice !== null
      const label =
        witchChoice === 'save'
          ? t('witchSaveConfirm', { name: nameOf(view.nightVictimId) })
          : witchChoice === 'kill'
            ? pick
              ? t('witchKillConfirm', { name: nameOf(pick) })
              : t('pickPlayer')
            : witchChoice === 'none'
              ? t('witchNone')
              : t('witchPick')
      const confirmWitch = async () => {
        if (witchChoice === 'kill') {
          await confirmPick({ action: 'witch', witchAction: 'kill' })
          return
        }
        if (!witchChoice) return
        await sendAction({ action: 'witch', witchAction: witchChoice })
      }
      barActions = (
        <Button
          variant="quiet"
          size="gameLg"
          className={cn('w-full hover:bg-sheet disabled:opacity-100', NIGHT_ROW)}
          disabled={!ready || busy}
          onClick={() => void confirmWitch()}
        >
          {busy && <Loader2 aria-hidden className="mr-2 h-5 w-5 shrink-0 animate-spin" />}
          <span className="truncate">{label}</span>
        </Button>
      )
    }
    // Rien à valider (dormeur, loup qui vote d'un toucher, acteur qui a
    // joué) : une rangée inerte de la même hauteur. Une barre basse face à
    // une barre à boutons désignait l'acteur au voisin, comme la grille.
    if (!barActions) {
      barActions = (
        <div
          aria-hidden
          className={cn('flex h-14 w-full items-center justify-center rounded-2xl border-2', NIGHT_ROW)}
        >
          <Moon className="h-6 w-6" />
        </div>
      )
    }
  } else if (iAmHunter) {
    barActions = pickBar('danger', pick ? t('hunterConfirm', { name: nameOf(pick) }) : t('pickPlayer'), () =>
      confirmPick({ action: 'hunter-shot' })
    )
  } else if (isDebate) {
    const skipped = view.debateSkips.includes(user.id)
    const counts = { n: view.debateSkips.length, total: alive.length }
    // La parole et le passage au vote, sous le même pouce ; la grille de
    // cibles ouverte, il ne reste qu'à choisir ou à renoncer.
    const speakRow = !me?.alive ? null : speakMode ? (
      <Button variant="quiet" size="game" className="w-full" onClick={() => setSpeakMode(null)}>
        {t('speakCancel')}
      </Button>
    ) : (
      <div className="grid grid-cols-2 gap-2">
        <Button variant="quiet" size="game" className="min-w-0 px-2" onClick={() => setSpeakMode('suspect')} disabled={!canSpeak}>
          <Megaphone aria-hidden className="mr-2 h-5 w-5 shrink-0" />
          <span className="truncate">{t('speakAccuse')}</span>
        </Button>
        <Button variant="quiet" size="game" className="min-w-0 px-2" onClick={() => setSpeakMode('ally')} disabled={!canSpeak}>
          <Handshake aria-hidden className="mr-2 h-5 w-5 shrink-0" />
          <span className="truncate">{t('speakAlly')}</span>
        </Button>
      </div>
    )
    if (me?.alive && !skipped) {
      barActions = (
        <div className="space-y-2">
          {speakRow}
          <Button
            variant="primary"
            size="gameLg"
            className="w-full"
            disabled={busy}
            onClick={() => void sendAction({ action: 'debate-skip' })}
          >
            {t('skipToVote', counts)}
          </Button>
        </div>
      )
    } else {
      barStatus = t('skipWaiting', counts)
      barActions = speakRow
    }
  } else if (isVotePhase) {
    const n = alive.filter((p) => view.hasVoted[p.id]).length
    barStatus = view.myVote
      ? t('votedStatus', { n, total: alive.length })
      : t('votedCount', { n, total: alive.length })
    if (me?.alive && !view.myVote) {
      barActions = pickBar('danger', pick ? t('lynch', { name: nameOf(pick) }) : t('pickSuspect'), () =>
        confirmPick({ action: 'day-vote' })
      )
    }
  }
  const barShown = view.phase === 'mayor-election' || isNight || iAmHunter || isDebate || isVotePhase
  // Un coup refusé se dit sous le pouce, là où il est parti : en haut de
  // page, il tombait hors de l'écran sous une grille défilée.
  if (barShown && actionError) {
    barStatus = <span className="font-semibold text-red-300">{actionError}</span>
  }

  // Repère de manche : « Nuit 2 » / « Jour 2 » (la manche 0 est la veillée :
  // rôles et élection du maire, la phase suffit).
  const roundLabel =
    view.round >= 1 ? (
      <span className="flex items-center gap-1.5">
        {isNight ? (
          <Moon aria-hidden className="h-4 w-4 shrink-0 text-sky-300" />
        ) : (
          <Sun aria-hidden className="h-4 w-4 shrink-0 text-amber-300" />
        )}
        {isNight ? t('roundNight', { n: view.round }) : t('roundDay', { n: view.round })}
      </span>
    ) : undefined

  /** « a voté » sur une carte, coche comprise : l'état ne tient pas qu'au texte gris. */
  const votedMark = (
    <span className="inline-flex items-center gap-1">
      <Check aria-hidden className="h-3.5 w-3.5 shrink-0" />
      {t('hasVotedMeta')}
    </span>
  )

  /** Méta d'une carte de vote : accusations du débat, marque du Corbeau, a voté. */
  const voteMeta = (p: { id: string; name: string; isBot: boolean }) => {
    const parts: ReactNode[] = []
    const accused = accusations.get(p.id) ?? 0
    if (accused > 0) {
      parts.push(
        <span key="accused" className="whitespace-nowrap">
          {t('accusedTimes', { count: accused })}
        </span>
      )
    }
    if (view.ravenTargetId === p.id && view.phase === 'day-vote') {
      parts.push(
        <span key="raven" className="inline-flex items-center gap-0.5 font-bold text-red-300">
          <Bird aria-hidden className="h-3.5 w-3.5 shrink-0" />
          <span aria-hidden>+2</span>
          <span className="sr-only">{t('ravenMarkBadge', { genre: genreOf(p) })}</span>
        </span>
      )
    }
    if (view.hasVoted[p.id]) {
      parts.push(<span key="voted">{votedMark}</span>)
    }
    return parts.length > 0 ? <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">{parts}</span> : null
  }

  const voteCandidates = alive.filter((p) => !view.revoteCandidates || view.revoteCandidates.includes(p.id))

  // Le verdict du dernier vote : en tête la nuit qui le suit, en rappel ensuite.
  const lastVote = view.lastVoteResult && !isVotePhase ? view.lastVoteResult : null
  const lastVoteTitle = !lastVote
    ? null
    : lastVote.eliminatedId
      ? t('lynchTitle', { name: nameOf(lastVote.eliminatedId), genre: genreOfPlayer(lastVote.eliminatedId) })
      : t('voteTieBanner')
  const lastVoteRole = lastVote?.role ? t('roleWas', { role: roleName(lastVote.role) }) : null
  const mayorLine =
    view.mayorId && view.phase !== 'mayor-election'
      ? view.mayorId === user.id
        ? t('youAreMayor')
        : t('mayorBanner', { name: nameOf(view.mayorId), genre: genreOfPlayer(view.mayorId) })
      : null

  // ── Partie en cours ──────────────────────────────────────────────────────
  return (
    <>
    <div
      className={cn(
        'flex flex-1 flex-col gap-3 p-3 text-ink sm:mx-auto sm:w-full sm:max-w-lg',
        barShown ? onlineActionBarPadding(barActions && (barStatus || isDebate) ? 'tall' : 'default') : 'pb-6'
      )}
    >
      <PhaseHeader
        round={roundLabel}
        phase={t(phaseDisplay.labelKey)}
        endsAt={phaseDisplay.countdown ? view.phaseEndsAt : null}
        total={totalPhaseMs}
        dangerMs={10_000}
        right={
          <>
            {myRole === 'loup' && (
              <HeaderToggle
                label={wolfUnread && !showWolfChat ? t('wolfChatUnread') : t('wolfChatTitle')}
                active={showWolfChat}
                tone="red"
                dot={wolfUnread && !showWolfChat}
                onClick={() => setShowWolfChat((v) => !v)}
              >
                <WolfIcon className="h-6 w-6" />
              </HeaderToggle>
            )}
            {isDayChatPhase && (
              <HeaderToggle label={t('dayChatTitle')} active={showDayChat} onClick={() => setShowDayChat((v) => !v)}>
                <MessageCircle aria-hidden className="h-5 w-5" />
              </HeaderToggle>
            )}
            <HeaderToggle label={t('legend.title')} active={showLegend} onClick={() => setShowLegend((v) => !v)}>
              <BookOpen aria-hidden className="h-5 w-5" />
            </HeaderToggle>
          </>
        }
      />

      {/* Coup refusé (mauvaise phase, pas ton rôle, expulsion…) — 3 s ; dans
          la barre du bas quand elle est montée. */}
      {actionError && !barShown && (
        <Notice tone="error" role="alert">
          {actionError}
        </Notice>
      )}

      {/* Légende des rôles (repliable), avec le tutoriel : un bouton d'aide
          de moins dans le bandeau, qui laisse la place au nom de la phase. */}
      <AnimatePresence>
        {showLegend && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-poster text-[28px] leading-none text-pop">{t('legend.title')}</p>
                <span className="flex items-center gap-1.5">
                  <TutorialReopenButton onClick={tutorial.reopen} className="h-11 w-11" />
                  <button
                    type="button"
                    onClick={() => setShowLegend(false)}
                    className="flex h-11 w-11 items-center justify-center rounded-xl transition-colors hover:bg-gold/40"
                    aria-label={t('legend.close')}
                  >
                    <X aria-hidden className="h-6 w-6" />
                  </button>
                </span>
              </div>
              <ul className="mt-1">
                {LEGEND_ROLES.map((role) => {
                  const RoleIcon = ROLE_META[role].Icon
                  return (
                    <li
                      key={role}
                      className="flex items-start gap-3 border-t-2 border-dashed border-line/40 py-2.5 first:border-t-0"
                    >
                      <RoleIcon aria-hidden className={cn('h-8 w-8 shrink-0', ROLE_META[role].color)} />
                      <span className="min-w-0">
                        <span className="block font-poster text-[24px] leading-none">{roleName(role)}</span>
                        <span className="mt-1 block text-pretty text-[15px] font-medium leading-snug">
                          {t(`roles.${role}.desc`)}
                        </span>
                      </span>
                    </li>
                  )
                })}
              </ul>
              <p className="border-t-2 border-dashed border-line/40 pt-2.5 text-pretty text-[15px] font-medium leading-snug">
                {t('legend.hint')}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Chat privé des loups (loups uniquement, repliable). Monté replié la
          nuit des loups : la pastille du bandeau signale la meute qui parle. */}
      {myRole === 'loup' && (
        <GameChatPanel
          open={showWolfChat}
          poll={view.phase === 'night-wolves' && Boolean(me?.alive)}
          scope="wolves"
          title={t('wolfChatTitle')}
          tone="red"
          onUnreadChange={setWolfUnread}
        />
      )}

      {/* Chat du village (phases de jour, repliable) — fantômes en lecture
          seule : leur vue omnisciente ne doit pas fuiter dans le débat. */}
      {isDayChatPhase && (
        <GameChatPanel
          open={showDayChat}
          scope="room"
          title={t('dayChatTitle')}
          tone="gold"
          canWrite={!view.ghost}
        />
      )}

      {/* Fantôme */}
      {view.ghost && (
        <Notice tone="plain" icon={Ghost} className="font-semibold">
          {t('ghostBanner')}
        </Notice>
      )}

      {/* Mon rôle, hors révélation : une bande de 60 px (mini-carte, nom,
          détails, œil) au lieu d'une carte de 120 px figée toute la partie —
          c'est elle qui repoussait les actions sous la zone du pouce. Masquée :
          le dos de carte, rien du rôle dans le DOM. */}
      {myRole && view.phase !== 'reveal-role' && (
        <div className="rounded-[18px] border-[2.5px] border-line bg-sheet p-2">
          <div className="flex items-center gap-2.5">
            {hideRole ? (
              <PlayingCardBack className="h-11 w-8 shrink-0" />
            ) : (
              <PlayingCard
                suit={lgTeamOf(myRole) === 'loups' ? 'spade' : 'heart'}
                corners={false}
                className="flex h-11 w-8 shrink-0 items-center justify-center"
              >
                {(() => {
                  const RoleIcon = ROLE_META[myRole].Icon
                  return <RoleIcon aria-hidden className={cn('h-5 w-5', ROLE_META[myRole].ink)} />
                })()}
              </PlayingCard>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold leading-tight">{t('yourRole')}</p>
              {/* À l'encre pour tous les rôles : un nom rouge vif se repère de
                  loin sur le téléphone d'un loup. */}
              <p className="truncate font-poster text-[24px] leading-[1.05]">
                {hideRole ? t('roleHidden') : roleName(myRole)}
              </p>
            </div>
            {!hideRole && (
              <button
                type="button"
                onClick={() => setShowRoleDetails((v) => !v)}
                aria-expanded={showRoleDetails}
                aria-label={t('roleDetails')}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-gold/40"
              >
                <ChevronDown
                  aria-hidden
                  className={cn('h-6 w-6 transition-transform', showRoleDetails && 'rotate-180')}
                />
              </button>
            )}
            <button
              type="button"
              onClick={() => setHideRole((v) => !v)}
              aria-label={hideRole ? t('showRole') : t('hideRole')}
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border-2 border-line bg-sheet px-2.5 font-poster text-[20px] leading-none transition-colors hover:bg-gold/40"
            >
              {hideRole ? <Eye aria-hidden className="h-5 w-5" /> : <EyeOff aria-hidden className="h-5 w-5" />}
              {hideRole ? t('showRoleShort') : t('hideRoleShort')}
            </button>
          </div>
          {!hideRole && showRoleDetails && (
            <div className="mt-2 space-y-1 border-t-2 border-dashed border-line/40 px-1 pb-1 pt-2 text-[15px] font-medium leading-snug">
              <p>{t(`roles.${myRole}.desc`)}</p>
              {myRole === 'loup' && accompliceNames && (
                <p className="font-bold">{t('accomplices', { names: accompliceNames })}</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Le verdict du vote, seul à s'annoncer ici : la nuit tombe juste après. */}
      {isNight && lastVoteTitle && (
        <p className="flex flex-wrap items-baseline justify-center gap-x-2.5 gap-y-1 text-center">
          <span className="text-balance break-words font-poster text-[30px] leading-[0.95] text-red-300">{lastVoteTitle}</span>
          {lastVoteRole && <span className="text-base font-bold">{lastVoteRole}</span>}
        </p>
      )}

      {/* ── Centre par phase ─────────────────────────────────────────────── */}
      <AnimatePresence mode="wait">
        <motion.div
          key={phaseDisplay.screenKey}
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="space-y-3"
        >
          {view.phase === 'reveal-role' && (
            <>
              <div className="text-center">
                <p className={PROMPT}>{t('revealPrompt')}</p>
                <p className="mt-1.5 text-base font-medium">{t('revealHint')}</p>
              </div>
              {/* La carte entière, le temps de la mémoriser — masquable comme la
                  bande : hideRole survit à la revanche, et un rôle masqué ne
                  doit pas réapparaître en grand sous les yeux du voisin. */}
              {myRole && (
                <div className="mx-auto w-full max-w-[21rem] space-y-3">
                  {hideRole ? (
                    <PlayingCardBack className="min-h-[19rem] rounded-[22px] border-[3px]" />
                  ) : (
                    <PlayingCard
                      suit={lgTeamOf(myRole) === 'loups' ? 'spade' : 'heart'}
                      rank="A"
                      className="flex min-h-[19rem] flex-col items-center justify-center rounded-[22px] border-[3px] px-7 py-6 text-center"
                    >
                      {(() => {
                        const RoleIcon = ROLE_META[myRole].Icon
                        return <RoleIcon aria-hidden className={cn('h-24 w-24', ROLE_META[myRole].ink)} />
                      })()}
                      <p className="mt-3 text-[15px] font-bold">{t('yourRole')}</p>
                      <p className={cn('text-balance font-poster text-[56px] leading-[0.95]', ROLE_META[myRole].ink)}>
                        {roleName(myRole)}
                      </p>
                      <p className="mt-2 text-balance text-[17px] font-medium leading-snug">{t(`roles.${myRole}.desc`)}</p>
                      {myRole === 'loup' && accompliceNames && (
                        <p className="mt-2 text-balance text-[17px] font-bold leading-snug text-suit-red">
                          {t('accomplices', { names: accompliceNames })}
                        </p>
                      )}
                    </PlayingCard>
                  )}
                  <Button variant="quiet" size="game" className="w-full" onClick={() => setHideRole((v) => !v)}>
                    {hideRole ? (
                      <Eye aria-hidden className="mr-2 h-5 w-5" />
                    ) : (
                      <EyeOff aria-hidden className="mr-2 h-5 w-5" />
                    )}
                    {hideRole ? t('showRole') : t('hideRole')}
                  </Button>
                </div>
              )}
            </>
          )}

          {view.phase === 'mayor-election' && (
            <div className="space-y-3">
              <p className={PROMPT}>
                {!me?.alive ? t('spectatorVote') : view.myMayorVote ? t('mayorVoted') : t('mayorTitle')}
              </p>
              {me?.alive && !view.myMayorVote && (
                <p className="text-center text-base font-medium leading-snug">{t('mayorNote')}</p>
              )}
              <Targets
                mode="select"
                players={alive}
                iconOf={iconOf}
                selectedId={pick}
                onSelect={setPick}
                chosenId={view.myMayorVote ?? null}
                disabled={!me?.alive || Boolean(view.myMayorVote) || busy}
                pendingId={sending}
                meta={(p) => (view.hasVotedMayor[p.id] ? votedMark : null)}
                youLabel={t('you')}
                selfId={user.id}
              />
              {deadLine}
            </div>
          )}

          {/* NUIT : même cadre, même grille pour tous — à toucher pour
              l'acteur, posée pour le dormeur et pour l'acteur qui a joué. */}
          {isNight &&
            (iAmActingGuard ? (
              <div className={NIGHT_PANEL}>
                {nightTitle(
                  roleIcon('salvateur'),
                  view.guardProtectedId ? t('guardDone', { name: nameOf(view.guardProtectedId) }) : t('guardPrompt')
                )}
                {view.guardProtectedId ? (
                  restingVillage
                ) : (
                  <>
                    <Targets
                      mode="select"
                      players={alive}
                      iconOf={iconOf}
                      selectedId={pick}
                      onSelect={setPick}
                      disabled={busy}
                      pendingId={sending}
                      excludeIds={view.guardLastProtectedId ? [view.guardLastProtectedId] : []}
                      youLabel={t('you')}
                      selfId={user.id}
                    />
                    {view.guardLastProtectedId && (
                      <p className="flex items-start gap-2 text-[15px] font-semibold leading-snug">
                        <Ban aria-hidden className="mt-px h-[18px] w-[18px] shrink-0" />
                        {t('guardForbidden', {
                          name: nameOf(view.guardLastProtectedId),
                          genre: genreOfPlayer(view.guardLastProtectedId),
                        })}
                      </p>
                    )}
                  </>
                )}
                {deadLine}
              </div>
            ) : iAmActingRaven ? (
              <div className={NIGHT_PANEL}>
                {nightTitle(
                  roleIcon('corbeau'),
                  view.ravenTargetId ? t('ravenDone', { name: nameOf(view.ravenTargetId) }) : t('ravenPrompt')
                )}
                {view.ravenTargetId ? (
                  restingVillage
                ) : (
                  <Targets
                    mode="select"
                    players={alive.filter((p) => p.id !== user.id)}
                    iconOf={iconOf}
                    selectedId={pick}
                    onSelect={setPick}
                    disabled={busy}
                    pendingId={sending}
                    youLabel={t('you')}
                    selfId={user.id}
                  />
                )}
                {deadLine}
              </div>
            ) : iAmActingSeer ? (
              <div className={NIGHT_PANEL}>
                {nightTitle(roleIcon('voyante'), myPeek ? t('seerDone') : t('seerPrompt'))}
                {myPeek ? (
                  <>
                    {/* Encadré neutre : un violet vif désignait la voyante aux voisins. */}
                    <p className="text-balance rounded-2xl border-2 border-coal bg-carton px-3 py-2.5 text-center font-poster text-[26px] leading-[0.95] text-coal">
                      {t('seerResult', {
                        name: nameOf(myPeek.targetId),
                        team: myPeek.team === 'loups' ? t('teamLoups') : t('teamVillage'),
                      })}
                    </p>
                    {restingVillage}
                  </>
                ) : (
                  <Targets
                    mode="select"
                    players={alive.filter((p) => p.id !== user.id)}
                    iconOf={iconOf}
                    selectedId={pick}
                    onSelect={setPick}
                    disabled={busy}
                    pendingId={sending}
                    youLabel={t('you')}
                    selfId={user.id}
                  />
                )}
                {deadLine}
              </div>
            ) : iAmActingWolf ? (
              <div className={NIGHT_PANEL}>
                {nightTitle(roleIcon('loup'), t('wolfPrompt'))}
                <div className="text-center text-[15px] font-semibold leading-snug">
                  {accompliceNames && <p>{t('accomplices', { names: accompliceNames })}</p>}
                  <p>{t('wolfHint')}</p>
                </div>
                {/* Modifiable jusqu'à la fin de la phase : un toucher suffit. */}
                <Targets
                  players={alive.filter((p) => p.role !== 'loup')}
                  iconOf={iconOf}
                  onPick={(id) => void sendOnCard({ action: 'wolf-vote' }, id)}
                  disabled={busy}
                  pendingId={sending}
                  chosenId={view.wolfVotes?.[user.id] ?? null}
                  youLabel={t('you')}
                  selfId={user.id}
                />
                {view.wolfVotes && Object.keys(view.wolfVotes).length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[15px] font-bold">{t('wolfPack')}</p>
                    <ul className="flex flex-wrap gap-1.5">
                      {Object.entries(view.wolfVotes).map(([wolf, target]) => (
                        <li
                          key={wolf}
                          className="flex max-w-full items-center gap-1.5 rounded-full border-2 border-coal bg-carton px-3 py-1 text-[15px] font-semibold text-coal"
                        >
                          <span className="min-w-0 truncate">{nameOf(wolf)}</span>
                          <ArrowRight aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2.6} />
                          <span className="min-w-0 truncate">{nameOf(target)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {deadLine}
              </div>
            ) : iAmActingWitch ? (
              <div className={NIGHT_PANEL}>
                {nightTitle(
                  roleIcon('sorciere'),
                  view.nightVictimId
                    ? t('witchVictim', { name: nameOf(view.nightVictimId) })
                    : t('witchNoVictim')
                )}
                {view.witchActed ? (
                  <>
                    <p className="text-center text-base font-semibold leading-snug">{t('witchDone')}</p>
                    {restingVillage}
                  </>
                ) : (
                  <>
                    {/* Choisir sa potion ici, la boire dans la barre du bas. */}
                    <div role="group" aria-label={t('witchChoicesAria')} className="grid grid-cols-2 gap-2">
                      {(
                        [
                          view.witchPotions?.save && view.nightVictimId
                            ? {
                                id: 'save' as const,
                                icon: <Heart aria-hidden className="h-5 w-5 shrink-0 text-emerald-700" />,
                                label: t('witchSave', { name: nameOf(view.nightVictimId) }),
                              }
                            : null,
                          view.witchPotions?.kill
                            ? {
                                id: 'kill' as const,
                                icon: <Skull aria-hidden className="h-5 w-5 shrink-0 text-suit-red" />,
                                label: t('witchKill'),
                              }
                            : null,
                          {
                            id: 'none' as const,
                            icon: <Moon aria-hidden className="h-5 w-5 shrink-0 text-chip-blue" />,
                            label: t('witchNone'),
                          },
                        ].filter((o) => o !== null) as { id: WitchChoice; icon: ReactNode; label: string }[]
                      ).map((option) => {
                        const selected = witchChoice === option.id
                        return (
                          <button
                            key={option.id}
                            type="button"
                            aria-pressed={selected}
                            disabled={busy}
                            onClick={() => {
                              setWitchChoice(selected ? null : option.id)
                              setPick(null)
                            }}
                            className={cn(
                              'flex min-h-[52px] w-full items-center gap-2 rounded-xl border-2 border-coal px-2.5 py-2 text-left text-base font-bold leading-tight text-coal transition-colors',
                              selected ? 'bg-gold' : 'bg-carton hover:bg-cream',
                              (option.id === 'save' || !view.witchPotions?.kill) && 'col-span-2'
                            )}
                          >
                            {selected ? <Check aria-hidden className="h-5 w-5 shrink-0" strokeWidth={3.5} /> : option.icon}
                            <span className="min-w-0 flex-1">{option.label}</span>
                          </button>
                        )
                      })}
                    </div>
                    {witchChoice === 'kill' ? (
                      <>
                        <p className="text-center font-poster text-[26px] leading-[0.95]">{t('witchKillPrompt')}</p>
                        {/* Carte jaune, comme toute cible de nuit : un rouge désignerait la sorcière. */}
                        <Targets
                          mode="select"
                          players={alive.filter((p) => p.id !== user.id)}
                          iconOf={iconOf}
                          selectedId={pick}
                          onSelect={setPick}
                          disabled={busy}
                          pendingId={sending}
                          youLabel={t('you')}
                          selfId={user.id}
                        />
                      </>
                    ) : (
                      // Le village posé, comme chez le dormeur : sans lui, des
                      // potions seules face à une grille de cartes désignaient
                      // la sorcière.
                      restingVillage
                    )}
                  </>
                )}
                {deadLine}
              </div>
            ) : (
              /* Écran de sommeil — IDENTIQUE pour tous les non-acteurs. */
              <div className={NIGHT_PANEL}>
                {nightTitle(
                  <Moon aria-hidden className="h-8 w-8 shrink-0" />,
                  t('sleep')
                )}
                {restingVillage}
                {deadLine}
              </div>
            ))}

          {view.phase === 'dawn' && (
            <>
              {view.lastNightDeaths.length === 0 ? (
                <p className="text-balance rounded-[22px] border-[3px] border-coal bg-emerald-600 px-4 py-7 text-center font-poster text-[48px] leading-[0.92] text-cream">
                  {t('dawnNobody')}
                </p>
              ) : (
                <ul className="rounded-[22px] border-[3px] border-coal bg-coal px-4 text-center text-cream">
                  {view.lastNightDeaths.map((d) => {
                    const RoleIcon = ROLE_META[d.role].Icon
                    return (
                      <li key={d.playerId} className="border-t-2 border-dashed border-cream/40 py-6 first:border-t-0">
                        <p
                          className={cn(
                            'text-balance break-words font-poster',
                            view.lastNightDeaths.length > 1 ? 'text-[42px]' : 'text-[56px]',
                            'leading-[0.92]'
                          )}
                        >
                          {t('deathTitle', { name: nameOf(d.playerId), genre: genreOfPlayer(d.playerId) })}
                        </p>
                        <p className="mt-3 flex items-center justify-center gap-2 font-poster text-[28px] leading-none text-gold">
                          <RoleIcon aria-hidden className="h-7 w-7 shrink-0" />
                          {t('roleWas', { role: roleName(d.role) })}
                        </p>
                        {!isSoft && (
                          <p className="mt-2 text-[17px] font-semibold">{`+${tc('sipsCount', { count: LG_SIPS_DEATH })}`}</p>
                        )}
                      </li>
                    )
                  })}
                </ul>
              )}
              {view.ravenTargetId &&
                ravenNotice(
                  t('ravenMarkBanner', { name: nameOf(view.ravenTargetId), genre: genreOfPlayer(view.ravenTargetId) })
                )}
              {view.elderAttackedRound === view.round && (
                <Notice tone="plain" icon={Hourglass} className="font-semibold">
                  {t('elderAttackedBanner')}
                </Notice>
              )}
            </>
          )}

          {/* LE moment dramatique de la partie : l'écran entier en rouge, la
              cible qui bat, sting sonore + vibration (effet plus haut). */}
          {view.phase === 'hunter-shot' && (
            <motion.div
              initial={reducedMotion ? false : { scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={reducedMotion ? undefined : { duration: 0.25 }}
              className="space-y-4 rounded-[22px] border-[3px] border-coal bg-suit-red p-4 text-cream"
            >
              <div className="py-1 text-center">
                <motion.span
                  aria-hidden
                  className="inline-flex"
                  animate={reducedMotion ? undefined : { scale: [1, 1.15, 1] }}
                  transition={reducedMotion ? undefined : { repeat: Infinity, duration: 1.1 }}
                >
                  <Target className="h-14 w-14" strokeWidth={2.25} />
                </motion.span>
                <p className="mt-2 text-balance break-words font-poster text-[44px] leading-[0.92]">
                  {iAmHunter
                    ? t('hunterPrompt')
                    : t('hunterWaiting', { name: nameOf(view.pendingHunterId), genre: genreOfPlayer(view.pendingHunterId) })}
                </p>
              </div>
              {iAmHunter && (
                <Targets
                  mode="select"
                  tone="danger"
                  players={alive}
                  iconOf={iconOf}
                  selectedId={pick}
                  onSelect={setPick}
                  disabled={busy}
                  pendingId={sending}
                  youLabel={t('you')}
                  selfId={user.id}
                />
              )}
            </motion.div>
          )}

          {isDebate && (
            <div className="space-y-3">
              <div className="text-center">
                <p className={cn(PROMPT, 'break-words')}>
                  {speaking === 'suspect'
                    ? t('speakPickAccuse')
                    : speaking === 'ally'
                      ? t('speakPickAlly')
                      : speaking === 'answer'
                        ? t('askedBy', { name: nameOf(askedById) })
                        : t('debatePrompt')}
                </p>
                {!speaking && (
                  <p className="mt-1.5 text-pretty text-[15px] font-medium leading-snug [@media(max-height:700px)]:hidden">
                    {t('debateHint')}
                  </p>
                )}
              </div>
              {/* Désigner quelqu'un passe devant le fil : à douze joueurs, la
                  grille posée dessous tombait sous la barre. */}
              {speaking && (
                <Targets
                  fades
                  players={alive.filter((p) => p.id !== user.id)}
                  iconOf={iconOf}
                  onPick={(id) => speak(speaking === 'ally' ? 'ally' : 'suspect', id)}
                  disabled={!canSpeak}
                  pendingId={sending}
                  tone={speaking === 'ally' ? 'gold' : 'danger'}
                  youLabel={t('you')}
                  selfId={user.id}
                />
              )}
              {view.ravenTargetId &&
                ravenNotice(
                  t('ravenMarkBanner', { name: nameOf(view.ravenTargetId), genre: genreOfPlayer(view.ravenTargetId) })
                )}
              <DebateFeed
                speeches={view.debateSpeech}
                round={view.round}
                players={view.players}
                iconOf={iconOf}
                meId={user.id}
                variant="phone"
              />
              {me?.alive && !speakMode && (
                <>
                  {lastAccuserId && (
                    <Button
                      variant="quiet"
                      size="game"
                      className="w-full bg-gold text-coal hover:bg-gold-strong"
                      onClick={() => speak('defend', lastAccuserId)}
                      disabled={!canSpeak}
                    >
                      <Shield aria-hidden className="mr-2 h-5 w-5 shrink-0" />
                      <span className="truncate">{t('speakDefendAgainst', { name: nameOf(lastAccuserId) })}</span>
                    </Button>
                  )}
                  <p className="text-center text-[15px] font-medium">
                    {t('speechLeft', { n: speechLeft, max: LG_SPEECH_CAP })}
                  </p>
                </>
              )}
            </div>
          )}

          {isVotePhase && (
            <div className="space-y-3">
              <p className={PROMPT}>
                {!me?.alive
                  ? t('spectatorVote')
                  : view.myVote
                    ? t('voted')
                    : view.phase === 'day-revote'
                      ? t('revotePrompt')
                      : t('votePrompt')}
              </p>
              {/* Le +2 du Corbeau ne vaut que pour le PREMIER vote du jour :
                  au revote, le dire noir sur blanc évite la confusion. */}
              {view.phase === 'day-revote' && view.ravenTargetId && ravenNotice(t('ravenRevoteNotice'))}
              {/* Le débat reste à portée pendant le vote : on vote en se
                  souvenant de qui a accusé qui. */}
              {roundSpeech.length > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowDebateReview((v) => !v)}
                    aria-expanded={showDebateReview}
                    className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-2xl border-2 border-line bg-sheet px-3.5 font-poster text-[22px] leading-none transition-colors hover:bg-gold/40"
                  >
                    <span className="flex items-center gap-2">
                      <MessageCircle aria-hidden className="h-5 w-5 shrink-0" />
                      {t('reviewDebate')}
                    </span>
                    <ChevronDown
                      aria-hidden
                      className={cn('h-5 w-5 shrink-0 transition-transform', showDebateReview && 'rotate-180')}
                    />
                  </button>
                  {showDebateReview && (
                    <div className="mt-2">
                      <DebateFeed
                        speeches={view.debateSpeech}
                        round={view.round}
                        players={view.players}
                        iconOf={iconOf}
                        meId={user.id}
                        variant="phone"
                      />
                    </div>
                  )}
                </div>
              )}
              <Targets
                mode="select"
                tone="danger"
                players={voteCandidates}
                iconOf={iconOf}
                selectedId={pick}
                onSelect={setPick}
                chosenId={view.myVote ?? null}
                disabled={!me?.alive || Boolean(view.myVote) || busy}
                excludeIds={[user.id]}
                pendingId={sending}
                meta={voteMeta}
                youLabel={t('you')}
                selfId={user.id}
              />
              {deadLine}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Le village, une ligne par joueur. Absent quand une grille de cibles le
          montre déjà. */}
      {!gridShown && (
        <div className="rounded-[18px] border-[2.5px] border-line bg-sheet px-4 pb-2 pt-3.5">
          <p className="font-poster text-[28px] leading-none text-pop">
            {t('village', { alive: alive.length, total: view.players.length })}
          </p>
          <ul className="mt-1.5 grid grid-cols-2 gap-x-4">{view.players.map(villageRow)}</ul>
        </div>
      )}

      {/* Rappels : le dernier vote et l'écharpe, après l'action du moment. */}
      {(mayorLine || (!isNight && lastVoteTitle)) && (
        <ul className="space-y-1.5 px-1 text-[15px] font-semibold leading-snug">
          {!isNight && lastVoteTitle && (
            <li className="flex items-start gap-2">
              <Scale aria-hidden className="mt-px h-[18px] w-[18px] shrink-0" />
              <span className="min-w-0">{[lastVoteTitle, lastVoteRole].filter(Boolean).join('. ')}</span>
            </li>
          )}
          {mayorLine && (
            <li className="flex items-start gap-2">
              <Medal aria-hidden className="mt-px h-[18px] w-[18px] shrink-0 text-amber-300" />
              <span className="min-w-0">{mayorLine}</span>
            </li>
          )}
        </ul>
      )}
    </div>
    {/* Hors de la colonne animée : un ancêtre transformé (framer-motion)
        décrocherait la barre fixe du bas de l'écran. Montée toute la phase,
        pour que sa ligne d'état s'annonce quand elle change. */}
    {barShown && (
      <OnlineActionBar status={barStatus} maxWidthClass="max-w-lg">
        {barActions}
      </OnlineActionBar>
    )}
    <AnimatePresence>
      {tutorial.open && <GameTutorialModal gameId="loup-garou" onClose={tutorial.close} />}
    </AnimatePresence>
    </>
  )
}
