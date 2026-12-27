"use client"

import { useMemo, useRef, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { ArrowLeftRight, ArrowRight, Beer, Dice5, Flag, Leaf, Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getCaseMeta } from '@/lib/petit-buveur/case-families'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { CASE_BAND } from '@/components/petit-buveur/CaseHeading'
import { CaseToken, caseIcon } from '@/components/petit-buveur/CaseToken'
import { DiceFace } from '@/components/petit-buveur/DiceOverlay'
import { useDrinkDeltas } from '@/components/petit-buveur/drink-feedback'
import { PbEffectIcon } from '@/components/petit-buveur/effects'
import { PB_PAWN_SCALE } from '@/components/petit-buveur/PbPawn'
import { PAWN_RATIO } from '@/components/pawns/PlayerPawn'
import { tvColor, tvFit } from '../tv-shared'
import { TvPawn } from '../TvPawn'
import { PawnTrails } from '@/components/game/PawnFxLayer'
import {
  ABSENTS_VISIBLE,
  absentsBlockRem,
  CARD_TOKEN_REM,
  cardLayout,
  cardTargetId,
  EFFECT_TITLE_KEY,
  effectsLayout,
  PAWN_GAP_REM,
  pawnGrid,
  PENDING_DIE_REM,
  pendingLayout,
  POSTER_LEADING,
  rankingRows,
  type TitleLayout,
  type TvPbCard,
  type TvPbChange,
  type TvPbEffect,
  type TvPbPending,
  type TvPbPlayer,
  type TvPbScreenModel,
} from './model'
import type { PbTexts } from './online-view'

const BOARD_SIZE = 30

const PANEL = 'overflow-hidden rounded-[1.5rem] border-[0.1875rem]'

/** Contenu d'une carte : bordé quand elle prend toute la largeur (aucun effet en cours), pour que nom et gorgées restent voisins. */
const CARD_BODY = 'mx-auto my-auto flex w-full min-w-0 max-w-[42rem] flex-col gap-2 px-4 py-2'

/**
 * Vue plateau du Petit Buveur en grand, pour la toile TV de 80 × 39 rem :
 * à gauche le joueur au tour, le plateau de 30 cases (10 × 3) puis la carte
 * de la dernière case et les effets en cours ; à droite le classement et les
 * gorgées. Ne lit que le modèle déjà calé sur la chronologie du téléphone.
 */
export function TvPbScreen({ model, texts }: { model: TvPbScreenModel; texts: PbTexts }) {
  return (
    <div className="flex min-h-0 flex-1 gap-5 px-6 pb-5 pt-3">
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <TurnBanner model={model} texts={texts} />
        <Board model={model} />
        <div className="flex min-h-0 flex-1 gap-4">
          <div className="flex min-w-0 flex-[3] flex-col">
            <CardSlot model={model} texts={texts} />
          </div>
          {model.effects.length > 0 && (
            <div className="flex min-w-0 flex-[2] flex-col">
              <EffectsPanel model={model} texts={texts} />
            </div>
          )}
        </div>
      </div>
      <RankingPanel model={model} texts={texts} />
    </div>
  )
}

/**
 * Pion TV d'un joueur, debout sur l'anneau de sa couleur (rang dans la table).
 * `size` (rem) : hauteur du pion dans les listes, dont les rangées sont
 * comptées au rem près. Sur une case (`standing`), le pion garde le carré de
 * l'ancien jeton dans la grille (pawnGrid), plus haut d'autant qu'au téléphone
 * (PB_PAWN_SCALE), et en déborde de 0,2 × `size` en haut et en bas.
 */
export function TvPbPawn({
  player,
  size,
  active = false,
  standing = false,
}: {
  player: Pick<TvPbPlayer, 'index' | 'look' | 'initial'>
  size: number
  active?: boolean
  standing?: boolean
}) {
  const pawn = (height: number) => (
    <TvPawn look={player.look} height={height} ringColor={tvColor(player.index)} active={active} initial={player.initial} />
  )
  if (!standing) return pawn(size)
  return (
    <span aria-hidden className="relative inline-flex shrink-0 items-center justify-center" style={{ width: `${size}rem`, height: `${size}rem` }}>
      <span className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2">{pawn(size * PB_PAWN_SCALE)}</span>
    </span>
  )
}

/** Dé sans face pendant qu'il roule, quand l'écran ne l'anime pas (prefers-reduced-motion) : aucune valeur avant le téléphone. */
export function TvPbBlankDie({ sizeRem }: { sizeRem: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-[18%] border-[0.1875rem] border-coal bg-carton font-poster leading-none text-coal"
      style={{ width: `${sizeRem}rem`, height: `${sizeRem}rem`, fontSize: `${sizeRem * 0.6}rem` }}
    >
      ?
    </span>
  )
}

/** Dé du téléphone (DiceFace) en rem. */
export function TvPbDie({ value, accent = false, sizeRem }: { value: number; accent?: boolean; sizeRem: number }) {
  return (
    <span className="inline-flex shrink-0">
      <DiceFace value={value} accent={accent} sizeRem={sizeRem} />
    </span>
  )
}

function DrinkGlyph({ soft, className }: { soft: boolean; className?: string }) {
  const Icon = soft ? Leaf : Beer
  return <Icon aria-hidden className={cn('shrink-0', className)} strokeWidth={2.4} />
}

function TurnBanner({ model, texts }: { model: TvPbScreenModel; texts: PbTexts }) {
  const t = useTranslations('tv')
  const reduced = useReducedMotion()
  const player = model.players.find((p) => p.id === model.turnPlayerId) ?? null
  return (
    <div className="flex h-16 shrink-0 items-center gap-5">
      {model.turnCount != null && (
        <span className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">
          {texts.t('online.turn', { count: model.turnCount })}
        </span>
      )}
      <div className="flex h-full min-w-0 flex-1 items-center rounded-[1.25rem] border-[0.1875rem] border-coal bg-gold px-5 text-coal">
        <AnimatePresence mode="wait" initial={false}>
          {player && (
            <motion.div
              key={player.id}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: '-0.5rem' }}
              animate={{ opacity: 1, y: '0rem' }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduced ? 0 : 0.2 }}
              className="flex min-w-0 flex-1 items-center gap-3.5"
            >
              <span className="shrink-0 text-2xl font-bold">{t('turnOf')}</span>
              <TvPbPawn player={player} size={3.1} active />
              <span
                className="min-w-0 truncate py-[0.08em] font-poster leading-none"
                style={{ fontSize: `${tvFit(player.name, 28, 3, 1.75)}rem` }}
              >
                {player.name}
              </span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function Board({ model }: { model: TvPbScreenModel }) {
  const reduced = useReducedMotion()
  const root = useRef<HTMLDivElement>(null)
  const byCell = useMemo(() => {
    const map = new Map<number, TvPbPlayer[]>()
    for (const p of model.players) {
      const cell = Math.max(0, Math.min(BOARD_SIZE - 1, p.position))
      map.set(cell, [...(map.get(cell) ?? []), p])
    }
    return map
  }, [model.players])
  const turnPos = model.players.find((p) => p.id === model.turnPlayerId)?.position ?? -1
  const leaderPos = model.players.length > 0 ? Math.max(...model.players.map((p) => p.position)) : -1

  return (
    <div ref={root} className="on-felt shrink-0 rounded-[1.5rem] border-[0.1875rem] border-coal bg-felt p-1.5 text-cream">
      <PawnTrails root={root} pawns={model.players.map((p) => ({ id: p.id, position: p.position, trail: p.look.trail }))} />
      <div className="grid grid-cols-10 gap-1.5">
        {Array.from({ length: BOARD_SIZE }, (_, i) => {
          const here = byCell.get(i) ?? []
          const { size, cols, visible } = pawnGrid(here.length)
          // Case bondée : le joueur au tour reste dessiné, les pions au-delà de la grille passent en « +N ».
          const drawn =
            visible < here.length
              ? [...here.filter((p) => p.id === model.turnPlayerId), ...here.filter((p) => p.id !== model.turnPlayerId)].slice(0, visible)
              : here
          const isFinish = i === BOARD_SIZE - 1
          const isStart = i === 0
          const light = isStart || isFinish
          return (
            <div
              key={i}
              className={cn(
                'relative aspect-square rounded-xl border-[0.125rem]',
                isFinish ? 'bg-gold' : isStart ? 'bg-carton' : 'bg-felt-deep',
                i === leaderPos && i !== turnPos && !light ? 'border-gold' : 'border-coal'
              )}
              // Au tour : un cerne jaune entre deux traits d'encre, comme au téléphone ; carton sur l'arrivée, déjà jaune.
              style={
                i === turnPos
                  ? { boxShadow: `inset 0 0 0 0.1875rem var(--${isFinish ? 'carton' : 'gold'}), inset 0 0 0 0.3125rem var(--coal)` }
                  : undefined
              }
            >
              <span
                className={cn(
                  'absolute left-1.5 top-1 z-[1] font-poster text-2xl leading-none tabular-nums',
                  light ? 'text-coal' : 'rounded bg-felt-deep px-0.5 text-cream'
                )}
              >
                {isStart
                  ? here.length <= 4 && <Flag aria-hidden className="h-6 w-6 fill-current" />
                  : isFinish
                    ? here.length > 0 && <Trophy aria-hidden className="h-5 w-5" strokeWidth={2.4} />
                    : i + 1}
              </span>
              {isFinish && here.length === 0 && (
                <Trophy aria-hidden className="absolute inset-0 m-auto h-11 w-11 text-coal" strokeWidth={2.2} />
              )}
              <div
                className="absolute inset-0.5 grid place-content-center place-items-center"
                style={{ gridTemplateColumns: `repeat(${Math.min(cols, Math.max(1, drawn.length))}, auto)`, gap: `${PAWN_GAP_REM}rem` }}
              >
                {drawn.map((p) => (
                  <motion.span
                    key={p.id}
                    data-pawn-id={p.id}
                    layoutId={`tv-pb-pawn-${p.id}`}
                    transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 28 }}
                    className="inline-flex"
                  >
                    <TvPbPawn player={p} size={size} active={p.id === model.turnPlayerId} standing />
                  </motion.span>
                ))}
                {drawn.length < here.length && (
                  <span className={cn('col-span-full font-poster text-lg leading-none', light ? 'text-coal' : 'text-cream')}>
                    +{here.length - drawn.length}
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Joueurs partis, en tête du classement : chacun sur deux lignes au plus (absentsBlockRem). */
function Absents({ absents, texts }: { absents: TvPbScreenModel['absents']; texts: PbTexts }) {
  const named = absents.slice(0, ABSENTS_VISIBLE)
  return (
    <div className="shrink-0 space-y-1 rounded-2xl border-[0.1875rem] border-coal bg-gold px-4 py-1.5 text-coal">
      {named.map((a) => (
        <p key={a.name} className="line-clamp-2 break-words text-lg font-bold leading-snug">
          <PhaseCountdown endsAt={a.endsAt}>
            {({ seconds }) => texts.t('online.waitingReturn', { name: a.name, seconds })}
          </PhaseCountdown>
        </p>
      ))}
      {absents.length > named.length && <p className="text-lg font-bold leading-snug">+{absents.length - named.length}</p>}
    </div>
  )
}

const clampClass = (lines: 0 | 1 | 2 | 3) => (lines === 3 ? 'line-clamp-3' : lines === 2 ? 'line-clamp-2' : 'line-clamp-1')

/** Bandeau de la case, à la couleur de sa famille : le même qu'au téléphone, en rem. */
function CaseBand({
  caseType,
  icon,
  title,
  layout,
  children,
}: {
  caseType: string
  icon: string
  title: string
  layout: TitleLayout
  children?: ReactNode
}) {
  return (
    <div className={cn('flex shrink-0 items-center gap-3 border-b-[0.1875rem] border-coal px-4 py-1.5', CASE_BAND[getCaseMeta(caseType).family])}>
      <CaseToken caseType={caseType} icon={icon} rem={CARD_TOKEN_REM} className="border-coal" />
      <p
        className="line-clamp-2 min-w-0 flex-1 break-words font-poster"
        style={{ fontSize: `${layout.sizeRem}rem`, lineHeight: POSTER_LEADING }}
      >
        {title}
      </p>
      {children}
    </div>
  )
}

function CardSlot({ model, texts }: { model: TvPbScreenModel; texts: PbTexts }) {
  if (model.pending) return <PendingCard pending={model.pending} players={model.players} texts={texts} />
  if (model.card) return <CaseCard card={model.card} players={model.players} texts={texts} />
  return <IdleCard model={model} texts={texts} />
}

function CaseCard({ card, players, texts }: { card: TvPbCard; players: TvPbPlayer[]; texts: PbTexts }) {
  const t = useTranslations('tv')
  const reduced = useReducedMotion()
  const layout = cardLayout(card)
  const targetId = cardTargetId(card)
  return (
    <motion.div
      key={card.key}
      initial={reduced ? { opacity: 0 } : { opacity: 0, rotateX: -70, scale: 0.96 }}
      animate={{ opacity: 1, rotateX: 0, scale: 1 }}
      transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 22 }}
      style={{ transformPerspective: '56rem' }}
      className={cn(PANEL, 'flex h-full min-h-0 flex-col border-line bg-sheet')}
    >
      <CaseBand caseType={card.caseType} icon={caseIcon(card.caseType, texts.soft)} title={card.title} layout={layout.title}>
        {card.caseNumber != null && (
          <span className="shrink-0 text-xl font-bold tabular-nums">
            {t('position')} {card.caseNumber}
          </span>
        )}
        {card.dice != null && <TvPbDie value={card.dice} sizeRem={2.5} />}
      </CaseBand>
      {/* my-auto plutôt que justify-center : un contenu trop haut serait coupé en bas, jamais au premier joueur. */}
      <div className={CARD_BODY}>
        {(card.changes.length > 0 || targetId) && (
          <Touched
            changes={card.changes}
            targetId={targetId}
            players={players}
            texts={texts}
            named={layout.named}
            visible={layout.visibleChanges}
          />
        )}
        {card.lines.slice(0, layout.lineCount).map((line, i) => (
          <p key={i} className={cn('shrink-0 break-words text-xl font-semibold leading-snug', clampClass(layout.lineClamp))}>
            {line}
          </p>
        ))}
        {card.detail && layout.detailClamp > 0 && (
          <p className={cn('shrink-0 break-words text-xl font-medium leading-snug', clampClass(layout.detailClamp))}>
            {card.detail}
          </p>
        )}
        {card.nothing && (
          <p className="shrink-0 font-poster text-[2rem] leading-none text-emerald-600">{texts.t('online.outcomeNothing')}</p>
        )}
      </div>
    </motion.div>
  )
}

/** Qui a bu, qui a bougé : une ligne par joueur, ou des pastilles à pion seul quand toute la table est touchée. */
function Touched({
  changes,
  targetId,
  players,
  texts,
  named,
  visible,
}: {
  changes: TvPbChange[]
  targetId: string | null
  players: TvPbPlayer[]
  texts: PbTexts
  named: boolean
  visible: number
}) {
  const t = useTranslations('tv')
  const shown = changes.slice(0, visible)
  const hidden = changes.length - shown.length
  const target = targetId ? players.find((p) => p.id === targetId) ?? null : null
  if (named) {
    return (
      <ul className="shrink-0">
        {target && <TargetRow target={target} />}
        {shown.map((c) => {
          const p = players.find((pl) => pl.id === c.playerId)
          if (!p) return null
          return (
            <li key={c.playerId} className="flex h-10 items-center gap-3 font-poster text-[1.875rem] leading-none">
              <TvPbPawn player={p} size={2} />
              <span className="min-w-0 truncate py-[0.08em]">{p.name}</span>
              <span aria-hidden className="mb-2 min-w-[1rem] flex-1 self-end border-b-[0.1875rem] border-dotted border-line" />
              {c.drinks > 0 && <span className="shrink-0 text-pop">{texts.t('game.drinksShort', { count: c.drinks })}</span>}
              {c.to !== c.from && (
                <span className="flex shrink-0 items-center gap-1.5 tabular-nums text-sky-300">
                  <ArrowRight aria-hidden className="h-6 w-6" strokeWidth={2.6} />
                  {t('position')} {c.to + 1}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    )
  }
  const chip = 'inline-flex h-10 items-center gap-2 rounded-full border-[0.125rem] border-line bg-sheet px-2.5 font-poster text-2xl leading-none tabular-nums'
  return (
    <div className="flex shrink-0 flex-wrap gap-2">
      {target && (
        <span className={cn(chip, 'border-coal bg-gold text-coal')}>
          <TvPbPawn player={target} size={1.8} />
          <span className="sr-only">{target.name}</span>
        </span>
      )}
      {shown.map((c) => {
        const p = players.find((pl) => pl.id === c.playerId)
        if (!p) return null
        return (
          <span key={c.playerId} className={chip}>
            <TvPbPawn player={p} size={1.8} />
            <span className="sr-only">{p.name}</span>
            {c.drinks > 0 && (
              <span className="flex items-center gap-1 text-pop">
                +{c.drinks}
                <DrinkGlyph soft={texts.soft} className="h-5 w-5" />
              </span>
            )}
            {c.to !== c.from && (
              <span className="flex items-center gap-0.5 text-sky-300">
                <ArrowRight aria-hidden className="h-5 w-5" strokeWidth={2.6} />
                {c.to + 1}
              </span>
            )}
          </span>
        )
      })}
      {hidden > 0 && <span className={chip}>+{hidden}</span>}
    </div>
  )
}

/** Joueur visé, quand rien d'autre ne le nomme. */
function TargetRow({ target }: { target: TvPbPlayer }) {
  return (
    <li className="flex h-10 items-center gap-3 font-poster text-[1.875rem] leading-none">
      <ArrowRight aria-hidden className="h-7 w-7 shrink-0" strokeWidth={2.6} />
      <TvPbPawn player={target} size={2} />
      <span className="min-w-0 truncate py-[0.08em]">{target.name}</span>
    </li>
  )
}

/** Qui doit décider, en texte ; `seconds` : compte à rebours du pile ou face. */
function waitingLine(pending: TvPbPending, texts: PbTexts, seconds: number): string {
  const w = pending.waiting
  if (w.kind === 'verdict') return texts.t('online.verdictWaiting', { name: w.judge, target: w.target })
  if (w.kind === 'side' && w.deadlineAt != null) return texts.t('online.sideWaiting', { name: w.name, seconds })
  return texts.t('online.waitingFor', { name: w.name })
}

function waitingText(pending: TvPbPending, texts: PbTexts) {
  const w = pending.waiting
  if (w.kind === 'side' && w.deadlineAt != null) {
    return <PhaseCountdown endsAt={w.deadlineAt}>{({ seconds }) => waitingLine(pending, texts, seconds)}</PhaseCountdown>
  }
  return waitingLine(pending, texts, 0)
}

/** Case en attente d'une décision (cible, verdict, pile ou face…) : tout le monde voit qui doit choisir. */
function PendingCard({ pending, players, texts }: { pending: TvPbPending; players: TvPbPlayer[]; texts: PbTexts }) {
  const reduced = useReducedMotion()
  const target = pending.targetId ? players.find((p) => p.id === pending.targetId) ?? null : null
  // La cible a sa rangée quand la ligne d'attente ne la nomme pas déjà (choix, tirage en cours).
  const targetRow = Boolean(target) && (pending.waiting.kind === 'choice' || Boolean(pending.status))
  const status = pending.status
  const layout = pendingLayout({
    title: pending.title,
    detail: pending.detail,
    targetRow,
    status: status ? status.text : waitingLine(pending, texts, 99),
    die: Boolean(status && status.die != null),
  })
  // Case cachée par le téléphone (choix de cible, duel) : le bandeau jaune des choix, sans sa couleur.
  const caseType = pending.icon ? 'defi' : pending.caseType
  return (
    <motion.div
      key={`${pending.caseType}:${pending.waiting.kind}:${pending.targetId ?? ''}`}
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: '0.5rem' }}
      animate={{ opacity: 1, y: '0rem' }}
      transition={{ duration: reduced ? 0 : 0.25 }}
      className={cn(PANEL, 'flex h-full min-h-0 flex-col border-line bg-sheet')}
    >
      <CaseBand caseType={caseType} icon={pending.icon ?? caseIcon(pending.caseType, texts.soft)} title={pending.title} layout={layout.title} />
      <div className={CARD_BODY}>
        {targetRow && target && (
          <ul className="shrink-0">
            <TargetRow target={target} />
          </ul>
        )}
        {pending.detail && layout.detailClamp > 0 && (
          <p className={cn('shrink-0 break-words text-xl font-medium leading-snug', clampClass(layout.detailClamp))}>
            {pending.detail}
          </p>
        )}
        <div className="flex shrink-0 items-center gap-4">
          {status?.die != null && <TvPbDie value={status.die} accent sizeRem={PENDING_DIE_REM} />}
          <p
            className={cn('line-clamp-2 min-w-0 break-words font-poster', !status?.rolling && 'text-pop')}
            style={{ fontSize: `${layout.statusRem}rem`, lineHeight: POSTER_LEADING }}
          >
            {status ? status.text : waitingText(pending, texts)}
          </p>
        </div>
      </div>
    </motion.div>
  )
}

function IdleCard({ model, texts }: { model: TvPbScreenModel; texts: PbTexts }) {
  const roller = model.roll ? model.players.find((p) => p.id === model.roll?.playerId) ?? null : null
  const line = 'line-clamp-2 min-w-0 text-balance break-words font-poster text-[2.75rem] leading-[0.95]'
  return (
    <div className={cn(PANEL, 'flex h-full min-h-0 items-center justify-center gap-5 border-dashed border-line/40 p-4')}>
      {model.roll && roller ? (
        <>
          <TvPbDie value={model.roll.value} accent sizeRem={4.5} />
          <p className={line}>{texts.t('diceOverlay.result', { name: roller.name, value: model.roll.value })}</p>
        </>
      ) : model.waitingName ? (
        <>
          <Dice5 aria-hidden className="h-14 w-14 shrink-0" strokeWidth={2} />
          <p className={line}>{texts.t('online.waitingFor', { name: model.waitingName })}</p>
        </>
      ) : null}
    </div>
  )
}

/** Porteur et partenaire d'un effet, en toutes lettres, pour les lecteurs d'écran (les pastilles n'ont que des pions). */
function effectNames(effect: TvPbEffect, players: TvPbPlayer[]): string {
  const name = players.find((p) => p.id === effect.playerId)?.name ?? ''
  if (!effect.partnerId) return name
  const partner = players.find((p) => p.id === effect.partnerId)?.name ?? ''
  return `${name} ${effect.kind === 'chain' ? '↔' : '→'} ${partner}`
}

function TurnsLeft({ remaining, texts }: { remaining: number; texts: PbTexts }) {
  return (
    <span className="shrink-0 font-poster text-[2rem] leading-none tabular-nums">
      <span aria-hidden>{remaining}</span>
      <span className="sr-only">{texts.t('game.turnsRemaining', { count: remaining })}</span>
    </span>
  )
}

/** Lien entre porteur et partenaire : une chaîne va dans les deux sens, un miroir dans un seul. */
function LinkArrow({ kind }: { kind: TvPbEffect['kind'] }) {
  const Icon = kind === 'chain' ? ArrowLeftRight : ArrowRight
  return <Icon aria-hidden className="h-5 w-5 shrink-0" strokeWidth={2.6} />
}

/**
 * Une ligne par effet : pion et nom du porteur ; en deux lignes, le
 * partenaire d'une chaîne ou d'un miroir en toutes lettres (sinon son pion
 * seul), ou le titre de l'effet.
 */
function EffectLine({ effect, two, players, texts }: { effect: TvPbEffect; two: boolean; players: TvPbPlayer[]; texts: PbTexts }) {
  const owner = players.find((p) => p.id === effect.playerId) ?? null
  const partner = effect.partnerId ? players.find((p) => p.id === effect.partnerId) ?? null : null
  return (
    <li className={cn('flex shrink-0 items-center gap-2.5', two ? 'h-14' : 'h-10')}>
      {owner && <TvPbPawn player={owner} size={two ? 2.4 : 2} />}
      <PbEffectIcon kind={effect.kind} className="h-7 w-7" />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate text-xl font-bold leading-tight">{owner?.name ?? ''}</span>
          {!two && partner && (
            <>
              <LinkArrow kind={effect.kind} />
              <TvPbPawn player={partner} size={1.75} />
              <span className="sr-only">{partner.name}</span>
            </>
          )}
        </div>
        {two &&
          (partner ? (
            <div className="flex min-w-0 items-center gap-1.5">
              <LinkArrow kind={effect.kind} />
              <span className="min-w-0 truncate text-xl font-bold leading-tight">{partner.name}</span>
            </div>
          ) : (
            <p className="truncate text-lg font-medium leading-tight">{texts.t(`game.effects.${EFFECT_TITLE_KEY[effect.kind]}`)}</p>
          ))}
      </div>
      <TurnsLeft remaining={effect.remaining} texts={texts} />
    </li>
  )
}

/** Pastille dense : l'icône dit l'effet, les pions (ceux du plateau) disent qui. */
function EffectChip({ effect, players, texts }: { effect: TvPbEffect; players: TvPbPlayer[]; texts: PbTexts }) {
  const owner = players.find((p) => p.id === effect.playerId) ?? null
  const partner = effect.partnerId ? players.find((p) => p.id === effect.partnerId) ?? null : null
  return (
    <li className="flex h-10 min-w-0 items-center justify-between gap-1.5 rounded-full border-[0.125rem] border-line px-3">
      <PbEffectIcon kind={effect.kind} className="h-6 w-6" />
      <span className="flex min-w-0 items-center gap-1">
        {owner && <TvPbPawn player={owner} size={1.8} />}
        {partner && <TvPbPawn player={partner} size={1.6} />}
      </span>
      <span className="sr-only">{effectNames(effect, players)}</span>
      <TurnsLeft remaining={effect.remaining} texts={texts} />
    </li>
  )
}

function EffectsPanel({ model, texts }: { model: TvPbScreenModel; texts: PbTexts }) {
  const count = model.effects.length
  const layout = effectsLayout(model.effects)
  const shown = layout.mode === 'chips' ? model.effects.slice(0, layout.visible) : model.effects
  const hidden = count - shown.length
  return (
    <div className={cn(PANEL, 'flex h-full min-h-0 flex-col gap-1.5 border-line bg-sheet px-4 py-2')}>
      <p className="flex shrink-0 items-baseline justify-between gap-3 font-poster text-[1.75rem] leading-none text-pop">
        <span className="min-w-0 truncate">{texts.t('game.effects.activeTitle')}</span>
        {count > 0 && <span className="shrink-0 tabular-nums">{count}</span>}
      </p>
      {count === 0 ? (
        <p className="flex flex-1 items-center justify-center text-balance text-center text-xl font-medium">{texts.t('game.effects.none')}</p>
      ) : layout.mode === 'rows' ? (
        <ul className="my-auto flex min-h-0 flex-col gap-1">
          {shown.map((e, i) => (
            <EffectLine key={e.id} effect={e} two={layout.rows[i] === 'two'} players={model.players} texts={texts} />
          ))}
        </ul>
      ) : (
        <ul className="my-auto grid min-h-0 grid-cols-2 gap-1">
          {shown.map((e) => (
            <EffectChip key={e.id} effect={e} players={model.players} texts={texts} />
          ))}
          {hidden > 0 && (
            <li className="flex h-10 items-center justify-center rounded-full border-[0.125rem] border-line font-poster text-2xl leading-none">
              +{hidden}
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

function RankingPanel({ model, texts }: { model: TvPbScreenModel; texts: PbTexts }) {
  const t = useTranslations('tv')
  const reduced = useReducedMotion()
  const ranked = useMemo(() => [...model.players].sort((a, b) => b.position - a.position), [model.players])
  const { height, visible } = rankingRows(ranked.length, absentsBlockRem(model.absents.length))
  const shown = ranked.slice(0, visible)
  const hidden = ranked.length - shown.length
  // Clé texte : le modèle est recalculé à chaque rendu, les compteurs ne changent qu'avec les gorgées.
  const drinksKey = JSON.stringify(model.players.map((p) => [p.id, p.drinks]))
  const drinksById = useMemo(
    () => Object.fromEntries(JSON.parse(drinksKey) as [string, number][]) as Record<string, number>,
    [drinksKey]
  )
  const deltas = useDrinkDeltas(drinksById, 1500, { silent: true })
  const digitRem = Math.min(2.75, height * 0.72)
  const pawnRem = Math.min(3.5, height * 0.8)
  // Colonnes à la largeur de leurs chiffres (0,43 em chacun) : le reste est au nom, jamais coupé pour une case vide.
  const digits = Math.max(2, ...shown.map((p) => String(p.drinks).length))
  const squareCol = digitRem * 0.85 * 0.86 + 0.1
  const drinksCol = digitRem * 0.43 * digits + 0.1
  const nameRem = tvFit(shown.map((p) => p.name), 18.375 - 1.25 - pawnRem * PAWN_RATIO - squareCol - drinksCol - 2, digitRem, 1.375)

  return (
    <aside className="flex w-[21rem] shrink-0 flex-col gap-3">
      {model.absents.length > 0 && <Absents absents={model.absents} texts={texts} />}
      <div className="min-h-0 rounded-[1.5rem] border-[0.1875rem] border-line bg-sheet px-3 pb-2 pt-2.5">
        <p className="flex h-9 items-center gap-2 px-1.5">
          <span className="min-w-0 flex-1 truncate font-poster text-[2.25rem] leading-none text-pop">{texts.t('game.ranking')}</span>
          <span className="shrink-0 text-lg font-bold">{t('position')}</span>
          <span className="flex shrink-0 justify-end" style={{ width: `${drinksCol}rem` }}>
            <DrinkGlyph soft={texts.soft} className="h-6 w-6" />
          </span>
        </p>
        <ol className="font-poster leading-none">
          {shown.map((p, i) => {
            const isTurn = p.id === model.turnPlayerId
            return (
              <li
                key={p.id}
                className={cn('relative flex items-center gap-2 rounded-xl px-1.5', isTurn && 'bg-gold text-coal')}
                style={{ height: `${height}rem` }}
              >
                <AnimatePresence>
                  {deltas
                    .filter((d) => d.playerId === p.id)
                    .map((d) => (
                      <motion.span
                        key={d.key}
                        initial={reduced ? { opacity: 1 } : { opacity: 0, y: '0.25rem' }}
                        animate={reduced ? { opacity: 1 } : { opacity: [0, 1, 1, 0], y: '-1.5rem' }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 1.4, ease: 'easeOut' }}
                        aria-hidden
                        className="pointer-events-none absolute -top-2 right-1 z-20 inline-flex items-center gap-1 rounded-full border-[0.125rem] border-coal bg-suit-red px-3 py-0.5 text-2xl leading-none text-cream"
                      >
                        +{d.delta}
                        <DrinkGlyph soft={texts.soft} className="h-5 w-5" />
                      </motion.span>
                    ))}
                </AnimatePresence>
                <span className="w-5 shrink-0 text-center tabular-nums" style={{ fontSize: `${digitRem * 0.85}rem` }}>{i + 1}</span>
                <TvPbPawn player={p} size={pawnRem} active={isTurn} />
                <span className="min-w-0 flex-1 truncate py-[0.08em]" style={{ fontSize: `${nameRem}rem` }}>{p.name}</span>
                <span className="shrink-0 text-right tabular-nums" style={{ width: `${squareCol}rem`, fontSize: `${digitRem * 0.85}rem` }}>{p.position + 1}</span>
                <span className={cn('shrink-0 text-right tabular-nums', !isTurn && 'text-pop')} style={{ width: `${drinksCol}rem`, fontSize: `${digitRem}rem` }}>
                  <span aria-hidden>{p.drinks}</span>
                  <span className="sr-only">{texts.t('game.drinksShort', { count: p.drinks })}</span>
                </span>
              </li>
            )
          })}
          {hidden > 0 && (
            <li className="flex items-center justify-center text-2xl" style={{ height: `${height}rem` }}>+{hidden}</li>
          )}
        </ol>
      </div>
    </aside>
  )
}
