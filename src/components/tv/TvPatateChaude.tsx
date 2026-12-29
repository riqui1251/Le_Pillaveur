"use client"

import { useRef, type ReactNode } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { useReducedMotion } from 'framer-motion'
import { Bomb, Moon, WifiOff } from 'lucide-react'
import type { TvRoomDto } from '@/lib/online-room'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { cn } from '@/lib/utils'
import {
  PC_EXPLOSION_POINTS,
  PC_EXPLOSION_SIPS,
  PC_PENALTY_POINTS,
  PC_PENALTY_SIPS,
  PC_UNLIMITED_ROUNDS,
  isLastRound,
  pcTally,
  ranking,
  type PcRankingEntry,
} from '@/lib/patate-chaude/engine'
import {
  isPcSetAside,
  isPcTableTooSmall,
  pcEndStandings,
  type PcClientView,
  type PcOnlinePlayer,
} from '@/lib/patate-chaude/online-shared'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { PlayingCard } from '@/components/ui/PlayingCard'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { BombArt, BoomBurst } from '@/app/[locale]/games/patate-chaude/components/bomb'
import { useFuseTicker } from '@/app/[locale]/games/patate-chaude/components/fuse-ticker'
import { TvPodium } from './TvPodium'
import { TvCountdown, TvRematch, tvFit, tvFitBox } from './tv-shared'

/**
 * PATATE CHAUDE sur grand écran : le défi, la bombe qui bat au rythme du tic-tac, le porteur en
 * très grand, les mots déjà dits ; puis le BOUM en rouge carreau. La vue spectateur ne porte
 * jamais la mèche : la bombe bat sur l'allumage public et la borne haute de la plage, comme sur
 * les téléphones, et le BOUM arrive quand le serveur l'a tranché. Gorgées ou points selon
 * l'ambiance de la TV.
 */

/**
 * Pendant la mèche, la colonne centrale empile la carte du défi, la bombe et son porteur, puis
 * les pastilles de la table : elle doit tenir dans les 33 rem laissés sous la manche. Au-delà de
 * six joueurs (« table chargée »), les pastilles prennent trois ou quatre rangées : la bombe, les
 * marges, le défi et le nom du porteur descendent d'un cran.
 */
const CROWDED_TABLE = 6

/**
 * Mots montrés dans la colonne « Déjà dit » : une ligne de 2,75 rem par mot, soit 22 rem pour
 * huit — sous les 36 rem de la scène, une fois ôtés le titre, les marges et une consigne de
 * quatre lignes.
 */
const TV_WORDS_SHOWN = 8

const PANEL = 'flex max-h-full min-h-0 flex-col overflow-hidden rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-6 pb-4 pt-4'
const PANEL_TITLE = 'shrink-0 font-poster text-[2.25rem] leading-none text-pop'

export function TvPatateChaude({ room, state }: { room: TvRoomDto; state: PcClientView }) {
  const t = useTranslations('games.patate-chaude')
  const tc = useTranslations('common')
  const format = useFormatter()
  const reduceMotion = useReducedMotion()
  const { mode } = useAmbianceMode()
  const soft = mode === 'soft'
  const bombRef = useRef<HTMLDivElement>(null)
  const game = state.game
  const burning = state.phase === 'burning'
  const crowded = state.players.length > CROWDED_TABLE

  useFuseTicker({
    active: burning && !room.pause,
    roundStartedAt: burning ? game.roundStartedAt : null,
    maxFuseMs: state.maxFuseMs,
    onTick: () => {
      const el = bombRef.current
      if (reduceMotion || !el || typeof el.animate !== 'function') return
      el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], {
        duration: 160,
        easing: 'ease-out',
      })
    },
  })

  const playerOf = (id: string | null | undefined) => state.players.find((p) => p.id === id)
  const nameOf = (id: string | null | undefined) => playerOf(id)?.name ?? ''
  const iconOf = (p: PcOnlinePlayer) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'
  const asideOf = (p: PcOnlinePlayer) => isPcSetAside(state, p.id)
  const unlimited = game.settings.rounds === PC_UNLIMITED_ROUNDS
  const roundLabel = unlimited
    ? t('game.round', { current: game.roundIndex + 1 })
    : t('game.roundOf', { current: game.roundIndex + 1, total: game.settings.rounds })

  const explosionsOf = (count: number) => (
    <>
      <Bomb aria-hidden className="h-6 w-6 shrink-0" strokeWidth={2.4} />
      <span aria-hidden>{format.number(count)}</span>
      <span className="sr-only">{t('game.explosions', { count })}</span>
    </>
  )

  if (state.phase === 'finished') {
    // Rangs et victoire entre les joueurs encore à la table : un parti ne gagne jamais.
    const rows = pcEndStandings(state)
    const winners = rows.filter((row) => row.won).map((row) => nameOf(row.playerId))
    const gone = rows.filter((row) => row.left)
    return (
      <TvPodium
        title={winners.length > 0 ? t('end.winners', { count: winners.length, names: winners.join(', ') }) : t('end.title')}
        rows={rows
          .filter((row) => !row.left)
          .map((row) => {
            const player = playerOf(row.playerId)
            return {
              id: row.playerId,
              position: row.rank,
              icon: player ? <PlayerAvatarGlyph value={iconOf(player)} /> : null,
              name: nameOf(row.playerId),
              note: player && asideOf(player) ? t('online.asideTag') : undefined,
              value: (
                <>
                  {explosionsOf(row.explosions)}
                  {soft && (
                    <span className="min-w-[5.5rem] text-right font-sans text-xl font-semibold text-ink">
                      {t('soft.points', { count: pcTally(row, 'soft') })}
                    </span>
                  )}
                </>
              ),
              // La chope ne vaut que pour des gorgées.
              sips: soft ? undefined : pcTally(row, 'alcool'),
            }
          })}
        // Les partis n'ont pas de rang : à côté des votes, sur la ligne que le classement garde libre.
        rematch={
          <div className="flex max-w-full items-center justify-center gap-10">
            <TvRematch room={room} votes={state.rematchVotes} />
            {gone.length > 0 && (
              <ul className="flex min-w-0 items-center gap-5 text-xl font-semibold text-ink/60">
                {gone.map((row) => (
                  <li key={row.playerId} className="flex min-w-0 items-center gap-2">
                    <WifiOff aria-hidden className="h-6 w-6 shrink-0" strokeWidth={2.4} />
                    <span className="truncate">{nameOf(row.playerId)}</span>
                    <span className="shrink-0">({t('online.leftTag')})</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        }
      />
    )
  }

  const standings = (
    <TvStandings
      title={t('game.standings')}
      rows={ranking(game)}
      players={state.players}
      iconOf={iconOf}
      asideOf={asideOf}
      tally={(row) =>
        soft ? t('soft.points', { count: pcTally(row, 'soft') }) : tc('sipsCount', { count: pcTally(row, 'alcool') })
      }
      explosions={explosionsOf}
      leftLabel={t('online.leftTag')}
      asideLabel={t('online.asideTag')}
    />
  )

  let center: ReactNode
  let side: ReactNode = standings

  if (state.phase === 'ready' && isPcTableTooSmall(state)) {
    // Un départ a laissé moins de deux joueurs : la partie s'arrête à l'échéance (immédiate).
    center = (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 text-center">
        <BombArt lit={false} className="h-[14rem] w-[14rem]" />
        <p className="text-balance font-poster text-[4.5rem] leading-[0.95]">{t('online.notEnough')}</p>
      </div>
    )
  } else if (state.phase === 'ready') {
    const holder = playerOf(game.holder)
    const starts = holder
      ? game.roundIndex === 0
        ? t('online.startsWith', { name: holder.name })
        : t('online.startsAgain', { name: holder.name })
      : ''
    center = (
      <TvCountdown title={t('online.phase.ready')} endsAt={state.phaseEndsAt}>
        {holder && (
          <p className="flex max-w-full items-center gap-4 font-poster leading-none" style={{ fontSize: `${tvFit(starts, 33, 3.5, 2)}rem` }}>
            <span aria-hidden className="shrink-0 leading-none">
              <PlayerAvatarGlyph value={iconOf(holder)} />
            </span>
            <span className="min-w-0 break-words">{starts}</span>
          </p>
        )}
      </TvCountdown>
    )
    if (game.roundIndex === 0) side = <TvTableOrder players={state.players} iconOf={iconOf} title={t('online.tableOrder')} />
  } else if (burning) {
    const holder = playerOf(game.holder)
    const next = playerOf(state.nextHolderId)
    const challenge = game.challenge
    // Une lettre ou une syllabe se lit d'un coup d'œil ; un thème se règle sur sa longueur.
    const valueRem =
      challenge?.kind === 'theme'
        ? tvFitBox(challenge.value, 40, crowded ? 6 : 8, crowded ? 5 : 6.5, 2.25, 1)
        : crowded
          ? 7
          : 7.5
    center = (
      <div className={cn('flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden', crowded ? 'gap-3.5' : 'gap-4')}>
        {challenge && (
          <PlayingCard
            corners={false}
            className={cn('w-full shrink-0 rounded-[1.75rem] border-[0.1875rem] px-8 text-center', crowded ? 'pb-4 pt-2' : 'pb-5 pt-3')}
          >
            <p className="text-2xl font-bold text-suit-red">{t(`game.kinds.${challenge.kind}`)}</p>
            <p
              data-challenge
              className={cn('mt-1 text-balance break-words font-poster', challenge.kind === 'theme' ? 'leading-none' : 'leading-[0.95]')}
              style={{ fontSize: `${valueRem}rem` }}
            >
              {challenge.value}
            </p>
          </PlayingCard>
        )}
        <div className="flex w-full max-w-full shrink-0 items-center justify-center gap-8">
          <BombArt
            ref={bombRef}
            lit
            className={cn('shrink-0', crowded ? 'h-[10.5rem] w-[10.5rem]' : 'h-[13rem] w-[13rem]')}
          />
          <div className="flex min-w-0 flex-col items-start gap-1 text-left">
            <p className="text-2xl font-bold">{t('game.holderLead')}</p>
            {holder && (
              <p
                className="flex min-w-0 max-w-full items-center gap-4 font-poster"
                style={{ fontSize: `${tvFit(holder.name, crowded ? 26 : 21, crowded ? 4.5 : 5.5, 2.25)}rem` }}
              >
                <span aria-hidden className="shrink-0 leading-none">
                  <PlayerAvatarGlyph value={iconOf(holder)} />
                </span>
                <span className="min-w-0 truncate leading-[1.15]">{holder.name}</span>
              </p>
            )}
            <p className="flex max-w-full gap-6 whitespace-nowrap text-2xl font-semibold">
              <span className="shrink-0">{t('game.passes', { count: game.passes })}</span>
              {next && next.id !== game.holder && (
                <span className="min-w-0 truncate">{t('online.nextIs', { name: next.name })}</span>
              )}
            </p>
          </div>
        </div>
        {/* La table dans l'ordre de passe, explosions comprises : les scores restent visibles pendant la mèche. */}
        <ul className="flex max-w-full shrink-0 flex-wrap justify-center gap-1.5">
          {state.players.map((p) => (
            <li
              key={p.id}
              className={cn(
                'flex h-9 min-w-0 items-center gap-2 rounded-full border-[0.1875rem] px-3 text-xl font-bold',
                p.id === game.holder
                  ? 'border-coal bg-gold text-coal'
                  : p.leftAt || asideOf(p)
                    ? 'border-dashed border-line text-ink/60'
                    : 'border-line bg-sheet'
              )}
            >
              <span aria-hidden className="shrink-0 leading-none">
                <PlayerAvatarGlyph value={iconOf(p)} />
              </span>
              <span className="min-w-0 max-w-[11rem] truncate leading-[1.2]">{p.name}</span>
              {p.leftAt && (
                <>
                  <WifiOff aria-hidden className="h-5 w-5 shrink-0" strokeWidth={2.4} />
                  <span className="sr-only">{t('online.leftTag')}</span>
                </>
              )}
              {asideOf(p) && (
                <>
                  <Moon aria-hidden className="h-5 w-5 shrink-0" strokeWidth={2.4} />
                  <span className="sr-only">{t('online.asideTag')}</span>
                </>
              )}
              <Bomb aria-hidden className="h-5 w-5 shrink-0" strokeWidth={2.4} />
              <span className="tabular-nums">{format.number(game.explosions[p.id] ?? 0)}</span>
              <span className="sr-only">{t('game.explosions', { count: game.explosions[p.id] ?? 0 })}</span>
            </li>
          ))}
        </ul>
      </div>
    )
    side = <TvWords state={state} iconOf={iconOf} soft={soft} />
  } else {
    const boom = game.lastBoom
    const loser = boom ? playerOf(boom.playerId) : undefined
    const lastRound = isLastRound(game)
    const verdict = boom
      ? soft
        ? t('soft.verdict', { name: nameOf(boom.playerId), count: PC_EXPLOSION_POINTS })
        : t('boom.verdict', { name: nameOf(boom.playerId), count: PC_EXPLOSION_SIPS })
      : ''
    const held = loser ? t('boom.holder', { name: loser.name }) : ''
    const chip = 'rounded-full border-[0.1875rem] border-coal bg-carton px-5 py-1 text-coal'
    center = (
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-5 overflow-hidden rounded-[2.5rem] border-[0.25rem] border-coal bg-suit-red px-6 py-5 text-center text-cream">
        <BoomBurst />
        <p className="relative font-poster text-[10rem] leading-[0.85]">{t('boom.title')}</p>
        {loser && (
          <p className="relative flex max-w-full items-center gap-3 font-poster leading-none" style={{ fontSize: `${tvFit(held, 36, 3.25, 2)}rem` }}>
            <span aria-hidden className="shrink-0 leading-none">
              <PlayerAvatarGlyph value={iconOf(loser)} />
            </span>
            <span className="min-w-0 break-words">{held}</span>
          </p>
        )}
        {boom && (
          <p
            className="relative max-w-full text-balance rounded-[1.75rem] border-[0.1875rem] border-coal bg-carton px-7 pb-4 pt-3 font-poster leading-none text-coal"
            style={{ fontSize: `${tvFitBox(verdict, 35, 8, 5, 2.5, 1)}rem` }}
          >
            {verdict}
          </p>
        )}
        {boom && (
          <div className="relative flex flex-wrap justify-center gap-3 text-2xl font-bold">
            <span className={chip}>
              {t('boom.fuse')}{' '}
              <b className="font-poster font-normal tabular-nums">{t('boom.fuseValue', { seconds: Math.round(boom.fuseMs / 1000) })}</b>
            </span>
            <span className={chip}>
              {t('boom.passes')} <b className="font-poster font-normal tabular-nums">{format.number(boom.passes)}</b>
            </span>
          </div>
        )}
        <p className="relative text-2xl font-semibold">
          <PhaseCountdown endsAt={state.phaseEndsAt}>
            {({ seconds }) =>
              lastRound
                ? t('online.rankingIn', { seconds: Math.max(1, seconds) })
                : t('online.nextRoundIn', { seconds: Math.max(1, seconds) })
            }
          </PhaseCountdown>
        </p>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 items-stretch gap-6 px-6 pb-5 pt-3">
      <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
        <p className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">{roundLabel}</p>
        {center}
      </section>
      <aside className="flex min-h-0 w-[30rem] shrink-0 flex-col justify-center pt-3">{side}</aside>
    </div>
  )
}

function TvWords({
  state,
  iconOf,
  soft,
}: {
  state: PcClientView
  iconOf: (p: PcOnlinePlayer) => string
  soft: boolean
}) {
  const t = useTranslations('games.patate-chaude')
  const game = state.game
  const openIndex = game.openWord
  const last = game.words.length > 0 ? game.words[game.words.length - 1] : undefined
  const struck = last?.struck ? last : undefined
  const author = (id: string) => state.players.find((p) => p.id === id)
  // Un mot par ligne avec le nom de son auteur, le plus récent en haut (le mot contestable
  // d'abord) : huit lignes tiennent au-dessus de la consigne ; un reste coupé serait le plus ancien.
  const shown = game.words
    .map((said, index) => ({ said, index }))
    .slice(-TV_WORDS_SHOWN)
    .reverse()
  return (
    <div className={cn(PANEL, 'gap-3')}>
      <h2 className={PANEL_TITLE}>{t('online.said')}</h2>
      {game.words.length === 0 ? (
        <p className="text-balance text-2xl font-semibold leading-snug">
          {t('online.saidEmpty', { name: author(game.holder)?.name ?? '' })}
        </p>
      ) : (
        <ul className="-mx-3 flex min-h-0 flex-col overflow-hidden">
          {shown.map(({ said, index }, row) => {
            const who = author(said.player)
            const open = index === openIndex && !said.struck
            return (
              <li
                key={`${index}-${said.word}`}
                className={cn(
                  'flex h-11 min-w-0 shrink-0 items-center gap-3 px-3',
                  open && 'rounded-xl border-[0.1875rem] border-coal bg-gold text-coal',
                  !open && row > 0 && 'border-t-[0.125rem] border-dashed border-line/40'
                )}
              >
                <span
                  className={cn('min-w-0 flex-1 truncate font-poster leading-[1.2]', said.struck && 'text-red-300 line-through')}
                  style={{ fontSize: `${tvFit(said.word, 13, 1.875, 1.25)}rem` }}
                >
                  {said.word}
                </span>
                {/* Le nom en clair : tous les comptes démarrent avec la même icône. */}
                {who && (
                  <span className="flex shrink-0 items-center gap-2 text-xl font-semibold">
                    <span aria-hidden className="shrink-0 leading-none">
                      <PlayerAvatarGlyph value={iconOf(who)} />
                    </span>
                    <span className="max-w-[10rem] truncate">{who.name}</span>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {struck ? (
        <p className="shrink-0 text-balance rounded-2xl border-[0.1875rem] border-coal bg-suit-red px-4 py-2.5 font-poster text-[1.75rem] leading-[1.05] text-cream">
          {t(soft ? 'soft.struck' : 'online.struck', {
            word: struck.word,
            name: author(struck.player)?.name ?? '',
            count: soft ? PC_PENALTY_POINTS : PC_PENALTY_SIPS,
          })}
        </p>
      ) : (
        state.contestThreshold !== null && (
          <p className="shrink-0 text-balance text-xl font-semibold leading-snug">
            {game.contests.length > 0
              ? t('online.contestCount', { count: game.contests.length, total: state.contestThreshold })
              : t('online.contestHint', { total: state.contestThreshold })}
          </p>
        )
      )}
    </div>
  )
}

/** Hauteur d'une ligne (rem) : douze joueurs au plus dans la hauteur de la colonne. */
const sideRowRem = (count: number) => Math.min(3.5, 29.5 / count)

function TvTableOrder({
  players,
  iconOf,
  title,
}: {
  players: PcOnlinePlayer[]
  iconOf: (p: PcOnlinePlayer) => string
  title: string
}) {
  const nameRem = tvFit(players.map((p) => p.name), 19, 2.125, 1.5)
  return (
    <div className={cn(PANEL, 'gap-2')}>
      <h2 className={PANEL_TITLE}>{title}</h2>
      <ol className="flex min-h-0 flex-col">
        {players.map((p, i) => (
          <li
            key={p.id}
            className={cn(
              'flex min-w-0 shrink-0 items-center gap-3 border-t-[0.125rem] border-dashed border-line/40 font-poster first:border-t-0',
              p.leftAt && 'text-ink/60'
            )}
            style={{ height: `${sideRowRem(players.length)}rem`, fontSize: `${nameRem}rem` }}
          >
            <span className="w-8 shrink-0 text-center tabular-nums">{i + 1}</span>
            <span aria-hidden className="w-9 shrink-0 text-center leading-none">
              <PlayerAvatarGlyph value={iconOf(p)} />
            </span>
            <span className="min-w-0 truncate leading-[1.1]">{p.name}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}

function TvStandings({
  title,
  rows,
  players,
  iconOf,
  asideOf,
  tally,
  explosions,
  leftLabel,
  asideLabel,
}: {
  title: string
  rows: readonly PcRankingEntry[]
  players: PcOnlinePlayer[]
  iconOf: (p: PcOnlinePlayer) => string
  /** Mis de côté pour inactivité (sauté par la bombe, toujours à la table). */
  asideOf: (p: PcOnlinePlayer) => boolean
  tally: (row: PcRankingEntry) => string
  explosions: (count: number) => ReactNode
  leftLabel: string
  asideLabel: string
}) {
  const nameRem = tvFit(players.map((p) => p.name), 11, 2.125, 1.5)
  return (
    <div className={cn(PANEL, 'gap-2')}>
      <h2 className={PANEL_TITLE}>{title}</h2>
      <ol className="flex min-h-0 flex-col">
        {rows.map((row) => {
          const player = players.find((p) => p.id === row.playerId)
          if (!player) return null
          const aside = asideOf(player)
          return (
            <li
              key={row.playerId}
              className={cn(
                'flex min-w-0 shrink-0 items-center gap-3 border-t-[0.125rem] border-dashed border-line/40 first:border-t-0',
                (player.leftAt || aside) && 'text-ink/60'
              )}
              style={{ height: `${sideRowRem(rows.length)}rem` }}
            >
              <span aria-hidden className="w-8 shrink-0 text-center text-[1.75rem] leading-none">
                <PlayerAvatarGlyph value={iconOf(player)} />
              </span>
              <span className="min-w-0 flex-1 truncate font-poster leading-[1.1]" style={{ fontSize: `${nameRem}rem` }}>{player.name}</span>
              {player.leftAt && (
                <>
                  <WifiOff aria-hidden className="h-6 w-6 shrink-0" strokeWidth={2.4} />
                  <span className="sr-only">{leftLabel}</span>
                </>
              )}
              {aside && (
                <>
                  <Moon aria-hidden className="h-6 w-6 shrink-0" strokeWidth={2.4} />
                  <span className="sr-only">{asideLabel}</span>
                </>
              )}
              <span className="flex shrink-0 items-center gap-1.5 font-poster text-[1.875rem] leading-none tabular-nums text-pop">
                {explosions(row.explosions)}
              </span>
              <span className="w-[6.25rem] shrink-0 whitespace-nowrap text-right text-xl font-semibold tabular-nums">{tally(row)}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
