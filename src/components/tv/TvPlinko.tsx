"use client"

import { CirclePlus } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { useTranslations } from 'next-intl'
import type { PlinkoCastState, PlinkoCastFrame, PlinkoCastLive, PlinkoCastLiveBall } from '@/lib/cast-types'
import { SPECIAL_PIN_COLORS, type SpecialPinType } from '@/lib/plinko-pins'
import { cn } from '@/lib/utils'
import { JACKPOT_VALUE, previewSlotValues } from '@/app/[locale]/games/plinko/plinko-scoring'
import { ballsInCategory, modifierSummary, type ModifierToken } from '@/app/[locale]/games/plinko/plinko-live'
import { TvAvatar, TvPill, tvFit } from './tv-shared'

const SLOT_COUNT = 10
const DISPLAY_CAP = 999
const CHIPS_PER_SEGMENT = 3
const CHIPS_WITH_SUMMARY = 2

type Category = 'red' | 'green'
type Hit = PlinkoCastLiveBall['hits'][number]
type ScoreRow = PlinkoCastState['scoreboard'][number]

/** Les deux balles et les cases, aux couleurs du téléphone. */
const BALL_COLOR = { red: '#d2353f', green: '#1c8f63' } as const
const SLOT_TONES: Record<number, string> = {
  1: 'bg-carton text-coal',
  2: 'bg-gold text-coal',
  3: 'bg-chip-blue text-cream',
  4: 'bg-coal text-cream',
}

function usePlinkoText() {
  const t = useTranslations('games.plinko')
  const pinLabel = (type: SpecialPinType) => t(`pinLabels.${type}`)
  const categoryLabel = (category: Category) => (category === 'red' ? t('game.drinks') : t('game.gives'))
  const shortLabel = (hit: Hit) => {
    const nothing = (hit.type === 'mystery' && !hit.resolved) || hit.inert
    if (nothing) return t('game.live.nothing')
    const shown = hit.type === 'mystery' && hit.resolved ? hit.resolved : hit.type
    return t(`game.live.short.${shown}`)
  }
  const formatModifier = (token: ModifierToken): string => {
    switch (token.kind) {
      case 'cancelled': return t('game.live.cancelled')
      case 'jackpot': return t('game.live.jackpot', { value: token.value })
      case 'multiplier': return `×${token.factor}`
      case 'add': return `+${token.n}`
      case 'subtract': return `−${token.n}`
      case 'swapped': return t('game.live.swapped')
    }
  }
  return { t, pinLabel, categoryLabel, shortLabel, formatModifier }
}

function currentIndexOf(state: PlinkoCastState): number {
  if (typeof state.currentPlayerIndex === 'number') return state.currentPlayerIndex
  return state.scoreboard.findIndex((p) => p.name === state.currentPlayerName)
}

function hasPlayed(row: ScoreRow): boolean {
  return row.turns ? row.turns.length > 0 : row.totalRed + row.totalGreen > 0
}

/**
 * Rendu TV du cast Plinko : le plateau du téléphone (mêmes positions %) avec les
 * billes en direct, et à droite ce que le téléphone montre à toute la table —
 * joueur au tour, effets touchés par chaque balle, résultat, joueurs. En fin de
 * partie, la TV suit l'écran de résultats du téléphone (tournées → détail → totaux).
 */
export function TvPlinko({ state, frame }: { state: PlinkoCastState; frame: PlinkoCastFrame | null }) {
  if (state.phase === 'finished') return <PlinkoResults state={state} />
  return (
    <div className="flex min-h-0 flex-1 gap-6 px-6 pb-5 pt-3">
      <PlinkoBoard state={state} frame={frame} />
      <PlinkoSidePanel state={state} />
    </div>
  )
}

function PlinkoBoard({ state, frame }: { state: PlinkoCastState; frame: PlinkoCastFrame | null }) {
  const live = state.live ?? null
  const cumulative = !!state.cumulative
  const slots = state.board.slots
  const redPreview = live ? previewSlotValues(slots, live.red.effects, cumulative) : []
  const greenPreview = live ? previewSlotValues(slots, live.green.effects, cumulative) : []
  const redSlot = live ? (live.red.landed ? live.red.slot : null) : (state.lastDrop?.redSlot ?? null)
  const greenSlot = live ? (live.green.landed ? live.green.slot : null) : (state.lastDrop?.greenSlot ?? null)
  // Téléphone sans `extraSlot` : à défaut de l'ordre d'arrivée, la dernière balle bonus créée qui est arrivée.
  const extraSlot =
    state.extraSlot !== undefined
      ? state.extraSlot
      : (live?.extras.filter((b) => b.landed && b.slot !== null).slice(-1)[0]?.slot ?? null)

  return (
    <div
      className="on-felt relative h-full shrink-0 overflow-hidden rounded-[1.75rem] border-[0.1875rem] border-coal bg-felt text-cream"
      style={{ aspectRatio: '17 / 20' }}
    >
      {state.board.normalPins.map((p, i) => (
        <div
          key={`n${i}`}
          className="absolute h-3 w-3 rounded-full bg-cream/50"
          style={{ left: `${p.x}%`, top: `${p.y}%`, transform: 'translate(-50%,-50%)' }}
        />
      ))}

      {state.board.specialPins.map((p, i) => {
        const c = SPECIAL_PIN_COLORS[p.type]
        return (
          <div
            key={`s${i}`}
            className={cn(
              'absolute z-10 flex h-10 w-10 items-center justify-center rounded-full border-[0.1875rem] text-xl leading-none',
              // Le bleu se perd sur le tapis bleu du « Sans alcool » : cerné de crème.
              c?.family === 'path' ? 'border-cream' : 'border-coal',
              c?.bg,
            )}
            style={{ left: `${p.x}%`, top: `${p.y}%`, transform: 'translate(-50%,-50%)' }}
          >
            {c?.glyph}
          </div>
        )
      })}

      <div className="absolute bottom-0 flex w-full border-t-[0.1875rem] border-coal">
        {slots.map((v, i) => {
          const isRed = redSlot === i
          const isGreen = greenSlot === i
          const isHit = isRed || isGreen || extraSlot === i
          return (
            <div
              key={i}
              className={cn(
                'flex h-14 flex-col items-center justify-center gap-0.5 border-l-[0.125rem] border-coal px-0.5 transition-colors duration-200 first:border-l-0',
                isRed && isGreen
                  ? 'bg-felt-deep text-cream'
                  : isRed
                    ? 'bg-suit-red text-cream'
                    : isGreen
                      ? 'bg-emerald-600 text-cream'
                      : extraSlot === i
                        ? 'bg-felt text-cream'
                        : SLOT_TONES[v] ?? 'bg-felt text-cream',
              )}
              style={{ width: `${100 / SLOT_COUNT}%` }}
            >
              {live ? (
                <LiveSlotChips live={live} slot={i} base={v} redValue={redPreview[i] ?? v} greenValue={greenPreview[i] ?? v} />
              ) : (
                <span className={cn('font-poster', isHit ? 'text-[2.75rem]' : 'text-[2.25rem]', 'leading-none')}>{v}</span>
              )}
            </div>
          )
        })}
      </div>

      {/* Billes : transition CSS pour lisser les trames (~12/s). Cernées de crème : la verte se perdrait sur le tapis. */}
      {state.phase === 'dropping' &&
        frame?.balls.map((b, i) => (
          <div
            key={i}
            className="absolute z-20 h-7 w-7 rounded-full border-[0.1875rem] border-cream"
            style={{
              left: `${b.x}%`,
              top: `${b.y}%`,
              transform: 'translate(-50%,-50%)',
              backgroundColor: BALL_COLOR[b.color],
              transition: 'left 90ms linear, top 90ms linear',
            }}
          />
        ))}
    </div>
  )
}

/** Même logique que `LiveSlotValues` du téléphone : valeur finale de chaque balle principale si elle tombait là. */
function LiveSlotChips({ live, slot, base, redValue, greenValue }: { live: PlinkoCastLive; slot: number; base: number; redValue: number; greenValue: number }) {
  const entries = [live.red, live.green]
    .sort((a, b) => (a.category === b.category ? 0 : a.category === 'red' ? -1 : 1))
    .map((ball) => {
      const faded = ball.landed && ball.slot !== slot
      const atLanding = ball.landed && !faded
      const projected = ball.id === 'red' ? redValue : greenValue
      const value = atLanding ? (ball.finalSips ?? projected) : projected
      const differs = atLanding ? value !== (ball.landedBase ?? base) : value !== base
      return { ball, faded, atLanding, value, differs }
    })
  return (
    <>
      {entries.map(({ ball, faded, atLanding, value, differs }) => (
        <span
          key={ball.id}
          className={cn(
            'flex h-[1.625rem] w-full max-w-[2.75rem] items-center justify-center rounded-md border-[0.125rem] font-poster text-[1.5rem] leading-none tabular-nums text-cream transition-opacity duration-300',
            ball.category === 'red' ? 'bg-suit-red' : 'bg-emerald-700',
            // Pointillé : la balle a changé de camp. Filet jaune : sa valeur diffère de celle de la case.
            ball.category !== ball.id ? 'border-dashed' : 'border-solid',
            differs ? 'border-gold' : ball.category !== ball.id ? 'border-cream' : 'border-coal',
            faded && 'opacity-0',
            atLanding && 'outline outline-[0.125rem] outline-coal',
          )}
        >
          {value > DISPLAY_CAP ? `${DISPLAY_CAP}+` : value}
        </span>
      ))}
    </>
  )
}

/** Largeur (rem) de la colonne à droite du plateau. */
const PANEL_REM = 43.5

function PlinkoSidePanel({ state }: { state: PlinkoCastState }) {
  const { t, categoryLabel } = usePlinkoText()
  const tv = useTranslations('tv')
  const n = state.scoreboard.length
  const currentIndex = currentIndexOf(state)
  const current = state.scoreboard[currentIndex]
  const isResult = state.phase === 'result' && !!state.lastDrop
  const live = state.live ?? null
  // Au résultat, l'index du téléphone a déjà avancé : le joueur « au tour » est celui qui suit.
  const nextIndex = isResult ? currentIndex : currentIndex + 1
  const next = nextIndex >= 0 && nextIndex < n ? state.scoreboard[nextIndex] : null
  const playedIndex = isResult
    ? typeof state.currentPlayerIndex === 'number'
      ? state.currentPlayerIndex - 1
      : state.scoreboard.findIndex((p) => p.name === state.lastDrop?.playerName)
    : -1
  const dropping = state.phase === 'dropping'
  const headName = isResult && state.lastDrop ? state.lastDrop.playerName : (current?.name ?? state.currentPlayerName ?? '—')
  const headIndex = Math.max(0, isResult ? playedIndex : currentIndex)
  // Ce qui partage la ligne du nom : la pastille « En chute… » et la tournée générale.
  const nameWidth = PANEL_REM - 6.5 - (dropping ? 9.5 : 0) - (state.roundDrinks > 0 ? 8 : 0)

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      <div className="flex min-w-0 shrink-0 items-center gap-4">
        <TvAvatar name={headName} index={headIndex} size={80} />
        <div className="min-w-0 flex-1">
          {!isResult && <p className="text-2xl font-bold leading-none text-pop">{tv('turnOf')}</p>}
          <p className="truncate font-poster leading-[1.1]" style={{ fontSize: `${tvFit(headName, nameWidth, isResult ? 5.25 : 4.5, 2)}rem` }}>
            {headName}
          </p>
        </div>
        {dropping && <TvPill active>{t('game.inGame')}</TvPill>}
        {state.roundDrinks > 0 && <RoundDrinksBadge count={state.roundDrinks} />}
      </div>

      {isResult && state.lastDrop && (
        <motion.div
          key={JSON.stringify(state.lastDrop)}
          initial={{ scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="flex min-w-0 shrink-0 flex-nowrap items-center gap-3"
        >
          <SipBox category="red" value={state.lastDrop.redSips} size="md" />
          <SipBox category="green" value={state.lastDrop.greenSips} size="md" />
        </motion.div>
      )}

      {live && (
        // Colonne des libellés à la largeur du plus long (« Distribuisce » en italien), les deux rangées restent alignées.
        <div
          role="group"
          aria-label={t('game.live.effectsLabel')}
          className="grid shrink-0 items-start gap-x-4 gap-y-2 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-5 py-2.5"
          style={{ gridTemplateColumns: 'auto minmax(0, 1fr)' }}
        >
          {(['red', 'green'] as const).map((category) => (
            <LiveCategoryRow
              key={category}
              live={live}
              category={category}
              label={categoryLabel(category)}
              cumulative={!!state.cumulative}
              maxSegments={n > 12 ? 1 : 2}
            />
          ))}
        </div>
      )}

      {/* À la chute, toute la place va aux effets et aux joueurs. */}
      {!dropping && !(isResult && live) && next && <NextUp name={next.name} index={nextIndex} label={t('game.nextUp')} />}

      <Scoreboard rows={state.scoreboard} currentIndex={currentIndex} withLive={!!live} />
    </div>
  )
}

function NextUp({ name, index, label }: { name: string; index: number; label: string }) {
  return (
    <p className="flex min-w-0 shrink-0 items-center gap-3 text-2xl font-bold">
      <span className="shrink-0 text-pop">{label}</span>
      <TvAvatar name={name} index={index} size={36} />
      <span className="min-w-0 truncate">{name}</span>
    </p>
  )
}

/** Tournées générales de la partie : le pion qui les donne, et combien. */
function RoundDrinksBadge({ count }: { count: number }) {
  const { t } = usePlinkoText()
  return (
    <span
      title={t('game.roundDrinksShort')}
      className="flex h-14 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border-[0.1875rem] border-coal bg-gold pl-1.5 pr-4 font-poster text-[2.5rem] leading-none tabular-nums text-coal"
    >
      <PinDot type="roundDrinks" />
      ×{count}
    </span>
  )
}

function LiveCategoryRow({ live, category, label, cumulative, maxSegments }: {
  live: PlinkoCastLive
  category: Category
  label: string
  cumulative: boolean
  maxSegments: number
}) {
  const { t } = usePlinkoText()
  const segments = ballsInCategory(live, category).filter((b) => !b.isMain || b.hits.length > 0)
  const shown = segments.slice(0, maxSegments)
  const hidden = segments.length - shown.length
  const color = category === 'red' ? 'text-red-300' : 'text-emerald-600'
  const second = category === 'green' && 'border-t-[0.125rem] border-dashed border-line/40 pt-2'
  return (
    <>
      <span className={cn('flex h-10 items-center gap-2 whitespace-nowrap font-poster text-[2.25rem] leading-none', color, second && 'box-content', second)}>
        <span aria-hidden className={cn('h-4 w-4 shrink-0 rounded-full', category === 'red' ? 'bg-suit-red' : 'bg-emerald-700')} />
        {label}
      </span>
      <div className={cn('-ml-4 flex min-w-0 flex-col gap-1.5 pl-4', second)}>
        {segments.length === 0 ? (
          <span className="flex h-10 items-center text-2xl font-medium">{t('game.live.none')}</span>
        ) : (
          shown.map((ball, i) => (
            <LiveSegment
              key={ball.id}
              ball={ball}
              cumulative={cumulative}
              colorClass={color}
              moreBalls={i === shown.length - 1 ? hidden : 0}
            />
          ))
        )}
      </div>
    </>
  )
}

function LiveSegment({ ball, cumulative, colorClass, moreBalls }: { ball: PlinkoCastLiveBall; cumulative: boolean; colorClass: string; moreBalls: number }) {
  const { t, pinLabel, shortLabel, formatModifier } = usePlinkoText()
  const reduceMotion = !!useReducedMotion()
  const summary = modifierSummary(ball.effects, cumulative, ball.isMain, JACKPOT_VALUE).map(formatModifier)
  if (!ball.isMain && ball.landed && ball.finalSips !== null) summary.push(`= ${ball.finalSips}`)
  const summaryText = summary.join(', ')
  // Un résumé long (« compte inversé ») ne laisse la place que du dernier pion et de son libellé.
  const chips = !summaryText ? CHIPS_PER_SEGMENT : summaryText.length > 12 ? 1 : CHIPS_WITH_SUMMARY
  const start = Math.max(0, ball.hits.length - chips)
  return (
    <div className="flex h-10 min-w-0 items-center gap-2 overflow-hidden">
      {!ball.isMain && (
        <span role="img" aria-label={t('game.live.extraBall')} className="flex shrink-0">
          <CirclePlus aria-hidden className="h-7 w-7" strokeWidth={2.4} />
        </span>
      )}
      {start > 0 && <span className="shrink-0 text-xl font-bold">+{start}</span>}
      {/* Les pions rognent avant le résumé (c'est lui qui dit ce que vaudra la balle), et
          calés à droite : faute de place, ce sont les plus anciens qui disparaissent, pas le dernier et son libellé. */}
      <div className="flex min-w-0 items-center justify-end gap-2 overflow-hidden">
        {ball.hits.slice(start).map((hit, i) => {
          const last = start + i === ball.hits.length - 1
          const label = shortLabel(hit)
          const shownType = hit.type === 'mystery' && hit.resolved ? hit.resolved : hit.type
          // « +1 », « −1 », « ×2 » : la pastille le dit déjà.
          const repeatsGlyph = !hit.inert && label === SPECIAL_PIN_COLORS[shownType].text
          return (
            <motion.span
              key={start + i}
              role="img"
              aria-label={pinLabel(hit.type)}
              initial={reduceMotion ? false : { opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 520, damping: 24 }}
              className="flex shrink-0 items-center gap-1"
            >
              <PinDot type={hit.type} />
              {(hit.type === 'mystery' || hit.inert) && (
                <>
                  <span aria-hidden className="text-xl font-bold">→</span>
                  {(hit.type === 'mystery' && !hit.resolved) || hit.inert
                    ? <span aria-hidden className="text-xl font-bold">∅</span>
                    : hit.resolved && <PinDot type={hit.resolved} />}
                </>
              )}
              {hit.doubled && (
                <span aria-hidden className="rounded-full border-[0.125rem] border-coal bg-gold px-1.5 font-poster text-[1.5rem] leading-none text-coal">×2</span>
              )}
              {last && !repeatsGlyph && <span className="ml-1 whitespace-nowrap text-xl font-bold">{label}</span>}
            </motion.span>
          )
        })}
      </div>
      {summaryText && (
        <span className={cn('ml-auto shrink-0 whitespace-nowrap pl-2 font-poster text-[2rem] tabular-nums', colorClass, 'leading-none')}>{summaryText}</span>
      )}
      {moreBalls > 0 && <span className="shrink-0 text-xl font-bold">+{moreBalls}</span>}
    </div>
  )
}

function PinDot({ type, small = false }: { type: SpecialPinType; small?: boolean }) {
  const c = SPECIAL_PIN_COLORS[type]
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full border-[0.125rem] font-sans leading-none',
        small ? 'h-8 w-8 text-lg' : 'h-9 w-9 text-xl',
        'leading-none',
        c?.border,
        c?.bg,
      )}
    >
      {c?.glyph}
    </span>
  )
}

/** Ce que veulent dire les deux chiffres d'une rangée. */
function SipsLegend() {
  const { categoryLabel } = usePlinkoText()
  return (
    <span className="ml-auto flex shrink-0 items-center gap-5 text-xl font-bold">
      <span className="flex items-center gap-2 text-red-300">
        <span aria-hidden className="h-3.5 w-3.5 rounded-full bg-suit-red" />
        {categoryLabel('red')}
      </span>
      <span className="flex items-center gap-2 text-emerald-600">
        <span aria-hidden className="h-3.5 w-3.5 rounded-full bg-emerald-700" />
        {categoryLabel('green')}
      </span>
    </span>
  )
}

/**
 * Pendant un lancer, la bande d'effets passe avant : joueurs en rangées serrées
 * (6 au plus par colonne) et sans légende, que la bande porte déjà ; sinon le
 * panneau déborde de la toile à 12 joueurs.
 */
function Scoreboard({ rows, currentIndex, withLive }: { rows: ScoreRow[]; currentIndex: number; withLive: boolean }) {
  const tv = useTranslations('tv')
  const n = rows.length
  const cols = withLive ? Math.min(4, Math.max(1, Math.ceil(n / 6))) : n <= 6 ? 1 : n <= 16 ? 2 : 3
  const perCol = Math.ceil(n / cols)
  // Trois colonnes et plus : l'initiale cède sa place au nom qu'elle répète.
  const avatars = cols <= 2
  const colRem = (PANEL_REM - 2 - (cols - 1)) / cols
  const nameRem = tvFit(rows.map((p) => p.name), colRem - 1 - (avatars ? 3 : 0) - (withLive ? 3.75 : 5.5), withLive ? 2 : n <= 4 ? 3.25 : 2.5, 1.25)
  return (
    <div className="flex min-h-0 flex-col rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-3 py-2">
      {!withLive && (
        <div className="flex shrink-0 items-center gap-5 px-2 pb-1.5 pt-1.5">
          <span className="font-poster text-[2.25rem] leading-none text-pop">{tv('players')}</span>
          <SipsLegend />
        </div>
      )}
      <ul
        className="grid min-h-0 grid-flow-col gap-x-4"
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${perCol}, minmax(0, ${withLive ? 2.5 : n <= 4 ? 5.5 : 3.5}rem))`,
        }}
      >
        {rows.map((p, i) => {
          const active = i === currentIndex
          const played = hasPlayed(p)
          return (
            <li
              key={`${p.name}-${i}`}
              className={cn(
                'flex min-w-0 items-center gap-2 px-2',
                active ? 'rounded-xl bg-gold text-coal' : i % perCol > 0 && i - 1 !== currentIndex && 'border-t-[0.125rem] border-dashed border-line/40',
              )}
            >
              {avatars && <TvAvatar name={p.name} index={i} size={withLive ? 30 : 38} />}
              <span className="min-w-0 flex-1 truncate font-poster leading-[1.15]" style={{ fontSize: `${nameRem}rem` }}>{p.name}</span>
              {played && (
                <span className={cn('flex shrink-0 items-center font-poster tabular-nums', withLive ? 'text-[1.75rem]' : 'text-[2.25rem]', 'leading-none')}>
                  <span className={cn('text-right text-red-300', withLive ? 'w-[1.625rem]' : 'w-[2.25rem]')}>{p.totalRed}</span>
                  <span className={cn('text-right text-emerald-600', withLive ? 'w-9' : 'w-11')}>{p.totalGreen}</span>
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function PlinkoResults({ state }: { state: PlinkoCastState }) {
  const { t } = usePlinkoText()
  // Sans `results` (téléphone plus ancien), l'écran des totaux d'avant.
  const phase = state.results?.phase ?? 'final'
  if (phase === 'tournees') return <RoundDrinksScreen count={state.roundDrinks} />
  if (phase === 'details') return <PlayerDetail rows={state.scoreboard} index={state.results?.playerIndex ?? 0} />
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 px-8 pb-5 pt-3">
      <div className="shrink-0 text-center">
        <h2 className="font-poster text-[4.5rem] leading-[0.95]">{t('game.results.finalPhase')}</h2>
        {state.roundDrinks > 0 && (
          <p className="mt-1 text-3xl font-bold text-pop">{t('game.results.roundDrinksAll', { count: state.roundDrinks })}</p>
        )}
      </div>
      <FinalTotals rows={state.scoreboard} />
    </div>
  )
}

function RoundDrinksScreen({ count }: { count: number }) {
  const { t } = usePlinkoText()
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-8 py-4">
      <div className="flex w-[56rem] flex-col items-center gap-6 rounded-[1.75rem] border-[0.1875rem] border-coal bg-suit-red px-10 pb-10 pt-12 text-center text-cream">
        <p className="font-poster text-[17rem] leading-[0.8] tabular-nums">{count}</p>
        <h2 className="text-balance font-poster text-[5.5rem] leading-[0.9]">
          {count === 1 ? t('roundDrinksSingular') : t('roundDrinksPlural')}
        </h2>
        <p className="text-balance text-3xl font-bold">
          {count > 0 ? t('game.results.roundDrinksEach', { count }) : t('noRoundDrinks')}
        </p>
      </div>
    </div>
  )
}

function SipBox({ category, value, size }: { category: Category; value: number; size: 'xl' | 'lg' | 'md' }) {
  const { categoryLabel } = usePlinkoText()
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 items-center justify-center rounded-[1.75rem] border-[0.1875rem] border-coal text-cream',
        category === 'red' ? 'bg-suit-red' : 'bg-emerald-700',
        size === 'xl' ? 'flex-col gap-4 pb-5 pt-8' : size === 'lg' ? 'flex-col gap-2 pb-3 pt-5' : 'h-[4.5rem] flex-row-reverse gap-4 px-4',
      )}
    >
      <p className={cn('shrink-0 font-poster tabular-nums', size === 'xl' ? 'text-[11rem]' : size === 'lg' ? 'text-[6.5rem]' : 'text-[4.25rem]', 'leading-[0.8]')}>{value}</p>
      <p className={cn('truncate', size === 'xl' ? 'text-3xl font-bold' : size === 'lg' ? 'text-2xl font-bold' : 'font-poster text-[2.5rem] leading-[1.1]')}>{categoryLabel(category)}</p>
    </div>
  )
}

/**
 * Les pions touchés tiennent sur un nombre de rangées connu d'avance : au-delà de
 * `max` types, « +n » dit qu'il en reste plutôt que de les rogner sans prévenir.
 */
function PowerupChips({ powerups, labeled, max }: { powerups: SpecialPinType[]; labeled: boolean; max: number }) {
  const { pinLabel } = usePlinkoText()
  if (powerups.length === 0 || max <= 0) return null
  const counts = new Map<SpecialPinType, number>()
  powerups.forEach((p) => counts.set(p, (counts.get(p) ?? 0) + 1))
  const entries = Array.from(counts)
  const visible = entries.length > max ? entries.slice(0, max - 1) : entries
  const hidden = entries.length - visible.length
  return (
    <div className={cn('flex shrink-0 items-center', labeled ? 'min-w-0 flex-wrap content-start gap-x-5 gap-y-2' : 'gap-1.5')}>
      {visible.map(([type, count]) => (
        <span key={type} className="flex min-w-0 items-center gap-1.5 text-xl font-bold">
          <PinDot type={type} small={!labeled} />
          {labeled && <span className="min-w-0 truncate">{pinLabel(type)}</span>}
          {count > 1 && <span className="shrink-0">×{count}</span>}
        </span>
      ))}
      {hidden > 0 && <span className="shrink-0 text-xl font-bold">+{hidden}</span>}
    </div>
  )
}

function PlayerDetail({ rows, index }: { rows: ScoreRow[]; index: number }) {
  const { t } = usePlinkoText()
  const player = rows[index]
  if (!player) return null
  const turns = player.turns ?? [{ redSips: player.totalRed, greenSips: player.totalGreen, powerups: [] }]
  const single = turns.length <= 1
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-8 py-4">
      <div className="flex w-[62rem] min-w-0 items-center gap-6">
        <TvAvatar name={player.name} index={index} size={112} />
        <h2 className="min-w-0 flex-1 truncate font-poster leading-[1.1]" style={{ fontSize: `${tvFit(player.name, 44, 7, 3)}rem` }}>{player.name}</h2>
        <p className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">
          {index + 1}/{rows.length}
        </p>
      </div>
      {turns.length === 0 ? (
        <div className="flex w-[62rem] gap-6">
          <SipBox category="red" value={0} size="xl" />
          <SipBox category="green" value={0} size="xl" />
        </div>
      ) : (
        // Un lancer par joueur en jeu local ; plusieurs tours se rangent côte à côte pour tenir en hauteur.
        <div className="flex min-h-0 w-[62rem] gap-6">
          {turns.slice(0, 2).map((turn, i) => (
            <div key={i} className="flex min-h-0 min-w-0 flex-1 flex-col gap-5">
              {!single && <p className="text-2xl font-bold text-pop">{t('game.results.turn', { n: i + 1 })}</p>}
              <div className="flex gap-6">
                <SipBox category="red" value={turn.redSips} size={single ? 'xl' : 'lg'} />
                <SipBox category="green" value={turn.greenSips} size={single ? 'xl' : 'lg'} />
              </div>
              {/* 3 rangées de 3 pions libellés (≤ 17,5 rem chacun) sur 62 rem ; 4 rangées de 1 en deux colonnes. */}
              <PowerupChips powerups={turn.powerups} labeled max={single ? 9 : 4} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** Totaux de 5 joueurs et plus, en liste : colonnes, largeur (rem) et pions montrés par rangée. */
function totalsLayout(n: number) {
  if (n <= 6) return { cols: 1, width: 56, chips: 8 }
  if (n <= 16) return { cols: 2, width: 76, chips: 3 }
  return { cols: 3, width: 76, chips: 0 }
}

function FinalTotals({ rows }: { rows: ScoreRow[] }) {
  const { t } = usePlinkoText()
  const n = rows.length
  const powerupsOf = (p: ScoreRow) => (p.turns ?? []).flatMap((turn) => turn.powerups)

  if (n <= 4) {
    const width = n <= 2 ? 30 : n === 3 ? 24 : 18
    const nameRem = tvFit(rows.map((p) => p.name), width - 6.5, 3, 1.75)
    return (
      <div className="flex shrink-0 justify-center gap-4">
        {rows.map((p, i) => (
          <div
            key={`${p.name}-${i}`}
            className="flex flex-col gap-4 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet p-4"
            style={{ width: `${width}rem` }}
          >
            <div className="flex min-w-0 items-center gap-3">
              <TvAvatar name={p.name} index={i} size={52} />
              <p className="min-w-0 flex-1 truncate font-poster leading-[1.15]" style={{ fontSize: `${nameRem}rem` }}>{p.name}</p>
            </div>
            <div className="flex gap-3">
              <SipBox category="red" value={p.totalRed} size="lg" />
              <SipBox category="green" value={p.totalGreen} size="lg" />
            </div>
            <PowerupChips powerups={powerupsOf(p)} labeled max={n <= 2 ? 6 : 5} />
          </div>
        ))}
      </div>
    )
  }

  const { cols, width, chips } = totalsLayout(n)
  const perCol = Math.ceil(n / cols)
  const colRem = (width - 3.5 - (cols - 1) * 2.5) / cols
  const nameRem = tvFit(rows.map((p) => p.name), colRem - 12 - chips * 2.4, 2.75, 1.5)
  return (
    <section className="flex min-h-0 flex-col rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-6 pb-2 pt-3.5" style={{ width: `${width}rem` }}>
      <div className="flex shrink-0 items-center pb-1">
        <h3 className="font-poster text-[2.25rem] leading-none text-pop">{t('game.results.tally')}</h3>
        <SipsLegend />
      </div>
      <ul
        className="grid min-h-0 grid-flow-col gap-x-10"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${perCol}, minmax(0, 4rem))` }}
      >
        {rows.map((p, i) => (
          <li
            key={`${p.name}-${i}`}
            className={cn('flex min-w-0 items-center gap-3', i % perCol > 0 && 'border-t-[0.125rem] border-dashed border-line/40')}
          >
            <TvAvatar name={p.name} index={i} size={40} />
            <span className="min-w-0 flex-1 truncate font-poster leading-[1.15]" style={{ fontSize: `${nameRem}rem` }}>{p.name}</span>
            <PowerupChips powerups={powerupsOf(p)} labeled={false} max={chips} />
            <span className="w-10 shrink-0 text-right font-poster text-[2.5rem] leading-none tabular-nums text-red-300">{p.totalRed}</span>
            <span className="w-10 shrink-0 text-right font-poster text-[2.5rem] leading-none tabular-nums text-emerald-600">{p.totalGreen}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
