"use client"

import { useEffect, useState, type CSSProperties } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowDown, ArrowUp } from 'lucide-react'
import type { TvRoomDto } from '@/lib/online-room'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { cn } from '@/lib/utils'
import { chiffrePiegeZone } from '@/lib/chiffre-piege/display'
import {
  chiffrePiegeAttempts,
  chiffrePiegeNextStarterId,
  chiffrePiegeOdds,
  chiffrePiegeRanking,
  chiffrePiegeStake,
  hasChiffrePiegeJoker,
} from '@/lib/chiffre-piege/engine'
import {
  currentChiffrePiegeActorId,
  type ChiffrePiegeClientView,
  type ChiffrePiegeOnlinePlayer,
} from '@/lib/chiffre-piege/online-state'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { useChiffrePiegeText } from '@/app/[locale]/games/chiffre-piege/components/use-chiffre-piege-text'
import { TvPodium } from './TvPodium'
import { TvNotice, tvFit } from './tv-shared'

/**
 * Le Chiffre Piégé sur grand écran : l'intervalle en très grand, qui joue,
 * l'enjeu, les essais de la manche et le compte de chacun ; puis le BOUM en
 * rouge carreau et le classement. La vue TV est celle des téléphones : le
 * piège n'y est JAMAIS avant d'avoir sauté. Gorgées ou points selon
 * l'ambiance de la télé.
 */

/** Même seuil que les téléphones : avertissement 1 min avant le remplacement d'un inactif. */
const AFK_WARN_AFTER_MS = ONLINE_REPLACE_GRACE_MS - 60_000
/**
 * Essais affichés, les plus récents d'abord, sur UNE rangée, autant qu'il en
 * tient : l'intervalle les résume déjà tous.
 */
const HISTORY_SHOWN = 8

/** Largeurs estimées (rem) d'une pastille d'essai et d'un texte en text-xl gras. */
const TEXT_XL_CHAR_REM = 0.66
const CHIP_CHROME_REM = 7

/** Combien d'essais tiennent dans `width` rem, un au moins. */
function fittingMoves(names: readonly string[], width: number): number {
  let used = 0
  let count = 0
  for (const name of names) {
    used += CHIP_CHROME_REM + name.length * TEXT_XL_CHAR_REM
    if (count > 0 && used > width) break
    count += 1
  }
  return count
}

/** Les rayons du BOUM, en jetons comme sur les téléphones. */
const BOOM_RAYS: CSSProperties = {
  background: 'repeating-conic-gradient(rgb(var(--cream-rgb) / 0.12) 0deg 9deg, transparent 9deg 20deg)',
}

export function TvChiffrePiege({ room, state }: { room: TvRoomDto; state: ChiffrePiegeClientView }) {
  const t = useTranslations('games.chiffre-piege')
  const tv = useTranslations('tv')
  const format = useFormatter()
  const reduced = useReducedMotion()
  const { mode } = useAmbianceMode()
  const tx = useChiffrePiegeText(mode)
  const game = state.game

  const actorId = currentChiffrePiegeActorId(state)
  const actor = actorId === null ? undefined : state.players.find((p) => p.id === actorId)

  // Avertissement d'inactivité public des téléphones, recalculé ici sans réseau :
  // même départ (chaque nouvelle version d'état) et mêmes conditions.
  const afkWatchable = Boolean(
    actor && !actor.isBot && !actor.leftAt && state.players.some((p) => !p.isBot && !p.leftAt && p.id !== actor.id)
  )
  const [afkEndsAt, setAfkEndsAt] = useState<number | null>(null)
  useEffect(() => {
    setAfkEndsAt(null)
    if (!afkWatchable) return
    const turnStartedAt = Date.now()
    const timer = setTimeout(() => setAfkEndsAt(turnStartedAt + ONLINE_REPLACE_GRACE_MS), AFK_WARN_AFTER_MS)
    return () => clearTimeout(timer)
  }, [room.stateVersion, afkWatchable])

  const nameOf = (id: string) => state.players.find((p) => p.id === id)?.name ?? ''
  const iconOf = (p: ChiffrePiegeOnlinePlayer) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'
  const avatarOf = (id: string) => {
    const player = state.players.find((p) => p.id === id)
    return player ? <PlayerAvatarGlyph value={iconOf(player)} /> : null
  }
  const ranking = chiffrePiegeRanking(game)
  const leaders = ranking.filter((row) => row.rank === 1)
  const winnerLine =
    leaders.length === 1 ? t('end.winner', { name: nameOf(leaders[0].playerId) }) : t('end.tie', { count: leaders.length })

  // ── Classement final ─────────────────────────────────────────────────────
  if (state.phase === 'finished') {
    return (
      <TvPodium
        room={room}
        votes={state.rematchVotes}
        title={winnerLine}
        subtitle={tx('tv.tally')}
        rows={ranking.map((row) => ({
          id: row.playerId,
          position: row.rank,
          icon: avatarOf(row.playerId),
          name: nameOf(row.playerId),
          value: mode === 'soft' ? format.number(row.penalty) : null,
          sips: mode === 'soft' ? undefined : row.penalty,
        }))}
      />
    )
  }

  // ── BOUM ─────────────────────────────────────────────────────────────────
  if (state.phase === 'boom' && game.lastBoom) {
    const boom = game.lastBoom
    const lastRound = game.roundIndex + 1 >= game.roundsTotal
    const nextStarterId = chiffrePiegeNextStarterId(game)
    const name = nameOf(boom.playerId)
    const who = t('boom.who', { name, value: boom.trap })
    const penalty = tx('boom.penalty', { name, count: boom.penalty })
    const chip = 'rounded-full border-[0.1875rem] border-coal bg-carton px-6 py-1.5 text-coal'
    return (
      <div className="flex min-h-0 flex-1 px-6 pb-5 pt-5">
        <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-hidden rounded-[2.5rem] border-[0.25rem] border-coal bg-suit-red px-10 py-5 text-center text-cream">
          <div aria-hidden className="pointer-events-none absolute left-1/2 top-[30%] h-[120rem] w-[120rem] -translate-x-1/2 -translate-y-1/2" style={BOOM_RAYS} />
          <motion.p
            key={state.phaseKey}
            initial={reduced ? false : { scale: 0.4, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 360, damping: 14 }}
            className="relative font-poster text-[12rem] leading-[0.85]"
          >
            {t('boom.title')}
          </motion.p>
          <p className="relative flex max-w-full items-center justify-center gap-4 font-poster" style={{ fontSize: `${tvFit(who, 62, 4, 2)}rem` }}>
            <span aria-hidden className="shrink-0 leading-none">
              {avatarOf(boom.playerId)}
            </span>
            <span className="min-w-0 truncate leading-tight">{who}</span>
          </p>
          <p
            className="relative max-w-full text-balance rounded-[1.75rem] border-[0.1875rem] border-coal bg-carton px-10 pb-5 pt-4 font-poster leading-none text-coal"
            style={{ fontSize: `${tvFit(penalty, 62, 6, 3)}rem` }}
          >
            {penalty}
          </p>
          <ul className="relative flex flex-wrap justify-center gap-4 text-2xl font-bold">
            <li className={chip}>{t('boom.round', { round: game.roundIndex + 1, total: game.roundsTotal })}</li>
            <li className={chip}>{t('boom.attempts', { count: boom.attempts })}</li>
            {nextStarterId && <li className={chip}>{t('boom.nextStarter', { name: nameOf(nextStarterId) })}</li>}
          </ul>
          {state.phaseEndsAt !== null && (
            <p className="relative text-2xl font-semibold">
              <PhaseCountdown endsAt={state.phaseEndsAt}>
                {({ seconds }) => t(lastRound ? 'online.rankingIn' : 'online.nextRoundIn', { seconds })}
              </PhaseCountdown>
            </p>
          )}
        </div>
      </div>
    )
  }

  // ── Manche en cours ──────────────────────────────────────────────────────
  const forced = game.low === game.high
  const zone = chiffrePiegeZone(game)
  // Collée à droite quand elle touche le bout : sa largeur minimale reste dans la barre.
  const zoneStyle: CSSProperties =
    game.high === game.max ? { right: 0, width: `${zone.width}%` } : { left: `${zone.left}%`, width: `${zone.width}%` }
  const leftPlayer = state.players.find((p) => !p.isBot && p.leftAt)
  const twoCols = state.players.length > 8
  const latest = game.history.slice(-HISTORY_SHOWN).reverse()
  const historyWidth = (twoCols ? 41.5 : 48.5) - 1 - t('game.historyTitle').length * TEXT_XL_CHAR_REM
  const recent = latest.slice(0, fittingMoves(latest.map((move) => nameOf(move.playerId)), historyWidth))
  const rows = twoCols ? Math.ceil(state.players.length / 2) : state.players.length
  const tableNameRem = tvFit(state.players.map((p) => p.name), twoCols ? 8.75 : 12.5, 2.125, 1.4)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 pb-5 pt-3">
      <div className="flex min-h-[3.5rem] shrink-0 items-center gap-5">
        <span className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">
          {t('game.progress', {
            round: game.roundIndex + 1,
            total: game.roundsTotal,
            attempt: chiffrePiegeAttempts(game) + 1,
          })}
        </span>
        {leftPlayer?.leftAt && (
          <TvNotice className="min-w-0 shrink">
            <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
              {({ seconds }) => t('online.waitingReturn', { name: leftPlayer.name, seconds })}
            </PhaseCountdown>
          </TvNotice>
        )}
        {afkEndsAt !== null && actor && (
          <TvNotice className="min-w-0 shrink">
            <PhaseCountdown endsAt={afkEndsAt}>
              {({ seconds }) => t('online.afkWarning', { name: actor.name, seconds })}
            </PhaseCountdown>
          </TvNotice>
        )}
      </div>

      <div className="flex min-h-0 flex-1 gap-6">
        <section className="flex min-h-0 min-w-0 flex-1 flex-col justify-between gap-4">
          <div className="flex shrink-0 items-center gap-5 rounded-[1.75rem] border-[0.1875rem] border-coal bg-gold px-6 py-2 text-coal">
            {actor && (
              <span aria-hidden className="shrink-0 text-[3.75rem] leading-none">
                <PlayerAvatarGlyph value={iconOf(actor)} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xl font-bold leading-tight">{tv('turnOf')}</p>
              <p className="truncate font-poster leading-[1.1]" style={{ fontSize: `${tvFit(actor?.name ?? '', 32, 3.75, 2)}rem` }}>
                {actor?.name ?? ''}
              </p>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col items-center justify-center text-center">
            <p className="text-3xl font-bold text-pop">{forced ? t('game.lastLead') : t('game.rangeLead')}</p>
            {forced ? (
              <p className="mt-4 font-poster text-[10rem] leading-[0.8] tabular-nums text-red-300">{format.number(game.low)}</p>
            ) : (
              <p className="mt-4 flex items-baseline justify-center gap-8 font-poster text-[10rem] leading-[0.8] tabular-nums">
                <span>{format.number(game.low)}</span>
                <span className="font-sans text-4xl font-semibold leading-none">{t('game.rangeAnd')}</span>
                <span>{format.number(game.high)}</span>
              </p>
            )}
            <div aria-hidden className="mt-5 w-full">
              <div className="relative h-7 overflow-hidden rounded-full border-[0.1875rem] border-line bg-sheet">
                <span
                  className={cn('absolute inset-y-0 min-w-[0.75rem] border-x-[0.1875rem] border-line', forced ? 'bg-suit-red' : 'bg-gold')}
                  style={zoneStyle}
                />
              </div>
              <div className="mt-1 flex justify-between font-poster text-[1.75rem] leading-none tabular-nums">
                <span>{format.number(1)}</span>
                <span>{format.number(game.max)}</span>
              </div>
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-4">
            <div className="flex items-baseline justify-between gap-3 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-6 pb-3 pt-2">
              <p className="text-2xl font-bold">{t('game.stake')}</p>
              <p className="whitespace-nowrap font-poster text-[2.75rem] leading-none tabular-nums text-red-300">
                {tx('game.stakeValue', { count: chiffrePiegeStake(game) })}
              </p>
            </div>
            <div className="flex items-baseline justify-between gap-3 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-6 pb-3 pt-2">
              <p className="text-2xl font-bold">{t('game.risk')}</p>
              <p className="whitespace-nowrap font-poster text-[2.75rem] leading-none tabular-nums">
                {t('game.riskValue', { count: chiffrePiegeOdds(game) })}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-4">
            <p className="shrink-0 text-xl font-bold text-pop">{t('game.historyTitle')}</p>
            {recent.length === 0 ? (
              <p className="min-w-0 text-xl font-semibold">{t('game.historyEmpty')}</p>
            ) : (
              <ol className="flex min-w-0 gap-2 overflow-hidden">
                {recent.map((move, index) => (
                  <li
                    key={game.history.length - index}
                    className="inline-flex h-[2.75rem] max-w-full items-center gap-2 rounded-full border-[0.1875rem] border-line bg-sheet pl-4 pr-3 text-xl font-semibold"
                  >
                    <span className="whitespace-nowrap">{nameOf(move.playerId)}</span>
                    {move.kind === 'guess' ? (
                      <>
                        <span className="font-poster text-[1.75rem] leading-none tabular-nums">{format.number(move.value)}</span>
                        {move.dir === 'higher' ? (
                          <ArrowUp aria-label={t('game.higher')} className="h-6 w-6 shrink-0 text-pop" strokeWidth={3} />
                        ) : (
                          <ArrowDown aria-label={t('game.lower')} className="h-6 w-6 shrink-0 text-pop" strokeWidth={3} />
                        )}
                      </>
                    ) : (
                      <span className="font-bold text-pop">{t('game.jokerChip')}</span>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </section>

        <aside
          className={cn(
            'flex min-h-0 shrink-0 flex-col gap-2 self-start rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-6 pb-2 pt-4',
            twoCols ? 'max-h-full w-[34rem]' : 'max-h-full w-[27rem]'
          )}
        >
          <h2 className="shrink-0 font-poster text-[2.25rem] leading-none text-pop">{tx('tv.tally')}</h2>
          <ul
            className="grid min-h-0 flex-1 grid-flow-col gap-x-6"
            style={{
              gridTemplateColumns: `repeat(${twoCols ? 2 : 1}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${rows}, minmax(0, 3.5rem))`,
            }}
          >
            {state.players.map((p, index) => {
              const joker = hasChiffrePiegeJoker(game, p.id)
              return (
                <li
                  key={p.id}
                  className={cn(
                    'flex min-w-0 items-center gap-2.5',
                    index % rows > 0 && 'border-t-[0.125rem] border-dashed border-line/40',
                    p.id === actorId && '-mx-2.5 rounded-xl border-none bg-gold px-2.5 text-coal'
                  )}
                >
                  <span aria-hidden className="w-9 shrink-0 text-center text-3xl leading-none">
                    <PlayerAvatarGlyph value={iconOf(p)} />
                  </span>
                  <span className={cn('min-w-0 flex-1', p.leftAt && 'text-ink/60')}>
                    <span className="block truncate font-poster leading-[1.1]" style={{ fontSize: `${tableNameRem}rem` }}>{p.name}</span>
                    {joker && twoCols && (
                      <span className={cn('block text-xl font-bold leading-none', p.id !== actorId && 'text-pop')}>{t('game.jokerChip')}</span>
                    )}
                  </span>
                  {joker && !twoCols && (
                    <span className="shrink-0 rounded-full border-[0.125rem] border-line px-3 text-lg font-bold">{t('game.jokerChip')}</span>
                  )}
                  <span className="min-w-[1.75rem] shrink-0 text-right font-poster text-[2.25rem] leading-none tabular-nums">
                    {format.number(game.penalties[p.id] ?? 0)}
                  </span>
                </li>
              )
            })}
          </ul>
        </aside>
      </div>
    </div>
  )
}
