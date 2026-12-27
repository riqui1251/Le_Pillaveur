"use client"

import { useFormatter, useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import { Beer, Check, Gift, Hourglass, Zap } from 'lucide-react'
import type { TvRoomDto } from '@/lib/online-room'
import type { Game1220SyncedState } from '@/lib/online-game-state'
import type { Band1220 } from '@/lib/game-1220'
import { GAME_1220_SETUP_MS } from '@/lib/1220/engine'
import { cn } from '@/lib/utils'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { TvClock, TvNotice, TvRematch, tvFit, tvFitBox, tvMinutes } from './tv-shared'

/**
 * 1220 sur grand écran : jeu de paris simultané, sans tour. La vue spectateur
 * porte aussi les brouillons de la mise en place, que les téléphones ne
 * montrent qu'à leur auteur : la TV n'affiche que qui est prêt. En jeu, les
 * paris verrouillés et le dernier lancer sont publics (le téléphone les
 * affiche sans mise en scène, la TV aussi).
 */

type Game1220TvState = Game1220SyncedState & { phaseEndsAt?: number | null }

type Config = NonNullable<Game1220SyncedState['configs']>[number]
type RollResult = NonNullable<Game1220SyncedState['lastRoll']>['results'][number]

/** Gabarit selon le nombre de joueurs : 16 au plus doivent tenir sur la toile 80×39 rem. */
function playTier(n: number) {
  if (n <= 4) {
    return {
      cols: n === 3 ? 3 : 2,
      card: 'gap-5 px-7 py-5',
      glyph: 'text-[3.25rem]',
      name: 3.5,
      nameWidth: n === 3 ? 17 : 29,
      chip: 'gap-2 px-2.5 pb-1 pt-1.5',
      chipRow: 'gap-1.5 -ml-2.5',
      // Ce que les mots et les chiffres se partagent sur la ligne, icônes et marges retirées.
      chipMax: 2.75,
      chipWidth: n === 3 ? 10.8 : 22,
      icon: n === 3 ? 'h-7 w-7' : 'h-8 w-8',
      result: 'px-4 pb-1.5 pt-2 text-[2.75rem]',
      inlineResult: false,
      die: 10,
      total: 'text-[12rem]',
    }
  }
  if (n <= 9) {
    return {
      cols: 3,
      card: 'gap-2 px-4 py-2',
      glyph: 'text-[2rem]',
      name: 2.25,
      nameWidth: 12.5,
      chip: 'gap-1.5 px-2 pb-0.5 pt-1',
      chipRow: 'gap-1 -ml-2',
      chipMax: 2,
      chipWidth: 13.4,
      icon: 'h-6 w-6',
      result: 'px-2.5 pb-0.5 pt-1 text-[1.875rem]',
      inlineResult: true,
      die: 7,
      total: 'text-[8.5rem]',
    }
  }
  return {
    cols: 4,
    card: 'gap-1.5 px-2.5 py-1',
    glyph: 'text-[1.75rem]',
    name: 1.875,
    nameWidth: 8.3,
    chip: 'gap-0.5 px-1 pt-0.5',
    chipRow: 'gap-0.5 -ml-1',
    chipMax: 1.75,
    chipWidth: 10.7,
    icon: 'h-5 w-5',
    result: 'px-1.5 pt-0.5 text-[1.75rem]',
    inlineResult: true,
    die: 6,
    total: 'text-[7rem]',
  }
}

function setupTier(n: number) {
  if (n <= 4) return { cols: n === 3 ? 3 : 2, pill: 'h-[6rem] gap-5 px-6', name: 3.25, nameWidth: n === 3 ? 13 : 25, icon: 'h-10 w-10' }
  if (n <= 9) return { cols: 3, pill: 'h-[5rem] gap-4 px-5', name: 2.5, nameWidth: 15.5, icon: 'h-8 w-8' }
  return { cols: 4, pill: 'h-[4.25rem] gap-3 px-4', name: 2, nameWidth: 10.4, icon: 'h-7 w-7' }
}

function bandOf(total: number): Band1220 | null {
  if (total >= 2 && total <= 10) return '2-10'
  if (total >= 11 && total <= 20) return '11-20'
  if (total >= 21 && total <= 30) return '21-30'
  return null
}

const PENTAGON = Array.from({ length: 5 }, (_, i) => {
  const a = (Math.PI * 2 * i) / 5 - Math.PI / 2
  return `${50 + 47 * Math.cos(a)},${52 + 47 * Math.sin(a)}`
}).join(' ')
const DIE_LETTERS = { fontFamily: 'var(--font-poster)' }

/** Les dés des téléphones (games/1220/components/dice) : D12 en pentagone jaune, D20 en triangle de la couleur d'action. */
function Die({ sides, value, rem }: { sides: 12 | 20; value: number; rem: number }) {
  return (
    <svg viewBox="0 0 100 96" style={{ width: `${rem}rem`, height: `${rem * 0.96}rem` }} className="shrink-0">
      {sides === 12 ? (
        <polygon points={PENTAGON} fill="var(--gold)" stroke="var(--coal)" strokeWidth="3" strokeLinejoin="round" />
      ) : (
        <polygon points="50,4 97,91 3,91" fill="var(--action)" stroke="var(--coal)" strokeWidth="3" strokeLinejoin="round" />
      )}
      <text
        x="50"
        y={sides === 12 ? 56 : 65}
        dominantBaseline="central"
        textAnchor="middle"
        fontSize={sides === 12 ? 50 : 42}
        style={DIE_LETTERS}
        fill={sides === 12 ? 'var(--coal)' : 'var(--cream)'}
      >
        {value}
      </text>
    </svg>
  )
}

export function TvGame1220({ room, state }: { room: TvRoomDto; state: Game1220TvState }) {
  const t = useTranslations('games.1220')
  const tTv = useTranslations('tv')
  const format = useFormatter()
  const reduced = useReducedMotion()

  const iconOf = (userId: string) => {
    const player = state.players.find((p) => p.id === userId)
    if (player?.isBot) return botAvatarFromName(player.name)
    return room.members.find((m) => m.userId === userId)?.preferences?.icon ?? '👤'
  }
  const parityLabel = (even: boolean) => (even ? t('pair') : t('impair'))
  const lastRoll = state.lastRoll

  if (state.phase === 'finished') {
    const total = lastRoll ? lastRoll.d12 + lastRoll.d20 : null
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-8 px-8 py-5 text-center">
        <h2 className="text-balance font-poster leading-[0.85]" style={{ fontSize: `${tvFit(t('online.finishedTitle'), 72, 9, 5)}rem` }}>
          {t('online.finishedTitle')}
        </h2>
        <p className="font-poster text-[3.5rem] leading-none text-pop">{t('online.totalRolls', { count: state.history.length })}</p>
        {lastRoll && total !== null && (
          <div className="flex items-center gap-5 font-poster text-[4rem] leading-none tabular-nums">
            <Die sides={12} value={lastRoll.d12} rem={9} />
            <span>+</span>
            <Die sides={20} value={lastRoll.d20} rem={9} />
            <span>=</span>
            <span className="text-[9rem] leading-[0.8]">{total}</span>
          </div>
        )}
        <TvRematch room={room} votes={state.rematchVotes} />
      </div>
    )
  }

  if (state.phase === 'setup') {
    const tier = setupTier(state.players.length)
    const readyCount = state.players.filter((p) => state.setupReady.includes(p.id)).length
    const endsAt = state.phaseEndsAt ?? null
    const nameRem = tvFit(state.players.map((p) => p.name), tier.nameWidth, tier.name, 1.5)
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 pb-5 pt-3">
        <div className="flex shrink-0 items-center gap-5">
          <span className="shrink-0 font-poster text-[3rem] leading-none">{t('online.phaseSetup')}</span>
          <TvClock endsAt={endsAt} totalMs={GAME_1220_SETUP_MS} dangerMs={30_000} format={tvMinutes} />
          <span className="flex shrink-0 items-center gap-2 font-poster text-[2.5rem] leading-none tabular-nums text-emerald-600">
            <Check aria-hidden className="h-8 w-8" strokeWidth={4} />
            {readyCount}/{state.players.length}
          </span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col justify-center gap-8">
          <div className="text-center">
            <p
              className="text-balance font-poster leading-[0.95]"
              style={{ fontSize: `${tvFitBox(t('online.waitingSetup'), 74, 9, 5.5, 3, 0.95)}rem` }}
            >
              {t('online.waitingSetup')}
            </p>
            {endsAt !== null && <p className="mt-3 text-balance text-2xl font-semibold">{t('online.deadlineHint')}</p>}
          </div>
          <ul className="grid w-full gap-3" style={{ gridTemplateColumns: `repeat(${tier.cols}, minmax(0, 1fr))` }}>
            {state.players.map((p) => {
              const ready = state.setupReady.includes(p.id)
              return (
                <li
                  key={p.id}
                  className={cn(
                    'flex min-w-0 items-center rounded-2xl border-[0.1875rem]',
                    tier.pill,
                    ready ? 'border-coal bg-gold text-coal' : 'border-line bg-sheet'
                  )}
                >
                  <span className="w-[1.3em] shrink-0 text-center leading-none" style={{ fontSize: `${tier.name}rem` }} aria-hidden>
                    <PlayerAvatarGlyph value={iconOf(p.id)} />
                  </span>
                  <span className="min-w-0 flex-1 truncate font-poster leading-[1.15]" style={{ fontSize: `${nameRem}rem` }}>{p.name}</span>
                  {ready ? (
                    <Check aria-label={tTv('ready')} className={cn('shrink-0', tier.icon)} strokeWidth={4} />
                  ) : (
                    <Hourglass aria-label={tTv('notReady')} className={cn('shrink-0', tier.icon)} strokeWidth={2.4} />
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    )
  }

  const configs = state.configs ?? []
  const tier = playTier(configs.length)
  const rows = Math.max(1, Math.ceil(configs.length / tier.cols))
  const total = lastRoll ? lastRoll.d12 + lastRoll.d20 : null
  const totalBand = total !== null ? bandOf(total) : null
  // Trois lancers précédents : au-delà, le bandeau grandit et serre la grille des 16 joueurs.
  const previous = state.history.slice(1, 4)
  const leftPlayer = state.players.find((p) => !p.isBot && p.leftAt)
  // Les quatre paris d'une carte sur une ligne, dans la langue de la salle.
  const widest = [t('pair'), t('impair')].map((p) => `${p}${t('bands.21-30')}2828`)
  const chipRem = tvFit(widest, tier.chipWidth, tier.chipMax)

  // Carte serrée : dans les langues au verbe long (« Reparte 1 »), le verdict mangeait le nom.
  const longVerbs = [t('verdict.drink', { count: 1 }), t('verdict.give', { count: 1 })].some((label) => label.length > 8)

  /** Nom seul à rétrécir quand il est long : à seize, le corps du plus long serait trop petit pour tous. */
  const nameRem = (cfg: Config, badges: number) =>
    tvFit(cfg.name, tier.nameWidth - (tier.inlineResult && badges > 1 ? 1 : 0), tier.name, 1.25)

  const resultBadges = (r: RollResult | undefined) => {
    if (!r || (r.drinkSips === 0 && r.giveReasons.length === 0)) return null
    const short = tier.inlineResult && (longVerbs || (r.drinkSips > 0 && r.giveReasons.length > 0))
    const badge = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border-[0.1875rem] border-coal leading-none text-cream'
    return (
      <div className="flex shrink-0 items-center gap-1.5 font-poster">
        {r.drinkSips > 0 && (
          <span className={cn(badge, 'bg-suit-red', tier.result, 'leading-none')}>
            {/* Deux verdicts ou un verbe long sur une carte serrée : la chope et le cadeau remplacent « Boit » et « Donne ». */}
            {short ? (
              <>
                <Beer aria-label={tTv('drinkVerb')} className={cn('shrink-0', tier.icon)} strokeWidth={2.6} />
                {format.number(r.drinkSips)}
              </>
            ) : (
              t('verdict.drink', { count: r.drinkSips })
            )}
          </span>
        )}
        {r.giveReasons.length > 0 && (
          <span className={cn(badge, 'bg-emerald-600', tier.result, 'leading-none')}>
            {short ? (
              <>
                <Gift aria-label={tTv('giveVerb')} className={cn('shrink-0', tier.icon)} strokeWidth={2.6} />
                {format.number(r.giveEffective)}
              </>
            ) : (
              t('verdict.give', { count: r.giveEffective })
            )}
          </span>
        )}
      </div>
    )
  }

  const card = (cfg: Config) => {
    const r = lastRoll?.results.find((x) => x.playerId === cfg.playerId)
    const reasons = r?.giveReasons ?? []
    const partial = r?.partialNumbers ?? []
    const drinks = Boolean(r && r.drinkSips > 0)
    // Chiffre sorti sur un seul dé : l'éclair des téléphones remplace l'icône (la
    // couleur garde le sens), quatre paris doivent tenir sur une ligne.
    const chip = (hit: boolean, base: string, on: string, Icon: typeof Beer | null, label: string | number, isPartial = false) => {
      const Mark = isPartial ? Zap : Icon
      return (
        <span
          className={cn(
            'inline-flex items-center whitespace-nowrap rounded-lg border-[0.125rem] font-poster leading-none',
            tier.chip,
            hit ? cn('border-coal', on) : cn(isPartial ? 'border-dashed border-line' : 'border-transparent', base)
          )}
          style={{ fontSize: `${chipRem}rem` }}
        >
          {Mark && <Mark aria-hidden className={cn('shrink-0', tier.icon)} strokeWidth={2.6} />}
          <span className="tabular-nums">{label}</span>
        </span>
      )
    }
    return (
      <li
        key={cfg.playerId}
        className={cn(
          'flex min-h-0 min-w-0 flex-col justify-center overflow-hidden rounded-2xl border-[0.1875rem] border-line bg-sheet',
          tier.card
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className={cn('w-[1.25em] shrink-0 text-center', tier.glyph, 'leading-none')} aria-hidden>
            <PlayerAvatarGlyph value={iconOf(cfg.playerId)} />
          </span>
          <span className="min-w-0 flex-1 truncate font-poster leading-[1.15]" style={{ fontSize: `${nameRem(cfg, Number(drinks) + Number(reasons.length > 0))}rem` }}>{cfg.name}</span>
          {tier.inlineResult && resultBadges(r)}
        </div>
        <div className={cn('flex min-w-0 items-center', tier.chipRow)}>
          {chip(reasons.includes('parity'), '', 'bg-emerald-600 text-cream', null, parityLabel(cfg.parity === 'pair'))}
          {chip(reasons.includes('band'), '', 'bg-emerald-600 text-cream', null, t(`bands.${cfg.band}`))}
          {chip(drinks, 'text-red-300', 'bg-suit-red text-cream', Beer, cfg.drinkNumber, partial.includes(cfg.drinkNumber))}
          {chip(
            reasons.includes('giveNum'),
            'text-emerald-600',
            'bg-emerald-600 text-cream',
            Gift,
            cfg.giveNumber,
            partial.includes(cfg.giveNumber)
          )}
        </div>
        {!tier.inlineResult && resultBadges(r)}
      </li>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-6 pb-5 pt-3">
      <div className="flex shrink-0 items-center gap-8" style={{ minHeight: `${tier.die}rem` }}>
        {lastRoll && total !== null ? (
          <motion.div
            // Le moteur garde 15 lancers : passé ce cap, la longueur ne bouge plus, le contenu si.
            key={state.history.map((h) => `${h.d12}-${h.d20}`).join('|')}
            initial={reduced ? false : { opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
            className="flex shrink-0 items-center gap-4 font-poster text-[3.5rem] leading-none tabular-nums"
          >
            <Die sides={12} value={lastRoll.d12} rem={tier.die} />
            <span>+</span>
            <Die sides={20} value={lastRoll.d20} rem={tier.die} />
            <span>=</span>
            <span className={cn(tier.total, 'leading-[0.8] text-pop')}>{total}</span>
            <span className="ml-1 flex flex-col gap-1.5 text-[2.5rem] leading-none">
              <span>{parityLabel(total % 2 === 0)}</span>
              {totalBand && <span>{t(`bands.${totalBand}`)}</span>}
            </span>
          </motion.div>
        ) : (
          <p className="min-w-0 text-balance font-poster text-[4.5rem] leading-[0.95]">{t('online.anyoneRolls')}</p>
        )}

        {previous.length > 0 && (
          <div className="ml-auto min-w-0 self-end text-right">
            <p className="text-xl font-bold text-pop">{t('history', { count: state.history.length - 1 })}</p>
            <ul className="mt-1 flex justify-end gap-5">
              {previous.map((h, i) => (
                <li key={state.history.length - 1 - i} className="flex items-baseline gap-2 whitespace-nowrap tabular-nums">
                  <span className="text-xl font-semibold">{h.d12} + {h.d20} =</span>
                  <span className="font-poster text-[2.25rem] leading-none">{h.d12 + h.d20}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {leftPlayer?.leftAt && (
        <TvNotice className="self-center">
          <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
            {({ seconds }) => t('online.waitingReturn', { name: leftPlayer.name, seconds })}
          </PhaseCountdown>
        </TvNotice>
      )}

      <ul
        className="grid min-h-0 flex-1 content-center gap-2.5"
        style={{
          gridTemplateColumns: `repeat(${tier.cols}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${rows}, minmax(0, ${configs.length <= 4 ? 17 : 11}rem))`,
        }}
      >
        {configs.map(card)}
      </ul>
    </div>
  )
}
