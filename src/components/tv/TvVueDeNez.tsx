"use client"

import { useLocale, useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, WifiOff } from 'lucide-react'
import type { TvRoomDto } from '@/lib/online-room'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { cn } from '@/lib/utils'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { PlayingCard } from '@/components/ui/PlayingCard'
import { typeset } from '@/i18n/typography'
import {
  VDN_POINTS,
  VDN_SIPS,
  assignLanes,
  scaleFor,
  scalePosition,
  type VdnScale,
  type VdnTag,
} from '@/lib/vue-de-nez/engine'
import {
  VDN_ANSWER_MS,
  VDN_REVEAL_MS,
  vdnRankingBeforeReveal,
  type VdnClientView,
  type VdnOnlinePlayerView,
} from '@/lib/vue-de-nez/online-view'
import {
  TAG_TONE,
  VDN_ALL_SHOWN,
  useNumberFormats,
  useOnlineRevealBeat,
} from '@/app/[locale]/games/vue-de-nez/components/vdn-ui'
import { TvPodium } from './TvPodium'
import { TvClock, TvNotice, tvFit, tvFitBox } from './tv-shared'

/**
 * À VUE DE NEZ sur grand écran : la question en très grand et qui a déjà
 * répondu (jamais QUOI : la vue TV n'a que `hasAnswered`), puis la règle
 * graduée de la révélation, la réponse, sa source et les verdicts — gorgées
 * ou points selon l'ambiance de la TV. Toile 80 × 45 rem, dont ≈ 39 sous
 * l'en-tête, jusqu'à 16 joueurs : la colonne des joueurs prend
 * toute cette hauteur, la barre du haut ne vit que dans la colonne de gauche.
 */

// Règle de la TV : en rem (l'écran TV met le rem à l'échelle de la télé).
/** Une rangée de marqueurs : étiquette d'affiche (1,75 rem) sur jeton h-9 (2,25 rem). */
const LANE_REM = 4
const STEM_REM = 1
/** Sous l'axe : bornes de la règle et drapeau de la réponse. */
const BELOW_REM = 4.75
/** Écart minimal (fraction de la règle) entre deux marqueurs d'une même rangée. */
const MIN_GAP = 0.08
/** Trois rangées tiennent sous l'énoncé ; deux quand le bandeau d'un absent prend une ligne. */
const MAX_LANES = 3
const MAX_LANES_WITH_BANNER = 2
const EDGE_LABEL_ROOM = 0.1
/** Longueur de la règle entre ses marges, et place d'un caractère d'étiquette (1,625 rem, affiche). */
const RULER_WIDTH_REM = 41.5
const LABEL_CHAR_REM = 0.72

const TONE_DISC = {
  win: 'border-line bg-gold text-coal',
  lose: 'border-suit-red bg-sheet',
  none: 'border-line bg-sheet',
} as const

/**
 * Hauteur laissée à la liste de la colonne de droite : ≈ 37 rem de cadre,
 * moins ses marges, le titre, et la note d'une révélation sur deux lignes.
 * Le rendu côté serveur ne mesure rien : `rowRem`/`gapRem` doublent les
 * classes `h-*`/`gap-*` pour le test de budget.
 */
export const VDN_TV_LIST_BUDGET_REM = 29.25

export function vdnTvRowTier(count: number) {
  if (count <= 6) return { rowRem: 3.5, gapRem: 0, name: 2.125, list: 'gap-0', row: 'h-14 gap-3' }
  if (count <= 10) return { rowRem: 2.75, gapRem: 0, name: 2, list: 'gap-0', row: 'h-11 gap-3' }
  if (count <= 13) return { rowRem: 2.25, gapRem: 0, name: 1.75, list: 'gap-0', row: 'h-9 gap-2.5' }
  return { rowRem: 1.75, gapRem: 0, name: 1.5, list: 'gap-0', row: 'h-7 gap-2.5' }
}

type TvMarker = { id: string; value: number; label: string; glyph: string; tone: 'win' | 'lose' | null }

function TvRuler({
  scale,
  markers,
  shownCount,
  answer,
  startLabel,
  endLabel,
  maxLanes,
  reduceMotion,
}: {
  scale: VdnScale
  markers: TvMarker[]
  shownCount: number
  answer: { value: number; label: string } | null
  startLabel: string
  endLabel: string
  maxLanes: number
  reduceMotion: boolean
}) {
  const positions = markers.map((m) => scalePosition(scale, m.value))
  const lanes = assignLanes(positions, MIN_GAP, maxLanes)
  // À seize estimations serrées, deux étiquettes voisines se chevauchaient : on n'écrit que celles
  // qui ont leur place. Pendant la pose, la dernière posée d'abord — jamais selon le verdict, qui se
  // devinerait ; une fois la réponse tombée, celles qui gagnent ou perdent (les autres valeurs sont
  // dans la colonne de droite).
  const labelled = new Set<number>()
  const shown = markers.slice(0, shownCount).map((_, i) => i)
  const byPriority = answer
    ? [...shown].sort((a, b) => Number(markers[b].tone !== null) - Number(markers[a].tone !== null))
    : shown.reverse()
  for (const i of byPriority) {
    const clear = [...labelled].every((j) => {
      if (lanes[i] !== lanes[j]) return true
      const chars = (markers[i].label.length + markers[j].label.length) / 2
      return Math.abs(positions[i] - positions[j]) * RULER_WIDTH_REM >= chars * LABEL_CHAR_REM + 0.5
    })
    if (clear) labelled.add(i)
  }
  const laneCount = lanes.reduce((max, lane) => Math.max(max, lane + 1), 1)
  const axisTop = laneCount * LANE_REM + STEM_REM
  const height = axisTop + BELOW_REM
  const answerX = answer ? scalePosition(scale, answer.value) : 0
  // Près d'un bord, l'étiquette de la réponse se décale vers l'intérieur ; la hampe reste juste.
  const answerShift = answerX < 0.12 ? 12 : answerX > 0.88 ? 88 : 50
  return (
    <div aria-hidden className="relative mx-16 shrink-0" style={{ height: `${height}rem` }}>
      <div className="absolute inset-x-0 h-1.5 rounded-full bg-line" style={{ top: `${axisTop - 0.1875}rem` }} />
      {scale.ticks.map((tick) => (
        <span
          key={tick}
          className="absolute h-4 w-0.5 -translate-x-1/2 bg-line"
          style={{ left: `${scalePosition(scale, tick) * 100}%`, top: `${axisTop - 0.5}rem` }}
        />
      ))}
      {(!answer || answerX >= EDGE_LABEL_ROOM) && (
        <span
          className="absolute -translate-x-1/2 whitespace-nowrap font-poster text-[1.75rem] leading-none tabular-nums"
          style={{ left: 0, top: `${axisTop + 0.75}rem` }}
        >
          {startLabel}
        </span>
      )}
      {(!answer || answerX <= 1 - EDGE_LABEL_ROOM) && (
        <span
          className="absolute translate-x-1/2 whitespace-nowrap font-poster text-[1.75rem] leading-none tabular-nums"
          style={{ right: 0, top: `${axisTop + 0.75}rem` }}
        >
          {endLabel}
        </span>
      )}
      {markers.map((marker, i) => {
        if (i >= shownCount) return null
        const tone = answer ? (marker.tone ?? 'none') : 'none'
        return (
          <div
            key={marker.id}
            className="absolute -translate-x-1/2"
            // Les rangées basses devant : leur étiquette passe sur les tiges des hautes.
            style={{ left: `${positions[i] * 100}%`, bottom: `${height - axisTop}rem`, zIndex: maxLanes - lanes[i] }}
          >
            <motion.div
              className="flex flex-col items-center"
              initial={reduceMotion ? false : { opacity: 0, y: -24, scale: 0.6 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 26 }}
            >
              {labelled.has(i) && (
                <span
                  className={cn(
                    'whitespace-nowrap rounded bg-paper px-0.5 pb-0.5 font-poster text-[1.625rem] leading-none tabular-nums',
                    tone === 'lose' && 'text-red-300'
                  )}
                >
                  {marker.label}
                </span>
              )}
              <span
                className={cn(
                  'flex h-9 w-9 items-center justify-center rounded-full border-[0.1875rem] text-[1.375rem] leading-none',
                  TONE_DISC[tone]
                )}
              >
                <PlayerAvatarGlyph value={marker.glyph} />
              </span>
              <span className="w-0.5 bg-line" style={{ height: `${STEM_REM - 0.25 + lanes[i] * LANE_REM}rem` }} />
            </motion.div>
          </div>
        )
      })}
      {answer && (
        <div className="absolute" style={{ left: `${answerX * 100}%`, top: `${axisTop}rem` }}>
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: -40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 16 }}
          >
            <span className="absolute left-0 top-0 h-6 w-1.5 -translate-x-1/2 bg-coal" />
            <span
              className="absolute top-6 whitespace-nowrap rounded-xl border-[0.1875rem] border-coal bg-gold px-4 pb-1.5 pt-2 font-poster text-[2.25rem] leading-none tabular-nums text-coal"
              style={{ transform: `translateX(-${answerShift}%)` }}
            >
              {answer.label}
            </span>
          </motion.div>
        </div>
      )}
    </div>
  )
}

export function TvVueDeNez({ room, state }: { room: TvRoomDto; state: VdnClientView }) {
  const t = useTranslations('games.vue-de-nez')
  const tTv = useTranslations('tv')
  const formats = useNumberFormats(useLocale())
  const reduceMotion = useReducedMotion() ?? false
  const { mode } = useAmbianceMode()
  const soft = mode === 'soft'
  const beat = useOnlineRevealBeat({
    phaseKey: state.phaseKey,
    phase: state.phase,
    count: state.reveal?.results.length ?? 0,
    reduceMotion,
  })

  const playerOf = (id: string) => state.players.find((p) => p.id === id)
  const nameOf = (id: string) => playerOf(id)?.name ?? '—'
  const iconOf = (p: VdnOnlinePlayerView) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'
  const glyphOf = (id: string) => {
    const p = playerOf(id)
    return p ? iconOf(p) : '👤'
  }
  const verdictFor = (tag: VdnTag) =>
    soft
      ? t(`soft.verdict.${tag}`, { count: Math.abs(VDN_POINTS[tag]) })
      : t(`verdict.${tag}`, { count: VDN_SIPS[tag] })

  // ── Fin de partie ────────────────────────────────────────────────────────
  if (state.phase === 'finished') {
    const winners = state.ranking.filter((row) => row.won)
    const title =
      winners.length === 1
        ? t('end.winner', { name: nameOf(winners[0].playerId) })
        : winners.length > 1
          ? t('end.tie', { names: winners.map((row) => nameOf(row.playerId)).join(', ') })
          : t('end.noWinner')
    return (
      <TvPodium
        room={room}
        votes={state.rematchVotes}
        title={title}
        subtitle={t('end.subtitle', { count: state.questionCount })}
        rows={state.ranking.map((row) => ({
          id: row.playerId,
          position: row.rank,
          icon: <PlayerAvatarGlyph value={glyphOf(row.playerId)} />,
          name: nameOf(row.playerId),
          value: t('end.points', { count: row.score, score: formats.full(row.score) }),
        }))}
      />
    )
  }

  // ── Partie en cours ──────────────────────────────────────────────────────
  const question = state.question
  const isAnswering = state.phase === 'answering'
  const active = state.players.filter((p) => !p.leftAt)
  const answeredCount = active.filter((p) => p.hasAnswered).length
  const leftPlayer = state.players.find((p) => !p.isBot && p.leftAt)
  const revealed = state.phase === 'reveal' ? state.reveal : null
  const results = revealed?.results ?? []
  const revealDone = beat === VDN_ALL_SHOWN
  const tier = vdnTvRowTier(state.players.length)
  const nameRem = tvFit(state.players.map((p) => p.name), 10.5, tier.name, 1.375)
  const questionText = question ? typeset(question.text) : ''

  const topBar = (
    <div className="flex h-14 shrink-0 items-center gap-5">
      <span className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">
        {t('game.progress', { current: state.questionNumber, total: state.questionCount })}
      </span>
      <TvClock
        endsAt={state.phaseEndsAt}
        totalMs={isAnswering ? VDN_ANSWER_MS : VDN_REVEAL_MS}
        dangerMs={isAnswering ? 10_000 : 5_000}
        digits={isAnswering}
      />
    </div>
  )

  const leftBanner = leftPlayer?.leftAt ? (
    <TvNotice className="self-center">
      <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
        {({ seconds }) => t('online.waitingReturn', { name: leftPlayer.name, seconds })}
      </PhaseCountdown>
    </TvNotice>
  ) : null

  // Colonne de droite, sur toute la hauteur : le classement pendant la
  // question et la pose de la règle, les estimations une fois la réponse
  // tombée. `overflow-hidden` : au pire une ligne se coupe dans la colonne,
  // jamais sous l'écran.
  const panelClass = 'flex max-h-full min-h-0 w-[26rem] shrink-0 flex-col gap-2 self-start rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-5 pb-2 pt-4'
  const listClass = cn('flex min-h-0 flex-col overflow-hidden', tier.list)
  const rowClass = cn('flex shrink-0 items-center border-t-[0.125rem] border-dashed border-line/40 px-2 first:border-t-0', tier.row)
  const iconClass = 'w-8 shrink-0 text-center text-[1.625rem] leading-none'
  const nameLabel = (id: string) => (
    <span className="min-w-0 flex-1 truncate font-poster leading-[1.1]" style={{ fontSize: `${nameRem}rem` }}>{nameOf(id)}</span>
  )
  // Pendant la pose, la vue porte déjà les points de la question : la colonne
  // garde le classement d'avant tant que la réponse n'est pas tombée.
  const standingRows = revealed && !revealDone ? vdnRankingBeforeReveal(state) : state.ranking
  const standings = (
    <aside className={panelClass}>
      <div className="flex shrink-0 items-center justify-between gap-3">
        <h2 className="font-poster text-[2.25rem] leading-none text-pop">{tTv('standings')}</h2>
        {isAnswering && (
          <span className="flex shrink-0 items-center gap-2 font-poster text-[2.25rem] leading-none tabular-nums text-emerald-600">
            <Check aria-hidden className="h-7 w-7" strokeWidth={4} />
            {answeredCount}/{active.length}
          </span>
        )}
      </div>
      <ol className={listClass}>
        {standingRows.map((row) => {
          const p = playerOf(row.playerId)
          const away = Boolean(p?.leftAt)
          return (
            <li key={row.playerId} className={cn(rowClass, away && 'text-ink/60')}>
              <span className="w-7 shrink-0 text-center font-poster text-[1.5rem] leading-none tabular-nums">{row.rank}</span>
              <span aria-hidden className={iconClass}>
                <PlayerAvatarGlyph value={glyphOf(row.playerId)} />
              </span>
              {nameLabel(row.playerId)}
              <span className="shrink-0 font-poster text-[1.75rem] leading-none tabular-nums">{formats.full(row.score)}</span>
              {away ? (
                <WifiOff aria-hidden className="h-6 w-6 shrink-0" strokeWidth={2.4} />
              ) : isAnswering && p?.hasAnswered ? (
                <Check aria-hidden className="h-6 w-6 shrink-0 text-emerald-600" strokeWidth={4} />
              ) : (
                <span className="w-6 shrink-0" />
              )}
            </li>
          )
        })}
      </ol>
    </aside>
  )

  if (isAnswering || !revealed) {
    return (
      <div className="flex min-h-0 flex-1 gap-6 px-6 pb-5 pt-3">
        <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
          {topBar}
          {leftBanner}
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-6">
            {question && (
              <PlayingCard corners={false} className="rounded-[1.75rem] border-[0.1875rem] px-9 pb-8 pt-6">
                <p className="mb-3 text-2xl font-bold text-suit-red">{t(`themes.${question.theme}`)}</p>
                <p className="text-balance font-poster leading-none" style={{ fontSize: `${tvFitBox(questionText, 44, 16, 6, 2.5, 1)}rem` }}>
                  {questionText}
                </p>
                {question.unit && <p className="mt-5 text-3xl font-semibold">{t('tv.unit', { unit: question.unit })}</p>}
              </PlayingCard>
            )}
            <p className="text-balance text-center text-3xl font-bold">{tTv('answerOnPhone')}</p>
          </div>
        </section>
        {standings}
      </div>
    )
  }

  const markers: TvMarker[] = state.players.flatMap((p) => {
    const row = results.find((r) => r.playerId === p.id)
    return row
      ? [{ id: p.id, value: row.estimate, label: formats.short(row.estimate), glyph: iconOf(p), tone: row.tag ? TAG_TONE[row.tag] : null }]
      : []
  })
  const scale = scaleFor(revealed.answer, results.map((r) => r.estimate))
  const silent = state.players.filter((p) => !results.some((r) => r.playerId === p.id))
  const allEqual = results.length > 1 && results.every((r) => r.tag === null)
  const note =
    results.length === 0
      ? t('online.nobodyAnswered')
      : results.length === 1
        ? t('online.singleAnswer')
        : allEqual
          ? t(soft ? 'soft.verdict.allEqual' : 'verdict.allEqual')
          : null

  return (
    <div className="flex min-h-0 flex-1 gap-6 px-6 pb-5 pt-3">
      <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        {topBar}
        {leftBanner}
        {question && (
          <p
            className="line-clamp-3 shrink-0 text-balance font-poster leading-[1.1]"
            style={{ fontSize: `${tvFitBox(questionText, 47, 4.25, 2.5, 1.5, 1.1)}rem` }}
          >
            {questionText}
          </p>
        )}
        <div className="flex min-h-0 flex-1 flex-col justify-center">
          <TvRuler
            scale={scale}
            markers={markers}
            shownCount={beat}
            answer={revealDone ? { value: revealed.answer, label: formats.short(revealed.answer) } : null}
            startLabel={formats.short(scale.min)}
            endLabel={formats.short(scale.max)}
            maxLanes={leftBanner ? MAX_LANES_WITH_BANNER : MAX_LANES}
            reduceMotion={reduceMotion}
          />
          {scale.kind === 'log' && <p className="shrink-0 text-right text-xl font-semibold leading-none">{t('game.reveal.logScale')}</p>}
        </div>
        {/* La place de la réponse est gardée pendant la pose : la règle ne bouge pas quand elle tombe. */}
        <div
          className={cn(
            'flex h-[6.75rem] shrink-0 items-center gap-8 rounded-[1.75rem] border-[0.1875rem] px-7',
            revealDone ? 'border-line bg-sheet' : 'border-transparent'
          )}
        >
          {revealDone && (
            <>
              <div className="shrink-0">
                <p className="text-xl font-bold leading-tight">{t('game.reveal.answer')}</p>
                <p className="whitespace-nowrap font-poster text-[3.75rem] leading-none tabular-nums text-pop">
                  {formats.full(revealed.answer)}
                  {question?.unit ? <span className="ml-3 font-sans text-2xl font-bold text-ink">{question.unit}</span> : null}
                </p>
              </div>
              <p className="line-clamp-3 min-w-0 text-balance text-xl font-semibold leading-snug">
                {t('game.reveal.source', { source: typeset(revealed.source) })}
              </p>
            </>
          )}
        </div>
      </section>
      {revealDone ? (
        <aside className={panelClass}>
          <h2 className="shrink-0 font-poster text-[2.25rem] leading-none text-pop">{t('tv.estimates')}</h2>
          <ol className={listClass}>
            {results.map((row) => {
              const tone = row.tag ? TAG_TONE[row.tag] : null
              return (
                <li key={row.playerId} className={cn(rowClass, tone === 'win' && 'rounded-lg border-none bg-gold text-coal')}>
                  <span aria-hidden className={iconClass}>
                    <PlayerAvatarGlyph value={glyphOf(row.playerId)} />
                  </span>
                  {nameLabel(row.playerId)}
                  {row.tag ? (
                    <span className={cn('shrink-0 text-xl font-bold leading-none', tone === 'lose' && 'text-red-300')}>{verdictFor(row.tag)}</span>
                  ) : (
                    <span className="shrink-0 font-poster text-[1.75rem] leading-none tabular-nums">{formats.short(row.estimate)}</span>
                  )}
                </li>
              )
            })}
            {silent.map((p) => (
              <li key={p.id} className={cn(rowClass, 'text-ink/60')}>
                <span aria-hidden className={iconClass}>
                  <PlayerAvatarGlyph value={iconOf(p)} />
                </span>
                {nameLabel(p.id)}
                <span className="shrink-0 text-xl font-semibold leading-none">{t('online.noAnswer')}</span>
              </li>
            ))}
          </ol>
          {note && <p className="shrink-0 text-balance pb-1 text-xl font-semibold leading-snug">{note}</p>}
        </aside>
      ) : (
        standings
      )}
    </div>
  )
}
