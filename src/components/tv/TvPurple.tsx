"use client"

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import { Beer, Check } from 'lucide-react'
import type { TvRoomDto } from '@/lib/online-room'
import type { PurpleSyncedState, SerializedCard } from '@/lib/online-game-state'
import { cn } from '@/lib/utils'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { TvNotice, TvRematch, tvFit } from './tv-shared'

/**
 * Purple sur grand écran. La vue spectateur porte le paquet entier (ordre
 * compris) : seul son NOMBRE de cartes s'affiche, jamais son contenu. Les
 * cartes tirées apparaissent quand l'état les publie, comme sur les
 * téléphones ; le retournement ne fait que les montrer un peu plus tard.
 */

/** Même seuil que le téléphone : avertissement 1 min avant l'expulsion AFK. */
const AFK_WARN_AFTER_MS = ONLINE_REPLACE_GRACE_MS - 60_000

type BetType = 'rouge' | 'double-rouge' | 'noir' | 'double-noir' | 'purple' | 'double-purple'

/** `glyph` : un paquet de mini-cartes par paire tirée, comme sur les boutons du téléphone. */
const BET_META: Record<BetType, { gulps: number; labelKey: string; glyph: readonly string[] }> = {
  'rouge':         { gulps: 1, labelKey: 'rouge',        glyph: ['♥'] },
  'double-rouge':  { gulps: 2, labelKey: 'doubleRouge',  glyph: ['♥♥'] },
  'noir':          { gulps: 1, labelKey: 'noir',         glyph: ['♠'] },
  'double-noir':   { gulps: 2, labelKey: 'doubleNoir',   glyph: ['♠♠'] },
  'purple':        { gulps: 2, labelKey: 'purple',       glyph: ['♥♠'] },
  'double-purple': { gulps: 4, labelKey: 'doublePurple', glyph: ['♥♠', '♥♠'] },
}

const BET_TILE: Record<BetType, string> = {
  'rouge':         'bg-suit-red text-cream',
  'double-rouge':  'bg-suit-red text-cream',
  'noir':          'bg-coal text-cream',
  'double-noir':   'bg-coal text-cream',
  'purple':        'bg-violet-500 text-cream',
  'double-purple': 'bg-violet-500 text-cream',
}

/** Simples en haut, doubles en dessous : chaque pari au-dessus de son double. */
const BET_TYPES: BetType[] = ['rouge', 'noir', 'purple', 'double-rouge', 'double-noir', 'double-purple']

/** Rangées de la liste des joueurs : 4,25 rem au plus, serrées à huit par colonne. */
const ROW_REM = 4.25

function betMeta(bet: string | null) {
  return bet && bet in BET_META ? BET_META[bet as BetType] : null
}

function TvCard({ card, size }: { card: SerializedCard; size: 'lg' | 'md' | 'sm' }) {
  const ink = card.color === 'red' ? 'text-suit-red' : 'text-coal'
  return (
    <div
      className={cn(
        'flex shrink-0 flex-col items-center justify-center border-coal bg-carton',
        size === 'lg'
          ? 'h-[12rem] w-[8rem] rounded-[1.25rem] border-[0.1875rem]'
          : size === 'md'
            ? 'h-[10.5rem] w-[6.5rem] rounded-[1.25rem] border-[0.1875rem]'
            : 'h-[4.5rem] w-[3.25rem] rounded-xl border-[0.125rem]'
      )}
    >
      <span className={cn('font-poster', size === 'lg' ? 'text-[6rem]' : size === 'md' ? 'text-[5rem]' : 'text-[2.25rem]', 'leading-[0.9]', ink)}>{card.value}</span>
      <span className={cn(size === 'lg' ? 'text-[3.5rem]' : size === 'md' ? 'text-[3rem]' : 'text-2xl', 'leading-none', ink)}>{card.suit}</span>
    </div>
  )
}

function BetGlyph({ glyph }: { glyph: readonly string[] }) {
  return (
    <span aria-hidden className="flex items-center justify-center gap-2.5">
      {glyph.map((suits, g) => (
        <span key={g} className="flex items-center">
          {[...suits].map((suit, i) => (
            <span
              key={i}
              className={cn(
                'flex h-12 w-9 items-center justify-center rounded-lg border-[0.125rem] border-coal bg-carton text-2xl leading-none',
                suit === '♥' ? 'text-suit-red' : 'text-coal',
                suits.length > 1 && (i === 0 ? '-rotate-6' : 'rotate-6'),
                i > 0 && (suits === '♥♠' ? '-ml-2.5' : '-ml-6')
              )}
            >
              {suit}
            </span>
          ))}
        </span>
      ))}
    </span>
  )
}

/** Un pari, aux couleurs de son bouton : mini-cartes, nom, gorgées ajoutées au compteur. */
function BetTile({ bet, className }: { bet: BetType; className?: string }) {
  const t = useTranslations('games.purple')
  const tCommon = useTranslations('common')
  const meta = BET_META[bet]
  return (
    <div
      className={cn(
        'flex min-h-0 min-w-0 flex-col items-center justify-center gap-1.5 rounded-2xl border-[0.1875rem] border-coal px-3 py-2 text-center',
        BET_TILE[bet],
        className
      )}
    >
      <BetGlyph glyph={meta.glyph} />
      <span className="max-w-full text-balance font-poster text-[2.25rem] leading-[0.95]">{t(`bets.${meta.labelKey}` as 'bets.rouge')}</span>
      <span className="text-xl font-bold leading-tight tabular-nums">{tCommon('sipsCount', { count: meta.gulps })}</span>
    </div>
  )
}

export function TvPurple({ room, state }: { room: TvRoomDto; state: PurpleSyncedState }) {
  const t = useTranslations('games.purple')
  const reduced = useReducedMotion()

  // Même détection que le téléphone : le serveur reboucle le paquet épuisé,
  // le nombre de cartes restantes REMONTE.
  const deckLen = Array.isArray(state.deck) ? state.deck.length : null
  // La détection n'émet qu'un jeton : la minuterie vit dans son propre effet,
  // sinon un nouveau tirage dans les 4 s l'annulait et le flash restait affiché.
  const prevDeckLenRef = useRef<number | null>(null)
  const [flashKey, setFlashKey] = useState(0)
  useEffect(() => {
    if (deckLen === null) return
    const prev = prevDeckLenRef.current
    prevDeckLenRef.current = deckLen
    if (prev !== null && deckLen > prev) setFlashKey((k) => k + 1)
  }, [deckLen])
  const [newDeckFlash, setNewDeckFlash] = useState(false)
  useEffect(() => {
    if (flashKey === 0) return
    setNewDeckFlash(true)
    const timer = setTimeout(() => setNewDeckFlash(false), 4000)
    return () => clearTimeout(timer)
  }, [flashKey])

  // Avertissement AFK public des téléphones, recalculé ici sans réseau : même
  // départ (chaque nouvelle version d'état) et mêmes conditions qu'afkWatchable.
  const afkTarget = state.phase !== 'finished' ? state.players[state.currentPlayer] : undefined
  const afkWatchable = Boolean(
    afkTarget &&
      !afkTarget.isBot &&
      !afkTarget.leftAt &&
      state.players.some((p) => !p.isBot && !p.leftAt && p.id !== afkTarget.id)
  )
  const [afkEndsAt, setAfkEndsAt] = useState<number | null>(null)
  useEffect(() => {
    setAfkEndsAt(null)
    if (!afkWatchable) return
    const turnStartedAt = Date.now()
    const timer = setTimeout(() => setAfkEndsAt(turnStartedAt + ONLINE_REPLACE_GRACE_MS), AFK_WARN_AFTER_MS)
    return () => clearTimeout(timer)
  }, [room.stateVersion, afkWatchable])

  const iconOf = (userId: string) => {
    const player = state.players.find((p) => p.id === userId)
    if (player?.isBot) return botAvatarFromName(player.name)
    return room.members.find((m) => m.userId === userId)?.preferences?.icon ?? '👤'
  }
  const sipsOf = (userId: string) => state.gameResults?.[userId] ?? 0

  if (state.phase === 'finished') {
    const ranking = [...state.players].sort((a, b) => sipsOf(b.id) - sipsOf(a.id))
    const n = ranking.length
    const cols = n <= 6 ? 1 : n <= 12 ? 2 : 3
    const perCol = Math.ceil(n / cols)
    const nameRem = tvFit(ranking.map((p) => p.name), cols === 1 ? 30 : cols === 2 ? 24 : 13.5, cols === 1 ? 3 : 2.5, 1.5)
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-8 py-4">
        <div className="shrink-0 text-center">
          <h2 className="font-poster text-[6rem] leading-[0.95]">{t('online.finishedTitle')}</h2>
          <p className="text-3xl font-bold text-pop">{t('online.totalCards', { count: state.totalCardsDrawn ?? 0 })}</p>
        </div>
        <section className={cn('shrink-0 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-7 pb-2 pt-4', cols === 1 ? 'w-[48rem]' : 'w-full')}>
          <h3 className="pb-1 font-poster text-[2.25rem] leading-none text-pop">{t('tallyTitle')}</h3>
          <ul
            className="grid grid-flow-col gap-x-10"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${perCol}, auto)` }}
          >
            {ranking.map((p, i) => (
              <li
                key={p.id}
                className={cn(
                  'flex min-w-0 items-center gap-3 font-poster leading-none',
                  cols === 1 ? 'h-16' : 'h-14',
                  i % perCol > 0 && 'border-t-[0.125rem] border-dashed border-line/40'
                )}
              >
                <span className="flex w-10 shrink-0 justify-center text-3xl" aria-hidden><PlayerAvatarGlyph value={iconOf(p.id)} /></span>
                <span className="min-w-0 flex-1 truncate py-[0.08em]" style={{ fontSize: `${nameRem}rem` }}>{p.name}</span>
                <span className="flex shrink-0 items-center gap-2 text-[2.5rem] tabular-nums text-pop">
                  {sipsOf(p.id)}
                  <Beer aria-hidden className="h-7 w-7" strokeWidth={2.4} />
                </span>
              </li>
            ))}
          </ul>
        </section>
        <TvRematch room={room} votes={state.rematchVotes} />
      </div>
    )
  }

  const currentIdx = state.currentPlayer
  const currentActor = state.players[currentIdx]
  const leftPlayer = state.players.find((p) => !p.isBot && p.leftAt)
  const drawn = state.drawnCards ?? []
  const history = state.cardHistory ?? []
  const lastBet = betMeta(state.lastBet)
  const mustDrink = t('mustDrink', { name: currentActor?.name ?? '', count: state.amountToDrink })
  const correct = t('correct', { count: lastBet?.gulps ?? 0 })

  const n = state.players.length
  const twoCols = n > 8
  const rows = twoCols ? Math.ceil(n / 2) : n
  const asideRem = twoCols ? 30 : 25
  const listRem = tvFit(state.players.map((p) => p.name), twoCols ? 7.8 : 15.5, twoCols ? 2.25 : 2.75, 1.5)
  // Un message de table prend la place du titre des paris, ou celle des dernières cartes quand le tapis est posé.
  const notices = [
    leftPlayer?.leftAt ? (
      <TvNotice key="left" className="self-center">
        <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
          {({ seconds }) => t('online.waitingReturn', { name: leftPlayer.name, seconds })}
        </PhaseCountdown>
      </TvNotice>
    ) : null,
    afkEndsAt !== null && afkTarget ? (
      <TvNotice key="afk" className="self-center">
        <PhaseCountdown endsAt={afkEndsAt}>
          {({ seconds }) => t('online.afkWarning', { name: afkTarget.name, seconds })}
        </PhaseCountdown>
      </TvNotice>
    ) : null,
  ].filter((notice) => notice !== null)

  return (
    <div className="flex min-h-0 flex-1 gap-6 px-6 pb-5 pt-3">
      <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-5">
        {currentActor && (
          <div className="flex shrink-0 items-center gap-5">
            <span className="shrink-0 text-[4.5rem] leading-none" aria-hidden><PlayerAvatarGlyph value={iconOf(currentActor.id)} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-2xl font-bold leading-none text-pop">{t('yourTurn')}</p>
              <p
                className="truncate font-poster leading-[1.1]"
                style={{ fontSize: `${tvFit(currentActor.name, 80 - asideRem - 33, 5.5, 2.5)}rem` }}
              >
                {currentActor.name}
              </p>
            </div>
            <div className="relative flex w-[18.5rem] shrink-0 items-center gap-4 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-5 pb-2.5 pt-3.5">
              <p className="shrink-0 font-poster text-[6rem] leading-[0.8] tabular-nums text-pop">{state.drinkCounter}</p>
              <div className="min-w-0 text-xl leading-tight">
                <p className="text-balance font-bold">{t('potUnit', { count: state.drinkCounter })}</p>
                {deckLen !== null && <p className="mt-1 text-balance font-medium">{t('cardsLeft', { count: deckLen })}</p>}
              </div>
              {/* À cheval sur le bord bas, dans l'écart : le flash ne décale ni le nom ni le jeu. */}
              {newDeckFlash && (
                <p className="absolute left-1/2 top-full z-10 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border-[0.1875rem] border-coal bg-gold px-4 text-xl font-bold text-coal">
                  {t('newDeck')}
                </p>
              )}
            </div>
          </div>
        )}

        {notices}

        {drawn.length > 0 ? (
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            <div className="on-felt flex min-h-0 flex-1 items-center justify-center gap-7 overflow-hidden rounded-[1.75rem] border-[0.1875rem] border-coal bg-felt px-6 text-cream">
              {lastBet && state.lastBet && <BetTile bet={state.lastBet as BetType} className="h-[12rem] w-[10.5rem] shrink-0" />}
              <div className={cn('flex', drawn.length > 2 ? 'gap-2.5' : 'gap-4')}>
                {drawn.map((card, i) => (
                  <motion.div
                    key={`${state.totalCardsDrawn}-${i}`}
                    initial={reduced ? false : { rotateY: 90, opacity: 0 }}
                    animate={{ rotateY: 0, opacity: 1 }}
                    transition={{ duration: 0.3, delay: reduced ? 0 : i * 0.12 }}
                  >
                    <TvCard card={card} size={drawn.length > 2 ? 'md' : 'lg'} />
                  </motion.div>
                ))}
              </div>
            </div>
            {/* Le verdict attend que la dernière carte soit retournée à l'écran. */}
            <motion.div
              key={`verdict-${state.totalCardsDrawn}`}
              className="shrink-0"
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2, delay: reduced ? 0 : (drawn.length - 1) * 0.12 + 0.3 }}
            >
              {state.pendingReveal ? (
                <div className="rounded-[1.75rem] border-[0.1875rem] border-coal bg-suit-red px-6 pb-3 pt-2 text-center text-cream">
                  <p className="text-2xl font-bold">{t('wrongCombo')}</p>
                  <p className="text-balance font-poster leading-[0.95]" style={{ fontSize: `${tvFit(mustDrink, 80 - asideRem - 9, 4.25, 2)}rem` }}>{mustDrink}</p>
                </div>
              ) : state.isCorrect === true && state.canContinue ? (
                <div className="rounded-[1.75rem] border-[0.1875rem] border-coal bg-emerald-700 px-6 pb-3 pt-2.5 text-center text-cream">
                  <p className="flex items-center justify-center gap-3 font-poster leading-[0.95]" style={{ fontSize: `${tvFit(correct, 80 - asideRem - 13, 3.5, 2)}rem` }}>
                    <Check aria-hidden className="h-[0.8em] w-[0.8em] shrink-0" strokeWidth={4} />
                    {correct}
                  </p>
                  <p className="mt-1 text-2xl font-bold">{t('online.phaseDecision')}</p>
                </div>
              ) : null}
            </motion.div>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-4">
            {notices.length === 0 && (
              <p className="shrink-0 text-center font-poster text-[3.5rem] leading-none">{t('online.phaseBet')}</p>
            )}
            <div className="grid max-h-[24rem] min-h-0 flex-1 grid-cols-3 grid-rows-2 gap-3">
              {BET_TYPES.map((bet) => <BetTile key={bet} bet={bet} />)}
            </div>
          </div>
        )}

        {history.length > 0 && (notices.length === 0 || drawn.length === 0) && (
          <div className="flex shrink-0 items-center gap-4">
            <p className="shrink-0 text-xl font-bold">{t('lastCards')}</p>
            <div className="flex min-w-0 gap-2.5 overflow-hidden">
              {history.map((card, i) => <TvCard key={i} card={card} size="sm" />)}
            </div>
          </div>
        )}
      </section>

      <section
        className="mt-3 flex shrink-0 flex-col self-center rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-3 pb-2 pt-3.5"
        style={{ width: `${asideRem}rem` }}
      >
        <h2 className="px-2 pb-2 font-poster text-[2.25rem] leading-none text-pop">{t('tallyTitle')}</h2>
        <ul
          className={cn('grid grid-flow-col gap-x-3', twoCols ? 'grid-cols-2' : 'grid-cols-1')}
          style={{ gridTemplateRows: `repeat(${rows}, ${Math.min(ROW_REM, 31 / rows)}rem)` }}
        >
          {state.players.map((p, i) => {
            const active = p.id === currentActor?.id
            return (
              <li
                key={p.id}
                className={cn(
                  'flex min-w-0 items-center gap-2 px-2 font-poster leading-none',
                  active
                    ? 'rounded-xl bg-gold text-coal'
                    : i % rows > 0 && i - 1 !== currentIdx && 'border-t-[0.125rem] border-dashed border-line/40',
                  p.leftAt && !active && 'text-ink/60'
                )}
              >
                <span className="flex w-8 shrink-0 justify-center text-[1.75rem]" aria-hidden><PlayerAvatarGlyph value={iconOf(p.id)} /></span>
                <span className="min-w-0 flex-1 truncate py-[0.08em]" style={{ fontSize: `${listRem}rem` }}>{p.name}</span>
                <span className="shrink-0 text-[2.25rem] tabular-nums">{sipsOf(p.id)}</span>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
