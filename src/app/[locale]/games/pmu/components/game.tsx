"use client"

import { useState, useEffect, useRef, useMemo, useCallback, type ReactNode } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, Minus, Plus, Tv, UserMinus } from 'lucide-react'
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
import { CoasterDisc } from '@/components/pawns/PawnCoaster'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { Notice } from '@/components/ui/Notice'
import { getColorFromClass } from '@/lib/playerUtils'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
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
const CHECKER = 'repeating-conic-gradient(#fdeccb 0% 25%, #1a100b 0% 50%)'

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

/** Pion d'un joueur à une hauteur donnée (px) : celui de la table, à la couleur de son rang. */
type PawnOf = (player: BasePlayer, height: number) => ReactNode

/** Le pion d'un joueur sur son sous-verre : `size` est le côté du rond, en px. */
type CoasterOf = (player: BasePlayer, size: number) => ReactNode

/** Les joueurs d'un cheval, chacun avec son pion : la ligne se replie plutôt que de couper un nom. */
function Riders({ players, pawnOf, label, stakeOf, height = 22, className }: { players: BasePlayer[]; pawnOf: PawnOf; label: (player: BasePlayer) => string; stakeOf?: (player: BasePlayer) => number; height?: number; className?: string }) {
  return (
    <span className={cn('flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1', className)}>
      {players.map(player => (
        <span key={player.id} className="inline-flex min-w-0 max-w-full items-center gap-1">
          {pawnOf(player, height)}
          <span className="truncate text-sm font-semibold">{label(player)}</span>
          {stakeOf && <span className="shrink-0 font-poster text-[18px] leading-none tabular-nums text-pop">{stakeOf(player)}</span>}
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
        'pointer-events-auto flex min-h-[48px] max-w-full items-center gap-1.5 rounded-full border-2 border-line pl-1.5 pr-3.5 transition-colors',
        selected ? 'bg-gold text-coal' : 'bg-sheet hover:bg-gold/40',
      )}
    >
      {pawn}
      <span className="min-w-0 truncate font-poster text-[23px] leading-[1.15]">
        <PlayerName player={player} />
      </span>
    </button>
  )
}

const STEP_BUTTON =
  'flex h-11 w-11 items-center justify-center rounded-xl border-2 border-line bg-sheet transition-colors hover:bg-gold/40 active:bg-gold disabled:opacity-40'

function Stepper({
  value, onChange, lessLabel, moreLabel, min = 1, max = 20,
}: {
  value: number; onChange: (v: number) => void; lessLabel: string; moreLabel: string; min?: number; max?: number
}) {
  return (
    <div className="flex items-center gap-1">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={lessLabel} className={STEP_BUTTON}>
        <Minus aria-hidden className="h-5 w-5" strokeWidth={3} />
      </button>
      <output aria-live="polite" className="w-12 text-center font-poster text-[52px] leading-[0.8] tabular-nums text-pop">
        {value}
      </output>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={moreLabel} className={STEP_BUTTON}>
        <Plus aria-hidden className="h-5 w-5" strokeWidth={3} />
      </button>
    </div>
  )
}

const SECTION_TITLE = 'font-poster text-[28px] leading-none text-pop'

// ─── Props ───────────────────────────────────────────────────────────────────

interface GameProps {
  players: BasePlayer[]
  onGameEnd: () => void
}

// ═══════════════════════════════════════════════════════════════════════════════
// COMPOSANT SETUP — Toucher un joueur, puis un cheval
// ═══════════════════════════════════════════════════════════════════════════════

function SetupPhase({
  horses, allPlayers, coasterOf, totalAssigned, next, t, headerRight, castInfo,
  assignToHorse, unassignPlayer, onDraw, onBack, onNext,
}: {
  horses: Horse[]
  allPlayers: BasePlayer[]
  coasterOf: CoasterOf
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
      headerSubtitle={t('titleSetup')}
      onBack={onBack}
      maxWidth={600}
      headerRight={headerRight}
      actionBar={
        <Button variant="primary" size="gameLg" className="w-full whitespace-normal leading-[1.05]" onClick={onNext} disabled={totalAssigned === 0}>
          {totalAssigned === 0 ? t('setup.needOne') : next}
        </Button>
      }
    >
      {castInfo}
      <div className="space-y-4">
        <p role="status" aria-live="polite" className="text-balance text-center font-poster text-[30px] leading-[0.95]">
          {selectedPlayer
            ? t('setup.selectedHint', { name: selectedPlayer.name })
            : t(drawn ? 'setup.drawnHint' : 'setup.defaultHint')}
        </p>
        <Button variant="quiet" size="game" className="w-full" onClick={draw}>
          {t('setup.draw')}
        </Button>

        {/* Joueurs sans cheval — et, pour un joueur déjà monté, le geste qui le fait descendre */}
        <section className="space-y-2 rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
          <h2 className={SECTION_TITLE}>{t('setup.unassigned')}</h2>
          {selectedPlayer && selectedHorse && (
            <button
              type="button"
              onClick={unassignSelected}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 text-[15px] font-bold underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line"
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
                <PlayerChip key={p.id} player={p} pawn={coasterOf(p, 40)} selected={selectedPlayer?.id === p.id} onClick={() => toggleSelect(p)} />
              ))}
            </div>
          ) : (
            !selectedPlayer && (
              <p className="flex items-center gap-1.5 text-[15px] font-semibold">
                <Check aria-hidden className="h-4 w-4 shrink-0 text-emerald-500" strokeWidth={3} />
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
                  'relative flex min-h-[9rem] min-w-0 flex-col rounded-[18px] border-[2.5px] border-line bg-sheet',
                  isTarget && 'border-dashed',
                )}
              >
                <div aria-hidden className="h-3.5 shrink-0 rounded-t-[15px] border-b-[2.5px] border-line" style={{ background: horse.colorFrom }} />
                <button
                  type="button"
                  disabled={!isTarget}
                  onClick={() => assignSelected(idx)}
                  aria-label={isTarget && selectedPlayer
                    ? t('setup.assignTo', { name: selectedPlayer.name, horse: horse.name })
                    : horse.name}
                  className="absolute inset-0 rounded-[18px] disabled:cursor-default"
                />

                <div className="flex flex-1 flex-col gap-2 p-2.5">
                  <div className="pointer-events-none relative flex items-center gap-1.5">
                    <HorseBadge horse={horse} />
                    <span className="min-w-0 truncate font-poster text-[29px] leading-[1.1]">{horse.name}</span>
                  </div>
                  {horse.players.length > 0 && (
                    <div className="pointer-events-none relative flex flex-col items-start gap-1.5">
                      {horse.players.map(p => (
                        <PlayerChip key={p.id} player={p} pawn={coasterOf(p, 36)} selected={selectedPlayer?.id === p.id} onClick={() => toggleSelect(p)} />
                      ))}
                    </div>
                  )}
                  {isTarget ? (
                    <p className="pointer-events-none relative mt-auto text-[15px] font-bold text-pop">{t('setup.tapToAssign')}</p>
                  ) : horse.players.length === 0 ? (
                    <p className="pointer-events-none relative mt-auto text-[15px] font-medium text-ink/75">{t('setup.noPlayer')}</p>
                  ) : null}
                </div>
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
  const coasterOf: CoasterOf = (player, size) => {
    const { look, initial } = tablePawnOf(tablePawns, player.id, player.name)
    return (
      <span aria-hidden className="relative grid shrink-0 place-items-center leading-none" style={{ width: size, height: size }}>
        <CoasterDisc color={getColorFromClass(player.preferences?.color ?? 'bg-yellow-500')} className="absolute inset-0 h-full w-full" />
        <span className="relative">
          <PlayerPawn look={look} height={Math.round(size * 0.82)} initial={initial} />
        </span>
      </span>
    )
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
      variant="outline"
      size="gameIcon"
      onClick={toggleCast}
      aria-pressed={castActive}
      aria-label={tTv('castToTv')}
      className={castActive ? 'bg-gold text-coal hover:bg-gold' : undefined}
    >
      <Tv aria-hidden className="h-5 w-5" />
    </Button>
  )

  const castInfo = castActive && castCode ? (
    <Notice icon={Tv} className="mb-3 items-center font-semibold">
      {tTv('castHint')}{' '}
      <span className="font-poster text-[26px] leading-none tracking-[0.12em]">{castCode}</span>
    </Notice>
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
        <p className="font-poster text-[28px] leading-none text-pop">{t('results.deadHeat')}</p>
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
      <GameShell title={t('title')} headerSubtitle={t('titleMode')} onBack={onGameEnd} maxWidth={600} headerRight={castButton}>
        {castInfo}
        <div className="flex flex-1 flex-col gap-4">
          {modes.map(m => (
            <button
              key={m}
              type="button"
              onClick={() => { setMode(m); setPhase('setup') }}
              className={cn(
                'flex min-h-[13rem] w-full flex-1 flex-col justify-center gap-3 rounded-[22px] border-[3px] border-line p-6 text-left transition-colors motion-safe:active:scale-[0.99] sm:max-h-[18rem]',
                m === 'libre' ? 'bg-gold text-coal hover:bg-gold-strong' : 'bg-action text-cream hover:bg-action-strong',
              )}
            >
              <span className="font-poster text-[80px] leading-[0.85]">{t(`modes.${m}.title`)}</span>
              <span className="text-pretty text-[17px] font-semibold leading-snug">{t(`modes.${m}.desc`)}</span>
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
    const next = t(mode === 'paris' ? 'setup.nextBets' : 'setup.nextRace')
    screen = (
      <SetupPhase
        horses={horses}
        allPlayers={allPlayers}
        coasterOf={coasterOf}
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
          <Button variant="primary" size="gameLg" className="w-full whitespace-normal leading-[1.05]" onClick={startRace}>
            {t('betting.confirm')}
          </Button>
        }
      >
        {castInfo}
        <div className="space-y-4">
          <Notice className="font-semibold">{t('betting.info')}</Notice>

          <ul className="rounded-[18px] border-[2.5px] border-line bg-sheet px-3 sm:px-4">
            {riders.map(({ player, horse }) => {
              const bet = betOf(player.id)
              return (
                <li key={player.id} className="flex items-center gap-2 border-t-2 border-dashed border-line/40 py-3 first:border-t-0">
                  {coasterOf(player, 56)}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-poster text-[30px] leading-[1.1]">
                      <PlayerName player={player} />
                    </p>
                    <p className="flex items-center gap-1.5 text-[15px] font-semibold">
                      <HorseBadge horse={horse} size="sm" />
                      <span className="min-w-0 truncate">{horse.name}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-center gap-1.5">
                    <Stepper
                      value={bet}
                      onChange={v => setBets(prev => ({ ...prev, [player.id]: v }))}
                      lessLabel={t('betting.less', { name: player.name })}
                      moreLabel={t('betting.more', { name: player.name })}
                    />
                    <p className="text-[15px] font-bold tabular-nums">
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
        <section className="rounded-[18px] border-[2.5px] border-line bg-sheet p-3">
          <p className="mb-1 text-right font-poster text-[24px] leading-none text-pop">{t('race.finish')}</p>
          <div className="space-y-3">
            {horses.map(horse => {
              const trackPct = (Math.min(horse.position, FINISH) / FINISH) * 100
              const rank = started ? liveRank.get(horse.key) ?? null : null
              return (
                <div key={horse.key}>
                  <div className="mb-1 flex min-h-[32px] items-center gap-2">
                    <HorseBadge horse={horse} size="sm" />
                    <span className="shrink-0 font-poster text-[24px] leading-[1.1]">{horse.name}</span>
                    <Riders players={horse.players} pawnOf={seatDotOf} label={p => p.name} stakeOf={mode === 'paris' ? p => betOf(p.id) : undefined} />
                    {rank !== null && (
                      <span
                        className={cn(
                          'shrink-0 rounded-full border-2 border-line px-2.5 py-0.5 font-poster text-[20px] leading-[1.1] tabular-nums',
                          rank === 1 && 'bg-gold text-coal',
                        )}
                      >
                        {t('race.rank', { rank })}
                      </span>
                    )}
                  </div>
                  <div className="relative h-16 overflow-hidden rounded-xl border-2 border-line bg-paper">
                    {/* Barre de progression : elle finit au nez du cheval, qui court dessus avec sa
                        file de pions. Son bord droit glisse sur un rail de la largeur de celui du
                        cheval, avec le même ressort : elle ne s'en détache jamais. */}
                    <div aria-hidden className="absolute inset-y-0 right-0" style={{ left: railLeftPx + RACE_HORSE_PX }}>
                      <motion.div
                        className="absolute inset-y-0 rounded-xl"
                        style={{
                          left: -(railLeftPx + RACE_HORSE_PX),
                          background: `${horse.colorFrom}59`,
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
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-2 text-center">
            {winnersHeading('xl')}
            <p className="text-balance font-poster text-[56px] leading-[0.9]">{winnersTitle}</p>
            <p className="text-pretty text-base font-semibold leading-snug">{t('results.pickTarget')}</p>
          </div>

          {winningPlayers.map(player => {
            const payout = betOf(player.id) * 2
            return (
              <section
                key={player.id}
                ref={el => { payoutCardsRef.current[player.id] = el }}
                className="space-y-3 rounded-[22px] border-[3px] border-line bg-sheet p-4"
              >
                <div className="flex items-center gap-3">
                  <WinPawn {...winOf(player)}>{coasterOf(player, 68)}</WinPawn>
                  <p className="min-w-0 flex-1 truncate font-poster text-[38px] leading-[1.1]">
                    <PlayerName player={player} />
                  </p>
                  <p className="flex shrink-0 flex-col items-center">
                    <span className="font-poster text-[72px] leading-[0.8] text-pop">{payout}</span>
                    <span className="text-[15px] font-bold">{t('payout.toGive', { count: payout })}</span>
                  </p>
                </div>
                <div className="border-t-2 border-dashed border-line/40 pt-3">
                  <p className="mb-2 font-poster text-[28px] leading-none text-pop">{t('results.toWhom')}</p>
                  <div role="group" aria-label={t('payout.pickFor', { name: player.name })} className="grid grid-cols-2 gap-2">
                    {targets.map(target => {
                      const isChosen = payoutTargetsById[player.id] === target.id
                      return (
                        <button
                          key={target.id}
                          type="button"
                          aria-pressed={isChosen}
                          onClick={() => setPayoutTargets(prev => ({ ...prev, [player.id]: target.id }))}
                          className={cn(
                            'flex min-h-[3.5rem] min-w-0 items-center gap-2 rounded-xl border-2 border-line px-2 py-1.5 text-left transition-colors',
                            isChosen ? 'bg-gold text-coal' : 'bg-sheet hover:bg-gold/40',
                          )}
                        >
                          {coasterOf(target, 42)}
                          <span className="min-w-0 flex-1 truncate font-poster text-[24px] leading-[1.15]">
                            <PlayerName player={target} />
                          </span>
                          {isChosen && <Check aria-hidden className="h-4 w-4 shrink-0" strokeWidth={3.5} />}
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

    const panel = 'rounded-[22px] border-[3px] border-line bg-sheet p-4 text-center text-[17px] font-semibold leading-snug'

    let verdict: ReactNode = null
    if (mode === 'libre') {
      verdict = (
        <div className="rounded-[22px] border-[3px] border-coal bg-emerald-700 px-4 py-5 text-center text-cream">
          {riders.length > 0 && (
            <div className="mb-3 flex flex-wrap justify-center gap-3">
              {riders.map(p => (
                <WinPawn key={p.id} {...winOf(p)}>
                  {coasterOf(p, 64)}
                </WinPawn>
              ))}
            </div>
          )}
          <p className="flex flex-col items-center">
            <span className="font-poster text-[128px] leading-[0.8] tabular-nums">{distSips}</span>
            <span className="text-[17px] font-bold">{t('results.sipUnit', { count: distSips })}</span>
          </p>
          <p className="mt-3 text-balance font-poster text-[30px] leading-[0.95]">
            {riders.length > 0
              ? t('results.libreVerdict', { names: listNames(riders.map(p => p.name)), riders: riders.length, count: distSips })
              : winners.length > 1
                ? t('results.libreWinMany', { names: listNames(winners.map(h => h.name)), count: distSips })
                : t('results.libreWin', { name: winners[0].name, count: distSips })}
          </p>
        </div>
      )
    } else if (riders.length === 0) {
      verdict = <p className={panel}>{t(winners.length > 1 ? 'results.noRiders' : 'results.noRider')}</p>
    } else if (nobodyToGiveTo) {
      verdict = <p className={panel}>{t('results.allWinners')}</p>
    } else {
      verdict = (
        <ul className="rounded-[22px] border-[3px] border-line bg-sheet px-4">
          {riders.map(p => {
            const target = allPlayers.find(x => x.id === payoutTargetsById[p.id])
            return (
              <li key={p.id} className="flex items-center gap-3 border-t-2 border-dashed border-line/40 py-3 first:border-t-0">
                <WinPawn {...winOf(p)}>{coasterOf(p, 60)}</WinPawn>
                <p className="min-w-0 flex-1 break-words text-pretty font-poster text-[30px] leading-[1.05]">
                  {t.rich('results.distribute', {
                    name: p.name,
                    target: target?.name ?? '?',
                    count: betOf(p.id) * 2,
                    strong: chunks => <strong className="font-[900]">{chunks}</strong>,
                    sips: chunks => <span className="text-pop">{chunks}</span>,
                  })}
                </p>
              </li>
            )
          })}
        </ul>
      )
    }

    screen = (
      <GameShell title={t('title')} headerSubtitle={t('titleResults')} onBack={onGameEnd} maxWidth={600} headerRight={castButton}>
        {castInfo}
        <div className="mx-auto flex w-full max-w-md flex-col gap-5 py-2">
          <div className="flex flex-col items-center gap-2">
            {winnersHeading('xl')}
            <EndHeading title={winnersTitle} />
          </div>

          {verdict}

          {/* Classement */}
          <EndScores title={tTv('standings')}>
            {ranked.map((h, i) => (
              <RankingRow
                key={h.key}
                position={places[i]}
                lead={winnerKeys.includes(h.key)}
                figure={<HorseBadge horse={h} />}
                name={h.name}
                value={`${shownPercent(h.position, FINISH, winnerKeys.includes(h.key))}%`}
                note={h.players.length > 0 ? <Riders players={h.players} pawnOf={pawnOf} label={p => p.name} height={20} className="mt-1" /> : undefined}
              />
            ))}
          </EndScores>
        </div>

        <EndActionDock voiceGutter={false} feedback={<FirstGameFeedbackCard variant="banner" mode="local" gameId="pmu" />}>
          <Button variant="primary" size="page" className="w-full" onClick={replayGame}>
            {t('results.replay')}
          </Button>
          <Button variant="quiet" size="game" className="w-full" onClick={onGameEnd}>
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
