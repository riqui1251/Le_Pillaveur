"use client"

import { Beer, Dices } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import type { MenteurClientView } from '@/lib/menteur/engine'
import { menteurRevealReactions } from '@/lib/menteur/reveal-reactions'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { CssDie } from '@/components/games/CssDie'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { TV_FEED_SIZE, genreOf, genreOfId, playerIcon, speechFeedItems } from '@/components/online/bot-speech/bot-speech-feed'
import { BID_LADDER_TV, BidLadder, type LadderBid } from '@/components/online/menteur/BidLadder'
import { MenteurSpeechFeed } from '@/components/online/menteur/MenteurSpeechFeed'
import { cn } from '@/lib/utils'
import { TvPodium } from './TvPodium'
import { TvNotice, TvPill, tvFit, tvFitBox } from './tv-shared'

/**
 * LE MENTEUR sur grand écran, dessiné pour la toile 80 × 39 rem : l'enchère
 * en cours en géant, l'échelle de la manche, les paroles des bots à côté, les
 * gobelets en bandeau (comptes de dés seulement : la vue spectateur n'ouvre
 * aucun gobelet hors révélation). À la révélation, qui perd en grand, les dés
 * levés à gauche, l'échelle et les réactions à droite. Les téléphones restent
 * les mains.
 */

/** Côté des dés en rem : chaque taille nommée de CssDie garde des points en px. */
const BID_DIE_REM = 9
const LADDER_DIE_REM = 2
const VERDICT_DIE_REM = 2.5
const REVEAL_DIE_REM = 2.25

/**
 * Le fil ne défile pas sur la TV : s'il dépasse sa colonne, il est calé en
 * bas et rogné en haut, les dernières bulles restent lisibles. Rogner le fil
 * plutôt que l'en-tête des paroles (les variantes de phrase suivent la
 * position de la bulle : le couper en amont changerait les phrases).
 */
const FEED_CLIP = 'flex min-h-0 shrink flex-col justify-end overflow-hidden'

/**
 * Largeurs estimées (rem) des puces de l'échelle TV : avatar, quantité, « × »,
 * dé, marges ; la marque « sans un seul » en ajoute (la plus longue langue).
 */
const CHIP_BASE_REM = 8.6
const CHIP_DIGIT_REM = 0.9
const CHIP_BLUFF_REM = 9.5
const CHIP_GAP_REM = 0.75
const ELLIPSIS_REM = 1.5
/** Hauteur d'une ligne de puces, l'écart d'en dessous compris. */
const CHIP_ROW_REM = 3.6

/** Révélation : largeur utile du panneau de l'échelle, à droite des dés. */
const REVEAL_LADDER_REM = 30
/** Hauteur de la colonne de droite que l'échelle peut remplir, titre et cadre retirés. */
const REVEAL_SIDE_REM = 18
/** Ce que prennent une élimination et deux ou trois bulles. */
const ELIMINATED_REM = 5
const FEED_REM = 8.5

/**
 * Combien des DERNIÈRES enchères tiennent sur `rows` lignes de `widthRem` :
 * la toile ne défile pas, une échelle plus longue serait coupée en bas. Rend
 * undefined quand toute la chaîne tient (aucun « … »).
 */
export function tvLadderLimit(bids: readonly LadderBid[], widthRem: number, rows: number): number | undefined {
  const chip = (b: LadderBid) => CHIP_BASE_REM + CHIP_DIGIT_REM * String(b.qty).length + (b.bluff ? CHIP_BLUFF_REM : 0)
  const rowsFor = (widths: number[]) => {
    let used = 1
    let line = 0
    for (const w of widths) {
      const next = line === 0 ? w : line + CHIP_GAP_REM + w
      if (next > widthRem && line > 0) {
        used += 1
        line = w
      } else {
        line = next
      }
    }
    return used
  }
  for (let n = bids.length; n >= 1; n -= 1) {
    const widths = bids.slice(bids.length - n).map(chip)
    if (n < bids.length) widths.unshift(ELLIPSIS_REM)
    if (rowsFor(widths) <= rows) return n === bids.length ? undefined : n
  }
  return 1
}

/** Les marques « sans un seul » des enchères que la limite fait tomber de l'échelle. */
export function hiddenBluffCount(bids: readonly LadderBid[], limit: number | undefined): number {
  if (limit === undefined) return 0
  return bids.slice(0, Math.max(0, bids.length - limit)).filter((b) => b.bluff).length
}

/** Lignes d'échelle qui tiennent à la révélation, à côté des dés levés. */
export function tvRevealLadderRows({ eliminated, feed }: { eliminated: boolean; feed: boolean }): number {
  const free = REVEAL_SIDE_REM - (eliminated ? ELIMINATED_REM : 0) - (feed ? FEED_REM : 0)
  return Math.max(1, Math.floor(free / CHIP_ROW_REM))
}

export function TvMenteur({ room, state }: { room: TvRoomDto; state: MenteurClientView }) {
  const t = useTranslations('games.menteur.game')
  const { mode: ambiance } = useAmbianceMode()
  const soft = ambiance === 'soft'
  const totalDice = state.players.reduce((s, p) => s + p.diceCount, 0)
  const activeId = state.phase === 'bidding' ? state.players[state.turnIdx]?.id ?? null : null
  const activePlayer = state.players.find((p) => p.id === activeId)
  const reveal = state.lastReveal
  const bids = state.bids ?? []
  const duels = state.duels ?? []
  const lastDuel = state.phase === 'reveal' ? duels[duels.length - 1] : undefined
  const leftPlayer = state.players.find((p) => !p.isBot && p.leftAt)
  const nameOf = (id: string | null | undefined) => state.players.find((p) => p.id === id)?.name ?? '—'
  const iconOf = (p: { id: string; name: string; isBot: boolean }) => playerIcon(p, room.members)
  const revealing = state.phase === 'reveal' && Boolean(reveal)
  // Mêmes bulles que le fil (paroles de la manche + réaction à la révélation) :
  // sans aucune, la colonne du fil laisse toute la largeur à l'enchère.
  const feedCount = speechFeedItems(
    [...(state.speech ?? []), ...menteurRevealReactions(state)],
    state.round,
    null,
    TV_FEED_SIZE
  ).length
  const withFeed = feedCount > 0
  const speechFeed = <MenteurSpeechFeed view={state} iconOf={iconOf} variant="tv" />

  // ── Podium final ─────────────────────────────────────────────────────────
  if (state.phase === 'finished') {
    const ranking = [...state.players].sort((a, b) => {
      if (a.id === state.winnerId) return -1
      if (b.id === state.winnerId) return 1
      return a.lostCount - b.lostCount
    })
    return (
      <TvPodium
        room={room}
        votes={state.rematchVotes}
        title={t('victoryTitle', { name: nameOf(state.winnerId) })}
        subtitle={soft ? undefined : t('victoryDrinks')}
        rows={ranking.map((p, idx) => ({
          id: p.id,
          position: idx + 1,
          icon: <PlayerAvatarGlyph value={iconOf(p)} />,
          name: p.name,
          value: null,
          sips: p.sipsTotal,
        }))}
      />
    )
  }

  const header = (
    <div className="flex shrink-0 items-center gap-5">
      <span className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">{t('round', { n: state.round })}</span>
      <TvPill>
        <Dices aria-hidden className="h-6 w-6" strokeWidth={2.4} />
        {t('diceOnTable', { n: totalDice })}
      </TvPill>
      {leftPlayer?.leftAt ? (
        <TvNotice>
          <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
            {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
          </PhaseCountdown>
        </TvNotice>
      ) : state.palifico ? (
        <TvPill active>{state.currentBid ? t('palificoBadge', { face: state.currentBid.face }) : t('palificoBadgeOpen')}</TvPill>
      ) : (
        !revealing && <p className="ml-auto min-w-0 truncate text-xl font-semibold">{t('pillaveurHint')}</p>
      )}
    </div>
  )

  // ── Révélation : les gobelets sont levés ─────────────────────────────────
  if (revealing && reveal) {
    const matches = (d: number) => d === reveal.bid.face || (!state.palifico && reveal.bid.face !== 1 && d === 1)
    const chain = lastDuel && lastDuel.round === state.round ? lastDuel.bids : []
    const outcome =
      reveal.mode === 'calza' && reveal.loserId
        ? { lost: true, text: t(soft ? 'reveal.calzaLostSoft' : 'reveal.calzaLost', { name: nameOf(reveal.loserId), sips: reveal.sips }) }
        : reveal.mode === 'calza' && reveal.gainedId
          ? { lost: false, text: t('reveal.calzaWon', { name: nameOf(reveal.gainedId) }) }
          : reveal.mode === 'calza'
            ? { lost: false, text: t('reveal.calzaWonCapped', { name: nameOf(reveal.challengerId) }) }
            : { lost: true, text: t(soft ? 'reveal.loserSoft' : 'reveal.loser', { name: nameOf(reveal.loserId), sips: reveal.sips }) }
    const eliminated = reveal.eliminatedId
      ? t('reveal.eliminatedMsg', { name: nameOf(reveal.eliminatedId), genre: genreOfId(state.players, reveal.eliminatedId) })
      : null
    const ladderLimit = tvLadderLimit(chain, REVEAL_LADDER_REM, tvRevealLadderRows({ eliminated: Boolean(eliminated), feed: withFeed }))
    // Une échelle rognée ne doit pas effacer les bluffs démasqués que chaque téléphone montre.
    const hiddenBluffs = hiddenBluffCount(chain, ladderLimit)
    const nameRem = tvFit(state.players.map((p) => p.name), 13, 2.25, 1.5)
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 pb-5 pt-3">
        {header}
        <div className="shrink-0 text-center">
          <h2
            className={cn('text-balance font-poster leading-[0.92]', outcome.lost ? 'text-red-300' : 'text-emerald-600')}
            style={{ fontSize: `${tvFit(outcome.text, 74, 5.5, 3)}rem` }}
          >
            {outcome.text}
          </h2>
          <p className="mt-2 flex items-center justify-center gap-3 text-3xl font-bold leading-tight">
            {reveal.bidHeld
              ? t('reveal.bidHeld', { count: reveal.matchCount, qty: reveal.bid.qty })
              : t('reveal.bidFailed', { count: reveal.matchCount, qty: reveal.bid.qty })}
            <CssDie face={reveal.bid.face} rem={VERDICT_DIE_REM} />
            <span className="font-medium">{t('bidBy', { name: nameOf(reveal.bid.by) })}</span>
          </p>
        </div>

        <div className="flex min-h-0 flex-1 items-center gap-6">
          <ul className="w-[41rem] shrink-0 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-5 py-2">
            {reveal.allDice.map(({ playerId, dice }) => {
              const p = state.players.find((x) => x.id === playerId)
              return (
                <li key={playerId} className="flex h-[3.4rem] items-center gap-3 border-t-[0.125rem] border-dashed border-line/40 first:border-t-0">
                  <span aria-hidden className="w-9 shrink-0 text-center text-3xl leading-none">
                    {p && <PlayerAvatarGlyph value={iconOf(p)} />}
                  </span>
                  <span
                    className={cn('w-[13.5rem] shrink-0 truncate font-poster leading-[1.1]', playerId === reveal.loserId && 'text-red-300')}
                    style={{ fontSize: `${nameRem}rem` }}
                  >
                    {nameOf(playerId)}
                  </span>
                  <span className="flex shrink-0 gap-3">
                    {dice.map((d, i) => (
                      <span
                        key={i}
                        className={cn(
                          'flex rounded-[0.45rem]',
                          matches(d) ? 'ring-[0.1875rem] ring-gold-strong ring-offset-[0.0625rem] ring-offset-sheet' : 'opacity-30 grayscale'
                        )}
                      >
                        <CssDie face={d} rem={REVEAL_DIE_REM} />
                      </span>
                    ))}
                  </span>
                  {p && p.sipsTotal > 0 && (
                    <span className="ml-auto flex shrink-0 items-center gap-1.5 font-poster text-[1.75rem] leading-none tabular-nums">
                      {p.sipsTotal}
                      <Beer aria-hidden className="h-6 w-6" strokeWidth={2.4} />
                    </span>
                  )}
                </li>
              )
            })}
          </ul>

          <div className="flex max-h-full min-h-0 min-w-0 flex-1 flex-col justify-center gap-4">
            {eliminated && (
              <p className="shrink-0 text-balance rounded-2xl border-[0.1875rem] border-coal bg-gold px-5 py-2.5 text-center font-poster leading-[0.95] text-coal" style={{ fontSize: `${tvFitBox(eliminated, 30, 4, 2.5, 1.75, 0.95)}rem` }}>
                {eliminated}
              </p>
            )}
            {chain.length > 0 && (
              <div className="shrink-0 space-y-3 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-4 pb-4 pt-3">
                <p className="text-center font-poster text-[2.25rem] leading-none text-pop">{t('bidsTitle')}</p>
                <BidLadder
                  bids={chain}
                  players={state.players}
                  iconOf={iconOf}
                  variant="tv"
                  dieRem={LADDER_DIE_REM}
                  limit={ladderLimit}
                />
                {hiddenBluffs > 0 && (
                  <p className="text-center text-xl font-bold text-red-300">{t('hiddenBluffs', { count: hiddenBluffs })}</p>
                )}
              </div>
            )}
            {/* La réaction du bot se lit avec le résultat, comme sur les téléphones. */}
            <div className={FEED_CLIP}>{speechFeed}</div>
          </div>
        </div>
      </div>
    )
  }

  // ── Enchères ─────────────────────────────────────────────────────────────
  const players = state.players
  const stripCols = players.length >= 5 ? 3 : players.length
  // Deux rangées de gobelets en bas : l'échelle n'a plus qu'une ligne.
  const ladderRows = players.length > stripCols ? 1 : 2
  const nameRem = tvFit(players.map((p) => p.name), stripCols === 3 ? 12.5 : stripCols === 4 ? 8 : 14, 2.25, 1.5)
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 px-6 pb-5 pt-3">
      {header}

      <div className="flex min-h-0 flex-1 items-center gap-6">
        <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-4 text-center">
          {state.currentBid ? (
            <>
              <p className="max-w-full truncate py-0.5 font-poster text-[2.5rem] leading-none">
                <span className="text-pop">{t('currentBid')}</span> {t('bidBy', { name: nameOf(state.currentBid.by) })}
              </p>
              <p className="flex items-center gap-6 font-poster text-[12rem] leading-[0.78] tabular-nums">
                {state.currentBid.qty}
                <span className="font-sans text-[4rem] font-bold leading-none">×</span>
                <CssDie face={state.currentBid.face} rem={BID_DIE_REM} />
              </p>
              {bids.length > 1 && (
                <BidLadder
                  bids={bids}
                  players={players}
                  iconOf={iconOf}
                  variant="tv"
                  dieRem={LADDER_DIE_REM}
                  limit={Math.min(BID_LADDER_TV, tvLadderLimit(bids, withFeed ? 40 : 72, ladderRows) ?? bids.length)}
                />
              )}
            </>
          ) : (
            <p className="text-balance font-poster leading-[0.95]" style={{ fontSize: `${tvFitBox(t('noBid'), withFeed ? 40 : 66, 14, 6, 3, 0.95)}rem` }}>{t('noBid')}</p>
          )}
          {activePlayer && (
            <p className="flex max-w-full items-center gap-4 rounded-[1.75rem] border-[0.1875rem] border-coal bg-gold px-8 py-2.5 font-poster text-[3rem] leading-none text-coal">
              <span aria-hidden className="shrink-0">
                <PlayerAvatarGlyph value={iconOf(activePlayer)} />
              </span>
              <span className="min-w-0 truncate py-[0.08em]">{t('turnOf', { name: activePlayer.name })}</span>
            </p>
          )}
        </div>

        {/* Le fil reste monté sans bulle (région aria-live née avant la 1re parole). */}
        <div className={withFeed ? 'flex w-[30rem] shrink-0 flex-col justify-center self-stretch' : 'hidden'}>
          <div className={FEED_CLIP}>{speechFeed}</div>
        </div>
      </div>

      <ul
        className="grid shrink-0 gap-3"
        style={{ gridTemplateColumns: `repeat(${stripCols}, minmax(0, 1fr))` }}
      >
        {players.map((p) => {
          const dead = p.diceCount === 0
          return (
            <li
              key={p.id}
              className={cn(
                'flex h-[3.75rem] min-w-0 items-center gap-3 rounded-2xl border-[0.1875rem] px-4',
                p.id === activeId
                  ? 'border-coal bg-gold text-coal'
                  : dead
                    ? 'border-dashed border-line/40'
                    : 'border-line bg-sheet'
              )}
            >
              <span aria-hidden className={cn('shrink-0 text-3xl leading-none', dead && 'opacity-50 grayscale')}>
                <PlayerAvatarGlyph value={iconOf(p)} />
              </span>
              <span className={cn('min-w-0 flex-1 truncate font-poster leading-[1.15]', dead && 'text-ink/70')} style={{ fontSize: `${nameRem}rem` }}>
                {p.name}
              </span>
              {dead ? (
                <span className="shrink-0 text-xl font-bold text-red-300">{t('eliminated', { genre: genreOf(p) })}</span>
              ) : (
                <span className="flex shrink-0 items-center gap-4 font-poster text-[1.875rem] leading-none tabular-nums">
                  <span className="flex items-center gap-1.5">
                    {p.diceCount}
                    <Dices aria-hidden className="h-7 w-7" strokeWidth={2.2} />
                  </span>
                  {p.sipsTotal > 0 && (
                    <span className="flex items-center gap-1.5">
                      {p.sipsTotal}
                      <Beer aria-hidden className="h-6 w-6" strokeWidth={2.4} />
                    </span>
                  )}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
