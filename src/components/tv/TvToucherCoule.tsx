"use client"

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import type { ReactNode } from 'react'
import { Anchor, Beer, Bomb, Check, Hourglass, LogOut, Skull, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import { TC_MODES, TC_REJOIN_GRACE_MS, otherTeam, type TCClientView, type TCPlayer, type TeamId } from '@/lib/toucher-coule/engine'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { cn } from '@/lib/utils'
import { keepName } from '@/i18n/typography'
import { TvAvatar, TvNotice, TvPill, tvColor, tvFit, tvFitBox, tvMinutes, tvRem } from './tv-shared'

/*
 * Toile de jeu ≈ 80 × 39 rem (TvStage). Budget fixe, en rem, pour que les deux
 * grilles restent carrées et entières avec 8 joueurs : colonne centrale
 * (tour + dernier tir) de 18 rem, deux panneaux d'équipe de 28 rem.
 */
const INNER_HEIGHT_REM = 36.75
const PANEL_WIDTH_REM = 28
const CENTER_WIDTH_REM = 18
const PANEL_HEADER_REM = 3
const PANEL_GAPS_REM = 1.5
const ROSTER_ROW_REM = 3.5
const ROSTER_GAP_REM = 0.5
const GRID_PAD_REM = 0.5
const GRID_GAP_REM = 0.125

const AVATAR_PX = 40

/** Bleu contre rouge, comme sur les téléphones et les règles du jeu. */
const TEAM_FILL: Record<TeamId, string> = { A: 'bg-chip-blue text-cream', B: 'bg-suit-red text-cream' }

type CellMark = 'hit' | 'miss' | 'sunk' | undefined

/** Le fond d'une case : la mer, le rouge d'un bateau touché, l'encre d'un bateau coulé. */
const cellTone = (mark: CellMark) => (mark === 'sunk' ? 'bg-coal' : mark === 'hit' ? 'bg-suit-red' : 'bg-chip-blue')

/** Les marques des téléphones : croix pour touché, crâne pour coulé, rond dans l'eau pour raté. */
function ShotMark({ mark }: { mark: CellMark }) {
  if (mark === 'sunk') return <Skull aria-hidden strokeWidth={2.4} className="h-[70%] w-[70%] text-cream" />
  if (mark === 'hit') return <X aria-hidden strokeWidth={4} className="h-[84%] w-[84%] text-cream" />
  if (mark === 'miss') return <span aria-hidden className="h-[46%] w-[46%] rounded-full border-[0.1875rem] border-cream" />
  return null
}

function LegendItem({ mark, children }: { mark: CellMark; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded border-[0.125rem] border-coal', cellTone(mark))}>
        <ShotMark mark={mark} />
      </span>
      {children}
    </span>
  )
}

/** Icône publique du joueur (portrait de bot, icône du compte) comme sur le téléphone ; initiale sinon. */
function RosterAvatar({ icon, name, index }: { icon: string | null; name: string; index: number }) {
  if (!icon) return <TvAvatar name={name} index={index} size={AVATAR_PX} />
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-full border-[0.1875rem] border-coal leading-none"
      style={{
        width: tvRem(AVATAR_PX),
        height: tvRem(AVATAR_PX),
        backgroundColor: tvColor(index),
        fontSize: tvRem(AVATAR_PX * 0.58),
      }}
    >
      <PlayerAvatarGlyph value={icon} />
    </span>
  )
}

function rosterLayout(perTeam: number) {
  const cols = perTeam > 1 ? 2 : 1
  const rows = Math.ceil(perTeam / cols)
  const height = rows * ROSTER_ROW_REM + (rows - 1) * ROSTER_GAP_REM
  return { cols, height }
}

/** Grille d'une équipe en vue spectateur neutre : tirs reçus + navires coulés, jamais un navire intact. */
function TeamGrid({
  team,
  view,
  sideRem,
  lastCells,
  target,
}: {
  team: TeamId
  view: TCClientView
  sideRem: number
  lastCells: Set<number>
  /** C'est là qu'on tire : cadre jaune, comme sur les téléphones. */
  target: boolean
}) {
  const n = view.gridSize
  const shots = view.shotsAt?.[team] ?? {}
  const sunkCells = new Set<number>()
  for (const ship of view.ships) {
    if (ship.team === team && ship.sunk) ship.cells.forEach((c) => sunkCells.add(c))
  }
  return (
    <div
      className={cn('self-center rounded-2xl border-[0.1875rem]', target ? 'border-coal bg-gold' : 'border-line bg-sheet')}
      style={{ width: `${sideRem}rem`, height: `${sideRem}rem`, padding: `${GRID_PAD_REM}rem` }}
    >
      {/* L'encre du fond fait les lignes entre les cases. */}
      <div
        className="grid h-full w-full rounded-md border-[0.125rem] border-coal bg-coal"
        style={{
          gap: `${GRID_GAP_REM}rem`,
          gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${n}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: n * n }).map((_, i) => {
          const mark: CellMark = sunkCells.has(i) ? 'sunk' : shots[i]
          return (
            <div
              key={i}
              data-shot={mark}
              className={cn(
                'relative flex items-center justify-center',
                cellTone(mark),
                lastCells.has(i) && 'z-10 ring-[0.25rem] ring-gold',
              )}
            >
              <ShotMark mark={mark} />
            </div>
          )
        })}
      </div>
    </div>
  )
}

function RosterRow({
  player,
  icon,
  index,
  active,
  placement,
  soft,
  nameRem,
}: {
  player: TCPlayer
  icon: string | null
  index: number
  active: boolean
  placement: boolean
  soft: boolean
  nameRem: number
}) {
  const t = useTranslations('tv')
  const tg = useTranslations('games.toucher-coule.game')
  const gone = !player.isBot && Boolean(player.leftAt)
  return (
    <li
      className={cn(
        'flex min-w-0 items-center gap-2 rounded-xl border-[0.1875rem] px-2',
        active ? 'border-coal bg-gold text-coal' : gone ? 'border-dashed border-line' : 'border-line bg-sheet',
      )}
      style={{ height: `${ROSTER_ROW_REM}rem` }}
    >
      <RosterAvatar icon={icon} name={player.name} index={index} />
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-center gap-1.5 font-poster leading-[1.1]" style={{ fontSize: `${nameRem}rem` }}>
          {gone && <LogOut aria-hidden className="h-5 w-5 shrink-0" strokeWidth={2.6} />}
          <span className="truncate">{player.name}</span>
        </p>
        <div className="flex min-w-0 items-center gap-2 overflow-hidden whitespace-nowrap text-lg font-semibold leading-tight">
          {placement ? (
            player.placed ? (
              <span className="inline-flex items-center gap-1 text-emerald-600">
                <Check aria-hidden className="h-5 w-5" strokeWidth={4} />
                {t('ready')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1">
                <Hourglass aria-hidden className="h-5 w-5" strokeWidth={2.4} />
                {t('notReady')}
              </span>
            )
          ) : (
            <>
              {!soft && (
                <span className="inline-flex items-center gap-1 tabular-nums">
                  {player.drinks}
                  <Beer aria-hidden className="h-5 w-5" strokeWidth={2.4} />
                  <span className="sr-only">{t('drinks')}</span>
                </span>
              )}
              {gone && (
                <span className="inline-flex items-center gap-1 font-bold tabular-nums">
                  <Hourglass aria-hidden className="h-5 w-5" strokeWidth={2.4} />
                  <PhaseCountdown endsAt={(player.leftAt ?? 0) + TC_REJOIN_GRACE_MS}>
                    {({ seconds }) => tvMinutes(seconds)}
                  </PhaseCountdown>
                </span>
              )}
              {player.hasBomb && (
                <span className="inline-flex items-center gap-1">
                  <Bomb aria-hidden className="h-5 w-5" strokeWidth={2.4} />
                  {gone ? <span className="sr-only">{tg('bombButton')}</span> : tg('bombButton')}
                </span>
              )}
            </>
          )}
        </div>
      </div>
    </li>
  )
}

/** Rendu TV du Toucher-Coulé : les 2 grilles en vue spectateur neutre, équipes + gorgées, tour et dernier tir. */
export function TvToucherCoule({ room, state }: { room: TvRoomDto; state: TCClientView }) {
  const t = useTranslations('tv')
  const tg = useTranslations('games.toucher-coule.game')
  const reduced = useReducedMotion()
  const { mode: ambiance } = useAmbianceMode()
  const soft = ambiance === 'soft'

  const config = TC_MODES[state.mode] ?? TC_MODES['1v1']
  const placement = state.phase === 'placement'
  const activeId = placement
    ? null
    : (state.turnOrder[state.currentTurnIndex] ?? room.currentTurnUserId ?? null)
  const active = state.players.find((p) => p.id === activeId) ?? null
  const targetTeam = active ? otherTeam(active.team) : null
  const nameOf = (id: string | null) => keepName(state.players.find((p) => p.id === id)?.name ?? '—')
  const totalShips = config.playersPerTeam * config.shipSizesPerPlayer.length
  // Compté depuis les navires coulés : en placement, les navires pas encore posés ne sont pas « perdus ».
  const shipsLeft = (team: TeamId) => totalShips - state.ships.filter((s) => s.team === team && s.sunk).length
  const iconOf = (p: TCPlayer) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? null
  const teamLabel = (team: TeamId) => (team === 'A' ? t('teamA') : t('teamB'))

  const roster = rosterLayout(config.playersPerTeam)
  const gridSide = Math.min(
    PANEL_WIDTH_REM,
    INNER_HEIGHT_REM - PANEL_HEADER_REM - PANEL_GAPS_REM - roster.height,
  )

  const lastShot = placement ? null : state.lastShot
  const lastCells = new Set<number>(
    lastShot ? (lastShot.bombResults ? lastShot.bombResults.map((r) => r.cell) : [lastShot.cell]) : [],
  )
  const feedMessage = lastShot
    ? lastShot.bombResults
      ? tg('feedBomb', {
          hits: lastShot.bombResults.filter((r) => r.result !== 'miss').length,
          total: lastShot.bombResults.length,
        })
      : lastShot.result === 'miss'
        ? tg(soft ? 'feedMissSoft' : 'feedMiss', { shooter: nameOf(lastShot.shooterId) })
        : lastShot.result === 'hit'
          ? tg(soft ? 'feedHitSoft' : 'feedHit', { owner: nameOf(lastShot.shipOwnerId) })
          : tg(soft ? 'feedSunkSoft' : 'feedSunk', { owner: nameOf(lastShot.shipOwnerId) })
    : null
  const feedTone = !lastShot
    ? ''
    : lastShot.bombResults
      ? 'bg-gold text-coal'
      : lastShot.result === 'miss'
        ? 'bg-chip-blue text-cream'
        : lastShot.result === 'hit'
          ? 'bg-suit-red text-cream'
          : 'bg-coal text-cream'

  const leftPlayers = state.players
    .filter((p) => !p.isBot && p.leftAt)
    .sort((a, b) => (a.leftAt ?? 0) - (b.leftAt ?? 0))
  const firstLeft = leftPlayers[0] ?? null

  // Deux colonnes : le portrait et les marges laissent 8,75 rem au nom, l'icône d'un parti en prend encore 1,75.
  const nameWidth = roster.cols > 1 ? 8.75 : 22
  const nameRem = tvFit(state.players.map((p) => p.name), nameWidth, 2, 1.5)
  const placementTitle = tg('placementTitle')

  const panel = (team: TeamId) => (
    <section className="flex shrink-0 flex-col gap-3" style={{ width: `${PANEL_WIDTH_REM}rem` }}>
      <div className="flex items-center justify-between gap-3" style={{ height: `${PANEL_HEADER_REM}rem` }}>
        <h2 className={cn('rounded-xl border-[0.1875rem] border-coal px-3.5 pb-1 pt-1.5 font-poster text-[2.125rem] leading-none', TEAM_FILL[team])}>
          {teamLabel(team)}
        </h2>
        <p className="flex shrink-0 items-center gap-2">
          <Anchor aria-hidden className="h-6 w-6" strokeWidth={2.4} />
          <span className="text-xl font-semibold">{t('shipsLeft')}</span>
          <span className="font-poster text-[2.5rem] leading-none tabular-nums">
            {shipsLeft(team)}/{totalShips}
          </span>
        </p>
      </div>
      <TeamGrid
        team={team}
        view={state}
        sideRem={gridSide}
        lastCells={lastShot?.targetTeam === team ? lastCells : new Set()}
        target={targetTeam === team}
      />
      <ul className="grid gap-2" style={{ gridTemplateColumns: `repeat(${roster.cols}, minmax(0, 1fr))` }}>
        {state.players.map((p, index) =>
          p.team === team ? (
            <RosterRow
              key={p.id}
              player={p}
              icon={iconOf(p)}
              index={index}
              active={p.id === activeId}
              placement={placement}
              soft={soft}
              nameRem={p.leftAt ? tvFit(p.name, nameWidth - 1.75, nameRem, 1.25) : nameRem}
            />
          ) : null,
        )}
      </ul>
    </section>
  )

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center gap-6 px-6 pb-4 pt-3">
      {panel('A')}

      <section className="flex min-w-0 flex-1 flex-col items-center justify-center gap-5 self-stretch text-center">
        <div className="flex gap-2">
          <TvPill>{state.mode}</TvPill>
          <TvPill>{state.gridSize}×{state.gridSize}</TvPill>
        </div>

        {placement ? (
          <div className="flex flex-col items-center gap-5">
            <p
              className="text-balance font-poster leading-[0.92]"
              style={{ fontSize: `${tvFitBox(placementTitle, CENTER_WIDTH_REM, 12, 5, 2.5, 0.92)}rem` }}
            >
              {placementTitle}
            </p>
            <p className="text-balance font-poster text-[2.25rem] leading-none text-emerald-600">
              {tg('placedCount', {
                placed: state.players.filter((p) => p.placed).length,
                total: state.players.length,
              })}
            </p>
            {state.placementEndsAt != null && (
              <p className="text-balance text-xl font-semibold leading-snug">
                <PhaseCountdown endsAt={state.placementEndsAt}>
                  {({ seconds }) => tg('placementAutoIn', { seconds })}
                </PhaseCountdown>
              </p>
            )}
          </div>
        ) : active ? (
          <div className="w-full min-w-0 rounded-[1.75rem] border-[0.1875rem] border-coal bg-gold px-3 pb-4 pt-3 text-coal">
            <p className="text-2xl font-bold">{t('turnOf')}</p>
            <p
              className="line-clamp-2 break-words py-1 font-poster leading-[0.92]"
              style={{ fontSize: `${tvFitBox(active.name, CENTER_WIDTH_REM - 2, 6.5, 5, 2.25, 0.92)}rem` }}
            >
              {active.name}
            </p>
            <p className={cn('mx-auto mt-1 w-fit rounded-full border-[0.1875rem] border-coal px-4 py-0.5 text-xl font-bold', TEAM_FILL[active.team])}>
              {teamLabel(active.team)}
            </p>
          </div>
        ) : null}

        <AnimatePresence mode="wait">
          {feedMessage && (
            <motion.p
              key={state.version}
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className={cn('w-full text-balance break-words rounded-2xl border-[0.1875rem] border-coal px-3 pb-3.5 pt-3 font-poster leading-none', feedTone)}
              style={{ fontSize: `${tvFitBox(feedMessage, CENTER_WIDTH_REM - 2, firstLeft ? 5.5 : 9, 2.75, 1.75)}rem` }}
            >
              {feedMessage}
            </motion.p>
          )}
        </AnimatePresence>

        {!placement && (
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xl font-semibold">
            <LegendItem mark="hit">{tg('legendHit')}</LegendItem>
            <LegendItem mark="miss">{tg('legendMiss')}</LegendItem>
            <LegendItem mark="sunk">{tg('legendSunk')}</LegendItem>
          </div>
        )}

        {/* Un seul message borné à 3 lignes (la colonne n'a pas de marge) : chaque départ garde son compte à rebours dans la liste de son équipe. */}
        {firstLeft && (
          <TvNotice className="line-clamp-3 w-full px-3">
            {leftPlayers.length > 1 && (
              <span className="mr-2 font-poster text-[1.75rem] leading-none tabular-nums">+{leftPlayers.length - 1}</span>
            )}
            <PhaseCountdown endsAt={(firstLeft.leftAt ?? 0) + TC_REJOIN_GRACE_MS}>
              {({ seconds }) => tg('waitingReturn', { name: keepName(firstLeft.name), seconds })}
            </PhaseCountdown>
          </TvNotice>
        )}
      </section>

      {panel('B')}
    </div>
  )
}
