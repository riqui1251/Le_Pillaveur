"use client"

import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { motion, AnimatePresence, useAnimationControls, useReducedMotion } from 'framer-motion'
import {
  Bomb,
  Check,
  Crosshair,
  Hourglass,
  Loader2,
  LogOut,
  MoveHorizontal,
  MoveVertical,
  Skull,
  TriangleAlert,
  X,
} from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { GameOnlineLobby } from './GameOnlineLobby'
import { EndConfetti } from './EndConfetti'
import { PhaseCountdown } from './PhaseCountdown'
import { PhaseHeader } from './PhaseHeader'
import { OnlineActionBar, onlineActionBarPadding } from './OnlineActionBar'
import { TurnBanner } from '@/components/game/TurnBanner'
import { useConfirmAction } from '@/components/game/ConfirmActionDialog'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import { sided } from '@/lib/corner/end-stage'
import { cn } from '@/lib/utils'
import {
  TC_MODES,
  TC_PLACEMENT_MS,
  TC_REJOIN_GRACE_MS,
  otherTeam,
  tcActorPlaysAuto,
  type TCClientView,
  type TeamId,
} from '@/lib/toucher-coule/engine'
import { TC_MIN_CELL_PX, tcBombCells, tcBombFits, tcCellPx, tcColumnLetter, tcCoord, tcShipCells } from '@/lib/toucher-coule/board'
import { botAvatarFromName, botTickDelayMs } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { useAdvanceTick, useAfkTick, useBotReferee } from '@/hooks/useBotReferee'
import { useGameAction } from '@/hooks/useGameAction'
import { GameTutorialModal, TutorialReopenButton, useGameTutorial } from './GameTutorialModal'
import { OnlinePlayerName, RankCrest, useMemberCosmetics } from './OnlinePlayerTag'
import { XpGainBanner } from './XpGainBanner'
import { OnlineEndScreen } from './OnlineEndScreen'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'

/**
 * Écran de jeu Toucher-Coulé EN LIGNE (serveur-autoritaire).
 *
 * La vue reçue est déjà filtrée par le serveur : les navires ennemis non
 * touchés n'arrivent jamais au client. Mobile-first : une seule grille à la
 * fois, cases d'au moins 30 px (la grille défile de côté en 12×12 et 14×14),
 * coordonnées « C4 » en marge, et un tir en deux temps : viser, puis
 * « Tirer en C4 » dans la barre du bas.
 */

function parseView(json: string | null | undefined): TCClientView | null {
  if (!json) return null
  try {
    const v = JSON.parse(json) as TCClientView
    return Array.isArray(v.players) && v.shotsAt ? v : null
  } catch {
    return null
  }
}

const TEAM_LABEL: Record<TeamId, string> = { A: 'A', B: 'B' }

/**
 * L'avertissement AFK (« joue ! ») s'affiche pendant les 60 dernières secondes
 * avant l'expulsion (elle-même à 3 min d'inactivité, validée côté serveur).
 */
const AFK_WARN_AFTER_MS = ONLINE_REPLACE_GRACE_MS - 60_000

/** Durée d'un message de tap refusé dans la barre du bas. */
const NOTICE_MS = 3000
/** Durée du flash rouge sur les cases d'un placement ou d'une bombe refusés. */
const REJECT_FLASH_MS = 900

/** Géométrie de la grille : colonne des numéros, ligne des lettres, écart entre cases. */
const BOARD_LABEL_PX = 14
const BOARD_HEADER_PX = 18
const BOARD_GAP_PX = 2
/** Bord et marge du cadre, des deux côtés (`border-[2.5px] p-1`). */
const BOARD_FRAME_PX = 13
/** Ce que l'écran garde autour des cases : bandeau, tour, annonce, repères, barre du bas. */
const BOARD_CHROME_PX = 430
/** Bateau : retrait dans sa case en travers, et débord sur l'écart pour souder deux cases voisines. */
const HULL_INSET_PX = 3
const HULL_JOIN_PX = -BOARD_GAP_PX / 2

// Le rendu serveur ne mesure rien ; côté client, la grille prend sa taille
// AVANT la première peinture (pas d'image où elle saute de 30 px à 38 px).
const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/** Bleu contre rouge, comme sur les règles du jeu et la télé. */
const TEAM_FILL: Record<TeamId, string> = { A: 'bg-chip-blue text-cream', B: 'bg-suit-red text-cream' }

function TeamDot({ team }: { team: TeamId }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-coal pt-px font-poster text-[20px] leading-none',
        TEAM_FILL[team]
      )}
    >
      {TEAM_LABEL[team]}
    </span>
  )
}

function vibrate(ms: number) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    // vibration non supportée — silencieux
  }
}

type ShotState = 'hit' | 'miss' | undefined

const SEA = 'bg-chip-blue'
/** Bateau d'un coéquipier pendant le placement : gris, on ne le déplace pas. */
const MATE_TONE = 'bg-[#a9b4c9]'

/**
 * Marque d'une case, doublée d'une forme (pas seulement d'une couleur) :
 * croix pour touché, crâne pour coulé, rond dans l'eau pour raté. Les emojis
 * de 11 px (💥/💀) se confondaient à bout de bras.
 */
function ShotMark({ shot, sunk }: { shot: ShotState; sunk: boolean }) {
  if (sunk) return <Skull aria-hidden strokeWidth={2.4} className="relative h-[58%] w-[58%] text-cream" />
  if (shot === 'hit') return <X aria-hidden strokeWidth={4} className="relative h-[72%] w-[72%] text-cream" />
  if (shot === 'miss') return <span aria-hidden className="relative aspect-square w-[50%] rounded-full border-[3px] border-cream" />
  return null
}

/** Ce qu'une case porte d'un bateau : son sens, et si c'en est la poupe ou la proue. */
type HullPart = { horizontal: boolean; first: boolean; last: boolean }

/** Cases → morceau de bateau, pour dessiner la coque d'un seul tenant. */
function hullParts(ships: readonly (readonly number[] | undefined)[]): Map<number, HullPart> {
  const parts = new Map<number, HullPart>()
  for (const ship of ships) {
    if (!ship) continue
    const cells = [...ship].sort((a, b) => a - b)
    const horizontal = cells.length < 2 || cells[1] - cells[0] === 1
    cells.forEach((cell, i) => parts.set(cell, { horizontal, first: i === 0, last: i === cells.length - 1 }))
  }
  return parts
}

/** Un morceau de coque : poupe carrée, proue ronde, soudé aux cases voisines du même bateau. */
function Hull({ part, tone, line = 'border-coal' }: { part: HullPart; tone: string; line?: string }) {
  const { horizontal, first, last } = part
  const start = first ? HULL_INSET_PX : HULL_JOIN_PX
  const end = last ? HULL_INSET_PX : HULL_JOIN_PX
  return (
    <span
      aria-hidden
      className={cn(
        'pointer-events-none absolute',
        tone,
        line,
        horizontal ? 'border-y-2' : 'border-x-2',
        first && (horizontal ? 'rounded-l-md border-l-2' : 'rounded-t-md border-t-2'),
        last && (horizontal ? 'rounded-r-full border-r-2' : 'rounded-b-full border-b-2')
      )}
      style={
        horizontal
          ? { left: start, right: end, top: HULL_INSET_PX, bottom: HULL_INSET_PX }
          : { top: start, bottom: end, left: HULL_INSET_PX, right: HULL_INSET_PX }
      }
    />
  )
}

/** Un hublot par case : la taille du bateau se compte d'un coup d'œil. */
function Porthole() {
  return <span aria-hidden className="pointer-events-none relative aspect-square w-[30%] rounded-full border-2 border-coal bg-chip-blue" />
}

/** Le dernier tir, cerclé de jaune par-dessus la case et son bateau. */
function LastShotRing() {
  return <span aria-hidden className="pointer-events-none absolute inset-0 border-[3px] border-gold" />
}

/** Pastille de légende : même fond et même marque que la case qu'elle explique. */
function LegendItem({ tone, label, children }: { tone: string; label: string; children?: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span aria-hidden className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] border-2 border-coal', tone)}>
        {children}
      </span>
      {label}
    </span>
  )
}

/**
 * Grille carrée avec ses repères (lettres en haut, numéros à gauche).
 *
 * La taille des cases est CALCULÉE sur la largeur mesurée, en pixels : le
 * ratio 1:1 par case se déformait sur certains mobiles quand la hauteur de
 * ligne dérivait. Sous 30 px par case, la grille garde 30 px et défile de
 * côté, numéros de ligne collés à gauche.
 */
function TcBoard({
  size,
  label,
  active = false,
  scrollHint,
  renderCell,
  onPointerLeave,
}: {
  size: number
  label: string
  /** C'est à ce téléphone d'y jouer : cadre jaune. */
  active?: boolean
  scrollHint: string
  renderCell: (cell: number, coord: string) => ReactNode
  onPointerLeave?: () => void
}) {
  const slotRef = useRef<HTMLDivElement>(null)
  const [space, setSpace] = useState({ width: 0, height: 0 })

  useIsoLayoutEffect(() => {
    const el = slotRef.current
    if (!el) return
    // La hauteur se lit seulement quand la largeur bouge : la barre d'adresse d'un
    // téléphone, qui se replie au défilement, ne doit pas faire respirer la grille.
    const measure = () => setSpace({ width: el.clientWidth, height: window.innerHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure)
      return () => window.removeEventListener('resize', measure)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const fit = tcCellPx(space.width - BOARD_FRAME_PX - BOARD_GAP_PX, size, BOARD_GAP_PX, BOARD_LABEL_PX)
  const { overflows } = fit
  const tallest = Math.max(TC_MIN_CELL_PX, Math.floor((space.height - BOARD_CHROME_PX) / size) - BOARD_GAP_PX)
  const cellPx = Math.min(fit.cellPx, tallest)
  const indexes = Array.from({ length: size }, (_, i) => i)

  const frame = active ? 'bg-gold text-coal' : 'bg-sheet'

  return (
    // Petit téléphone : le plateau mord sur la marge de la page, ce qui laisse 30 px à une case en 10×10.
    <div ref={slotRef} className="[@media(max-width:380px)]:-mx-2">
      <div className={cn('mx-auto w-fit max-w-full rounded-[16px] border-[2.5px] border-line p-1 transition-colors', frame)}>
        <div role="group" aria-label={label} className="overflow-x-auto overscroll-x-contain">
          <div
            className="relative mx-auto grid w-max"
            style={{
              gap: BOARD_GAP_PX,
              gridTemplateColumns: `${BOARD_LABEL_PX}px repeat(${size}, ${cellPx}px)`,
              gridTemplateRows: `${BOARD_HEADER_PX}px repeat(${size}, ${cellPx}px)`,
              // Le trait d'encre qui ferme la grille à droite et en bas.
              padding: `0 ${BOARD_GAP_PX}px ${BOARD_GAP_PX}px 0`,
            }}
            onPointerLeave={onPointerLeave}
          >
            {/* L'encre entre les cases : hors flux, le placement automatique des cases ne la voit pas. */}
            <span
              aria-hidden
              className="absolute rounded-[3px] bg-coal"
              style={{ left: BOARD_LABEL_PX, top: BOARD_HEADER_PX, right: 0, bottom: 0 }}
            />
            <span aria-hidden className={cn('sticky left-0 z-10', frame)} />
            {indexes.map((col) => (
              <span
                key={`c${col}`}
                aria-hidden
                className="flex items-center justify-center font-poster text-[17px] leading-none"
              >
                {tcColumnLetter(col)}
              </span>
            ))}
            {indexes.map((row) => (
              <Fragment key={`r${row}`}>
                <span
                  aria-hidden
                  className={cn('sticky left-0 z-10 flex items-center justify-center font-poster text-[17px] leading-none', row >= 9 && 'text-[15px] leading-none', frame)}
                >
                  {row + 1}
                </span>
                {indexes.map((col) => {
                  const cell = row * size + col
                  return <Fragment key={cell}>{renderCell(cell, tcCoord(cell, size))}</Fragment>
                })}
              </Fragment>
            ))}
          </div>
        </div>
        {overflows && (
          <p className="mt-1.5 flex items-center justify-center gap-1.5 text-sm font-semibold">
            <MoveHorizontal aria-hidden className="h-4 w-4 shrink-0" />
            {scrollHint}
          </p>
        )}
      </div>
    </div>
  )
}

type TableNotice = { text: string; tone: 'error' | 'info' }

export function ToucherCouleOnline() {
  const { user } = useAuth()
  const isSoft = user?.ambianceMode === 'soft'
  const { room, voteRematch, leaveRoom } = useOnlineRoom()
  const t = useTranslations('games.toucher-coule.game')
  const tc = useTranslations('common')
  const tr = useTranslations('ranking.online')
  const { busy, actionError, sendAction: postAction } = useGameAction(room?.id)
  const reduceMotion = useReducedMotion()
  const boardControls = useAnimationControls()
  const [confirmDialog, confirm] = useConfirmAction()
  const victoryTitleId = useId()
  const victoryCardRef = useRef<HTMLDivElement>(null)
  const mainRef = useRef<HTMLDivElement>(null)

  // Placement local (avant validation serveur).
  const [placedShips, setPlacedShips] = useState<number[][]>([])
  const [selectedShip, setSelectedShip] = useState(0)
  const [horizontal, setHorizontal] = useState(true)
  // Aperçu du bateau sous la souris (ordinateur) : au doigt, pas de survol.
  const [hoverCell, setHoverCell] = useState<number | null>(null)
  // Bombe (power-up) armée : le prochain tir touche un carré 2×2 au lieu d'une case.
  const [bombArmed, setBombArmed] = useState(false)
  // Tir en deux temps : la case visée, puis « Tirer en C4 » dans la barre.
  const [aim, setAim] = useState<number | null>(null)
  // Cases du tir en route vers le serveur : elles pulsent jusqu'à la réponse.
  const [pendingCells, setPendingCells] = useState<number[]>([])
  // Verrou synchrone des intentions (placer, tirer) : deux touchers dans la
  // même image passeraient tous deux l'état React, et le nouvel essai sur
  // conflit laisse un creux où `busy` retombe.
  const intentLockRef = useRef(false)

  // Tap refusé (bord, chevauchement, case déjà jouée…) : dit dans la barre du
  // bas et montré en rouge sur la grille — le tap ne tombe plus dans le vide.
  const [notice, setNotice] = useState<TableNotice | null>(null)
  const [rejectCells, setRejectCells] = useState<number[]>([])
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const rejectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
      if (rejectTimerRef.current) clearTimeout(rejectTimerRef.current)
    }
  }, [])
  const showNotice = useCallback((text: string, tone: TableNotice['tone'] = 'error') => {
    setNotice({ text, tone })
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = setTimeout(() => setNotice(null), NOTICE_MS)
  }, [])
  const refuse = useCallback(
    (cells: number[], text: string) => {
      showNotice(text)
      setRejectCells(cells)
      if (rejectTimerRef.current) clearTimeout(rejectTimerRef.current)
      rejectTimerRef.current = setTimeout(() => setRejectCells([]), REJECT_FLASH_MS)
      vibrate(40)
      if (!reduceMotion) void boardControls.start({ x: [0, -6, 6, -4, 4, 0], transition: { duration: 0.32 } })
    },
    [boardControls, reduceMotion, showNotice]
  )

  const inGame = room?.gameId === 'toucher-coule' && room.status === 'playing'
  const tutorial = useGameTutorial('toucher-coule', inGame)
  const cosmetics = useMemberCosmetics(room)
  const view = useMemo(() => (inGame ? parseView(room?.gameStateJson) : null), [inGame, room?.gameStateJson])

  // Nettoie le placement local dès que la bataille démarre (prêt pour un éventuel rematch).
  const phase = view?.phase
  // Le choix revient au plus grand bateau : sinon la revanche démarrait sur
  // le dernier posé de la partie d'avant.
  useEffect(() => {
    if (phase === 'placement') return
    setPlacedShips([])
    setSelectedShip(0)
    setHoverCell(null)
  }, [phase])

  // Ticks « arbitre » (avec secours par rang, cf. useBotReferee) :
  // - tour d'un bot ou d'un joueur parti → demande au serveur de jouer UN tir
  //   (rythme visible) ;
  // - joueur parti depuis plus de 3 min → demande son remplacement par un bot.
  // La garde expectedVersion rend les ticks concurrents inoffensifs.
  const battleActor =
    view?.phase === 'battle'
      ? view.players.find((p) => p.id === view.turnOrder[view.currentTurnIndex])
      : undefined
  useBotReferee({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    botTick:
      battleActor && view && tcActorPlaysAuto(view)
        ? { body: { action: 'bot' }, delayMs: botTickDelayMs(battleActor.name) }
        : null,
    replaceLeft: Boolean(view?.players.some((p) => !p.isBot && p.leftAt)),
    graceMs: TC_REJOIN_GRACE_MS,
  })

  // Échéance du placement : les navires des retardataires sont posés au hasard.
  const placementEndsAt = view?.phase === 'placement' ? view.placementEndsAt ?? null : null
  useAdvanceTick({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room),
    advance: placementEndsAt !== null ? { phaseKey: 'placement', dueAt: placementEndsAt } : null,
  })

  // Toute écriture d'état (tir, tour qui passe, départ) remet la visée à zéro :
  // une cible gardée d'un tour à l'autre partirait sur une grille qui a bougé.
  const stateVersion = room?.stateVersion ?? -1
  useEffect(() => {
    setBombArmed(false)
    setAim(null)
  }, [stateVersion])

  // Tick AFK : si le joueur au tour (humain, présent, pas moi) ne tire pas
  // pendant 3 min, n'importe quel autre client demande son remplacement —
  // le serveur revalide avec SA propre horloge avant d'expulser.
  const afkTarget = battleActor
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

  const finishedNow = view?.phase === 'finished'
  // L'écran de fin prend le focus : le lecteur d'écran y entre, et le clavier
  // ne reste pas sur une case de la grille cachée sous le voile. Le plateau
  // passe inerte : sans ça, Tab sortait de la carte vers les 196 cases.
  useEffect(() => {
    if (!finishedNow) return
    victoryCardRef.current?.focus({ preventScroll: true })
    const board = mainRef.current
    board?.setAttribute('inert', '')
    return () => board?.removeAttribute('inert')
  }, [finishedNow])

  const someoneLeft = Boolean(view?.players.some((p) => !p.isBot && p.leftAt)) && view?.phase !== 'finished'

  if (!inGame) {
    return <GameOnlineLobby gameId="toucher-coule" />
  }

  if (!view || !user) {
    return (
      <div role="status" className="flex flex-1 items-center justify-center p-6">
        <Loader2 aria-hidden className="h-8 w-8 animate-spin text-pop" />
        <span className="sr-only">{tc('loading')}</span>
      </div>
    )
  }

  const me = view.players.find((p) => p.id === user.id)
  const myTeam: TeamId = view.viewerTeam ?? me?.team ?? 'A'
  const enemy = otherTeam(myTeam)
  const size = view.gridSize
  const config = TC_MODES[view.mode]
  const activeId = view.phase === 'battle' ? view.turnOrder[view.currentTurnIndex] : null
  const activePlayer = view.players.find((p) => p.id === activeId)
  const isMyTurn = activeId === user.id
  const finished = view.phase === 'finished'
  const winner = view.winner
  const coordOf = (cell: number) => tcCoord(cell, size)

  const nameOf = (id: string | null) => view.players.find((p) => p.id === id)?.name ?? '—'
  /** Icône du joueur : portrait du persona pour les bots, icône personnalisée du compte pour les humains. */
  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? null

  // Intentions du joueur SANS verrou de version : le moteur revalide déjà la
  // phase, le tour et la case. Le verrou faisait perdre en silence (409 muet)
  // un « Valider mes bateaux » envoyé pendant que d'autres validaient aussi.
  // Reste le vrai conflit d'écriture simultanée : un seul nouvel essai, que le
  // moteur revalide sur l'état frais, puis un message s'il échoue encore.
  const sendIntent = async (body: Record<string, unknown>) => {
    if (intentLockRef.current) return null
    intentLockRef.current = true
    try {
      const first = await postAction(body)
      if (first?.status !== 409) return first
      const second = await postAction(body)
      if (second?.status === 409) showNotice(t('actionRaced'))
      return second
    } finally {
      intentLockRef.current = false
    }
  }

  // ── Aides placement ─────────────────────────────────────────────────────────
  const teammateCells = new Set<number>()
  for (const ship of view.ships) {
    if (ship.team === myTeam) for (const c of ship.cells) teammateCells.add(c)
  }
  const myLocalCells = new Set(placedShips.flat())
  const sizes = config.shipSizesPerPlayer
  const placedCount = sizes.filter((_, i) => Boolean(placedShips[i])).length
  const allShipsPlaced = placedCount === sizes.length
  const isBlocked = (cells: number[]) => cells.some((c) => teammateCells.has(c) || myLocalCells.has(c))
  // Placements simultanés : un coéquipier vient de valider un bateau là où j'ai
  // posé le mien. Le serveur refuserait « Valider » ; on le montre avant.
  const clashSet = new Set([...myLocalCells].filter((c) => teammateCells.has(c)))

  const tryPlaceShip = (origin: number) => {
    const shipSize = sizes[selectedShip]
    if (shipSize === undefined || placedShips[selectedShip]) {
      showNotice(t('allShipsPlaced'), 'info')
      return
    }
    const cells = tcShipCells(origin, shipSize, size, horizontal)
    if (isBlocked(cells)) {
      refuse(cells, t('shipOverlap'))
      return
    }
    const next = [...placedShips]
    next[selectedShip] = cells
    setPlacedShips(next)
    const nextFree = sizes.findIndex((_, i) => !next[i])
    if (nextFree >= 0) setSelectedShip(nextFree)
  }

  const removeShipAt = (cell: number) => {
    const idx = placedShips.findIndex((ship) => ship?.includes(cell))
    if (idx < 0) return false
    const next = [...placedShips]
    delete next[idx]
    setPlacedShips(next)
    setSelectedShip(idx)
    showNotice(t('shipLifted'), 'info')
    return true
  }

  const randomizePlacement = () => {
    const taken = new Set(teammateCells)
    const result: number[][] = []
    for (const shipSize of sizes) {
      let placed: number[] | null = null
      for (let attempt = 0; attempt < 300 && !placed; attempt += 1) {
        const horiz = Math.random() < 0.5
        const row = Math.floor(Math.random() * (horiz ? size : size - shipSize + 1))
        const col = Math.floor(Math.random() * (horiz ? size - shipSize + 1 : size))
        const cells: number[] = []
        for (let i = 0; i < shipSize; i += 1) {
          cells.push(horiz ? row * size + col + i : (row + i) * size + col)
        }
        if (cells.every((c) => !taken.has(c))) placed = cells
      }
      if (!placed) return
      for (const c of placed) taken.add(c)
      result.push(placed)
    }
    setPlacedShips(result)
  }

  const confirmPlacement = () => {
    if (!allShipsPlaced || busy || clashSet.size > 0) return
    void sendIntent({ action: 'place', ships: sizes.map((_, i) => placedShips[i]) })
  }

  // Fantôme du bateau sous la souris : or s'il tient, rouge s'il chevauche.
  const ghostCells =
    hoverCell !== null && !allShipsPlaced && !myLocalCells.has(hoverCell) && sizes[selectedShip] !== undefined
      ? tcShipCells(hoverCell, sizes[selectedShip], size, horizontal)
      : []
  const ghostSet = new Set(ghostCells)
  const ghostFits = ghostCells.length > 0 && !isBlocked(ghostCells)
  const rejectSet = new Set(rejectCells)

  const mineHull = hullParts(placedShips)
  const teamHull = hullParts(view.ships.filter((ship) => ship.team === myTeam).map((ship) => ship.cells))
  const ghostHull = hullParts([ghostCells])

  // ── Aides bataille ──────────────────────────────────────────────────────────
  const enemyShots = view.shotsAt[enemy] ?? {}
  const myShots = view.shotsAt[myTeam] ?? {}
  const enemySunkCells = new Set<number>()
  for (const ship of view.ships) {
    if (ship.team === enemy && ship.sunk) for (const c of ship.cells) enemySunkCells.add(c)
  }
  const enemyHull = hullParts(view.ships.filter((ship) => ship.team === enemy && ship.sunk).map((ship) => ship.cells))
  const mySunkCells = new Set<number>()
  const myShipCells = new Set<number>()
  for (const ship of view.ships) {
    if (ship.team !== myTeam) continue
    for (const c of ship.cells) {
      myShipCells.add(c)
      if (ship.sunk) mySunkCells.add(c)
    }
  }

  const canAim = isMyTurn && !finished && !busy
  const canBomb = Boolean(me?.hasBomb) && isMyTurn && !finished
  const aimCells = aim === null ? [] : bombArmed ? tcBombCells(aim, size) : [aim]
  const aimSet = new Set(aimCells)
  const pendingSet = new Set(pendingCells)
  const firing = pendingCells.length > 0

  const aimAt = (cell: number) => {
    if (!canAim) return
    if (bombArmed) {
      if (!tcBombFits(cell, size, enemyShots)) {
        refuse(tcBombCells(cell, size), t('bombNoFit'))
        return
      }
    } else if (enemyShots[cell] !== undefined) {
      showNotice(t('tapAlreadyShot'))
      vibrate(40)
      return
    }
    setAim(cell)
  }

  const toggleBomb = () => {
    const next = !bombArmed
    setBombArmed(next)
    // La case visée reste visée si le carré 2×2 y tient ; sinon on revise.
    if (next && aim !== null && !tcBombFits(aim, size, enemyShots)) setAim(null)
  }

  const fireAtAim = async () => {
    if (aim === null || !canAim || intentLockRef.current) return
    const cell = aim
    const bomb = bombArmed
    if (bomb ? !tcBombFits(cell, size, enemyShots) : enemyShots[cell] !== undefined) return
    setPendingCells(bomb ? tcBombCells(cell, size) : [cell])
    const res = await sendIntent(bomb ? { action: 'fire', cell, bomb: true } : { action: 'fire', cell })
    setPendingCells([])
    // Échec : la cible reste visée, le joueur peut retirer sans tout refaire.
    if (res?.ok) {
      setAim(null)
      setBombArmed(false)
    }
  }

  const lastShot = view.lastShot
  const lastShotCells = new Set<number>(
    lastShot ? (lastShot.bombResults ? lastShot.bombResults.map((r) => r.cell) : [lastShot.cell]) : []
  )
  const feedMessage = lastShot
    ? lastShot.bombResults
      ? t('feedBomb', {
          hits: lastShot.bombResults.filter((r) => r.result !== 'miss').length,
          total: lastShot.bombResults.length,
        })
      : lastShot.result === 'miss'
        ? t(isSoft ? 'feedMissSoft' : 'feedMiss', { shooter: nameOf(lastShot.shooterId) })
        : lastShot.result === 'hit'
          ? t(isSoft ? 'feedHitSoft' : 'feedHit', { owner: nameOf(lastShot.shipOwnerId) })
          : t(isSoft ? 'feedSunkSoft' : 'feedSunk', { owner: nameOf(lastShot.shipOwnerId) })
    : null

  const placementPhase = view.phase === 'placement'
  const placingNow = placementPhase && Boolean(me) && !me?.placed
  const showFeed = !placementPhase && Boolean(feedMessage)
  // Change à chaque tir, et seulement là : un départ ou un retour de joueur
  // (qui font aussi monter la version) ne rejoue pas le dernier tir.
  const shotSerial = view.players.reduce((n, p) => n + p.shotsFired, 0)
  // Un seul board à la fois (lisibilité mobile) : la grille ennemie quand mon
  // équipe tire, ma flotte quand l'équipe adverse tire ou pendant l'attente.
  const showEnemyBoard = !placementPhase && (finished || activePlayer?.team === myTeam)

  // Barre du bas : seulement quand CE téléphone a un geste à faire (poser ses
  // bateaux, tirer). Montée toute la durée de ce geste, pour que sa ligne
  // d'état soit annoncée quand elle change.
  const barMode: 'placement' | 'fire' | null = placingNow
    ? 'placement'
    : view.phase === 'battle' && isMyTurn
      ? 'fire'
      : null

  const teamPlayers = (team: TeamId) => view.players.filter((p) => p.team === team)
  const activeIcon = activePlayer ? iconOf(activePlayer) : null

  const askLeave = async () => {
    const ok = await confirm({
      title: t('leaveConfirm.title'),
      description: t('leaveConfirm.description', { minutes: Math.round(TC_REJOIN_GRACE_MS / 60_000) }),
      confirmLabel: t('leaveConfirm.confirm'),
      cancelLabel: t('leaveConfirm.cancel'),
      tone: 'danger',
    })
    if (ok) void leaveRoom()
  }

  const feedTone = !lastShot
    ? ''
    : lastShot.bombResults
      ? 'bg-gold text-coal'
      : lastShot.result === 'miss'
        ? 'bg-chip-blue text-cream'
        : lastShot.result === 'hit'
          ? 'bg-suit-red text-cream'
          : 'bg-coal text-cream'

  const noticeLine = notice ? (
    <span className={cn('font-bold', notice.tone === 'error' ? 'text-red-300' : 'text-ink')}>{notice.text}</span>
  ) : actionError ? (
    <span className="font-bold text-red-300">{actionError}</span>
  ) : null

  /** La consigne de la barre, en lettres d'affiche. */
  const order = (text: string) => <span className="block text-balance font-poster text-[26px] leading-[0.95]">{text}</span>
  const nextShipSize = sizes[selectedShip]

  const barStatus =
    noticeLine ??
    (barMode === 'placement' ? (
      clashSet.size > 0 ? (
        <span className="font-bold text-red-300">{t('shipClash')}</span>
      ) : (
        <span className="flex items-baseline justify-between gap-3 text-left">
          {order(allShipsPlaced || nextShipSize === undefined ? t('fleetReady') : t('placeShip', { size: nextShipSize }))}
          <span aria-hidden className="shrink-0 font-poster text-[34px] leading-[0.8] text-pop">
            {placedCount}/{sizes.length}
          </span>
          <span className="sr-only">{t('shipsPlacedCount', { placed: placedCount, total: sizes.length })}</span>
        </span>
      )
    ) : barMode === 'fire' ? (
      aim !== null ? (
        order(
          bombArmed
            ? t('bombZone', { from: coordOf(aim), to: coordOf(aimCells[aimCells.length - 1] ?? aim) })
            : t('aimTarget', { cell: coordOf(aim) })
        )
      ) : bombArmed ? (
        <span className="block text-balance">{t('bombHint')}</span>
      ) : (
        order(t('aimPrompt'))
      )
    ) : undefined)

  const legend = (fleet: boolean) => (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[15px] font-semibold">
      {fleet && <LegendItem tone="bg-carton" label={t('legendShip')} />}
      <LegendItem tone="bg-suit-red" label={t('legendHit')}>
        <ShotMark shot="hit" sunk={false} />
      </LegendItem>
      <LegendItem tone={SEA} label={t('legendMiss')}>
        <ShotMark shot="miss" sunk={false} />
      </LegendItem>
      <LegendItem tone="bg-coal" label={t('legendSunk')}>
        <ShotMark shot="hit" sunk />
      </LegendItem>
    </div>
  )

  return (
    <>
    {confirmDialog}
    <div
      ref={mainRef}
      className={cn(
        'mx-auto flex w-full max-w-lg flex-col gap-2 px-3 pt-3 text-ink',
        barMode ? onlineActionBarPadding('tall') : 'pb-8'
      )}
    >
      <PhaseHeader
        // Le titre dit quelle grille est à l'écran : la barre rouge du site porte déjà le nom du jeu.
        round={
          placementPhase
            ? t('placedCount', { placed: view.players.filter((p) => p.placed).length, total: view.players.length })
            : t('boardOf', { team: TEAM_LABEL[showEnemyBoard ? enemy : myTeam], size })
        }
        phase={
          placementPhase
            ? placingNow
              ? t('placementTitle')
              : t('waitingPlacement')
            : showEnemyBoard
              ? t('enemyWaters')
              : t('yourFleet')
        }
        endsAt={placementEndsAt}
        total={TC_PLACEMENT_MS}
        right={
          <>
            <TutorialReopenButton onClick={tutorial.reopen} className="h-11 w-11" />
            {!finished && (
              <Button
                type="button"
                variant="quiet"
                size="gameIcon"
                onClick={() => void askLeave()}
                aria-label={t('leave')}
              >
                <LogOut aria-hidden className="h-5 w-5" />
              </Button>
            )}
          </>
        }
      />

      {/* Refus du serveur hors de la barre (le tour a filé entre-temps) : sans
          barre montée, c'est le seul endroit où il peut se dire. */}
      {!barMode && (notice?.tone === 'error' || actionError) && (
        <Notice tone="error" role="alert">
          {notice?.tone === 'error' ? notice.text : actionError}
        </Notice>
      )}

      {view.phase === 'battle' && (
        <TurnBanner
          mine={isMyTurn}
          name={activePlayer?.name}
          // Sans icône (compte sans avatar), pas de pastille : une case vide de
          // 36 px décalait le « Au tour de … ».
          avatar={activeIcon ? <PlayerAvatarGlyph value={activeIcon} /> : undefined}
          // Téléphone court : dès le premier tir, l'annonce prend la place de la consigne et la grille reste entière.
          hint={
            <span className={cn('block', isMyTurn && showFeed && '[@media(max-height:820px)]:hidden')}>
              {isMyTurn
                ? t('hitReplay')
                : activePlayer?.team === myTeam
                  ? t('turnHintMate')
                  : t('turnHintEnemy')}
            </span>
          }
          alertOnMine
        />
      )}

      {/* Joueur(s) parti(s) : en attente de leur retour avant remplacement par un bot */}
      {someoneLeft && (
        <Notice className="font-semibold">
          {view.players
            .filter((p) => !p.isBot && p.leftAt)
            .map((p) => (
              <p key={p.id}>
                <PhaseCountdown endsAt={(p.leftAt ?? 0) + TC_REJOIN_GRACE_MS}>
                  {({ seconds }) => t('waitingReturn', { name: p.name, seconds })}
                </PhaseCountdown>
              </p>
            ))}
        </Notice>
      )}

      {/* Avertissement AFK (60 dernières secondes avant expulsion) : message
          direct « joue ! » pour le joueur au tour, informatif pour les autres. */}
      {afkWatch && afkTarget && !afkTarget.isBot && !afkTarget.leftAt && (
        <Notice tone="error" icon={afkTarget.id === user.id ? TriangleAlert : undefined}>
          <PhaseCountdown endsAt={turnStartedAt + ONLINE_REPLACE_GRACE_MS}>
            {({ seconds }) =>
              afkTarget.id === user.id
                ? t('afkWarningSelf', { seconds })
                : t('afkWarning', { name: afkTarget.name, seconds })
            }
          </PhaseCountdown>
        </Notice>
      )}

      {/* Dernier tir — la région reste montée (hors écran tant qu'elle est
          vide) pour que chaque nouveau tir soit annoncé. */}
      <div aria-live="polite" aria-atomic="true" className={showFeed ? undefined : 'sr-only'}>
        <AnimatePresence mode="wait" initial={false}>
          {showFeed && (
            <motion.p
              key={shotSerial}
              initial={reduceMotion ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className={cn('text-balance rounded-2xl border-[2.5px] border-coal px-3 py-2 text-center font-poster text-[26px]', feedTone, 'leading-[0.95]')}
            >
              {feedMessage}
            </motion.p>
          )}
        </AnimatePresence>
      </div>

      {/* ── PHASE PLACEMENT ── */}
      {placingNow && (
        <div className="flex flex-col gap-2.5">
          {/* Bateaux à poser, et leur sens : une seule rangée, la grille entière tient au-dessus de la barre. */}
          <div className="flex items-stretch gap-1.5">
            {sizes.map((shipSize, i) => {
              const isPlaced = Boolean(placedShips[i])
              const isSelected = selectedShip === i && !isPlaced
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => !isPlaced && setSelectedShip(i)}
                  disabled={isPlaced}
                  aria-pressed={isSelected}
                  className={cn(
                    'relative flex h-12 shrink-0 items-center rounded-xl border-2 border-line px-2 transition-colors',
                    isPlaced ? 'bg-emerald-600' : isSelected ? 'bg-gold' : 'bg-sheet hover:bg-gold/40'
                  )}
                >
                  <span aria-hidden className="flex overflow-hidden rounded-l-md rounded-r-full border-2 border-coal bg-carton">
                    {Array.from({ length: shipSize }).map((_, j) => (
                      <span key={j} className={cn('h-4 w-3', j > 0 && 'border-l-2 border-coal')} />
                    ))}
                  </span>
                  {isPlaced && (
                    <span
                      aria-hidden
                      className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full border-2 border-coal bg-carton text-coal"
                    >
                      <Check className="h-3 w-3" strokeWidth={4} />
                    </span>
                  )}
                  <span className="sr-only">{t('shipLabel', { size: shipSize })}</span>
                  {isPlaced && <span className="sr-only">{t('shipPlacedSr')}</span>}
                </button>
              )
            })}
            <Button
              type="button"
              variant="quiet"
              size="game"
              onClick={() => setHorizontal((h) => !h)}
              aria-label={t('orientationAria', { orientation: horizontal ? t('horizontal') : t('vertical') })}
              className="ml-auto min-w-0 flex-1 px-1.5 sm:max-w-[12rem]"
            >
              {horizontal ? (
                <MoveHorizontal aria-hidden className="mr-1.5 h-4 w-4 shrink-0" strokeWidth={2.6} />
              ) : (
                <MoveVertical aria-hidden className="mr-1.5 h-4 w-4 shrink-0" strokeWidth={2.6} />
              )}
              {horizontal ? t('horizontal') : t('vertical')}
            </Button>
          </div>

          <motion.div animate={boardControls}>
            <TcBoard
              size={size}
              label={t('yourFleet')}
              active
              scrollHint={t('boardScrollHint')}
              onPointerLeave={() => setHoverCell(null)}
              renderCell={(cell, coord) => {
                const mine = myLocalCells.has(cell)
                const mate = teammateCells.has(cell)
                const ghost = ghostSet.has(cell)
                const rejected = rejectSet.has(cell)
                const hull = mineHull.get(cell) ?? teamHull.get(cell) ?? ghostHull.get(cell)
                const hullTone = clashSet.has(cell)
                  ? 'bg-suit-red'
                  : mine
                    ? 'bg-carton'
                    : mate
                      ? MATE_TONE
                      : ghostFits
                        ? 'bg-gold'
                        : 'bg-suit-red'
                return (
                  <button
                    type="button"
                    onClick={() => {
                      if (removeShipAt(cell)) return
                      tryPlaceShip(cell)
                    }}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') setHoverCell(cell)
                    }}
                    aria-label={mine ? `${coord}, ${t('legendMine')}` : mate ? `${coord}, ${t('legendMate')}` : coord}
                    className={cn(
                      'game-grid-cell relative flex items-center justify-center',
                      rejected ? 'bg-suit-red' : SEA,
                      !mine && !mate && !ghost && 'hover:bg-[#5b76dd]'
                    )}
                  >
                    {hull && <Hull part={hull} tone={hullTone} />}
                    {hull && <Porthole />}
                  </button>
                )
              }}
            />
          </motion.div>
          {placementEndsAt !== null && (
            <PhaseCountdown endsAt={placementEndsAt}>
              {({ seconds }) => <p className="text-center text-[15px] font-bold">{t('placementAutoIn', { seconds })}</p>}
            </PhaseCountdown>
          )}
          <p className="text-pretty text-center text-[15px] font-medium leading-snug">{t('placementHint')}</p>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[15px] font-semibold">
            <LegendItem tone="bg-carton" label={t('legendMine')} />
            {teammateCells.size > 0 && <LegendItem tone={MATE_TONE} label={t('legendMate')} />}
            <button
              type="button"
              onClick={() => {
                setPlacedShips([])
                setSelectedShip(0)
              }}
              disabled={placedCount === 0}
              className="min-h-[44px] px-1 font-bold underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line disabled:opacity-40"
            >
              {t('clear')}
            </button>
          </div>
        </div>
      )}

      {/* ── PHASE BATAILLE (+ attente de placement une fois validé) ── */}
      {!placingNow && (
        <div className="flex flex-col gap-3">
          {showEnemyBoard ? (
            <>
              <motion.div animate={boardControls}>
                <TcBoard
                  size={size}
                  label={t('enemyWaters')}
                  active={isMyTurn && !finished}
                  scrollHint={t('boardScrollHint')}
                  renderCell={(cell, coord) => {
                    const shot = enemyShots[cell]
                    const sunk = enemySunkCells.has(cell)
                    const aimed = aimSet.has(cell)
                    const pending = pendingSet.has(cell)
                    const rejected = rejectSet.has(cell)
                    const hull = enemyHull.get(cell)
                    const state = sunk ? t('legendSunk') : shot === 'hit' ? t('legendHit') : shot === 'miss' ? t('legendMiss') : null
                    return (
                      <button
                        type="button"
                        disabled={!canAim}
                        aria-pressed={canAim ? cell === aim : undefined}
                        aria-label={state ? `${coord}, ${state}` : coord}
                        onClick={() => aimAt(cell)}
                        className={cn(
                          'game-grid-cell relative flex items-center justify-center',
                          rejected
                            ? 'bg-suit-red'
                            : aimed
                              ? 'bg-gold text-coal'
                              : shot === 'hit' && !sunk
                                ? 'bg-suit-red'
                                : cn(SEA, canAim && shot === undefined && 'hover:bg-[#5b76dd]'),
                          pending && 'motion-safe:animate-pulse'
                        )}
                      >
                        {sunk && hull && <Hull part={hull} tone="bg-coal" line="border-cream" />}
                        {pending ? (
                          <Loader2 aria-hidden className="h-[60%] w-[60%] animate-spin" />
                        ) : aimed ? (
                          cell === aim ? (
                            bombArmed ? (
                              <Bomb aria-hidden strokeWidth={2.4} className="h-[72%] w-[72%]" />
                            ) : (
                              <Crosshair aria-hidden strokeWidth={2.4} className="h-[78%] w-[78%]" />
                            )
                          ) : null
                        ) : (
                          <ShotMark shot={shot} sunk={sunk} />
                        )}
                        {!aimed && !rejected && lastShotCells.has(cell) && lastShot?.targetTeam === enemy && <LastShotRing />}
                      </button>
                    )
                  }}
                />
              </motion.div>
              {legend(false)}
            </>
          ) : (
            <>
              <TcBoard
                size={size}
                label={t('yourFleet')}
                scrollHint={t('boardScrollHint')}
                renderCell={(cell, coord) => {
                  const isShip = myShipCells.has(cell)
                  const shot = myShots[cell]
                  const hull = teamHull.get(cell)
                  const sunk = mySunkCells.has(cell)
                  const state = sunk
                    ? t('legendSunk')
                    : shot === 'hit'
                      ? t('legendHit')
                      : isShip
                        ? t('legendShip')
                        : shot === 'miss'
                          ? t('legendMiss')
                          : null
                  // Seules les cases qui portent quelque chose sont lues : 196
                  // cases d'eau vide noieraient le lecteur d'écran.
                  return (
                    <div
                      {...(state ? { role: 'img', 'aria-label': `${coord}, ${state}` } : { 'aria-hidden': true })}
                      className={cn('game-grid-cell relative flex items-center justify-center', SEA)}
                    >
                      {isShip && hull && (
                        <Hull
                          part={hull}
                          tone={sunk ? 'bg-coal' : shot === 'hit' ? 'bg-suit-red' : 'bg-carton'}
                          line={sunk ? 'border-cream' : undefined}
                        />
                      )}
                      {isShip && shot === undefined ? <Porthole /> : <ShotMark shot={shot} sunk={sunk} />}
                      {lastShotCells.has(cell) && lastShot?.targetTeam === myTeam && <LastShotRing />}
                    </div>
                  )
                }}
              />
              {legend(true)}
            </>
          )}

          <div className="grid gap-3">
            {(['A', 'B'] as const).map((team) => (
              <section
                key={team}
                aria-label={t('team', { team: TEAM_LABEL[team] })}
                className="min-w-0 overflow-hidden rounded-[18px] border-[2.5px] border-line bg-sheet"
              >
                <p
                  className={cn(
                    'flex items-center justify-between gap-2 border-b-[2.5px] border-coal px-4 py-1.5 font-poster text-[26px]',
                    TEAM_FILL[team],
                    'leading-[1.1]'
                  )}
                >
                  <span>{t('team', { team: TEAM_LABEL[team] })}</span>
                  {team === myTeam && (
                    <span className="rounded-full border-2 border-coal bg-gold px-3 pb-px font-sans text-[15px] font-bold leading-snug text-coal">
                      {t('yourTeam')}
                    </span>
                  )}
                </p>
                <ul className="px-4 py-1">
                  {teamPlayers(team).map((p) => {
                    const shooting = p.id === activeId
                    return (
                      <li
                        key={p.id}
                        className="flex min-h-[44px] items-center gap-2 border-t-2 border-dashed border-line/40 py-1 first:border-t-0"
                      >
                        {iconOf(p) && (
                          <span aria-hidden className="shrink-0 text-2xl leading-none">
                            <PlayerAvatarGlyph value={iconOf(p)} />
                          </span>
                        )}
                        <span className="flex min-w-0 flex-1 items-baseline gap-2 font-poster text-[24px] leading-[1.1]">
                          <span className={cn('truncate', shooting && 'text-pop', p.leftAt && 'line-through')}>
                            <OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} />
                          </span>
                          {p.id === user.id && <span className="shrink-0 font-sans text-sm font-bold text-ink/75">{tr('you')}</span>}
                          <span aria-hidden className="dots-leader" />
                        </span>
                        <span className="flex shrink-0 items-center gap-2 text-[15px] font-bold tabular-nums">
                          {shooting && <Crosshair aria-hidden strokeWidth={2.6} className="h-5 w-5 shrink-0 text-pop" />}
                          {/* Attente du placement : on voit QUI place encore,
                              pas seulement « 2/4 joueurs prêts ». */}
                          {placementPhase &&
                            (p.placed ? (
                              <>
                                <span aria-hidden className="grid h-6 w-6 place-items-center rounded-full border-2 border-coal bg-emerald-600 text-cream">
                                  <Check className="h-3.5 w-3.5" strokeWidth={4} />
                                </span>
                                <span className="sr-only">{t('playerReadySr')}</span>
                              </>
                            ) : (
                              <>
                                <Hourglass aria-hidden strokeWidth={2.4} className="h-5 w-5" />
                                <span className="sr-only">{t('playerPlacingSr')}</span>
                              </>
                            ))}
                          {p.leftAt ? (
                            <>
                              <LogOut aria-hidden strokeWidth={2.4} className="h-5 w-5" />
                              <span className="sr-only">{t('playerLeftSr')}</span>
                            </>
                          ) : null}
                          {p.hasBomb && (
                            <>
                              <Bomb aria-hidden strokeWidth={2.4} className="h-5 w-5" />
                              <span className="sr-only">{t('bombButton')}</span>
                            </>
                          )}
                          {!isSoft && !placementPhase && <span>{tc('sipsCount', { count: p.drinks })}</span>}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>

    {barMode && !finished && (
      <OnlineActionBar status={barStatus} maxWidthClass="max-w-lg">
        {barMode === 'placement' ? (
          <div className="flex gap-2">
            <Button type="button" variant="quiet" size="gameLg" className="shrink-0 px-3.5 text-[22px]" onClick={randomizePlacement}>
              {t('random')}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="gameLg"
              className="min-w-0 flex-1 whitespace-normal px-2 leading-[0.95]"
              onClick={confirmPlacement}
              disabled={!allShipsPlaced || busy || clashSet.size > 0}
            >
              {busy && <Loader2 aria-hidden className="mr-2 h-5 w-5 shrink-0 animate-spin" />}
              {t('confirmPlacement')}
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            {canBomb && (
              <Button
                type="button"
                variant="quiet"
                size="gameLg"
                aria-pressed={bombArmed}
                onClick={toggleBomb}
                disabled={firing}
                className={cn('shrink-0 px-4', bombArmed && 'bg-gold text-coal hover:bg-gold')}
              >
                <Bomb aria-hidden className="mr-2 h-5 w-5" />
                {t('bombButton')}
                {bombArmed && <Check aria-hidden className="ml-1.5 h-4 w-4" />}
              </Button>
            )}
            {/* Pendant l'envoi, le bouton reste à pleine lumière (« Tir en
                cours… » lisible) : le verrou est dans fireAtAim, pas dans
                l'opacité. */}
            <Button
              type="button"
              variant="primary"
              size="gameLg"
              className="min-w-0 flex-1 whitespace-normal leading-[0.95]"
              disabled={aim === null && !firing}
              aria-disabled={busy || undefined}
              aria-busy={firing || undefined}
              onClick={() => void fireAtAim()}
            >
              {firing && <Loader2 aria-hidden className="mr-2 h-5 w-5 shrink-0 animate-spin" />}
              {firing
                ? t('firing')
                : aim === null
                  ? t('pickCell')
                  : bombArmed
                    ? t('bombAt', { cell: coordOf(aim) })
                    : t('fireAt', { cell: coordOf(aim) })}
            </Button>
          </div>
        )}
      </OnlineActionBar>
    )}

    {/* Écran de victoire — en PORTAIL : rendu dans la scène (z-20), il restait
        sous la barre du site quel que soit son z-index. Ancré en bas sur
        téléphone : un bandeau d'avis tardif fait grandir la carte vers le haut
        sans déplacer « Rejouer ». */}
    {typeof document !== 'undefined' &&
      createPortal(
        <AnimatePresence>
          {finished && winner && (
            <motion.div
              key="tc-victory"
              initial={reduceMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[110] flex items-end justify-center bg-coal/80 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] text-ink sm:items-center sm:p-4"
            >
              {myTeam === winner && <EndConfetti rain pieces={200} />}
              {/* Colonne flex, pas grille : le dock « Rejouer » (sticky) ne colle
                  qu'au bas d'un conteneur qui défile en bloc ou en flex. */}
              <motion.div
                ref={victoryCardRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={victoryTitleId}
                tabIndex={-1}
                initial={reduceMotion ? false : { scale: 0.92, y: 24 }}
                animate={{ scale: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 280, damping: 22, delay: 0.15 }}
                className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-y-auto rounded-[22px] border-[3px] border-line bg-paper text-ink outline-none sm:landscape:max-w-4xl"
              >
                <OnlineEndScreen
                  variant="sheet"
                  // Le dock d'actions, dernier enfant, reprend toute la largeur de la carte.
                  className="shrink-0 px-4 pt-7 [&>:last-child]:-mx-4 [&>:last-child]:!w-auto [&>:last-child]:px-4"
                  won={me?.team === winner}
                  rematchVotes={view.rematchVotes ?? []}
                  onRematch={voteRematch}
                  onLeave={leaveRoom}
                  stage={sided(view.players, (p) => p.team === winner)}
                  header={
                    <EndHeading
                      title={<span id={victoryTitleId}>{t('victoryTitle', { team: TEAM_LABEL[winner] })}</span>}
                      className="soiree-pop mb-5"
                    >
                      {!isSoft && <p>{t('defeatDrinks', { team: TEAM_LABEL[otherTeam(winner)] })}</p>}
                    </EndHeading>
                  }
                  ranking={
                    <>
                      <EndScores title={t(isSoft ? 'finalBoard' : 'statDrinks')} className="mb-4">
                        {[...view.players]
                          .sort((a, b) =>
                            isSoft
                              ? (a.team === winner ? 0 : 1) - (b.team === winner ? 0 : 1) || a.name.localeCompare(b.name)
                              : b.drinks - a.drinks
                          )
                          .map((p) => (
                            <RankingRow
                              key={p.id}
                              figure={
                                <>
                                  <TeamDot team={p.team} />
                                  <RankCrest role={cosmetics.get(p.id)?.role} />
                                  {iconOf(p) && (
                                    <span aria-hidden className="text-2xl leading-none">
                                      <PlayerAvatarGlyph value={iconOf(p)} />
                                    </span>
                                  )}
                                </>
                              }
                              name={<OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} />}
                              mark={p.id === user.id ? tr('you') : undefined}
                              value={isSoft ? t('team', { team: TEAM_LABEL[p.team] }) : p.drinks}
                              note={isSoft ? undefined : t('team', { team: TEAM_LABEL[p.team] })}
                              mine={p.id === user.id}
                              lead={p.team === winner}
                            />
                          ))}
                      </EndScores>

                      <div className="mb-4 px-1">
                        {[
                          { label: t('statTurns'), value: String(view.turnCount) },
                          ...(me && me.shotsFired > 0
                            ? [{ label: t('statAccuracy'), value: `${Math.round((me.shotsHit / me.shotsFired) * 100)} %` }]
                            : []),
                        ].map((stat) => (
                          <p key={stat.label} className="flex items-baseline gap-2 py-0.5">
                            <span className="text-base font-semibold">{stat.label}</span>
                            <span aria-hidden className="dots-leader" />
                            <span className="font-poster text-[29px] leading-none">{stat.value}</span>
                          </p>
                        ))}
                      </div>
                    </>
                  }
                  xp={
                    <XpGainBanner
                      won={me?.team === winner}
                      playerIds={view.players.map((p) => p.id)}
                      className="mb-4"
                    />
                  }
                />
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    {/* Même raison que l'écran de fin : dans la scène, la modale d'aide
        (fixed z-50) passait sous la barre du site. */}
    {typeof document !== 'undefined' &&
      createPortal(
        <AnimatePresence>
          {tutorial.open && <GameTutorialModal gameId="toucher-coule" onClose={tutorial.close} />}
        </AnimatePresence>,
        document.body
      )}
    </>
  )
}
