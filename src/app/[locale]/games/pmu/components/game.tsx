"use client"

import { useState, useEffect, useRef, useMemo, useCallback, type ReactNode } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Check, Flag, LogOut, Minus, Plus, RotateCcw, Shuffle, Tv, UserMinus } from 'lucide-react'
import { Player as BasePlayer } from '@/lib/players'
import type { LocalTallyOptions } from '@/lib/local-drink-tally'
import { usePlayers } from '@/hooks/usePlayers'
import { useCastRoom } from '@/hooks/useCastRoom'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { readSoiree } from '@/lib/soiree/storage'
import { playingRoundOf } from '@/lib/soiree/state'
import type { PmuCastState } from '@/lib/cast-types'
import { GameShell } from '@/components/game/GameShell'
import { EndActionDock } from '@/components/game/EndActionDock'
import { useConfirmAction } from '@/components/game/ConfirmActionDialog'
import { PassPhoneOverlay } from '@/components/game/PassPhoneOverlay'
import { FirstGameFeedbackCard } from '@/components/feedback/FirstGameFeedbackCard'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { tvColor } from '@/components/tv/tv-shared'
import { useLocalTablePawns } from '@/hooks/useTablePawns'
import { useLocalPawnUnlocks } from '@/hooks/useLocalPawnUnlocks'
import { localPlayerPawn } from '@/lib/pawns/players'
import { tablePawnOf } from '@/lib/table-pawns'
import { PawnFxLayer, WinPawn } from '@/components/game/PawnFxLayer'
import { horseTrailWidth, RaceHorse } from '@/components/game/RaceHorse'
import { HorseRosette } from '@/components/game/HorseRosette'
import { PlayerName } from '@/components/ui/PlayerName'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { MedalDot } from '@/components/online/MedalDot'
import { drawRiders, finishers, firstMissingPick, needsPayout, payoutTargets, rankHorses, shownPercent, standingPlaces } from './race'

// ─── Types ───────────────────────────────────────────────────────────────────

type GameMode = 'libre' | 'paris'
type Phase = 'mode-select' | 'setup' | 'betting' | 'racing' | 'payout' | 'results'
type PmuT = ReturnType<typeof useTranslations<'games.pmu'>>

interface Horse {
  key: 'tonnerre' | 'eclair' | 'tempete' | 'ouragan'
  /** Numéro de casaque : distingue les chevaux sans compter sur la seule couleur. */
  number: number
  name: string
  emoji: string
  position: number
  colorFrom: string
  colorTo: string
  players: BasePlayer[]
}

// playerId → sip count
type Bets = Record<string, number>
// winnerId → targetPlayerId
type PayoutTargets = Record<string, string>

// ─── Données statiques ───────────────────────────────────────────────────────

const HORSE_DEFS: Omit<Horse, 'position' | 'players' | 'name'>[] = [
  { key: 'tonnerre', number: 1, emoji: '🔴', colorFrom: '#ef4444', colorTo: '#f97316' },
  { key: 'eclair',   number: 2, emoji: '🔵', colorFrom: '#3b82f6', colorTo: '#6366f1' },
  { key: 'tempete',  number: 3, emoji: '🟢', colorFrom: '#10b981', colorTo: '#14b8a6' },
  { key: 'ouragan',  number: 4, emoji: '🟡', colorFrom: '#f59e0b', colorTo: '#eab308' },
]

const DEFAULT_BET = 2

/** Largeur (px) du cheval sur son couloir pendant la course. */
const RACE_HORSE_PX = 72

// Damier crème/encre de la ligne d'arrivée (cases de 3 px sur 6 px de large).
const CHECKER = 'repeating-conic-gradient(#F3EAD3 0% 25%, #24201A 0% 50%)'

function makeHorses(t: (key: string) => string): Horse[] {
  return HORSE_DEFS.map(h => ({ ...h, name: t(`horses.${h.key}`), position: 0, players: [] }))
}

// ─── Composants UI réutilisables ─────────────────────────────────────────────

/** Côté de la cocarde (px) : en petit, sans rubans, le numéro garde la place. */
const BADGE = { sm: 30, md: 36, lg: 60, xl: 84 } as const

/** Cocarde numérotée du cheval : sa couleur et son numéro (voir HorseRosette). */
function HorseBadge({ horse, size = 'md' }: { horse: Pick<Horse, 'number' | 'colorFrom'>; size?: keyof typeof BADGE }) {
  return <HorseRosette number={horse.number} color={horse.colorFrom} size={BADGE[size]} />
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-felt-deep'

/** Pion d'un joueur à une hauteur donnée (px) : celui de la table, à la couleur de son rang. */
type PawnOf = (player: BasePlayer, height: number) => ReactNode

/** Les joueurs d'un cheval, chacun avec son pion : la ligne se replie plutôt que de couper un nom. */
function Riders({ players, pawnOf, label, height = 22, className }: { players: BasePlayer[]; pawnOf: PawnOf; label: (player: BasePlayer) => string; height?: number; className?: string }) {
  return (
    <span className={cn('flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1', className)}>
      {players.map(player => (
        <span key={player.id} className="inline-flex min-w-0 max-w-full items-center gap-1">
          {pawnOf(player, height)}
          <span className="truncate text-xs text-cream/80">{label(player)}</span>
        </span>
      ))}
    </span>
  )
}

function PlayerChip({ player, pawn, selected, onClick }: { player: BasePlayer; pawn: ReactNode; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        'pointer-events-auto flex min-h-[44px] max-w-full items-center gap-1.5 rounded-full border px-3 text-sm font-semibold text-cream transition-colors',
        FOCUS_RING,
        selected ? 'border-gold bg-gold/[0.15] ring-2 ring-gold' : 'border-gold/20 bg-black/25 hover:bg-black/40',
      )}
    >
      {pawn}
      <span className="min-w-0 truncate">
        <PlayerName player={player} />
      </span>
    </button>
  )
}

const STEP_BUTTON = cn(
  'flex h-11 w-11 items-center justify-center rounded-xl border border-gold/30 bg-black/25 text-gold transition-colors hover:bg-gold/10 active:bg-gold/20 disabled:opacity-40',
  FOCUS_RING,
)

function Stepper({
  value, onChange, lessLabel, moreLabel, min = 1, max = 20,
}: {
  value: number; onChange: (v: number) => void; lessLabel: string; moreLabel: string; min?: number; max?: number
}) {
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={lessLabel} className={STEP_BUTTON}>
        <Minus aria-hidden className="h-5 w-5" />
      </button>
      <output aria-live="polite" className="w-8 text-center font-display text-2xl font-bold tabular-nums text-gold">
        {value}
      </output>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={moreLabel} className={STEP_BUTTON}>
        <Plus aria-hidden className="h-5 w-5" />
      </button>
    </div>
  )
}

const SECTION_TITLE = 'text-xs font-semibold uppercase tracking-[0.18em] text-gold'

// ─── Props ───────────────────────────────────────────────────────────────────

interface GameProps {
  players: BasePlayer[]
  onGameEnd: () => void
}

// ═══════════════════════════════════════════════════════════════════════════════
// COMPOSANT SETUP — Toucher un joueur, puis un cheval
// ═══════════════════════════════════════════════════════════════════════════════

function SetupPhase({
  horses, allPlayers, pawnOf, totalAssigned, next, t, headerRight, castInfo,
  assignToHorse, unassignPlayer, onDraw, onBack, onNext,
}: {
  horses: Horse[]
  allPlayers: BasePlayer[]
  pawnOf: PawnOf
  totalAssigned: number
  next: ReactNode
  t: PmuT
  headerRight: ReactNode
  castInfo: ReactNode
  assignToHorse: (p: BasePlayer, idx: number) => void
  unassignPlayer: (p: BasePlayer) => void
  onDraw: () => void
  onBack: () => void
  onNext: () => void
}) {
  const [selectedPlayer, setSelectedPlayer] = useState<BasePlayer | null>(null)
  const [drawn, setDrawn] = useState(false)

  const assignedIds = new Set(horses.flatMap(h => h.players.map(p => p.id)))
  const unassigned = allPlayers.filter(p => !assignedIds.has(p.id))
  const selectedHorse = selectedPlayer
    ? horses.find(h => h.players.some(p => p.id === selectedPlayer.id)) ?? null
    : null

  const toggleSelect = (player: BasePlayer) => {
    setSelectedPlayer(prev => (prev?.id === player.id ? null : player))
  }

  const assignSelected = (horseIdx: number) => {
    if (!selectedPlayer) return
    assignToHorse(selectedPlayer, horseIdx)
    setSelectedPlayer(null)
    setDrawn(false)
  }

  const unassignSelected = () => {
    if (!selectedPlayer) return
    unassignPlayer(selectedPlayer)
    setSelectedPlayer(null)
    setDrawn(false)
  }

  const draw = () => {
    onDraw()
    setSelectedPlayer(null)
    setDrawn(true)
  }

  return (
    <GameShell
      title={t('title')}
      onBack={onBack}
      maxWidth={600}
      headerRight={headerRight}
      actionBar={
        <Button variant="primary" size="gameLg" className="w-full" onClick={onNext} disabled={totalAssigned === 0}>
          {totalAssigned === 0 ? t('setup.needOne') : next}
        </Button>
      }
    >
      {castInfo}
      <div className="space-y-4 text-cream">
        <Button variant="quiet" size="game" className="w-full" onClick={draw}>
          <Shuffle aria-hidden className="mr-2 h-4 w-4" />
          {t('setup.draw')}
        </Button>
        <p role="status" aria-live="polite" className="text-center text-sm text-cream/80">
          {selectedPlayer
            ? t('setup.selectedHint', { name: selectedPlayer.name })
            : t(drawn ? 'setup.drawnHint' : 'setup.defaultHint')}
        </p>

        {/* Joueurs sans cheval — et, pour un joueur déjà monté, le geste qui le fait descendre */}
        <section className="space-y-2 rounded-2xl border border-gold/20 bg-felt-deep/70 p-3">
          <h2 className={SECTION_TITLE}>{t('setup.unassigned')}</h2>
          {selectedPlayer && selectedHorse && (
            <button
              type="button"
              onClick={unassignSelected}
              className={cn(
                'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-dashed border-gold/60 px-3 text-sm font-semibold text-gold transition-colors hover:bg-gold/10',
                FOCUS_RING,
              )}
            >
              <UserMinus aria-hidden className="h-4 w-4 shrink-0" />
              <span className="min-w-0 truncate">
                {t('setup.removeFromHorse', { name: selectedPlayer.name, horse: selectedHorse.name })}
              </span>
            </button>
          )}
          {unassigned.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {unassigned.map(p => (
                <PlayerChip key={p.id} player={p} pawn={pawnOf(p, 30)} selected={selectedPlayer?.id === p.id} onClick={() => toggleSelect(p)} />
              ))}
            </div>
          ) : (
            !selectedPlayer && (
              <p className="flex items-center justify-center gap-1.5 py-2 text-sm text-cream/80">
                <Check aria-hidden className="h-4 w-4 text-emerald-300" />
                {t('setup.allAssigned')}
              </p>
            )
          )}
        </section>

        {/* Grille des chevaux : toute la carte est la cible, les joueurs posés dessus restent touchables */}
        <div className="grid grid-cols-2 gap-3">
          {horses.map((horse, idx) => {
            const isTarget = selectedPlayer !== null && selectedHorse?.key !== horse.key
            return (
              <div
                key={horse.key}
                className={cn(
                  'relative flex min-h-[120px] flex-col gap-2 overflow-hidden rounded-2xl border bg-felt-deep/70 p-3',
                  isTarget ? 'border-dashed border-gold/60' : 'border-gold/20',
                )}
              >
                <div
                  aria-hidden
                  className={cn('pointer-events-none absolute inset-0 transition-opacity duration-150', isTarget ? 'opacity-20' : 'opacity-10')}
                  style={{ background: `linear-gradient(135deg, ${horse.colorFrom}, ${horse.colorTo})` }}
                />
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 left-0 w-1"
                  style={{ background: `linear-gradient(to bottom, ${horse.colorFrom}, ${horse.colorTo})` }}
                />
                <button
                  type="button"
                  disabled={!isTarget}
                  onClick={() => assignSelected(idx)}
                  aria-label={isTarget && selectedPlayer
                    ? t('setup.assignTo', { name: selectedPlayer.name, horse: horse.name })
                    : horse.name}
                  className="absolute inset-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-gold disabled:cursor-default"
                />

                <div className="pointer-events-none relative flex items-center gap-2">
                  <HorseBadge horse={horse} />
                  <span className="min-w-0 truncate font-display text-base font-bold text-cream">{horse.name}</span>
                </div>
                {horse.players.length > 0 && (
                  <div className="pointer-events-none relative flex flex-wrap gap-1.5">
                    {horse.players.map(p => (
                      <PlayerChip key={p.id} player={p} pawn={pawnOf(p, 30)} selected={selectedPlayer?.id === p.id} onClick={() => toggleSelect(p)} />
                    ))}
                  </div>
                )}
                {isTarget ? (
                  <p className="pointer-events-none relative mt-auto text-xs font-semibold text-gold">{t('setup.tapToAssign')}</p>
                ) : horse.players.length === 0 ? (
                  <p className="pointer-events-none relative mt-auto text-xs text-cream/70">{t('setup.noPlayer')}</p>
                ) : null}
              </div>
            )
          })}
        </div>
      </div>
    </GameShell>
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// COMPOSANT PRINCIPAL
// ═══════════════════════════════════════════════════════════════════════════════

export default function Game({ players: initialPlayers, onGameEnd }: GameProps) {
  const t = useTranslations('games.pmu')
  const locale = useLocale()
  const reduceMotion = useReducedMotion()
  const initialHorses = useMemo(() => makeHorses((key) => t(key as 'horses.tonnerre')), [t])
  // Mode Soirée : la course part en mode libre, sans passer par le choix du
  // mode. Le jeu n'est monté qu'au client (la page attend les joueurs) : lire
  // le stockage ici ne fausse aucune hydratation.
  const [inSoiree] = useState(() => playingRoundOf(readSoiree(), 'pmu') !== null)
  const [phase, setPhase] = useState<Phase>(inSoiree ? 'setup' : 'mode-select')
  const [mode, setMode] = useState<GameMode>(inSoiree ? 'libre' : 'paris')
  const [horses, setHorses] = useState<Horse[]>(initialHorses)
  /** Chevaux vainqueurs : plusieurs quand ils passent la ligne au même pas de course (ex æquo). */
  const [winners, setWinners] = useState<Horse[]>([])
  const winnerKeys = useMemo(() => winners.map(h => h.key), [winners])
  const winningPlayers = useMemo(() => winners.flatMap(h => h.players), [winners])
  const [intervalId, setIntervalId] = useState<NodeJS.Timeout | null>(null)
  const [bets, setBets] = useState<Bets>({})
  const [payoutTargetsById, setPayoutTargets] = useState<PayoutTargets>({})
  const [distSips, setDistSips] = useState(0)
  const [confirmDialog, confirm] = useConfirmAction()

  const initialPlayersRef = useRef(initialPlayers)
  const speedFactorsRef = useRef<number[]>([])
  const accelerationRef = useRef<number[]>([])
  const payoutCardsRef = useRef<Record<string, HTMLElement | null>>({})
  const { updatePlayerStats } = usePlayers()
  const FINISH = 100

  const allPlayers = initialPlayersRef.current
  const tablePawns = useLocalTablePawns(allPlayers)
  const pawnUnlocks = useLocalPawnUnlocks()
  const seatOf = (id: string) => Math.max(0, allPlayers.findIndex((p) => p.id === id))
  const pawnOf: PawnOf = (player, height) => {
    const { look, initial } = tablePawnOf(tablePawns, player.id, player.name)
    return <PlayerPawn look={look} height={height} ringColor={tvColor(seatOf(player.id))} initial={initial} />
  }
  // Pendant la course, les pions suivent leur cheval sur le couloir : au-dessus, la
  // couleur du siège (celle de l'anneau du pion) suffit à relier chaque nom à son pion.
  const seatDotOf: PawnOf = (player) => (
    <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: tvColor(seatOf(player.id)) }} />
  )
  const betOf = (id: string) => bets[id] ?? DEFAULT_BET
  const { mode: ambiance } = useAmbianceMode()
  /** Les gorgées d'une course ne se comptent qu'une fois, à l'arrivée sur l'écran des résultats. */
  const drinksCountedRef = useRef(false)

  // Mode paris : chaque cavalier a bu sa mise avant le départ, et chaque
  // gagnant envoie le double de la sienne au joueur choisi. Le mode libre
  // distribue à voix haute, sans cible : rien à compter (la soirée le fait
  // vérifier à l'entracte). Gorgées seules, comme le Petit Buveur : la partie
  // est déjà comptée à l'arrivée de la course, et peut être déjà partie au
  // classement de tout le site si la distribution a traîné — d'où la correction.
  useEffect(() => {
    if (phase !== 'results' || winners.length === 0) {
      drinksCountedRef.current = false
      return
    }
    if (drinksCountedRef.current) return
    drinksCountedRef.current = true
    if (mode !== 'paris' || ambiance === 'soft') return
    const riderIds = new Set(horses.flatMap((h) => h.players.map((p) => p.id)))
    for (const player of initialPlayersRef.current) {
      let drinks = riderIds.has(player.id) ? betOf(player.id) : 0
      for (const giver of winningPlayers) {
        if (payoutTargetsById[giver.id] === player.id) drinks += betOf(giver.id) * 2
      }
      if (drinks > 0) updatePlayerStats(player.id, 'pmu', { totalDrinks: drinks }, { tally: 'correction' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, winners])
  // Intl.ListFormat manque avant Safari 14.1 : sans repli, l'écran de fin plantait sur un vieil iPhone.
  const listNames = (names: string[]) =>
    typeof Intl.ListFormat === 'function'
      ? new Intl.ListFormat(locale, { type: 'conjunction' }).format(names)
      : names.join(', ')

  // ── Cast sur TV ────────────────────────────────────────────────────────────
  const tTv = useTranslations('tv')
  const { code: castCode, active: castActive, start: startCast, push: pushCast, pushFrame: pushCastFrame, stop: stopCast } = useCastRoom('pmu')

  const raceSeqRef = useRef(0)

  const buildCastState = useCallback((): PmuCastState => {
    const castPhase: PmuCastState['phase'] =
      phase === 'racing' ? 'racing' : phase === 'payout' || phase === 'results' ? 'finished' : 'waiting'
    const stage: PmuCastState['stage'] =
      phase === 'betting' || phase === 'payout' || phase === 'results' ? phase : phase === 'racing' ? undefined : 'setup'
    const castBetOf = (id: string) => bets[id] ?? DEFAULT_BET
    return {
      castKind: 'pmu',
      phase: castPhase,
      finish: FINISH,
      horses: horses.map((h) => ({
        key: h.key,
        name: h.name,
        emoji: h.emoji,
        colorFrom: h.colorFrom,
        colorTo: h.colorTo,
        players: h.players.map((p) => p.name),
        riderIds: h.players.map((p) => p.id),
        position: Math.min(h.position, FINISH),
        ...(mode === 'paris' && stage !== 'setup' ? { bets: h.players.map((p) => castBetOf(p.id)) } : {}),
      })),
      winnerKey: winners[0]?.key ?? null,
      winnerKeys,
      // Pendant le choix du mode, celui de la course précédente n'est plus le bon : la TV attend sans titre.
      mode: phase === 'mode-select' ? undefined : mode,
      stage,
      race: raceSeqRef.current,
      distSips: mode === 'libre' && phase === 'results' ? distSips : null,
      payouts:
        mode === 'paris' && winners.length > 0 && castPhase === 'finished'
          ? winningPlayers.map((p) => ({
              name: p.name,
              sips: castBetOf(p.id) * 2,
              target: allPlayers.find((x) => x.id === payoutTargetsById[p.id])?.name ?? null,
              id: p.id,
              targetId: payoutTargetsById[p.id] ?? null,
            }))
          : [],
      seats: allPlayers.map((p) => {
        const pawn = localPlayerPawn(p.preferences, pawnUnlocks)
        return pawn ? { id: p.id, pawn } : { id: p.id }
      }),
      ...(mode === 'paris' && winners.length > 0 && castPhase === 'finished'
        ? { noTargets: payoutTargets(allPlayers, winningPlayers).length === 0 }
        : {}),
    }
  }, [phase, horses, winners, winnerKeys, winningPlayers, mode, bets, distSips, payoutTargetsById, allPlayers, FINISH, pawnUnlocks])

  const buildRef = useRef(buildCastState)
  buildRef.current = buildCastState

  const toggleCast = () => {
    if (castActive) void stopCast()
    else void startCast(JSON.stringify(buildCastState()))
  }

  // Pousse le plateau/état sur les transitions STABLES (phase, vainqueur, parieurs)
  // — surtout pas à chaque tick de course (les positions passent par les trames).
  const horsePlayersSig = horses.map((h) => `${h.key}:${h.players.map((p) => p.id).join(',')}`).join('|')
  const betsSig = JSON.stringify(bets)
  const targetsSig = JSON.stringify(payoutTargetsById)
  const winnersSig = winnerKeys.join(',')
  useEffect(() => {
    if (castActive) pushCast(JSON.stringify(buildRef.current()))
  }, [castActive, phase, winnersSig, horsePlayersSig, mode, betsSig, targetsSig, distSips, pushCast])

  // Diffuse les positions des chevaux pendant la course (~12/s).
  const lastFrameRef = useRef(0)
  useEffect(() => {
    if (!castActive || phase !== 'racing') return
    const now = Date.now()
    if (now - lastFrameRef.current < 80) return
    lastFrameRef.current = now
    const positions: Record<string, number> = {}
    horses.forEach((h) => {
      positions[h.key] = Math.min(h.position, FINISH)
    })
    pushCastFrame(JSON.stringify({ positions, race: raceSeqRef.current }))
  }, [castActive, phase, horses, pushCastFrame, FINISH])

  // Le bouton TV vit dans l'en-tête à chaque écran : on peut lancer la diffusion
  // avant le départ, plus seulement au milieu de la course.
  const castButton = (
    <Button
      variant="ghost"
      size="gameIcon"
      onClick={toggleCast}
      aria-pressed={castActive}
      aria-label={tTv('castToTv')}
      className={cn(
        'border',
        castActive
          ? 'border-gold/60 bg-gold/[0.15] text-gold hover:bg-gold/20 hover:text-gold'
          : 'border-gold/20 bg-black/20 text-cream/70 hover:bg-black/30 hover:text-gold',
      )}
    >
      <Tv aria-hidden className="h-5 w-5" />
    </Button>
  )

  const castInfo = castActive && castCode ? (
    <p className="mb-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-xl border border-gold/30 bg-gold/10 px-3 py-2 text-center text-xs text-gold">
      <Tv aria-hidden className="h-4 w-4 shrink-0" />
      {tTv('castHint')}
      <span className="font-mono text-sm font-black tracking-widest text-cream">{castCode}</span>
    </p>
  ) : null

  // Quitter en pleine course ou pendant la distribution perd la course : on demande d'abord.
  const askQuit = async () => {
    const ok = await confirm({
      title: t('quitRace.title'),
      description: t('quitRace.description'),
      confirmLabel: t('quitRace.confirm'),
      tone: 'danger',
    })
    if (ok) onGameEnd()
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  // Assigne un joueur au cheval idx (toujours, sans toggle)
  const assignToHorse = (player: BasePlayer, idx: number) => {
    setHorses(prev => {
      const cleaned = prev.map(h => ({ ...h, players: h.players.filter(x => x.id !== player.id) }))
      cleaned[idx].players.push(player)
      return cleaned
    })
  }

  // Retire un joueur de tous les chevaux
  const unassignPlayer = (player: BasePlayer) => {
    setHorses(prev => prev.map(h => ({ ...h, players: h.players.filter(x => x.id !== player.id) })))
  }

  const drawAtRandom = () => {
    const lanes = drawRiders(allPlayers, horses.map(h => h.players))
    setHorses(horses.map((h, i) => ({ ...h, players: lanes[i] })))
  }

  // ── Course ───────────────────────────────────────────────────────────────

  const startRace = () => {
    if (intervalId) clearInterval(intervalId)
    raceSeqRef.current += 1
    setPhase('racing')

    // Durée cible du vainqueur : 15–35 secondes
    const targetWinnerMs = 15000 + Math.random() * 20000
    // Le vainqueur est le plus rapide des 4 chevaux.
    // E[max de 4 facteurs U(0.85, 1.15)] ≈ 1.09 → on en tient compte pour calibrer la base
    const baseTicks = (targetWinnerMs / 50) * 1.09
    const baseStep = (FINISH / baseTicks) * 2 // ×2 car Math.random() moyenne à 0.5

    // Vitesse et accélération initiales par cheval
    speedFactorsRef.current = horses.map(() => 0.85 + Math.random() * 0.30)
    accelerationRef.current = horses.map(() => 0)

    // Les positions vivent ici, pas dans une fonction de mise à jour d'état :
    // React peut la rejouer (deux fois en mode strict), et l'arrivée compte la
    // partie de chacun — elle était comptée deux fois.
    let field = horses
    const id = setInterval(() => {
      // L'accélération dérive lentement (inertie) → crée de vrais épisodes d'accélération/freinage
      accelerationRef.current = accelerationRef.current.map(a => {
        const jerk = (Math.random() - 0.5) * 0.05
        return Math.max(-0.25, Math.min(0.25, a + jerk))
      })
      // La vitesse évolue selon l'accélération accumulée
      speedFactorsRef.current = speedFactorsRef.current.map((f, i) =>
        Math.max(0.3, Math.min(1.9, f + accelerationRef.current[i]))
      )

      field = field.map((h, i) => {
        const step = Math.random() * baseStep * (speedFactorsRef.current[i] ?? 1)
        return { ...h, position: h.position + step }
      })
      setHorses(field)
      // Arrivés au même pas de course, ils gagnent ensemble : tous leurs parieurs distribuent.
      const won = finishers(field, FINISH)
      if (won.length === 0) return
      clearInterval(id)
      setIntervalId(null)
      setWinners(won)
      const wonPlayers = won.flatMap(h => h.players)
      // Le mode libre n'enregistre aucune gorgée hors Mode Soirée (où l'entracte
      // les fait saisir) : la course reste dans les statistiques du téléphone,
      // pas dans le classement de tout le site, dont elle ferait baisser la moyenne.
      const siteTally: LocalTallyOptions | undefined = mode === 'libre' && !inSoiree ? { tally: 'skip' } : undefined
      wonPlayers.forEach(p => updatePlayerStats(p.id, 'pmu', { gamesPlayed: 1, wins: 1 }, siteTally))
      initialPlayersRef.current
        .filter(p => !wonPlayers.some(x => x.id === p.id))
        .forEach(p => updatePlayerStats(p.id, 'pmu', { gamesPlayed: 1, wins: 0 }, siteTally))

      if (mode === 'libre') {
        setDistSips(Math.floor(Math.random() * 7) + 2) // 2-8
        setPhase('results')
      } else if (needsPayout(initialPlayersRef.current, wonPlayers)) {
        setPhase('payout')
      } else {
        // Personne à qui donner, ou personne pour donner : l'écran de
        // distribution n'aurait rien à choisir (et restait bloqué).
        setPhase('results')
      }
    }, 50)
    setIntervalId(id)
  }

  const replayGame = () => {
    if (intervalId) clearInterval(intervalId)
    setIntervalId(null)
    setHorses(prev => prev.map(h => ({ ...h, position: 0 })))
    setWinners([])
    setPayoutTargets({})
    setDistSips(0)
    if (mode === 'paris') {
      setPhase('betting')
    } else {
      setPhase('setup')
    }
  }

  useEffect(() => () => { if (intervalId) clearInterval(intervalId) }, [intervalId])

  // Cavalier gagnant : sa victoire se joue une fois par course, sur la distribution ou, sans elle, aux résultats.
  const winOf = (player: BasePlayer) => ({
    win: tablePawnOf(tablePawns, player.id, player.name).look.win,
    soft: ambiance === 'soft',
    playKey: `${raceSeqRef.current}:${player.id}`,
  })

  // Arrivée ex æquo : tous les chevaux vainqueurs, leurs numéros côte à côte et un titre au pluriel.
  const winnersTitle =
    winners.length > 1
      ? t('results.winners', { names: listNames(winners.map(h => h.name)) })
      : t('results.winner', { name: winners[0]?.name ?? '' })
  const winnersHeading = (size: 'lg' | 'xl') => (
    <>
      <span className="flex items-center justify-center gap-2">
        {winners.map(h => (
          // À trois ou quatre, les grands numéros ne tiennent plus sur la largeur d'un téléphone.
          <HorseBadge key={h.key} horse={h} size={winners.length > 2 ? (size === 'xl' ? 'lg' : 'md') : size} />
        ))}
      </span>
      {winners.length > 1 && (
        <p className="font-display text-sm font-bold uppercase tracking-[0.2em] text-gold/80">{t('results.deadHeat')}</p>
      )}
    </>
  )

  let screen: ReactNode = null

  // ══════════════════════════════════════════════════════════════════════════
  // PHASE 0 — SÉLECTION DU MODE
  // ══════════════════════════════════════════════════════════════════════════

  if (phase === 'mode-select') {
    const modes: GameMode[] = ['libre', 'paris']

    screen = (
      <GameShell title={t('title')} onBack={onGameEnd} maxWidth={600} headerRight={castButton}>
        {castInfo}
        <div className="space-y-4 text-cream">
          <p className="text-center text-sm text-cream/80">{t('chooseMode')}</p>
          {modes.map(m => (
            <button
              key={m}
              type="button"
              onClick={() => { setMode(m); setPhase('setup') }}
              className={cn(
                'w-full rounded-2xl border border-gold/20 bg-felt-deep/70 p-4 text-left transition-all hover:border-gold/50 motion-safe:hover:scale-[1.01] motion-safe:active:scale-[0.99]',
                FOCUS_RING,
              )}
            >
              <p className="font-display text-lg font-bold text-cream">{t(`modes.${m}.title`)}</p>
              <p className="mt-1 text-sm text-cream/80">{t(`modes.${m}.desc`)}</p>
            </button>
          ))}
        </div>
      </GameShell>
    )
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PHASE 1 — ASSIGNATION DES JOUEURS AUX CHEVAUX
  // ══════════════════════════════════════════════════════════════════════════

  else if (phase === 'setup') {
    const totalAssigned = horses.reduce((s, h) => s + h.players.length, 0)
    const next = mode === 'paris'
      ? <>{t('setup.nextBets')}<ArrowRight aria-hidden className="ml-2 h-5 w-5" /></>
      : <><Flag aria-hidden className="mr-2 h-5 w-5" />{t('setup.nextRace')}</>
    screen = (
      <SetupPhase
        horses={horses}
        allPlayers={allPlayers}
        pawnOf={pawnOf}
        totalAssigned={totalAssigned}
        next={next}
        t={t}
        headerRight={castButton}
        castInfo={castInfo}
        assignToHorse={assignToHorse}
        unassignPlayer={unassignPlayer}
        onDraw={drawAtRandom}
        onBack={() => setPhase('mode-select')}
        onNext={() => mode === 'paris' ? setPhase('betting') : startRace()}
      />
    )
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PHASE 2 — PARIS (mode paris uniquement)
  // ══════════════════════════════════════════════════════════════════════════

  else if (phase === 'betting') {
    const riders = horses.flatMap(h => h.players.map(player => ({ player, horse: h })))

    screen = (
      <GameShell
        title={t('titleBetting')}
        onBack={() => setPhase('setup')}
        maxWidth={600}
        headerRight={castButton}
        actionBar={
          <Button variant="primary" size="gameLg" className="w-full" onClick={startRace}>
            <Flag aria-hidden className="mr-2 h-5 w-5" />
            {t('betting.confirm')}
          </Button>
        }
      >
        {castInfo}
        <div className="space-y-4 text-cream">
          <p className="rounded-xl border border-gold/30 bg-gold/10 px-4 py-3 text-sm text-gold">
            {t('betting.info')}
          </p>

          <ul className="space-y-2">
            {riders.map(({ player, horse }) => {
              const bet = betOf(player.id)
              return (
                <li key={player.id} className="flex items-center gap-2 rounded-2xl border border-gold/20 bg-black/20 p-3">
                  {pawnOf(player, 40)}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold text-cream">
                      <PlayerName player={player} />
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-cream/80">
                      <HorseBadge horse={horse} size="sm" />
                      <span className="min-w-0 truncate">{horse.name}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-center gap-1">
                    <Stepper
                      value={bet}
                      onChange={v => setBets(prev => ({ ...prev, [player.id]: v }))}
                      lessLabel={t('betting.less', { name: player.name })}
                      moreLabel={t('betting.more', { name: player.name })}
                    />
                    <p className="text-xs tabular-nums text-cream/80">
                      {t('betting.drinkWin', { bet, payout: bet * 2 })}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      </GameShell>
    )
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PHASE 3 — COURSE EN COURS
  // ══════════════════════════════════════════════════════════════════════════

  else if (phase === 'racing') {
    const started = horses.some(h => h.position > 0)
    const liveRank = new Map(rankHorses(horses, []).map((h, i) => [h.key, i + 1]))
    // File de pions la plus longue de la course : tous les chevaux partent de la même ligne.
    const trailPx = horseTrailWidth(Math.max(0, ...horses.map(h => h.players.length)), RACE_HORSE_PX)
    const railLeftPx = 4 + trailPx
    const raceSpring = reduceMotion ? { duration: 0 } : { type: 'spring' as const, damping: 18, stiffness: 120 }

    screen = (
      <GameShell title={t('titleRacing')} onBack={() => void askQuit()} maxWidth={800} headerRight={castButton}>
        {castInfo}
        <section className="rounded-2xl border border-gold/20 bg-felt-deep/70 p-3 text-cream">
          <p className={cn('mb-1 flex items-center justify-end gap-1.5', SECTION_TITLE)}>
            {t('race.finish')}
            <Flag aria-hidden className="h-3.5 w-3.5" />
          </p>
          <div className="space-y-3">
            {horses.map(horse => {
              const trackPct = (Math.min(horse.position, FINISH) / FINISH) * 100
              const rank = started ? liveRank.get(horse.key) ?? null : null
              return (
                <div key={horse.key}>
                  <div className="mb-1 flex min-h-[28px] items-center gap-2">
                    <HorseBadge horse={horse} size="sm" />
                    <span className="shrink-0 font-display text-sm font-bold text-cream">{horse.name}</span>
                    <Riders players={horse.players} pawnOf={seatDotOf} label={p => (mode === 'paris' ? `${p.name} ${betOf(p.id)}🍺` : p.name)} />
                    {rank !== null && (
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums',
                          rank === 1 ? 'bg-amber-500 text-[#24201A]' : 'border border-cream/20 text-cream/80',
                        )}
                      >
                        {t('race.rank', { rank })}
                      </span>
                    )}
                  </div>
                  <div className="relative h-16 overflow-hidden rounded-xl border border-gold/20 bg-black/30">
                    <div
                      aria-hidden
                      className="absolute inset-0 opacity-20"
                      style={{ backgroundImage: 'repeating-linear-gradient(90deg, transparent, transparent 20px, rgb(var(--gold-rgb) / 0.12) 20px, rgb(var(--gold-rgb) / 0.12) 21px)' }}
                    />
                    {/* Barre de progression : elle finit au nez du cheval, qui court dessus avec sa
                        file de pions. Son bord droit glisse sur un rail de la largeur de celui du
                        cheval, avec le même ressort : elle ne s'en détache jamais. */}
                    <div aria-hidden className="absolute inset-y-0 right-0" style={{ left: railLeftPx + RACE_HORSE_PX }}>
                      <motion.div
                        className="absolute inset-y-0 rounded-xl"
                        style={{
                          left: -(railLeftPx + RACE_HORSE_PX),
                          background: `linear-gradient(90deg, ${horse.colorFrom}40, ${horse.colorTo}60)`,
                        }}
                        initial={false}
                        animate={{ right: `${100 - trackPct}%` }}
                        transition={raceSpring}
                      />
                    </div>
                    <div
                      aria-hidden
                      className="absolute inset-y-0 right-0 w-1.5"
                      style={{ backgroundImage: CHECKER, backgroundSize: '6px 6px' }}
                    />
                    {/* Rail raccourci de la largeur du cheval (à 100 %, son nez touche le damier
                        sans passer sous le bord de la piste) et de la file de pions qui le suit
                        (au départ, elle se voit en entier). */}
                    <div className="absolute bottom-0.5 top-0" style={{ left: railLeftPx, right: RACE_HORSE_PX }}>
                      <motion.div
                        className="absolute inset-y-0 flex items-end"
                        initial={false}
                        animate={{ left: `${trackPct}%` }}
                        transition={raceSpring}
                      >
                        <RaceHorse
                          number={horse.number}
                          color={horse.colorFrom}
                          running
                          width={RACE_HORSE_PX}
                          riders={horse.players}
                          riderKey={p => p.id}
                          renderRider={pawnOf}
                        />
                      </motion.div>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      </GameShell>
    )
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PHASE 4 — SÉLECTION DES CIBLES (mode paris)
  // ══════════════════════════════════════════════════════════════════════════

  else if (phase === 'payout' && winners.length > 0) {
    const targets = payoutTargets(allPlayers, winningPlayers)
    const missing = firstMissingPick(winningPlayers, payoutTargetsById)

    // Le bouton du bas nomme le gagnant qui n'a pas encore choisi et mène à sa carte.
    const goToMissing = () => {
      if (!missing) return
      const card = payoutCardsRef.current[missing.id]
      if (!card) return
      card.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' })
      card.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
    }

    screen = (
      <GameShell
        title={t('titlePayout')}
        onBack={() => void askQuit()}
        maxWidth={600}
        headerRight={castButton}
        actionBar={
          missing ? (
            <Button variant="quiet" size="gameLg" className="w-full" onClick={goToMissing}>
              <span className="min-w-0 truncate">{t('payout.pickFor', { name: missing.name })}</span>
            </Button>
          ) : (
            <Button variant="primary" size="gameLg" className="w-full" onClick={() => setPhase('results')}>
              {t('results.seeResults')}
              <ArrowRight aria-hidden className="ml-2 h-5 w-5" />
            </Button>
          )
        }
      >
        {/* Monté avec l'écran : le premier gagnant à choisir sert de point de
            départ, sans flash ; ensuite, le téléphone passe au gagnant suivant. */}
        <PassPhoneOverlay
          playerKey={missing?.id ?? null}
          name={missing?.name ?? ''}
          avatar={missing ? pawnOf(missing, 76) : undefined}
        />
        {castInfo}
        <div className="space-y-4 text-cream">
          <div className="flex flex-col items-center gap-2 text-center">
            {winnersHeading('lg')}
            <p className="font-display text-2xl font-bold text-gold">{winnersTitle}</p>
            <p className="text-sm text-cream/80">{t('results.pickTarget')}</p>
          </div>

          {winningPlayers.map(player => {
            const payout = betOf(player.id) * 2
            return (
              <section
                key={player.id}
                ref={el => { payoutCardsRef.current[player.id] = el }}
                className="space-y-3 rounded-2xl border border-gold/20 bg-felt-deep/70 p-4"
              >
                <div className="flex items-center gap-3">
                  <WinPawn {...winOf(player)}>{pawnOf(player, 52)}</WinPawn>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold text-cream">
                      <PlayerName player={player} />
                    </p>
                    <p className="font-display text-sm font-bold text-gold">{t('payout.toGive', { count: payout })} 🍺</p>
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-sm text-cream/80">{t('results.toWhom')}</p>
                  <div role="group" aria-label={t('payout.pickFor', { name: player.name })} className="flex flex-wrap gap-2">
                    {targets.map(target => {
                      const isChosen = payoutTargetsById[player.id] === target.id
                      return (
                        <button
                          key={target.id}
                          type="button"
                          aria-pressed={isChosen}
                          onClick={() => setPayoutTargets(prev => ({ ...prev, [player.id]: target.id }))}
                          className={cn(
                            'flex min-h-[44px] max-w-full items-center gap-2 rounded-xl border px-3 text-left text-sm transition-colors',
                            FOCUS_RING,
                            isChosen
                              ? 'border-gold bg-gold/[0.15] font-semibold text-cream ring-1 ring-gold'
                              : 'border-gold/20 bg-black/20 text-cream/80 hover:bg-black/30 hover:text-cream',
                          )}
                        >
                          {pawnOf(target, 30)}
                          <span className="min-w-0 flex-1 truncate">
                            <PlayerName player={target} />
                          </span>
                          {isChosen && <Check aria-hidden className="h-4 w-4 shrink-0 text-gold" />}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </section>
            )
          })}
        </div>
      </GameShell>
    )
  }

  // ══════════════════════════════════════════════════════════════════════════
  // PHASE 5 — RÉSULTATS FINAUX
  // ══════════════════════════════════════════════════════════════════════════

  else if (phase === 'results' && winners.length > 0) {
    const riders = winningPlayers
    const nobodyToGiveTo = payoutTargets(allPlayers, riders).length === 0
    const ranked = rankHorses(horses, winnerKeys)
    const places = standingPlaces(ranked, winnerKeys)

    let verdict: ReactNode = null
    if (mode === 'libre') {
      verdict = (
        <>
          {riders.length > 0 && (
            <div className="mb-3 flex flex-wrap justify-center gap-4">
              {riders.map(p => (
                <WinPawn key={p.id} {...winOf(p)}>
                  {pawnOf(p, 44)}
                </WinPawn>
              ))}
            </div>
          )}
          <p className="font-display text-4xl font-bold tabular-nums text-gold">{distSips} 🍺</p>
          <p className="mt-2 text-base text-cream">
            {riders.length > 0
              ? t('results.libreVerdict', { names: listNames(riders.map(p => p.name)), riders: riders.length, count: distSips })
              : winners.length > 1
                ? t('results.libreWinMany', { names: listNames(winners.map(h => h.name)), count: distSips })
                : t('results.libreWin', { name: winners[0].name, count: distSips })}
          </p>
        </>
      )
    } else if (riders.length === 0) {
      verdict = <p className="text-base text-cream">{t(winners.length > 1 ? 'results.noRiders' : 'results.noRider')}</p>
    } else if (nobodyToGiveTo) {
      verdict = <p className="text-base font-semibold text-cream">{t('results.allWinners')}</p>
    } else {
      verdict = (
        <ul className="space-y-2 text-left">
          {riders.map(p => {
            const target = allPlayers.find(x => x.id === payoutTargetsById[p.id])
            return (
              <li key={p.id} className="flex items-center gap-3 rounded-xl border border-gold/20 bg-black/20 px-3 py-3">
                <WinPawn {...winOf(p)}>{pawnOf(p, 36)}</WinPawn>
                <p className="min-w-0 flex-1 text-base text-cream/80">
                  {t.rich('results.distribute', {
                    name: p.name,
                    target: target?.name ?? '?',
                    count: betOf(p.id) * 2,
                    strong: chunks => <strong className="font-bold text-cream">{chunks}</strong>,
                    sips: chunks => <span className="font-bold text-gold">{chunks}</span>,
                  })}
                </p>
              </li>
            )
          })}
        </ul>
      )
    }

    screen = (
      <GameShell title={t('title')} onBack={onGameEnd} maxWidth={600} headerRight={castButton}>
        {castInfo}
        <div className="flex flex-col items-center gap-5 py-2 text-center text-cream">
          {winnersHeading('xl')}
          <h2 className="font-display text-3xl font-bold text-gold">{winnersTitle}</h2>

          <div className="w-full rounded-2xl border border-gold/20 bg-felt-deep/70 px-4 py-4">{verdict}</div>

          {/* Classement */}
          <section className="w-full text-left">
            <h3 className={cn('mb-2', SECTION_TITLE)}>{tTv('standings')}</h3>
            <ol className="space-y-2">
              {ranked.map((h, i) => (
                <li
                  key={h.key}
                  className={cn(
                    'flex items-center gap-3 rounded-xl border px-3 py-2.5',
                    winnerKeys.includes(h.key) ? 'border-gold/60 bg-gold/10' : 'border-gold/20 bg-black/20',
                  )}
                >
                  <span className="flex w-6 shrink-0 items-center justify-center text-sm font-bold text-cream/80">
                    {places[i] <= 3 ? <MedalDot position={places[i]} /> : `${places[i]}.`}
                  </span>
                  <HorseBadge horse={h} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-base font-semibold text-cream">{h.name}</p>
                    {h.players.length > 0 && <Riders players={h.players} pawnOf={pawnOf} label={p => p.name} height={20} className="mt-1" />}
                  </div>
                  <span className="shrink-0 text-sm tabular-nums text-cream/80">{shownPercent(h.position, FINISH, winnerKeys.includes(h.key))}%</span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <EndActionDock voiceGutter={false} feedback={<FirstGameFeedbackCard variant="banner" mode="local" gameId="pmu" />}>
          <Button variant="primary" size="gameLg" className="w-full" onClick={replayGame}>
            <RotateCcw aria-hidden className="mr-2 h-5 w-5" />
            {t('results.replay')}
          </Button>
          <Button variant="quiet" size="game" className="w-full" onClick={onGameEnd}>
            <LogOut aria-hidden className="mr-2 h-4 w-4" />
            {t('results.quit')}
          </Button>
        </EndActionDock>
      </GameShell>
    )
  }

  return (
    <PawnFxLayer>
      {confirmDialog}
      {screen}
    </PawnFxLayer>
  )
}
