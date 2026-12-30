"use client"

import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import {
  ChevronDown,
  ChevronsDown,
  Crown,
  Flag,
  Layers,
  Loader2,
  Medal,
  SkipForward,
  WifiOff,
  type LucideIcon,
} from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { GameOnlineLobby } from './GameOnlineLobby'
import { PhaseCountdown } from './PhaseCountdown'
import { PhaseCountdownLaunch } from './PhaseCountdownLaunch'
import { PhaseHeader } from './PhaseHeader'
import { OnlineActionBar, onlineActionBarPadding } from './OnlineActionBar'
import { TurnBanner } from '@/components/game/TurnBanner'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import { PlayingCard } from '@/components/ui/PlayingCard'
import { JokerFace } from '@/components/president/JokerFace'
import { RowName } from '@/components/ranking/row-name'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { ranked } from '@/lib/corner/end-stage'
import { cn } from '@/lib/utils'
import {
  preCloseNeeded,
  preComboIssue,
  preIsJoker,
  preLastPlayRank,
  preOuRien,
  preRankOf,
  preSitsOut,
  preSuitOf,
  PRE_INTERLUDE_MS,
  PRE_RANKS,
  PRE_SUITS,
  PRE_TURN_MS,
  type PreClientView,
  type PrePlayerView,
} from '@/lib/president/engine'
import { botAvatarFromName, botTickDelayMs, type SpeechGenre } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { useAdvanceTick, useBotReferee } from '@/hooks/useBotReferee'
import { useGameAction } from '@/hooks/useGameAction'
import { GameTutorialModal, TutorialReopenButton, useGameTutorial } from './GameTutorialModal'
import { OnlinePlayerName, useMemberCosmetics, type MemberCosmetics } from './OnlinePlayerTag'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { XpGainBanner } from './XpGainBanner'
import { OnlineEndScreen } from './OnlineEndScreen'
import { genreOf, genreOfId } from './bot-speech/bot-speech-feed'

/**
 * PRÉSIDENT en ligne (serveur-autoritaire). Le tapis et la table en haut, la
 * main en bas, dans la barre fixe avec Poser/Passer : sur deux rangées qui
 * tiennent à 375 px (14 cartes au plus à 4 joueurs), plus de bande qui
 * défile et cache la paire de 9 hors écran. Tap = lever la carte. Les mains
 * adverses ne circulent jamais — seulement les comptes.
 */

function parseView(json: string | null | undefined): PreClientView | null {
  if (!json) return null
  try {
    const v = JSON.parse(json) as PreClientView
    return Array.isArray(v.players) && typeof v.phase === 'string' ? v : null
  } catch {
    return null
  }
}

type PreRole = NonNullable<PrePlayerView['role']>

/** Insignes des rôles : couronne et médaille en or, le Trou et son vice en rouge. */
const ROLE_ICONS: Record<PreRole, { Icon: LucideIcon; tone: string }> = {
  president: { Icon: Crown, tone: 'text-pop' },
  vicePresident: { Icon: Medal, tone: 'text-pop' },
  viceTrou: { Icon: ChevronDown, tone: 'text-red-300' },
  trou: { Icon: ChevronsDown, tone: 'text-red-300' },
}

function RoleIcon({ role, className }: { role: PreRole; className?: string }) {
  const { Icon, tone } = ROLE_ICONS[role]
  return <Icon aria-hidden className={cn('h-4 w-4 shrink-0', tone, className)} />
}

/** Rôle attaché à une place du classement d'une manche close. */
function rankRole(i: number, len: number): PreRole | null {
  if (i === 0) return 'president'
  if (i === len - 1) return 'trou'
  if (len >= 4 && i === 1) return 'vicePresident'
  if (len >= 4 && i === len - 2) return 'viceTrou'
  return null
}

const CARD_SIZES = {
  md: { box: 'h-16 w-11 rounded-lg', rank: 'text-[30px]', suit: 'text-[18px]', joker: 'h-9 w-9' },
  lg: { box: 'h-[6.5rem] w-[4.25rem] rounded-xl', rank: 'text-[48px]', suit: 'text-[30px]', joker: 'h-14 w-14' },
} as const

/** Cerne de la carte choisie : jaune épais, fermé d'un filet d'encre pour tenir sur le carton de la barre. */
const SELECTED_RING = { boxShadow: '0 0 0 4px var(--gold), 0 0 0 6px var(--coal)' }

function CardFace({
  card,
  label,
  size = 'md',
  selected = false,
  onToggle,
}: {
  card: number
  /** Nom lu par le lecteur d'écran (« 9♥ », « Joker »). */
  label: string
  size?: keyof typeof CARD_SIZES
  selected?: boolean
  /** Absent : carte à regarder, pas à toucher. */
  onToggle?: () => void
}) {
  const joker = preIsJoker(card)
  const suit = PRE_SUITS[preSuitOf(card)]
  const ink = !joker && (suit === '♥' || suit === '♦') ? 'text-suit-red' : 'text-coal'
  const s = CARD_SIZES[size]
  const face = (
    <PlayingCard
      corners={false}
      className={cn(
        'flex h-full w-full flex-col items-center justify-center',
        size === 'md' && 'rounded-lg',
        selected && 'bg-[#fee1a0]'
      )}
    >
      {joker ? (
        <JokerFace className={s.joker} />
      ) : (
        <>
          <span aria-hidden className={cn('font-poster', s.rank, 'leading-[0.95]', ink)}>
            {PRE_RANKS[preRankOf(card)]}
          </span>
          <span aria-hidden className={cn(s.suit, 'leading-none', ink)}>{suit}</span>
        </>
      )}
    </PlayingCard>
  )
  if (!onToggle) {
    return (
      <span role="img" aria-label={label} className={cn('block shrink-0', s.box)}>
        {face}
      </span>
    )
  }
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={selected}
      aria-label={label}
      className={cn(
        'relative block shrink-0',
        s.box,
        'motion-safe:transition-transform motion-safe:active:scale-95',
        // Carte levée : décalée vers le haut (signe lisible sans la couleur) et cerclée d'or.
        selected && 'z-10 -translate-y-2.5'
      )}
      style={selected ? SELECTED_RING : undefined}
    >
      {face}
    </button>
  )
}

/** Classement d'une manche close (interlude et fin de partie) : des lignes de carte de bistrot, le rang en lettres d'affiche. */
function RankingRows({
  ranking,
  players,
  selfId,
  cosmetics,
  iconOf,
  labelOf,
}: {
  ranking: readonly string[]
  players: readonly PrePlayerView[]
  selfId: string
  cosmetics: ReadonlyMap<string, MemberCosmetics>
  iconOf: (p: PrePlayerView) => string
  labelOf: (role: PreRole, p: PrePlayerView) => string
}) {
  return (
    <>
      {ranking.map((id, i) => {
        const p = players.find((x) => x.id === id)
        if (!p) return null
        const role = rankRole(i, ranking.length)
        const bad = role === 'trou' || role === 'viceTrou'
        return (
          <li
            key={id}
            className={cn(
              'relative flex items-center gap-2.5 border-t-2 border-dashed border-line/40 py-2 first:border-t-0',
              p.id === selfId && '-mx-2 rounded-xl bg-[#fee1a0] px-2'
            )}
          >
            <span
              className={cn('w-7 shrink-0 text-center font-poster text-[40px] leading-none', i === 0 && 'text-pop')}
            >
              {i + 1}
            </span>
            <span aria-hidden className="flex shrink-0 text-2xl leading-none">
              <PlayerAvatarGlyph value={iconOf(p)} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-poster text-[28px] leading-[1.1]">
                <RowName.Provider value>
                  <OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} />
                </RowName.Provider>
              </span>
              {role && (
                <span className={cn('block font-poster text-[21px] leading-none', bad ? 'text-red-300' : 'text-pop')}>
                  {labelOf(role, p)}
                </span>
              )}
            </span>
            {role && <RoleIcon role={role} className="h-7 w-7" />}
          </li>
        )
      })}
    </>
  )
}

/**
 * Hauteur de la barre fixe du bas, à réserver sous le flux. Main sur une ou
 * deux rangées, fermeture de carré, Poser/Passer : la barre change de taille
 * d'un tour à l'autre, une réserve fixe laissait soit un trou, soit le tapis
 * sous les cartes.
 */
function useBarReserve(mode: string | null) {
  const ref = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | null>(null)
  useEffect(() => {
    // Le conteneur intérieur de la barre : ligne d'état, contenu, marges et zone sûre.
    const host = ref.current?.parentElement
    if (!mode || !host || typeof ResizeObserver === 'undefined') {
      setHeight(null)
      return
    }
    const measure = () => setHeight(host.getBoundingClientRect().height)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    return () => observer.disconnect()
  }, [mode])
  return [ref, height] as const
}

type PendingAction = 'play' | 'pass' | 'close' | 'continue'

export function PresidentOnline() {
  const { user } = useAuth()
  const { room, voteRematch, leaveRoom } = useOnlineRoom()
  const t = useTranslations('games.president.game')
  // Intention joueur : pas de verrou de version (le moteur valide le tour et la
  // légalité du combo) — le hook lit la réponse et annonce les refus.
  const { busy, actionError, sendAction } = useGameAction(room?.id)
  const [selected, setSelected] = useState<number[]>([])
  const [pending, setPending] = useState<PendingAction | null>(null)
  const reduceMotion = useReducedMotion()

  const inGame = room?.gameId === 'president' && room.status === 'playing'
  const view = useMemo(() => (inGame ? parseView(room?.gameStateJson) : null), [inGame, room?.gameStateJson])
  const tutorial = useGameTutorial('president', inGame)
  const cosmetics = useMemberCosmetics(room)
  const isSoft = user?.ambianceMode === 'soft'

  // La sélection se vide à chaque changement de pli/tour.
  const turnKey = view ? `${view.phaseSeq}` : ''
  useEffect(() => {
    setSelected([])
  }, [turnKey])

  // Barre du bas : la main (en course) ou « Manche suivante » (interlude),
  // pour un joueur assis seulement — le spectateur n'a rien à y faire.
  const seated = Boolean(view && user && view.players.some((p) => p.id === user.id))
  const barMode =
    !view || !user || !seated
      ? null
      : view.phase === 'playing' && !view.outOrder.includes(user.id) && view.myHand.length > 0
        ? 'hand'
        : view.phase === 'interlude'
          ? 'interlude'
          : null
  const [barRef, barHeight] = useBarReserve(barMode)

  // Tick « advance » à l'échéance, arbitré par rang (cf. useAdvanceTick).
  useAdvanceTick({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    advance:
      view && view.phaseEndsAt !== null ? { phaseKey: view.phaseKey, dueAt: view.phaseEndsAt } : null,
  })

  // Arbitre (avec secours par rang, cf. useBotReferee) : tours des bots +
  // remplacement des partis.
  const botActor = view?.players.find((p) => p.id === room?.currentTurnUserId)
  // Tick spéculatif « fermeture de carré » : quand un run ≥ 2 traîne au
  // sommet du pli, un bot détenant le complément peut fermer HORS TOUR — le
  // serveur tranche (NOT_BOT_TURN sinon, inoffensif). La fermeture complète
  // le carré d'une pose de même taille (un brelan posé d'un coup ne se ferme
  // pas d'une carte seule) : c'est preCloseNeeded.
  const closeChance = Boolean(
    view && preCloseNeeded(view) !== null && view.players.some((p) => p.isBot && !p.leftAt)
  )
  useBotReferee({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    botTick:
      botActor?.isBot && (view?.phase === 'playing' || view?.phase === 'interlude')
        ? {
            body: { action: 'bot' },
            delayMs: view?.phase === 'interlude' ? 5000 : botTickDelayMs(botActor.name),
          }
        : closeChance
          ? { body: { action: 'bot' }, delayMs: 900 + Math.random() * 1200 }
          : null,
    replaceLeft: Boolean(view?.players.some((p) => !p.isBot && p.leftAt)),
  })

  if (!inGame) {
    return <GameOnlineLobby gameId="president" />
  }

  if (!view || !user || !room) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <Loader2 aria-hidden className="h-8 w-8 text-pop motion-safe:animate-spin" />
      </div>
    )
  }

  const finished = view.phase === 'finished'
  const nameOf = (id: string | null) => view.players.find((p) => p.id === id)?.name ?? '—'
  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'
  const roleLabel = (role: PreRole, genre: SpeechGenre) =>
    role === 'president'
      ? t('roles.president', { genre })
      : role === 'trou'
        ? t('roles.trou')
        : role === 'vicePresident'
          ? t('roles.vicePresident', { genre })
          : t('roles.viceTrou')
  const rankingLabel = (role: PreRole, p: PrePlayerView) => roleLabel(role, genreOf(p))
  const cardName = (card: number) =>
    preIsJoker(card) ? t('joker') : `${PRE_RANKS[preRankOf(card)]}${PRE_SUITS[preSuitOf(card)]}`
  const tutorialButton = <TutorialReopenButton onClick={tutorial.reopen} className="h-11 w-11" />
  const tutorialModal = (
    <AnimatePresence>
      {tutorial.open && <GameTutorialModal gameId="president" onClose={tutorial.close} />}
    </AnimatePresence>
  )
  // Réserve sous le flux : la hauteur MESURÉE de la barre ; avant la mesure,
  // la réserve haute par défaut.
  const flowReserve = barMode && barHeight === null ? onlineActionBarPadding('tall') : barMode ? undefined : 'pb-6'
  const flowStyle = barMode && barHeight !== null ? { paddingBottom: `${Math.ceil(barHeight) + 16}px` } : undefined

  // ── Fin de partie ────────────────────────────────────────────────────────
  if (finished) {
    const ranking = view.lastRanking ?? []
    return (
      <OnlineEndScreen
        won={ranking[0] === user.id}
        rematchVotes={view.rematchVotes ?? []}
        onRematch={voteRematch}
        onLeave={leaveRoom}
        stage={ranked(view.players, (p) => ranking.indexOf(p.id) + 1)}
        header={
          <EndHeading title={t('finished.title')} className="soiree-pop">
            <p>{t('finished.subtitle', { name: nameOf(ranking[0] ?? null), genre: genreOfId(view.players, ranking[0]) })}</p>
          </EndHeading>
        }
        ranking={
          <>
            <EndScores title={t('finished.ranking')}>
              <RankingRows
                ranking={ranking}
                players={view.players}
                selfId={user.id}
                cosmetics={cosmetics}
                iconOf={iconOf}
                labelOf={rankingLabel}
              />
            </EndScores>
            {!isSoft && ranking.length > 1 && (
              <p className="text-center font-poster text-[34px] leading-[0.95] text-red-300">{t('trouDrinks')}</p>
            )}
          </>
        }
        // La progression était bien créditée au Président, mais aucun écran
        // ne la montrait — le joueur gagnait de l'XP en aveugle.
        xp={<XpGainBanner won={ranking[0] === user.id} playerIds={view.players.map((p) => p.id)} className="w-full max-w-sm" />}
      />
    )
  }

  // ── Compte à rebours ─────────────────────────────────────────────────────
  if (view.phase === 'countdown') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 p-6 text-center text-ink">
        <p className="text-balance font-poster text-[30px] leading-[0.95]">{t('countdown.title')}</p>
        <PhaseCountdownLaunch
          endsAt={view.phaseEndsAt}
          className="block font-poster text-[140px] leading-[0.8] text-pop"
        />
        <p className="max-w-xs text-balance text-base font-semibold leading-snug">{t('countdown.hint')}</p>
      </div>
    )
  }

  // ── Interlude (fin de manche) ────────────────────────────────────────────
  if (view.phase === 'interlude') {
    const ranking = view.lastRanking ?? []
    return (
      <>
        <div
          className={cn('flex flex-1 flex-col items-center gap-3 p-3 text-ink sm:mx-auto sm:w-full sm:max-w-lg', flowReserve)}
          style={flowStyle}
        >
          <PhaseHeader
            className="w-full"
            phase={t('mancheEnd', { n: view.manche + 1 })}
            endsAt={view.phaseEndsAt}
            total={PRE_INTERLUDE_MS}
            right={tutorialButton}
          />
          {/* Un seul classé (les autres absents à la donne) : personne n'est Trou. */}
          {!isSoft && ranking.length > 1 && (
            <p className="text-center font-poster text-[34px] leading-[0.95] text-red-300">{t('trouDrinks')}</p>
          )}
          <ol className="w-full rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-1">
            <RankingRows
              ranking={ranking}
              players={view.players}
              selfId={user.id}
              cosmetics={cosmetics}
              iconOf={iconOf}
              labelOf={rankingLabel}
            />
          </ol>
          <p className="max-w-sm text-pretty text-center text-[15px] font-medium leading-snug">{t('exchangeInfo')}</p>
        </div>
        {barMode === 'interlude' && (
          <OnlineActionBar status={actionError ?? t('interludeHint')} maxWidthClass="max-w-lg">
            <div ref={barRef}>
              {/* Le serveur refuse la relance avant le temps de lecture du
                  classement : le bouton attend `continueAt` au lieu d'essuyer
                  un refus. */}
              <PhaseCountdown endsAt={view.continueAt}>
                {({ expired }) => (
                  <Button
                    variant="primary"
                    size="gameLg"
                    className="w-full gap-2"
                    disabled={busy || !expired}
                    onClick={async () => {
                      setPending('continue')
                      await sendAction({ action: 'continue' })
                      setPending(null)
                    }}
                  >
                    {pending === 'continue' && <Loader2 aria-hidden className="h-5 w-5 motion-safe:animate-spin" />}
                    {t('nextManche')}
                  </Button>
                )}
              </PhaseCountdown>
            </div>
          </OnlineActionBar>
        )}
        {tutorialModal}
      </>
    )
  }

  // ── Manche en cours ──────────────────────────────────────────────────────
  // Bannière d'échange : chaque paire (Président/Trou, vices) ne voit que le
  // sien — le serveur masque déjà les cartes des autres.
  const exchange = view.lastExchange
  const myExchangeMsg = exchange
    ? user.id === exchange.trouId && exchange.fromPresident.length > 0
      ? t('exchangeAsTrou', { cards: exchange.fromPresident.map(cardName).join(' ') })
      : user.id === exchange.presidentId && exchange.fromTrou.length > 0
        ? t('exchangeAsPresident', { cards: exchange.fromTrou.map(cardName).join(' ') })
        : user.id === exchange.viceTrouId && (exchange.fromVicePresident?.length ?? 0) > 0
          ? t('exchangeAsViceTrou', { cards: (exchange.fromVicePresident ?? []).map(cardName).join(' ') })
          : user.id === exchange.vicePresidentId && (exchange.fromViceTrou?.length ?? 0) > 0
            ? t('exchangeAsVicePresident', { cards: (exchange.fromViceTrou ?? []).map(cardName).join(' ') })
            : null
    : null

  const trickHistory = view.trickHistory ?? []
  const leftPlayer = view.players.find((p) => !p.isBot && p.leftAt)
  const turnPlayer = view.players.find((p) => p.id === view.currentTurnId)
  const myTurn = view.currentTurnId === user.id
  const iAmOut = view.outOrder.includes(user.id)
  const myOutRank = view.outOrder.indexOf(user.id) + 1
  const lastPlay = view.lastPlay
  const lastPlayRank = lastPlay ? preLastPlayRank(lastPlay) : null
  // « Ou rien » : la dernière pose a égalé la précédente → rang verrouillé.
  const lockedRank = preOuRien(view)

  const toggleCard = (card: number) => {
    if (!myTurn || busy) return
    setSelected((prev) => {
      if (prev.includes(card)) return prev.filter((c) => c !== card)
      // Sélection homogène sur les NATURELLES : un rang différent redémarre la
      // sélection — les jokers, caméléons, se combinent avec tout.
      const prevNaturals = prev.filter((c) => !preIsJoker(c))
      if (
        !preIsJoker(card) &&
        prevNaturals.length > 0 &&
        preRankOf(prevNaturals[0]) !== preRankOf(card)
      ) {
        return [card, ...prev.filter((c) => preIsJoker(c))]
      }
      return [...prev, card]
    })
  }

  // Les règles du moteur, lues sur la vue : le téléphone dit pourquoi la
  // sélection ne passe pas avant même l'envoi.
  const selectionIssue = myTurn && selected.length > 0 ? preComboIssue(view, selected) : null
  const canPlaySelection = myTurn && selected.length > 0 && selectionIssue === null
  const issueText =
    selectionIssue === 'WRONG_SIZE' && lastPlay
      ? t('need.size', { count: lastPlay.cards.length })
      : selectionIssue === 'TOO_LOW' && lastPlayRank !== null
        ? t('need.rank', { rank: PRE_RANKS[lastPlayRank] })
        : selectionIssue === 'MUST_MATCH_RANK' && lockedRank !== null
          ? t('ouRien', { rank: PRE_RANKS[lockedRank] })
          : null

  // Fermeture de carré : je détiens les cartes manquantes du rang au sommet
  // du pli (3 simples à la suite → la 4e ; une paire → l'autre paire) — les
  // jokers complètent.
  const closeNeed = preCloseNeeded(view)
  const myCloseCards = closeNeed
    ? [
        ...view.myHand.filter((c) => !preIsJoker(c) && preRankOf(c) === closeNeed.rank),
        ...view.myHand.filter((c) => preIsJoker(c)),
      ].slice(0, closeNeed.count)
    : []
  const canClose = !iAmOut && closeNeed !== null && myCloseCards.length === closeNeed.count

  const turnHint = !myTurn
    ? undefined
    : !lastPlay || lastPlayRank === null
      ? t('leadHint')
      : lockedRank !== null
        ? t('hint.ouRien', { rank: PRE_RANKS[lockedRank] })
        : t('hint.follow', { count: lastPlay.cards.length, rank: PRE_RANKS[lastPlayRank] })

  const barStatus = actionError ?? issueText ?? (!myTurn && canClose ? t('closeHint') : null)

  const play = async () => {
    if (!canPlaySelection) return
    setPending('play')
    const res = await sendAction({ action: 'play', cards: selected })
    setPending(null)
    // Échec : la sélection reste, on peut corriger et renvoyer.
    if (res?.ok) setSelected([])
  }
  const pass = async () => {
    setPending('pass')
    await sendAction({ action: 'pass' })
    setPending(null)
  }
  const closeTrick = async () => {
    setPending('close')
    await sendAction({ action: 'close', cards: myCloseCards })
    setPending(null)
  }
  const spinner = <Loader2 aria-hidden className="h-5 w-5 shrink-0 motion-safe:animate-spin" />

  return (
    <>
    <div
      className={cn('flex flex-1 flex-col gap-3 p-3 text-ink sm:mx-auto sm:w-full sm:max-w-lg', flowReserve)}
      style={flowStyle}
    >
      <PhaseHeader
        round={t('manche', { n: view.manche + 1, total: view.totalManches })}
        phase={lastPlay ? t('phase.trick', { count: lastPlay.cards.length }) : t('phase.free')}
        endsAt={view.phaseEndsAt}
        total={PRE_TURN_MS}
        dangerMs={8_000}
        right={tutorialButton}
      />

      <TurnBanner
        mine={myTurn}
        name={turnPlayer?.name}
        avatar={turnPlayer ? <PlayerAvatarGlyph value={iconOf(turnPlayer)} /> : undefined}
        hint={turnHint}
        alertOnMine
      />

      {leftPlayer?.leftAt && (
        <Notice className="text-center">
          <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
            {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
          </PhaseCountdown>
        </Notice>
      )}

      {/* Coup refusé hors barre (spectateur, joueur sorti) — 3 s. En course,
          la ligne d'état de la barre l'annonce. */}
      {actionError && !barMode && (
        <Notice tone="error" role="alert" className="text-center">
          {actionError}
        </Notice>
      )}

      {/* Échange (visible seulement de la paire concernée) */}
      {myExchangeMsg && <Notice className="text-center font-semibold">{myExchangeMsg}</Notice>}

      {iAmOut && (
        <Notice tone="success" icon={Flag} className="text-base">
          {t('out', { rank: myOutRank })}
        </Notice>
      )}

      {/* Revenu après la donne : ni main ni barre, il faut dire pourquoi. */}
      {seated && preSitsOut(view, user.id, view.myHand.length) && (
        <Notice tone="plain" className="text-center font-semibold">
          {t('sittingOut', { last: String(view.manche + 1 >= view.totalManches) })}
        </Notice>
      )}

      {/* Tapis : dernier combo posé, en grandes cartes, puis les places.
          Juste sous le tour : à 667 px de haut, sous une main de deux rangées,
          le pli restait caché derrière la liste des joueurs. */}
      <section
        className="on-felt flex flex-col items-center gap-3 rounded-[28px] border-[3px] border-coal bg-felt px-4 py-4 text-cream"
        style={{ boxShadow: 'inset 0 0 0 6px var(--gold), inset 0 0 0 8.5px var(--coal)' }}
      >
        <div className="flex min-h-[8.5rem] flex-col items-center justify-center gap-2 pt-1">
          {lastPlay ? (
            <>
              <div className="flex flex-wrap justify-center gap-1.5">
                {lastPlay.cards.map((card) => (
                  <CardFace key={card} card={card} label={cardName(card)} size="lg" />
                ))}
              </div>
              <p className="text-center text-[15px] font-bold">{t('lastPlayBy', { name: nameOf(lastPlay.playerId) })}</p>
              {lockedRank !== null && (
                <motion.p
                  initial={reduceMotion ? false : { scale: 0.7, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="rounded-full border-2 border-coal bg-gold px-4 py-1 font-poster text-[26px] leading-none text-coal"
                >
                  {t('ouRien', { rank: PRE_RANKS[lockedRank] })}
                </motion.p>
              )}
            </>
          ) : (
            <>
              <span aria-hidden className="h-[6.5rem] w-[4.25rem] rounded-xl border-[2.5px] border-dashed border-cream/50" />
              <p className="text-balance text-center font-poster text-[30px] leading-[0.95]">{t('freeTrick')}</p>
            </>
          )}
        </div>

        {/* Joueurs : rôle, cartes en main ou place de sortie, passe et départ
            signés d'une icône (pas seulement d'une teinte). */}
        <ul className="flex w-full flex-wrap justify-center gap-1.5 border-t-2 border-dashed border-cream/30 pt-3">
          {view.players.map((p) => {
            const outIdx = view.outOrder.indexOf(p.id)
            const isTurn = view.currentTurnId === p.id
            const passed = !isTurn && outIdx === -1 && view.passedIds.includes(p.id)
            const left = !p.isBot && Boolean(p.leftAt)
            return (
              <li
                key={p.id}
                className={cn(
                  'inline-flex min-h-[2.25rem] max-w-full items-center gap-1.5 rounded-full border-2 py-0.5 pl-2 pr-2.5 text-[15px] font-bold',
                  isTurn
                    ? 'border-coal bg-gold text-coal'
                    : outIdx !== -1
                      ? 'border-coal bg-emerald-700 text-cream'
                      : 'border-transparent bg-felt-deep text-cream',
                  (passed || left) && 'opacity-60'
                )}
              >
                <span aria-hidden className="flex text-base leading-none">
                  <PlayerAvatarGlyph value={iconOf(p)} />
                </span>
                <OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} className="truncate" />
                {p.role && (
                  <>
                    <RoleIcon role={p.role} className={isTurn ? 'text-coal' : outIdx !== -1 ? 'text-cream' : undefined} />
                    <span className="sr-only">{roleLabel(p.role, genreOf(p))}</span>
                  </>
                )}
                {left && (
                  <>
                    <WifiOff aria-hidden className="h-4 w-4 shrink-0" />
                    <span className="sr-only">{t('playerLeft')}</span>
                  </>
                )}
                {passed && (
                  <>
                    <SkipForward aria-hidden className="h-4 w-4 shrink-0" />
                    <span className="sr-only">{t('passed')}</span>
                  </>
                )}
                {outIdx !== -1 ? (
                  <span className="inline-flex shrink-0 items-center gap-0.5 font-poster text-[21px] leading-none">
                    <Flag aria-hidden className="h-4 w-4 shrink-0" />
                    <span aria-hidden>{outIdx + 1}</span>
                    <span className="sr-only">{t('outPosition', { rank: outIdx + 1 })}</span>
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-0.5 font-poster text-[21px] leading-none">
                    <Layers aria-hidden className="h-4 w-4 shrink-0" />
                    <span aria-hidden>{p.handCount}</span>
                    <span className="sr-only">{t('handCount', { count: p.handCount })}</span>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      {/* Historique des plis de la manche (le plus récent en premier) */}
      {trickHistory.length > 0 && (
        <details className="rounded-[18px] border-[2.5px] border-line bg-sheet px-4">
          <summary className="cursor-pointer select-none py-3 font-poster text-[23px] leading-none">
            {t('history.title', { count: trickHistory.length })}
          </summary>
          {/* max-h-[11rem] et non max-h-44 : Tailwind 3.3 ne génère pas l'échelle sur max-height. */}
          <div className="max-h-[11rem] overflow-y-auto pb-2">
            {[...trickHistory].reverse().map((entry, i) => {
              const n = trickHistory.length - i
              return (
                <div
                  key={n}
                  className="flex flex-wrap items-center gap-x-2 gap-y-0.5 border-t-2 border-dashed border-line/40 py-1.5 text-base font-semibold"
                >
                  <span className="w-5 shrink-0 text-right font-poster text-[20px] leading-none">{n}</span>
                  {entry.plays.map((pl, j) => {
                    const p = view.players.find((x) => x.id === pl.playerId)
                    return (
                      <span key={j} className="inline-flex items-center gap-0.5" title={p?.name}>
                        {p && <PlayerAvatarGlyph value={iconOf(p)} />}
                        <span className={cn(pl.playerId === entry.winnerId && 'text-pop')}>
                          {pl.cards.map(cardName).join(' ')}
                        </span>
                      </span>
                    )
                  })}
                  {entry.winnerId && (
                    <span className="text-pop">→ {nameOf(entry.winnerId)}</span>
                  )}
                </div>
              )
            })}
          </div>
        </details>
      )}
    </div>

    {/* Ma main et l'action du moment, sous le pouce. Montée tant que je suis
        en course (sa ligne d'état annonce refus et sélection invalide) ; seuls
        ses boutons suivent le tour. */}
    {barMode === 'hand' && (
      <OnlineActionBar status={barStatus} maxWidthClass="max-w-lg">
        <div ref={barRef} className="space-y-3">
          {/* 7 cartes de 44 px par rangée tiennent dans les 343 px de la barre
              à 375 px : 14 cartes = deux rangées, toutes visibles. L'écart
              tombe à 2 px sous 370 px : les Android à 360 px (328 px utiles)
              gardent ainsi 7 cartes par rangée au lieu de passer à trois. */}
          <div
            role="group"
            aria-label={t('myHand')}
            className={cn(
              'flex flex-wrap justify-center gap-x-0.5 gap-y-2.5 pt-2.5 min-[370px]:gap-x-1',
              !myTurn && 'opacity-80'
            )}
          >
            {view.myHand.map((card) => (
              <CardFace
                key={card}
                card={card}
                label={cardName(card)}
                selected={selected.includes(card)}
                onToggle={myTurn ? () => toggleCard(card) : undefined}
              />
            ))}
          </div>

          {/* Fermeture de carré : hors tour, c'est l'action du moment. */}
          {canClose && (
            <Button
              variant={myTurn ? 'quiet' : 'primary'}
              size={myTurn ? 'game' : 'gameLg'}
              className="w-full gap-2 whitespace-normal leading-[0.95]"
              disabled={busy}
              onClick={() => void closeTrick()}
            >
              {pending === 'close' && spinner}
              {t('closeTrick', { cards: myCloseCards.map(cardName).join(' ') })}
            </Button>
          )}

          {myTurn && (
            <div className="flex gap-2">
              {/* On ne passe pas quand on mène le pli. */}
              {lastPlay && (
                <Button
                  variant="quiet"
                  size="gameLg"
                  className="flex-1 gap-2"
                  disabled={busy}
                  onClick={() => void pass()}
                >
                  {pending === 'pass' && spinner}
                  {t('pass')}
                </Button>
              )}
              <Button
                variant="primary"
                size="gameLg"
                className="min-w-0 flex-[2] gap-2 whitespace-normal leading-[0.95]"
                disabled={!canPlaySelection || busy}
                onClick={() => void play()}
              >
                {pending === 'play' && spinner}
                {selected.length > 0
                  ? t('playCards', { cards: [...selected].sort((a, b) => a - b).map(cardName).join(' ') })
                  : t('pickCards')}
              </Button>
            </div>
          )}
        </div>
      </OnlineActionBar>
    )}
    {tutorialModal}
    </>
  )
}
