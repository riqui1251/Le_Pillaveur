"use client"

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowRight, ChevronRight, Dice1, Dice2, Dice3, Dice4, Dice5, Dice6, Flag, HelpCircle, History, LogOut, MoreHorizontal, Trophy, Volume2, VolumeX } from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { GameOnlineLobby } from './GameOnlineLobby'
import { EndConfetti } from './EndConfetti'
import { PhaseCountdown } from './PhaseCountdown'
import { PhaseHeader } from './PhaseHeader'
import { OnlineActionBar, onlineActionBarPadding } from './OnlineActionBar'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { useConfirmAction } from '@/components/game/ConfirmActionDialog'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { botTickDelayMs } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { useAfkTick, useBotReferee } from '@/hooks/useBotReferee'
import { useGameAction } from '@/hooks/useGameAction'
import { DiceOverlay, type DiceOverlayState } from '@/components/petit-buveur/DiceOverlay'
import { TurnOverlay } from '@/components/petit-buveur/TurnOverlay'
import { useDrinkDeltas, FloatingDrinkBadge, PulsingCount } from '@/components/petit-buveur/drink-feedback'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import {
  ALCOHOL_DEFI_INDEXES,
  resolveAmbianceMode,
  withAmbiance,
} from '@/app/[locale]/games/petit-buveur/ambiance'
import type { PetitBuveurT } from '@/app/[locale]/games/petit-buveur/case-config'
import { CoinFace } from '@/app/[locale]/games/petit-buveur/components/coin-flip'
import { ChoiceSheet, CHOICE_BUTTON, focusOnMount } from './petit-buveur/ChoiceSheet'
import { useBoardSequence } from './petit-buveur/useBoardSequence'
import {
  choiceOf,
  deciderIdOf,
  defiTextAt,
  landingIndex,
  noteMessages,
  outcomeSignature,
  questionTextAt,
  randomTargetPool,
  rankByShown,
  shownDrinks,
  type EngineView,
} from './petit-buveur/view-helpers'
import { useGameSounds } from '@/hooks/useGameSounds'
import { CaseRevealCard } from '@/components/petit-buveur/CaseRevealCard'
import { CaseHeading } from '@/components/petit-buveur/CaseHeading'
import { CaseToken } from '@/components/petit-buveur/CaseToken'
import { PbPawn, pbPawnColumns, pbPawnSize } from '@/components/petit-buveur/PbPawn'
import { useOnlineTablePawns } from '@/hooks/useTablePawns'
import { PawnFxLayer, PawnTrails, WinPawn } from '@/components/game/PawnFxLayer'
import { tablePawnOf } from '@/lib/table-pawns'
import { PbEffectIcon, type PbEffectKind } from '@/components/petit-buveur/effects'
import { PbDialogClose, allowEscapeClose } from '@/components/petit-buveur/PbDialogClose'
import { getCaseMeta } from '@/lib/petit-buveur/case-families'
import { InteractionSpectacle } from '@/components/petit-buveur/InteractionSpectacle'
import { GameTutorialModal, TutorialReopenButton, useGameTutorial } from './GameTutorialModal'
import { OnlinePlayerName, useMemberCosmetics } from './OnlinePlayerTag'
import { XpGainBanner } from './XpGainBanner'
import { OnlineEndScreen } from './OnlineEndScreen'
import type { LastOutcome, LastOutcomeChange } from '@/lib/petit-buveur/engine'
import '@/styles/petit-buveur-board.css'

/**
 * Écran de jeu Petit Buveur EN LIGNE (serveur-autoritaire).
 *
 * La même table que le jeu local (`pb-table` : plateau, effets en cours,
 * classement, barre du pouce, fin de partie). Affiche
 * l'état poussé par le serveur (SSE + polling de `useOnlineRoom`) et envoie
 * des actions à `POST /.../action` ; le moteur tourne côté serveur.
 */

const BOARD_SIZE = 30
const DIFFICULTIES = ['facile', 'normal', 'difficile', 'extreme']

/**
 * L'avertissement AFK (« joue ! ») s'affiche pendant les 60 dernières secondes
 * avant l'expulsion (elle-même à 3 min d'inactivité, validée côté serveur).
 */
const AFK_WARN_AFTER_MS = ONLINE_REPLACE_GRACE_MS - 60_000

/** Laisse voir le pion arrivé (case 30) avant la fanfare et l'écran de fin. */
const END_REVEAL_DELAY_MS = 500

type ResolveChoice = {
  targetId?: string
  side?: 'pile' | 'face'
  option?: string
  succeeded?: boolean
  chanceChoice?: 'reroll' | 'plus2'
}

function parseView(json: string | null | undefined): EngineView | null {
  if (!json) return null
  try {
    const v = JSON.parse(json) as EngineView
    return Array.isArray(v.players) ? v : null
  } catch {
    return null
  }
}

type EffectChip = {
  id: string
  kind: PbEffectKind
  title: string
  desc: string
  remaining: number
  playerId: string
  playerName: string
  linkedName?: string
}

/** Les feuilles Radix du jeu local : au pouce sur téléphone, au centre ailleurs. */
const DIALOG_SHEET =
  'bottom-3 top-auto max-h-[92dvh] w-[calc(100%-1.5rem)] translate-y-0 gap-4 overflow-y-auto rounded-[22px] border-[3px] p-5 sm:bottom-auto sm:top-[50%] sm:max-w-md sm:translate-y-[-50%] data-[state=open]:![--tw-enter-translate-y:1.5rem] data-[state=closed]:![--tw-exit-translate-y:1.5rem] sm:data-[state=open]:![--tw-enter-translate-y:-48%] sm:data-[state=closed]:![--tw-exit-translate-y:-48%]'

/** La face réellement tirée : un six dessiné à côté d'un « 3 » mentait. */
const DICE_ICONS = [Dice1, Dice2, Dice3, Dice4, Dice5, Dice6]

/** Au-delà, un « tout le monde boit » repousserait le classement d'un écran : une ligne par nombre de gorgées. */
const MAX_CHANGE_ROWS = 3

/** Pions dessinés sur une case : une grille 3 × 3. À trente au départ, ils débordaient sur les voisines. */
const MAX_CASE_PAWNS = 9

export function PetitBuveurOnline() {
  const { user } = useAuth()
  const { room, voteRematch, leaveRoom } = useOnlineRoom()
  const basePB = useTranslations('games.petit-buveur') as PetitBuveurT
  // Ambiance Soft : chaque texte tente d'abord sa variante `soft.<clé>` (gages).
  const { mode: ambianceMode } = useAmbianceMode()
  const ambiance = resolveAmbianceMode(ambianceMode)
  const tPB = useMemo(() => withAmbiance(basePB, ambiance), [basePB, ambiance])
  const t = useMemo(() => {
    const scoped = ((key: string, values?: Record<string, string | number>) =>
      tPB(`online.${key}`, values)) as PetitBuveurT
    scoped.raw = (key: string) => tPB.raw(`online.${key}`)
    return scoped
  }, [tPB])
  const tGame = (key: string, values?: Record<string, string | number>) => tPB(`game.${key}`, values)
  const tDiff = useTranslations('games.petit-buveur.difficultyLabels')
  const tTurn = useTranslations('gameUi.turn')
  const tCommon = useTranslations('common')
  const { busy, actionError, sendAction: postAction } = useGameAction(room?.id)
  const [rolling, setRolling] = useState(false)
  const [showLegend, setShowLegend] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [showMenu, setShowMenu] = useState(false)
  const [confirmDialog, confirm] = useConfirmAction()
  const [diceOverlay, setDiceOverlay] = useState<DiceOverlayState | null>(null)
  const diceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const boardRef = useRef<HTMLDivElement | null>(null)
  /** « Toucher pour passer » : écourte le maintien du résultat. */
  const diceSkipRef = useRef<(() => void) | null>(null)
  // Dernier dé arrivé par SSE/polling — secours si la réponse HTTP du roll se perd.
  const rollFallbackRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (diceTimerRef.current) clearTimeout(diceTimerRef.current)
    }
  }, [])

  const inGame = room?.gameId === 'petit-buveur' && room.status === 'playing'
  const view = useMemo(() => (inGame ? parseView(room?.gameStateJson) : null), [inGame, room?.gameStateJson])
  const tutorial = useGameTutorial('petit-buveur', inGame)
  const cosmetics = useMemberCosmetics(room)

  const stateVersion = room?.stateVersion ?? -1

  // Ticks « arbitre » (avec secours par rang, cf. useBotReferee) :
  // - tour d'un bot → demande au serveur de jouer UNE action (rythme visible) ;
  // - joueur parti depuis plus de 3 min → demande son remplacement par un bot.
  // La garde expectedVersion rend les ticks concurrents inoffensifs.
  // Le DÉCIDEUR, pas forcément le joueur au tour : la cible choisit pile ou face.
  const deciderId = view ? deciderIdOf(view) : null
  const decider = view?.players.find((p) => p.id === deciderId)
  useBotReferee({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    // Joueur parti : le serveur joue aussi sa décision en attente (deciderPlaysAuto).
    botTick: decider?.isBot || decider?.leftAt
      ? { body: { action: 'bot' }, delayMs: botTickDelayMs(decider.name) }
      : null,
    replaceLeft: Boolean(view?.players.some((p) => !p.isBot && p.leftAt)),
  })

  // Tick AFK : si le décideur (humain, présent, pas moi) ne joue rien
  // pendant 3 min, n'importe quel autre client demande son remplacement —
  // le serveur revalide avec SA propre horloge avant d'expulser.
  const afkTarget = view && view.phase !== 'finished' ? decider : undefined
  // Surveillé seulement s'il reste un AUTRE humain présent : sans lui, personne
  // ne peut déclencher l'expulsion (le dernier humain n'est jamais expulsable).
  const afkWatchable = Boolean(
    afkTarget &&
      !afkTarget.isBot &&
      !afkTarget.leftAt &&
      view?.players.some((p) => !p.isBot && !p.leftAt && p.id !== afkTarget.id)
  )
  // Début de tour côté client : remis à zéro à chaque écriture d'état serveur.
  // Sert de base aux comptes à rebours AFK (l'horloge d'autorité reste le serveur).
  const turnStartedAt = useAfkTick({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    targetId: afkTarget?.id,
    enabled: afkWatchable,
  })

  // Avertissement AFK affiché après 1 min sans action du joueur au tour.
  const [afkWatch, setAfkWatch] = useState(false)
  useEffect(() => {
    setAfkWatch(false)
    if (!afkWatchable) return
    const timer = setTimeout(() => setAfkWatch(true), AFK_WARN_AFTER_MS)
    return () => clearTimeout(timer)
  }, [stateVersion, afkWatchable])

  const someoneLeft = Boolean(view?.players.some((p) => !p.isBot && p.leftAt)) && view?.phase !== 'finished'

  // Pions animés case par case : gelés tant que l'overlay du dé est affiché,
  // puis case du dé → pause → effet de la case (voir useBoardSequence).
  const board = useBoardSequence(view, Boolean(diceOverlay))
  const shownPositions = board.positions
  const boardSettled = !diceOverlay && !board.animating
  // Les gorgées de la case tombent avec son effet, pas pendant que le pion marche vers elle.
  const drinksById = useMemo(
    () => shownDrinks(view?.players ?? [], board.effectPending ? view?.lastOutcome : null),
    [view, board.effectPending]
  )
  const drinkDeltas = useDrinkDeltas(drinksById)
  const tablePawns = useOnlineTablePawns(view?.players ?? [], room?.members ?? [])

  // Mémorise le dé de la vue courante (voir rollFallbackRef dans handleRoll).
  useEffect(() => {
    rollFallbackRef.current = view?.lastDice ?? null
  }, [view])

  // Fin de partie dévoilée seulement quand le dé est lu et que le pion est
  // arrivé : l'état « finished » arrive avec la réponse du lancer gagnant.
  const { muted, toggleMuted, play } = useGameSounds()
  const finishedNow = Boolean(view && (view.phase === 'finished' || view.winner))
  const [endRevealed, setEndRevealed] = useState(false)
  useEffect(() => {
    if (!finishedNow) {
      setEndRevealed(false)
      return
    }
    if (!boardSettled || endRevealed) return
    const timer = setTimeout(() => setEndRevealed(true), END_REVEAL_DELAY_MS)
    return () => clearTimeout(timer)
  }, [finishedNow, boardSettled, endRevealed])
  const prevRevealedRef = useRef(false)
  useEffect(() => {
    if (endRevealed && !prevRevealedRef.current) play('victory')
    prevRevealedRef.current = endRevealed
  }, [endRevealed, play])

  // Tant que la partie n'est pas lancée : le lobby gère création/join/prêt/lancer.
  if (!inGame) {
    return <GameOnlineLobby gameId="petit-buveur" />
  }

  if (!view || !user) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <p role="status" className="font-poster text-[30px] leading-none">{t('loading')}</p>
      </div>
    )
  }

  const active = view.players[view.currentPlayer]
  const isMyTurn = active?.id === user.id
  const finished = view.phase === 'finished' || Boolean(view.winner)
  const winner = view.winner ? view.players.find((p) => p.id === view.winner) : null
  const playerName = (id: string, className?: string) => (
    <OnlinePlayerName name={nameOf(id)} cosmetics={cosmetics.get(id)} className={className} />
  )
  const caseNumber = (position: number) => tGame('caseLabel', { number: position + 1 })
  const caseLabel = (type: string) => tPB(`caseTypes.${type}`)
  const nameOf = (id: string | null | undefined) => view.players.find((p) => p.id === id)?.name ?? ''
  const pending = view.pending
  const isMyDecision = Boolean(pending) && deciderId === user.id && !finished
  const choice = pending ? choiceOf(pending) : null
  // HUD, classement et surbrillance suivent le pion qui marche : pendant
  // l'animation, c'est encore l'acteur de la case qui « a la main » à l'écran.
  const shownTurnPlayer =
    (board.animatedActorId && view.players.find((p) => p.id === board.animatedActorId)) || active
  const defiText = (index: number | undefined) =>
    typeof index === 'number'
      ? defiTextAt(
          basePB.raw('defis') as { text: string }[],
          ambiance === 'soft' && basePB.has?.('soft.defis') ? (basePB.raw('soft.defis') as { text: string }[]) : null,
          ALCOHOL_DEFI_INDEXES,
          index,
          ambiance === 'soft'
        )
      : undefined
  const questionText = (index: number | undefined) => questionTextAt(basePB.raw('questions'), index)
  const difficulty = room.settings?.difficulty && DIFFICULTIES.includes(room.settings.difficulty)
    ? room.settings.difficulty
    : 'normal'

  // Positions AFFICHÉES (le pion avance case par case, l'état réel a déjà sauté).
  const shownPosOf = (id: string) => shownPositions[id] ?? view.players.find((p) => p.id === id)?.position ?? 0
  const leaderPos = Math.max(...view.players.map((p) => shownPosOf(p.id)))
  const activeShownPos = shownTurnPlayer ? shownPosOf(shownTurnPlayer.id) : null

  const effectChips: EffectChip[] = []
  view.players.forEach((p) => {
    const base = { playerId: p.id, playerName: p.name }
    if (p.protected && (p.protectionTurnsLeft ?? 0) > 0) {
      effectChips.push({
        ...base, id: `prot-${p.id}`, kind: 'protection', title: tGame('effects.protection'),
        desc: tGame('effects.protectionDesc'), remaining: p.protectionTurnsLeft ?? 1,
      })
    }
    if (p.cursed > 0) {
      effectChips.push({
        ...base, id: `curse-${p.id}`, kind: 'curse', title: tGame('effects.curse'),
        desc: tGame('effects.curseDesc'), remaining: p.cursed,
      })
    }
    if (p.linkedTo && (p.linkedTurns ?? 0) > 0) {
      const linked = view.players.find((o) => o.id === p.linkedTo)
      effectChips.push({
        ...base, id: `link-${p.id}`, kind: 'chain', title: tGame('effects.chain'),
        desc: tGame('effects.chainDesc'), remaining: p.linkedTurns ?? 1, linkedName: linked?.name,
      })
    }
    if (p.skipNextTurn) {
      effectChips.push({
        ...base, id: `skip-${p.id}`, kind: 'skip', title: tGame('effects.skipTurn'),
        desc: tGame('effects.skipTurnDesc'), remaining: 1,
      })
    }
    if (p.anchored) {
      effectChips.push({
        ...base, id: `anchor-${p.id}`, kind: 'anchor', title: tGame('effects.anchor'),
        desc: tGame('effects.anchorDesc'), remaining: 1,
      })
    }
    if (p.mirrorDrinkTargetId && (p.mirrorDrinkTurns ?? 0) > 0) {
      const target = view.players.find((o) => o.id === p.mirrorDrinkTargetId)
      effectChips.push({
        ...base, id: `mirror-${p.id}`, kind: 'mirror', title: tGame('effects.mirror'),
        desc: target
          ? tGame('effects.mirrorDescOneWay', { a: p.name, b: target.name })
          : tGame('effects.mirrorDescShortOneWay'),
        remaining: p.mirrorDrinkTurns ?? 1, linkedName: target?.name,
      })
    }
  })

  /** Légende statique de tous les effets possibles (mêmes icônes/couleurs que les pastilles actives). */
  const legendEffects: { kind: PbEffectKind; title: string; desc: string }[] = [
    { kind: 'protection', title: tGame('effects.protection'), desc: tGame('effects.protectionDesc') },
    { kind: 'curse', title: tGame('effects.curse'), desc: tGame('effects.curseDesc') },
    { kind: 'chain', title: tGame('effects.chain'), desc: tGame('effects.chainDesc') },
    { kind: 'skip', title: tGame('effects.skipTurn'), desc: tGame('effects.skipTurnDesc') },
    { kind: 'anchor', title: tGame('effects.anchor'), desc: tGame('effects.anchorDesc') },
    { kind: 'mirror', title: tGame('effects.mirror'), desc: tGame('effects.mirrorDescShortOneWay') },
  ]

  /** Sous les effets en cours, la légende ne répète pas ceux qui viennent d'être décrits. */
  const otherEffects = legendEffects.filter((e) => !effectChips.some((chip) => chip.kind === e.kind))

  const ranking = rankByShown(view.players, shownPosOf)
  const finalRanking = [...view.players].sort((a, b) => b.position - a.position)
  /** Rang du joueur dans la table : couleur de son pion, la même que sur la TV. */
  const pawnOf = (id: string, size: number, active = false, children?: ReactNode, standing = false) => {
    const index = Math.max(0, view.players.findIndex((p) => p.id === id))
    const { look, initial } = tablePawnOf(tablePawns, id, view.players[index]?.name ?? '')
    return (
      <PbPawn look={look} initial={initial} colorIndex={index} size={size} active={active} standing={standing}>
        {children}
      </PbPawn>
    )
  }

  const sendAction = async (
    action: 'roll' | 'resolve',
    choice?: ResolveChoice
  ): Promise<{ view?: { lastDice?: number | null } } | null> => {
    // Le serveur diffuse le nouvel état (SSE) → useOnlineRoom rafraîchit la vue ;
    // le hook, lui, annonce les refus (pas ton tour, expulsion…).
    const res = await postAction({ action, expectedVersion: room.stateVersion, choice })
    return (res?.data ?? null) as { view?: { lastDice?: number | null } } | null
  }

  const handleRoll = () => runDiceAction(() => sendAction('roll'))
  // « Relancer » de la case Chance : un vrai lancer, avec le même dé à l'écran.
  const handleChanceReroll = () => runDiceAction(() => sendAction('resolve', { chanceChoice: 'reroll' }))

  const runDiceAction = (send: () => Promise<{ view?: { lastDice?: number | null } } | null>) => {
    if (busy || rolling || !user) return
    setRolling(true)
    rollFallbackRef.current = null
    const rollStartedAt = Date.now()
    const meIcon = pawnOf(user.id, 17)
    const meName = view.players.find((p) => p.id === user.id)?.name ?? ''
    setDiceOverlay({ phase: 'rolling', playerName: meName, playerIcon: meIcon })

    const clear = () => {
      setDiceOverlay(null)
      setRolling(false)
      diceSkipRef.current = null
    }
    const showResult = (dice: number) => {
      // Le résultat est déjà tiré par le serveur : on l'affiche, on le laisse
      // lire un instant, puis le pion part (animation case par case).
      setDiceOverlay({ phase: 'result', value: dice, playerName: meName, playerIcon: meIcon })
      diceTimerRef.current = setTimeout(clear, 750)
      diceSkipRef.current = () => {
        if (diceTimerRef.current) clearTimeout(diceTimerRef.current)
        clear()
      }
    }

    // Filet de sécurité : si la réponse HTTP se perd (connexions saturées),
    // le SSE/polling apportera l'état quand même — on récupère le dé depuis
    // la vue, ou on ferme l'overlay plutôt que de le laisser tourner à vide.
    let settled = false
    const fallback = setTimeout(() => {
      if (settled) return
      settled = true
      const dice = rollFallbackRef.current
      if (typeof dice === 'number') showResult(dice)
      else clear()
    }, 5000)

    void send().then((body) => {
      if (settled) return
      settled = true
      clearTimeout(fallback)
      const dice = body?.view?.lastDice
      if (typeof dice === 'number') {
        // Durée MINIMALE de roulement : un serveur très rapide ne doit pas
        // court-circuiter l'animation (le dé paraissait « instantané »).
        const wait = Math.max(0, 700 - (Date.now() - rollStartedAt))
        diceTimerRef.current = setTimeout(() => showResult(dice), wait)
      } else {
        clear()
      }
    })
  }

  // La fenêtre de décision s'ouvre une fois le pion arrivé sur sa case.
  const showChoice = isMyDecision && boardSettled && !rolling
  const pendingCase = pending ? (pending.case ?? view.lastCase ?? null) : null
  const pendingTitle = pending
    ? pending.caseType === 'double-case' && pending.cases?.length
      ? `${caseLabel('double-case')} (${pending.cases.map((c) => caseLabel(c.type)).join(' + ')})`
      : pending.via
        ? t('caseVia', { via: caseLabel(pending.via), case: caseLabel(pending.caseType) })
        : caseLabel(pending.caseType)
    : ''
  const pendingDetail = (() => {
    if (!pending || !pendingCase) return null
    if (pendingCase.type === 'defi') {
      const challenge = defiText(pendingCase.defiIndex)
      return challenge
        ? tPB('caseDescriptions.defi', { challenge, count: pendingCase.effect })
        : null
    }
    if (pendingCase.type === 'question') {
      const question = questionText(pendingCase.questionIndex)
      return question
        ? tPB('caseDescriptions.questionAsked', { question, count: pendingCase.effect })
        : tPB('caseDescriptions.question', { count: pendingCase.effect })
    }
    return null
  })()
  const randomTarget = (allowSelf: boolean) => {
    const pool = randomTargetPool(view.players, active?.id, allowSelf)
    const pick = pool[Math.floor(Math.random() * pool.length)]
    if (pick) void sendAction('resolve', { targetId: pick })
  }
  const actorFromForSpectacle = (() => {
    const actorId = view.lastInteraction?.actorId
    if (!actorId) return undefined
    return (
      view.lastOutcome?.changes.find((c) => c.playerId === actorId)?.from ??
      view.players.find((p) => p.id === actorId)?.position
    )
  })()
  const noteLines = (outcome: LastOutcome) =>
    noteMessages(outcome.notes, (id) => nameOf(id), outcome.actorId).map((msg) => tPB(msg.key, msg.values))
  // Le détail d'une case jouée : verdict du défi, choix Chance, notes du moteur.
  const outcomeExtras = (outcome: LastOutcome): string[] => {
    const lines: string[] = []
    if (outcome.succeeded === true) {
      lines.push(tGame('outcomes.challengeSuccess', { player: nameOf(outcome.targetId) }))
    }
    if (outcome.chanceChoice === 'reroll') lines.push(tGame('dialogs.chanceReroll'))
    if (outcome.chanceChoice === 'plus2') lines.push(tGame('dialogs.chanceAdvance'))
    return [...lines, ...noteLines(outcome)]
  }
  const outcomeTitle = (outcome: LastOutcome) =>
    outcome.effectiveCase
      ? t('caseVia', { via: caseLabel(outcome.caseType), case: caseLabel(outcome.effectiveCase.type) })
      : outcome.cases?.length
        ? `${caseLabel(outcome.caseType)} (${outcome.cases.map((c) => caseLabel(c.type)).join(' + ')})`
        : caseLabel(outcome.caseType)
  /** Qui boit combien, puis qui bouge où : les lignes de la fenêtre d'effet du jeu local. */
  const changeRows = (changes: LastOutcomeChange[]) => {
    const known = changes.filter((c) => view.players.some((p) => p.id === c.playerId))
    const drinkers = known.filter((c) => c.drinks > 0)
    const movers = known.filter((c) => c.to !== c.from)
    const rowClass = 'flex min-h-[44px] items-center gap-2.5 border-t-2 border-dashed border-line/40 first:border-t-0'
    const unit = (count: number) => tGame('verdict.unit', { count })
    const amounts = [...new Set(drinkers.map((c) => c.drinks))].sort((a, b) => b - a)
    return (
      <>
        {drinkers.length > 0 && (
          <ul>
            {drinkers.length <= MAX_CHANGE_ROWS
              ? drinkers.map((c) => (
                  <li key={c.playerId} className={rowClass}>
                    {pawnOf(c.playerId, 22)}
                    <span className="flex min-w-0 flex-1 items-baseline gap-2">
                      {playerName(c.playerId, 'min-w-0 truncate font-poster text-[26px] leading-[1.15]')}
                      <span aria-hidden className="dots-leader min-w-[12px]" />
                      <span aria-hidden className="shrink-0 font-poster text-[40px] leading-none text-red-300">{c.drinks}</span>
                      <span aria-hidden className="shrink-0 text-[15px] font-bold">{unit(c.drinks)}</span>
                      <span className="sr-only">{tGame('verdict.drinks', { count: c.drinks })}</span>
                    </span>
                  </li>
                ))
              : amounts.map((count) => (
                  <li key={count} className="flex items-baseline gap-2 border-t-2 border-dashed border-line/40 py-1.5 first:border-t-0">
                    <span className="shrink-0 font-poster text-[40px] leading-none text-red-300">{count}</span>
                    <span className="shrink-0 text-[15px] font-bold">{unit(count)}</span>
                    <span className="min-w-0 flex-1 break-words pl-1.5 text-base font-semibold leading-snug">
                      {drinkers.filter((c) => c.drinks === count).map((c) => nameOf(c.playerId)).join(', ')}
                    </span>
                  </li>
                ))}
          </ul>
        )}
        {movers.length > 0 && (
          <ul
            className={cn(
              drinkers.length > 0 && 'border-t-2 border-dashed border-line/40',
              movers.length > MAX_CHANGE_ROWS && 'flex flex-wrap gap-1.5 py-2'
            )}
          >
            {movers.map((c) =>
              movers.length <= MAX_CHANGE_ROWS ? (
                <li key={c.playerId} className={rowClass}>
                  {pawnOf(c.playerId, 22)}
                  <span className="flex min-w-0 flex-1 items-baseline gap-2">
                    {playerName(c.playerId, 'min-w-0 truncate font-poster text-[26px] leading-[1.15]')}
                    <span aria-hidden className="dots-leader min-w-[12px]" />
                    <ArrowRight aria-hidden className="h-5 w-5 shrink-0 self-center" strokeWidth={2.6} />
                    <span className="shrink-0 whitespace-nowrap font-poster text-[26px] leading-none">{caseNumber(c.to)}</span>
                  </span>
                </li>
              ) : (
                <li
                  key={c.playerId}
                  className="inline-flex h-9 max-w-full items-center gap-1.5 rounded-full border-2 border-line bg-sheet pl-2 pr-3 text-[15px] font-semibold"
                >
                  {pawnOf(c.playerId, 18)}
                  {playerName(c.playerId, 'min-w-0 truncate')}
                  <ArrowRight aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2.6} />
                  <span className="sr-only">{t('caseLabel')} </span>
                  <span className="font-poster text-[22px] leading-none">{c.to + 1}</span>
                </li>
              )
            )}
          </ul>
        )}
      </>
    )
  }
  const outcomeBody = (outcome: LastOutcome, showNothing: boolean) => {
    const extras = outcomeExtras(outcome)
    return (
      <>
        {changeRows(outcome.changes)}
        {extras.map((line, i) => (
          <p
            key={i}
            className={cn(
              'mt-1.5 text-pretty leading-snug',
              outcome.changes.length > 0 ? 'text-base font-medium' : 'text-[17px] font-semibold'
            )}
          >
            {line}
          </p>
        ))}
        {outcome.changes.length === 0 && extras.length === 0 && showNothing && (
          <p className="mt-1.5 font-poster text-[24px] leading-none text-emerald-300">{t('outcomeNothing')}</p>
        )}
      </>
    )
  }
  const diceMark = (value: number, className: string) => {
    const Icon = DICE_ICONS[value - 1]
    return Icon ? <Icon role="img" aria-label={`${t('dice')} ${value}`} className={cn('shrink-0', className)} /> : null
  }
  /** Le repère du joueur qui regarde, au-dessus de son pion : la couleur dit déjà le tour. */
  const meMarker = (onCase: number) => (
    <svg
      aria-hidden
      viewBox="0 0 14 11"
      className="pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 overflow-visible"
      style={{ width: `calc(${onCase <= 1 ? 17 : 11}px * var(--pb-cell, 1))`, bottom: '100%' }}
    >
      <path
        d="M1.5 1.5h11L7 9.5z"
        strokeWidth={2.4}
        strokeLinejoin="round"
        style={{ fill: 'rgb(var(--carton-rgb))', stroke: 'rgb(var(--coal-rgb))' }}
      />
    </svg>
  )
  const lastLanding = landingIndex(view.players, view.lastOutcome)

  // « À qui le tour » : le joueur au tour, ou celui qui doit décider (la cible
  // choisit pile ou face, le lanceur juge le défi) une fois le pion posé.
  const deciding = Boolean(pending) && boardSettled && !finished
  const bannerPlayer = deciding ? decider ?? shownTurnPlayer : shownTurnPlayer
  const bannerMine = !finished && (deciding ? isMyDecision : isMyTurn)
  // Pas de compte à rebours ici : la barre du bas est une région vivante, un
  // chiffre qui change chaque seconde y serait relu en boucle (il reste sur la
  // carte de la case en attente).
  const bannerHint =
    deciding && !isMyDecision && pending?.stage === 'verdict'
      ? t('verdictWaiting', { name: nameOf(pending.playerId), target: nameOf(pending.targetId) })
      : null

  const canRoll = isMyTurn && !pending && !finished
  const canConfirm = showChoice && choice?.kind === 'confirm' && Boolean(pending)
  /** Le geste de la case, avec les mots du jeu local. */
  const confirmLabel =
    pending?.caseType === 'roue' || pending?.caseType === 'roue-defis'
      ? tGame('wheel.spin')
      : pending?.caseType === 'de-honte'
        ? tGame('dialogs.rollD6')
        : t('continueCase')
  const barPlayer = bannerMine ? view.players.find((p) => p.id === user.id) ?? bannerPlayer : bannerPlayer
  // Mêmes départages que le moteur : le premier de la table parmi les ex æquo.
  const firstInRace = view.players.reduce((m, p) => (p.position > m.position ? p : m), view.players[0])
  const lastInRace = view.players.reduce((m, p) => (p.position < m.position ? p : m), view.players[0])

  const askLeave = async () => {
    setShowMenu(false)
    const ok = await confirm({
      title: t('leaveConfirm.title'),
      description: t('leaveConfirm.description'),
      confirmLabel: t('leaveConfirm.confirm'),
      cancelLabel: t('leaveConfirm.cancel'),
      tone: 'danger',
    })
    if (ok) void leaveRoom()
  }

  // Surcouches plein écran HORS de la scène (OnlineGameStage, z-20, est un
  // contexte d'empilement) : rendues dedans, le haut de la carte de fin et des
  // fenêtres de choix passait sous la barre du site.
  const portal = (node: ReactNode) => (typeof document === 'undefined' ? node : createPortal(node, document.body))

  return (
    <PawnFxLayer>
      {/* Spectacle des tirages (roue, pièce, dé de la honte) — visible par tous */}
      {portal(
      <>
      <InteractionSpectacle
        interaction={view.lastInteraction}
        caseLabel={view.lastInteraction ? caseLabel(view.lastInteraction.kind) : ''}
        actorName={
          view.lastInteraction
            ? view.players.find((p) => p.id === view.lastInteraction?.actorId)?.name ?? ''
            : ''
        }
        targetName={
          view.lastInteraction?.kind === 'pile-face'
            ? view.players.find((p) => p.id === (view.lastInteraction as { targetId?: string | null }).targetId)?.name ?? ''
            : ''
        }
        labels={{
          wheelSafe: t('spectacle.wheelSafe'),
          // gabarits avec {placeholders} interpolés par le composant → raw
          wheelDrinks: t.raw('spectacle.wheelDrinks') as string,
          wheelLegendSafe: t('spectacle.wheelLegendSafe'),
          wheelLegendDrink: t('spectacle.wheelLegendDrink'),
          pfWin: t('spectacle.pfWin'),
          pfLose: t.raw('spectacle.pfLose') as string,
          pile: t('spectacle.pile'),
          face: t('spectacle.face'),
          deHonteSafe: t('spectacle.deHonteSafe'),
          deHonteDrink: t('spectacle.deHonteDrink'),
          deHonteForward: t('spectacle.deHonteForward'),
          deHonteBack: t('spectacle.deHonteBack'),
          deHonteCannotBack: t('spectacle.deHonteCannotBack'),
        }}
        actorFromPosition={actorFromForSpectacle}
      />

      {/* Mise en scène du lancer de dé + flash de changement de tour */}
      <DiceOverlay
        state={diceOverlay}
        onSkip={() => diceSkipRef.current?.()}
        skipLabel={tGame('tapToSkip')}
      />
      <TurnOverlay
        activeKey={finished || !boardSettled ? null : active?.id ?? null}
        icon={active ? pawnOf(active.id, 44) : null}
        name={active?.name ?? ''}
        isSelf={isMyTurn}
        labelOf={`${tGame('turnOf')} ${active?.name ?? ''}`}
        labelSelf={tGame('yourTurn')}
        delayMs={1600}
      />
      </>
      )}

      {/* Flux de la partie : la scène (OnlineGameStage) défile, la barre d'action reste sous le pouce. */}
      <div className={cn('mx-auto flex w-full max-w-[1120px] flex-1 flex-col gap-3 p-3 sm:px-4', onlineActionBarPadding())}>
        {/* Démonté à l'écran de fin : son bouton micro y serait caché, la bulle vocale prend le relais. */}
        {!endRevealed && (
          <PhaseHeader
            // Le nom du jeu est déjà écrit dans la barre du site.
            phase={<span className="block pt-1">{t('turn', { count: view.turnCount })}</span>}
            right={
              <>
                <TutorialReopenButton onClick={tutorial.reopen} className="h-11 w-11" />
                <Button
                  type="button"
                  variant="outline"
                  size="gameIcon"
                  onClick={() => setShowMenu(true)}
                  aria-haspopup="dialog"
                  aria-label={t('menu.title')}
                >
                  <MoreHorizontal aria-hidden className="h-5 w-5" />
                </Button>
              </>
            }
          />
        )}

        {/* Joueur(s) parti(s) : en attente de leur retour avant remplacement par un bot */}
        {someoneLeft && (
          <Notice>
            {view.players
              .filter((p) => !p.isBot && p.leftAt)
              .map((p) => (
                <p key={p.id} className="font-semibold tabular-nums">
                  <PhaseCountdown endsAt={(p.leftAt ?? 0) + ONLINE_REPLACE_GRACE_MS}>
                    {({ seconds }) => t('waitingReturn', { name: p.name, seconds })}
                  </PhaseCountdown>
                </p>
              ))}
          </Notice>
        )}

        {/* Coup refusé (pas ton tour, expulsion…) — 3 s */}
        {actionError && (
          <Notice tone="error" role="alert">
            {actionError}
          </Notice>
        )}

        {/* Avertissement AFK (60 dernières secondes avant expulsion) : message
            direct « joue ! » pour le joueur au tour, informatif pour les autres. */}
        {afkWatch && afkTarget && !afkTarget.isBot && !afkTarget.leftAt && (
          <Notice tone="error">
            <p className="tabular-nums">
              <PhaseCountdown endsAt={turnStartedAt + ONLINE_REPLACE_GRACE_MS}>
                {({ seconds }) =>
                  afkTarget.id === user.id
                    ? t('afkWarningSelf', { seconds })
                    : t('afkWarning', { name: afkTarget.name, seconds })
                }
              </PhaseCountdown>
            </p>
          </Notice>
        )}

        {/* Plateau EN TÊTE, comme en local : le pion qui marche reste sous les yeux. */}
        <div className="pb-table">
          <div ref={boardRef} className="pb-board">
            <PawnTrails
              root={boardRef}
              pawns={view.players.map((p) => ({
                id: p.id,
                position: shownPosOf(p.id),
                trail: tablePawnOf(tablePawns, p.id, p.name).look.trail,
              }))}
            />
            <div className="pb-board-grid grid grid-cols-6 gap-1.5 sm:gap-2.5">
              {Array.from({ length: BOARD_SIZE }).map((_, index) => {
                const onCase = view.players.filter((p) => shownPosOf(p.id) === index)
                // Foule : soi et le joueur au tour d'abord, puis « +N » dans la dernière place.
                const crowded = onCase.length > MAX_CASE_PAWNS
                const rank = (id: string) => (id === user.id ? 0 : id === shownTurnPlayer?.id ? 1 : 2)
                const drawn = crowded
                  ? [...onCase].sort((a, b) => rank(a.id) - rank(b.id)).slice(0, MAX_CASE_PAWNS - 1)
                  : onCase
                const drawnSize = Math.min(onCase.length, MAX_CASE_PAWNS)
                const isStart = index === 0
                const isFinish = index === BOARD_SIZE - 1
                const isActiveCase = activeShownPos === index
                const isLeaderCase = index === leaderPos
                return (
                  <div
                    key={index}
                    className={cn(
                      'relative flex aspect-square items-center justify-center rounded-lg sm:rounded-xl',
                      isStart
                        ? 'pb-board-case pb-board-start'
                        : isFinish
                          ? 'pb-board-case pb-board-finish'
                          : 'pb-board-case',
                      isActiveCase && isLeaderCase
                        ? 'pb-board-highlight-both'
                        : isActiveCase
                          ? 'pb-board-highlight-active'
                          : isLeaderCase
                            ? 'pb-board-highlight-leader'
                            : ''
                    )}
                  >
                    {/* Numéro de case : au-dessus des pions, sur sa pastille (petit-buveur-board.css). */}
                    {!isFinish && (
                      <span className="pb-board-case-num absolute left-0.5 top-0.5 z-[3] sm:left-1 sm:top-1">
                        {isStart ? <Flag aria-hidden className="h-4 w-4 fill-current sm:h-5 sm:w-5" /> : index + 1}
                      </span>
                    )}
                    {isFinish && onCase.length === 0 && (
                      <Trophy aria-hidden className="pb-board-finish-icon h-8 w-8 sm:h-10 sm:w-10" />
                    )}
                    {isFinish && onCase.length > 0 && (
                      <Trophy aria-hidden className="pb-board-finish-icon absolute right-0.5 top-0.5 z-[3] h-4 w-4" />
                    )}
                    {onCase.length > 0 && (
                      <div
                        className={cn(
                          'pb-board-players absolute inset-0 grid place-content-center place-items-center gap-0.5 p-1',
                          pbPawnColumns(drawnSize)
                        )}
                      >
                        {drawn.map((p) => {
                          const isPlayerActive = p.id === shownTurnPlayer?.id
                          return (
                            <motion.span
                              key={p.id}
                              data-pawn-id={p.id}
                              layoutId={`token-${p.id}`}
                              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
                              title={p.name}
                              className={cn(
                                'relative flex items-center justify-center',
                                isPlayerActive ? 'z-10' : 'z-0'
                              )}
                            >
                              {pawnOf(
                                p.id,
                                pbPawnSize(drawnSize),
                                isPlayerActive,
                                <>
                                  {p.id === user.id && meMarker(drawnSize)}
                                  <FloatingDrinkBadge placement="above" deltas={drinkDeltas.filter((d) => d.playerId === p.id)} />
                                </>,
                                true
                              )}
                            </motion.span>
                          )
                        })}
                        {crowded && (
                          <span
                            className={cn('font-poster leading-none', isStart || isFinish ? 'text-coal' : 'text-cream')}
                            style={{ fontSize: 'calc(12px * var(--pb-cell, 1))' }}
                          >
                            +{onCase.length - drawn.length}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            {/* Case en attente d'une décision — visible par toute la table (qui décide : barre du bas) */}
            {pending && boardSettled && !finished && (
              <section className="overflow-hidden rounded-[18px] border-[2.5px] border-line bg-sheet">
                <CaseHeading
                  caseType={pending.caseType}
                  tokenSize={40}
                  className="last:border-b-0"
                  title={<span className="font-poster text-[28px] leading-[0.95]">{pendingTitle}</span>}
                >
                  {pending.targetId && (
                    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-base font-bold">
                      <ArrowRight aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2.6} />
                      <span className="truncate">{nameOf(pending.targetId)}</span>
                    </span>
                  )}
                </CaseHeading>
                <div className="space-y-1.5 px-4 py-3 empty:hidden">
                  {pendingDetail && <p className="text-pretty text-[17px] font-semibold leading-snug">{pendingDetail}</p>}
                  {!isMyDecision && pending.stage === 'side' && typeof pending.deadlineAt === 'number' && (
                    <p className="text-base font-medium tabular-nums">
                      <PhaseCountdown endsAt={pending.deadlineAt}>
                        {({ seconds }) => t('sideWaiting', { name: nameOf(pending.targetId), seconds })}
                      </PhaseCountdown>
                    </p>
                  )}
                </div>
              </section>
            )}

            {/* Dernière case résolue — carte flip teintée par la famille de case,
                retournée quand le pion de l'acteur est posé sur la case du dé. */}
            {view.lastCase && !pending && board.caseRevealed && (() => {
              const outcome =
                view.lastOutcome && view.lastOutcome.caseType === view.lastCase.type ? view.lastOutcome : null
              // Un défi (ou une question) rejoué par Répétition / Rewind porte son texte dans la case effective.
              const shownCase = outcome?.effectiveCase ?? view.lastCase
              const shownText =
                shownCase.type === 'defi'
                  ? defiText(shownCase.defiIndex)
                  : shownCase.type === 'question'
                    ? questionText(shownCase.questionIndex)
                    : undefined
              return (
                <CaseRevealCard
                  caseType={view.lastCase.type}
                  label={outcome ? outcomeTitle(outcome) : caseLabel(view.lastCase.type)}
                  revealKey={outcomeSignature(view) || `${view.turnCount}:${view.lastCase.type}:${view.lastDice ?? ''}`}
                  headerExtra={
                    <>
                      {outcome && (
                        <span className="min-w-0 truncate text-[15px] font-bold">{nameOf(outcome.actorId)}</span>
                      )}
                      {outcome && lastLanding != null && (
                        <span className="shrink-0 text-[15px] font-semibold">{caseNumber(lastLanding)}</span>
                      )}
                      {view.lastDice != null && diceMark(view.lastDice, 'ml-auto h-7 w-7')}
                    </>
                  }
                >
                  {/* Texte du défi ou de la question tirés (seuls les défis vérifiables sont tirés en ligne). */}
                  {shownText && <p className="mt-1.5 text-pretty text-[17px] font-semibold leading-snug">{shownText}</p>}
                  {/* CE QUE la case a fait : gorgées prises, déplacements, protections —
                      lisible avant que le joueur suivant ne joue. */}
                  {outcome &&
                    outcomeBody(
                      outcome,
                      getCaseMeta(view.lastCase.type).family !== 'neutral' &&
                        getCaseMeta(view.lastCase.type).family !== 'bonus'
                    )}
                </CaseRevealCard>
              )
            })()}

            {/* Effets actifs — une rangée de pastilles qui ouvre le détail et la légende */}
            {effectChips.length > 0 && (
              <button
                type="button"
                onClick={() => setShowLegend(true)}
                aria-haspopup="dialog"
                className="flex min-h-[44px] w-full items-center gap-2 rounded-2xl text-left"
              >
                <span className="sr-only">{tGame('effects.activeTitle')} :</span>
                <span className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                  {effectChips.map((e) => (
                    <span
                      key={e.id}
                      className="inline-flex h-10 max-w-full items-center gap-1.5 rounded-full border-2 border-line bg-sheet pl-2 pr-3 text-[15px] font-semibold"
                    >
                      {pawnOf(e.playerId, 20)}
                      <PbEffectIcon kind={e.kind} className="h-5 w-5" />
                      <span className="truncate">{e.playerName}</span>
                      <span className="sr-only">
                        {e.title}
                        {e.linkedName ? ` (${e.linkedName})` : ''}, {tGame('effects.turnsLeft', { count: e.remaining })}
                      </span>
                      <span aria-hidden className="font-poster text-[22px] leading-none">{e.remaining}</span>
                    </span>
                  ))}
                </span>
                <ChevronRight aria-hidden className="h-5 w-5 shrink-0" strokeWidth={2.6} />
              </button>
            )}

            {/* Classement : une ligne par joueur, écrite comme une carte de restaurant. */}
            <section className="rounded-[18px] border-[2.5px] border-line bg-sheet px-3 pb-2 pt-3">
              <div className="flex items-baseline gap-2 px-1.5 text-[15px] font-bold">
                <h2 className="min-w-0 flex-1 font-poster text-[28px] leading-none text-pop">{tGame('ranking')}</h2>
                <span aria-hidden className="w-14 shrink-0 text-right">{tGame('column.square')}</span>
                <span aria-hidden className="w-[4.75rem] shrink-0 text-right">{tGame('column.drinks')}</span>
              </div>
              <ol className="mt-1.5">
                {ranking.map((p, index) => {
                  const isActive = shownTurnPlayer?.id === p.id
                  return (
                    <li
                      key={p.id}
                      aria-current={isActive ? 'true' : undefined}
                      className={cn(
                        'flex min-h-[42px] items-center gap-2 rounded-xl px-1.5 transition-colors',
                        isActive && 'bg-gold text-coal'
                      )}
                    >
                      <span className={cn('shrink-0 text-center font-poster text-[26px] leading-none', ranking.length > 9 ? 'w-7' : 'w-5')}>{index + 1}</span>
                      {pawnOf(p.id, 22)}
                      <span className="flex min-w-0 flex-1 items-baseline gap-2 font-poster text-[25px] leading-[1.15]">
                        {playerName(p.id, 'min-w-0 truncate')}
                        {p.id === user.id && <span className="shrink-0 font-sans text-sm font-bold">{t('you')}</span>}
                        <span aria-hidden className="dots-leader min-w-[12px]" />
                      </span>
                      <span className="w-8 shrink-0 text-right font-poster text-[25px] leading-none">
                        <span className="sr-only">{tGame('column.square')} </span>
                        {shownPosOf(p.id) + 1}
                      </span>
                      <span className="w-[4.25rem] shrink-0 text-right font-poster text-[34px] leading-none">
                        <span className="sr-only">{tGame('column.drinks')} </span>
                        <PulsingCount value={drinksById[p.id] ?? p.drinks} className="inline-block" />
                      </span>
                    </li>
                  )
                })}
              </ol>
            </section>
          </div>
        </div>
      </div>

      {/* Barre d'action fixe — montée toute la partie (elle dit à qui le tour, en
          région vivante), jusqu'à l'écran de fin qui attend l'arrivée du pion. */}
      {!endRevealed && (
        <OnlineActionBar maxWidthClass="max-w-[1120px]">
          <div className="flex min-h-[4rem] items-center gap-2.5">
            {barPlayer && (
              <span
                aria-hidden
                className={cn(
                  'flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-line',
                  bannerMine ? 'bg-gold' : 'bg-paper'
                )}
              >
                {pawnOf(barPlayer.id, 34)}
              </span>
            )}
            <div
              role="status"
              aria-live="polite"
              aria-atomic="true"
              className={canRoll || canConfirm ? 'sr-only' : 'min-w-0 flex-1'}
            >
              <p className="line-clamp-2 break-words py-0.5 font-poster text-[30px] leading-[0.95]">
                {bannerMine ? tGame('yourTurn') : barPlayer ? tTurn('of', { name: barPlayer.name }) : tTurn('waiting')}
              </p>
              {bannerHint && <p className="mt-0.5 text-[15px] font-semibold leading-snug">{bannerHint}</p>}
            </div>
            {canRoll && (
              <Button
                type="button"
                variant="primary"
                size="page"
                onClick={handleRoll}
                disabled={!boardSettled || busy || rolling}
                aria-busy={rolling || undefined}
                className="min-w-0 flex-1 touch-manipulation select-none"
              >
                <span className="truncate">{rolling ? tGame('rolling') : t('rollDice')}</span>
              </Button>
            )}
            {/* Simple confirmation (roue, dé de la honte… : aucun choix à faire) */}
            {canConfirm && (
              <Button
                type="button"
                variant="primary"
                size="page"
                onClick={() => sendAction('resolve')}
                disabled={busy}
                aria-busy={busy || undefined}
                className="min-w-0 flex-1"
              >
                <span className="truncate">{confirmLabel}</span>
              </Button>
            )}
          </div>
        </OnlineActionBar>
      )}

      {/* Écran de victoire : une page de papier sous le store, comme la fin du jeu local. */}
      {portal(
      <AnimatePresence>
        {finished && endRevealed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            aria-label={winner ? tGame('victory.title', { name: winner.name }) : t('gameOver')}
            tabIndex={-1}
            ref={focusOnMount}
            className="fixed inset-0 z-[35] flex flex-col overflow-y-auto bg-paper pt-[calc(var(--bar-h)+var(--fringe-h))] text-ink outline-none"
          >
            <EndConfetti rain pieces={200} className="z-[2]" />
            <OnlineEndScreen
              won={winner?.id === user.id}
              rematchVotes={(view as { rematchVotes?: string[] }).rematchVotes ?? []}
              onRematch={voteRematch}
              onLeave={leaveRoom}
              header={
                <EndHeading
                  title={
                    <span className="break-words">
                      {winner ? tGame('victory.title', { name: winner.name }) : t('gameOver')}
                    </span>
                  }
                >
                  <p>{tGame('victory.summary', { count: view.turnCount, difficulty: tDiff(difficulty) })}</p>
                </EndHeading>
              }
              ranking={
                <EndScores title={tGame('finalRanking')}>
                  {finalRanking.map((p, index) => (
                    <RankingRow
                      key={p.id}
                      position={index + 1}
                      figure={
                        <WinPawn win={p.id === winner?.id ? tablePawnOf(tablePawns, p.id, p.name).look.win : null} soft={ambiance === 'soft'}>
                          {pawnOf(p.id, 32)}
                        </WinPawn>
                      }
                      name={playerName(p.id)}
                      mark={p.id === user.id ? t('you') : undefined}
                      value={tPB('wheel.sips', { count: p.drinks })}
                      note={caseNumber(p.position)}
                      mine={p.id === user.id}
                      lead={p.id === winner?.id}
                    />
                  ))}
                </EndScores>
              }
              xp={
                <XpGainBanner
                  won={winner?.id === user.id}
                  playerIds={view.players.map((p) => p.id)}
                  className="w-full max-w-md"
                />
              }
            />
          </motion.div>
        )}
      </AnimatePresence>
      )}

      {/* Fenêtres de décision — feuille du bas sur mobile, centrées sur desktop */}
      {portal(
      <AnimatePresence>
        {showChoice && pending && choice?.kind === 'target' && (
          <ChoiceSheet
            key="target"
            ariaLabel={tGame('target.title')}
            caseLabel={pendingTitle}
            caseType={pending.caseType}
            title={tGame('target.title')}
            hint={pendingDetail ?? tGame('target.hint')}
            footer={
              <div className={cn('grid gap-2', active && choice.allowSelf && 'grid-cols-2')}>
                <Button
                  type="button"
                  variant="quiet"
                  size="gameLg"
                  disabled={busy}
                  onClick={() => randomTarget(choice.allowSelf)}
                  className="min-w-0 px-3"
                >
                  <span className="truncate">{tGame('target.random')}</span>
                </Button>
                {active && choice.allowSelf && (
                  <Button
                    type="button"
                    variant="quiet"
                    size="gameLg"
                    disabled={busy}
                    onClick={() => sendAction('resolve', { targetId: active.id })}
                    className="min-w-0 gap-2.5 px-3"
                  >
                    {pawnOf(active.id, 26)}
                    {tGame('target.meShort')}
                    <span className="sr-only">{active.name}</span>
                  </Button>
                )}
              </div>
            }
          >
            {/* Cibles (hors soi-même — voir « Moi » quand la case l'autorise) */}
            <div className="grid gap-2">
              {view.players
                .filter((p) => p.id !== active?.id)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={busy}
                    onClick={() => sendAction('resolve', { targetId: p.id })}
                    className="flex min-h-[58px] w-full items-center gap-3 rounded-2xl border-2 border-line bg-sheet px-3 py-1.5 text-left text-ink transition-colors hover:bg-gold/40 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50"
                  >
                    {pawnOf(p.id, 30)}
                    {playerName(p.id, 'min-w-0 flex-1 truncate font-poster text-[28px] leading-[1.15]')}
                    <span className="shrink-0 text-[15px] font-semibold">{caseNumber(shownPosOf(p.id))}</span>
                  </button>
                ))}
            </div>
          </ChoiceSheet>
        )}

        {/* Défi / Question : le joueur au tour arbitre */}
        {showChoice && pending && choice?.kind === 'verdict' && (
          <ChoiceSheet
            key="verdict"
            ariaLabel={tGame('challengeQuestion')}
            caseLabel={pendingTitle}
            caseType={pending.caseType}
            aside={
              pending.targetId ? <span className="min-w-0 truncate text-base font-bold">{nameOf(pending.targetId)}</span> : null
            }
            title={tGame('challengeQuestion')}
            hint={pendingDetail && <span className="block text-[19px] font-semibold">{pendingDetail}</span>}
            footer={
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="primary"
                  size="gameLg"
                  disabled={busy}
                  onClick={() => sendAction('resolve', { succeeded: true })}
                  className={CHOICE_BUTTON}
                >
                  {tGame('challengeSuccess')}
                </Button>
                <Button
                  type="button"
                  variant="quiet"
                  size="gameLg"
                  disabled={busy}
                  onClick={() => sendAction('resolve', { succeeded: false })}
                  className={CHOICE_BUTTON}
                >
                  {tGame('challengeDrink', { count: pendingCase?.effect ?? 0 })}
                </Button>
              </div>
            }
          />
        )}

        {/* Pile ou face : la CIBLE choisit son côté */}
        {showChoice && pending && choice?.kind === 'side' && (
          <ChoiceSheet
            key="side"
            ariaLabel={tGame('dialogs.coinFlip')}
            caseLabel={pendingTitle}
            caseType={pending.caseType}
            title={t('sidePrompt', { actor: nameOf(pending.playerId) })}
            hint={
              <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-bold">{tGame('dialogs.drinksToTake', { count: pendingCase?.effect || 2 })}</span>
                {typeof pending.deadlineAt === 'number' && (
                  <PhaseCountdown endsAt={pending.deadlineAt}>
                    {({ seconds }) => <span className="tabular-nums">{t('secondsLeft', { seconds })}</span>}
                  </PhaseCountdown>
                )}
              </span>
            }
          >
            <div className="grid grid-cols-2 gap-2.5">
              {(['pile', 'face'] as const).map((side) => (
                <Button
                  key={side}
                  type="button"
                  variant="quiet"
                  size="gameLg"
                  disabled={busy}
                  onClick={() => sendAction('resolve', { side })}
                  className="h-auto flex-col gap-3 px-3 py-4 text-[30px] leading-none [@media(max-height:520px)]:flex-row [@media(max-height:520px)]:py-2"
                >
                  <CoinFace side={side} className="h-20 w-20" />
                  {tPB(`coinFlip.${side}`)}
                </Button>
              ))}
            </div>
          </ChoiceSheet>
        )}

        {/* Chance : relancer le dé (lancer complet) ou avancer de 2 cases, sans cible */}
        {showChoice && pending && choice?.kind === 'chance' && (
          <ChoiceSheet
            key="chance"
            ariaLabel={tGame('dialogs.chance')}
            caseLabel={pendingTitle}
            caseType={pending.caseType}
            title={tGame('dialogs.chancePrompt')}
          >
            <div className="grid gap-2.5">
              <Button type="button" variant="quiet" size="gameLg" disabled={busy} onClick={handleChanceReroll} className={CHOICE_BUTTON}>
                {tGame('dialogs.chanceReroll')}
              </Button>
              <Button
                type="button"
                variant="quiet"
                size="gameLg"
                disabled={busy}
                onClick={() => sendAction('resolve', { chanceChoice: 'plus2' })}
                className={CHOICE_BUTTON}
              >
                {tGame('dialogs.chanceAdvance')}
              </Button>
            </div>
          </ChoiceSheet>
        )}

        {showChoice && pending && choice?.kind === 'teleport' && (
          <ChoiceSheet
            key="teleport"
            ariaLabel={t('teleportPrompt')}
            caseLabel={pendingTitle}
            caseType={pending.caseType}
            title={t('teleportPrompt')}
          >
            <div className="grid gap-2.5">
              <Button
                type="button"
                variant="quiet"
                size="gameLg"
                disabled={busy}
                onClick={() => sendAction('resolve', { option: 'leader' })}
                className={CHOICE_BUTTON}
              >
                {tGame('dialogs.teleportLeader', { name: firstInRace?.name ?? '' })}
              </Button>
              <Button
                type="button"
                variant="quiet"
                size="gameLg"
                disabled={busy}
                onClick={() => sendAction('resolve', { option: 'last' })}
                className={CHOICE_BUTTON}
              >
                {tGame('dialogs.teleportLast', { name: lastInRace?.name ?? '' })}
              </Button>
            </div>
          </ChoiceSheet>
        )}
      </AnimatePresence>
      )}

      {/* Menu de la partie (⋯) : historique, effets, son, quitter (confirmé) */}
      <Dialog open={showMenu} onOpenChange={setShowMenu}>
        <DialogContent showCloseButton={false} onEscapeKeyDown={allowEscapeClose} className={DIALOG_SHEET}>
          <PbDialogClose label={tCommon('close')} />
          <DialogHeader>
            <DialogTitle className="flex min-h-[44px] items-center pr-14 text-pop">{t('menu.title')}</DialogTitle>
          </DialogHeader>
          <p className="flex items-baseline gap-2 text-base font-semibold">
            {tGame('victory.difficulty')}
            <span aria-hidden className="dots-leader" />
            <span className="font-poster text-[26px] leading-none">{tDiff(difficulty)}</span>
          </p>
          <div className="grid gap-2">
            <Button
              type="button"
              variant="quiet"
              size="game"
              className="w-full justify-start gap-3"
              onClick={() => {
                setShowMenu(false)
                setShowHistory(true)
              }}
            >
              <History aria-hidden className="h-5 w-5 shrink-0" />
              {t('history.title')}
            </Button>
            <Button
              type="button"
              variant="quiet"
              size="game"
              className="w-full justify-start gap-3"
              onClick={() => {
                setShowMenu(false)
                setShowLegend(true)
              }}
            >
              <HelpCircle aria-hidden className="h-5 w-5 shrink-0" />
              {t('effectsLegend')}
            </Button>
            <Button
              type="button"
              variant="quiet"
              size="game"
              className="w-full justify-start gap-3"
              onClick={toggleMuted}
            >
              {muted ? (
                <VolumeX aria-hidden className="h-5 w-5 shrink-0" />
              ) : (
                <Volume2 aria-hidden className="h-5 w-5 shrink-0" />
              )}
              {muted ? tGame('soundOn') : tGame('soundOff')}
            </Button>
            <Button
              type="button"
              variant="danger"
              size="game"
              className="w-full justify-start gap-3"
              onClick={() => void askLeave()}
            >
              <LogOut aria-hidden className="h-5 w-5 shrink-0" />
              {t('menu.leave')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {confirmDialog}

      {/* Effets en cours + légende des effets — informative, fermable (contrairement aux fenêtres de choix). */}
      <Dialog open={showLegend} onOpenChange={setShowLegend}>
        <DialogContent
          showCloseButton={false}
          onEscapeKeyDown={allowEscapeClose}
          className={DIALOG_SHEET}
        >
          <PbDialogClose label={tCommon('close')} />
          <DialogHeader>
            <DialogTitle className="flex min-h-[44px] items-center pr-14 text-pop">
              {effectChips.length > 0 ? tGame('effects.activeTitle') : t('effectsLegend')}
            </DialogTitle>
          </DialogHeader>
          {effectChips.length > 0 && (
            <>
              <ul className="-my-3">
                {effectChips.map((e) => (
                  <li key={e.id} className="border-t-2 border-dashed border-line/40 py-3 first:border-t-0">
                    <div className="flex items-baseline gap-2">
                      <PbEffectIcon kind={e.kind} className="h-5 w-5 self-center" />
                      <span className="font-poster text-[26px] leading-none">{e.title}</span>
                      <span aria-hidden className="dots-leader" />
                      <span className="shrink-0 text-[15px] font-bold">{tGame('effects.turnsLeft', { count: e.remaining })}</span>
                    </div>
                    <div className="mt-1.5 flex min-w-0 items-center gap-1.5 text-base font-bold">
                      {pawnOf(e.playerId, 22)}
                      <span className="truncate">{e.playerName}</span>
                      {e.linkedName && (
                        <>
                          <ArrowRight aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2.6} />
                          <span className="truncate">{e.linkedName}</span>
                        </>
                      )}
                    </div>
                    <p className="mt-1 text-pretty text-[15px] font-medium leading-snug">{e.desc}</p>
                  </li>
                ))}
              </ul>
              {otherEffects.length > 0 && (
                <h3 className="mt-2 font-poster text-[28px] leading-none text-pop">{t('effectsLegend')}</h3>
              )}
            </>
          )}
          <ul className="-my-2.5">
            {otherEffects.map((e) => (
              <li key={e.kind} className="flex items-start gap-3 border-t-2 border-dashed border-line/40 py-2.5 first:border-t-0">
                <PbEffectIcon kind={e.kind} className="mt-0.5 h-6 w-6" />
                <div className="min-w-0 flex-1">
                  <p className="font-poster text-[24px] leading-none">{e.title}</p>
                  <p className="mt-1 text-pretty text-[15px] font-medium leading-snug">{e.desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>

      {/* Historique des effets précédents — informatif, fermable */}
      <Dialog open={showHistory} onOpenChange={setShowHistory}>
        <DialogContent
          showCloseButton={false}
          onEscapeKeyDown={allowEscapeClose}
          className={DIALOG_SHEET}
        >
          <PbDialogClose label={tCommon('close')} />
          <DialogHeader>
            <DialogTitle className="flex min-h-[44px] items-center pr-14 text-pop">{t('history.title')}</DialogTitle>
          </DialogHeader>
          {(view.outcomeHistory ?? []).length === 0 ? (
            <p className="py-6 text-center text-base font-semibold">{t('history.empty')}</p>
          ) : (
            <ul className="-my-3">
              {[...(view.outcomeHistory ?? [])].reverse().map((entry, i) => (
                <li
                  key={`${entry.turn}-${entry.caseType}-${i}`}
                  className="border-t-2 border-dashed border-line/40 py-3 first:border-t-0"
                >
                  <div className="flex items-center gap-2.5">
                    <CaseToken caseType={entry.caseType} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-poster text-[24px] leading-none">{outcomeTitle(entry)}</p>
                      <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[15px] font-semibold leading-snug">
                        {playerName(entry.actorId, 'min-w-0 truncate')}
                        {entry.dice != null && diceMark(entry.dice, 'h-5 w-5')}
                      </p>
                    </div>
                    <span className="shrink-0 text-[15px] font-bold">{t('turn', { count: entry.turn })}</span>
                  </div>
                  {outcomeBody(entry, true)}
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      </Dialog>

      {portal(
        <AnimatePresence>
          {tutorial.open && <GameTutorialModal gameId="petit-buveur" onClose={tutorial.close} />}
        </AnimatePresence>
      )}
    </PawnFxLayer>
  )
}
