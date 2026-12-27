"use client"

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Check, Crown, Gavel } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { TvRoomDto } from '@/lib/online-room'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { SF_COUNTDOWN_MS, SF_JUDGE_MS, SF_SUBMIT_MS, type SFClientView, type SFPlayerView } from '@/lib/sans-filtre/engine'
import { cn } from '@/lib/utils'
import { typeset } from '@/i18n/typography'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { TvPodium } from './TvPodium'
import { TvClock, TvCountdown, TvNotice, TvPill, tvFit } from './tv-shared'

/**
 * SANS FILTRE sur grand écran : la carte noire en géant, la progression des
 * abattages (jamais le contenu des mains), puis les réponses anonymes pendant
 * la lecture du juge et la carte couronnée avec son auteur. À droite, la
 * table dans l'ordre des téléphones : juge, « a joué », couronnes.
 */

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

/** Largeur utile (rem) de la colonne de jeu : toile de 80 rem moins marges, avec ou sans la table à droite. */
const MAIN_W_WITH_TABLE = 80 - 3 - 20 - 1.5
const MAIN_W_FULL = 80 - 3
const ANSWER_GAP = 0.75

/**
 * Paliers des réponses du jugement, du plus grand au plus serré : la taille
 * retenue est la première qui TIENT dans la hauteur restante (mesurée), et
 * la table de droite ne cède sa place qu'en dernier recours (grandes tablées
 * aux réponses longues). `cardW` = largeur visée d'une carte, en rem.
 */
const ANSWER_LEVELS = [
  { size: 'text-[3.5rem]', cardW: 17, table: true },
  { size: 'text-[2.875rem]', cardW: 15, table: true },
  { size: 'text-[2.375rem]', cardW: 13, table: true },
  { size: 'text-[2rem]', cardW: 11.5, table: true },
  { size: 'text-[2.375rem]', cardW: 13.5, table: false },
  { size: 'text-[1.875rem]', cardW: 13.5, table: false },
  { size: 'text-[1.625rem]', cardW: 13.5, table: false },
  { size: 'text-[1.4375rem]', cardW: 13.5, table: false },
] as const

function answerCols(count: number, cardW: number, width: number): number {
  const max = Math.max(1, Math.min(count, Math.floor((width + ANSWER_GAP) / (cardW + ANSWER_GAP))))
  const rows = Math.ceil(count / max)
  return Math.ceil(count / rows)
}

function blackSize(length: number, compact: boolean): string {
  if (compact) return length <= 60 ? 'text-[3rem]' : 'text-[2.5rem]'
  if (length <= 45) return 'text-[5rem]'
  if (length <= 70) return 'text-[4rem]'
  return 'text-[3.25rem]'
}

/** Hauteur d'une rangée de la table, en rem : 16 joueurs tiennent dans ~33 rem. */
function rowHeight(count: number): number {
  return count <= 6 ? 4.5 : count <= 10 ? 3.1 : 2
}

/**
 * Palier d'ajustement mesuré : repart du plus grand à chaque nouveau contenu
 * (`key`) ou redimensionnement de la fenêtre, et descend tant que le contenu
 * dépasse sa boîte. Les montées successives se font dans l'effet de mise en
 * page, avant peinture.
 */
function useFitLevel(key: string, maxLevel: number) {
  const boxRef = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ key, level: 0, epoch: 0 })
  const level = fit.key === key ? fit.level : 0

  useIsoLayoutEffect(() => {
    const box = boxRef.current
    const content = box?.firstElementChild as HTMLElement | null
    if (!box || !content || level >= maxLevel) return
    if (content.offsetHeight > box.clientHeight + 1) setFit({ key, level: level + 1, epoch: fit.epoch })
  }, [key, level, maxLevel, fit.epoch])

  useEffect(() => {
    const reset = () => setFit((f) => ({ key: f.key, level: 0, epoch: f.epoch + 1 }))
    window.addEventListener('resize', reset)
    // Les métriques changent quand la police d'affichage finit de charger.
    void document.fonts?.ready.then(reset)
    return () => window.removeEventListener('resize', reset)
  }, [])

  // La boîte rétrécit quand un frère de hauteur variable apparaît (bandeau de
  // retour) : on revérifie sans revenir au plus grand palier, sinon masquer la
  // table (carte noire plus large, donc moins haute) ferait osciller la mesure.
  useEffect(() => {
    const box = boxRef.current
    if (!box || typeof ResizeObserver === 'undefined') return
    let lastHeight = box.clientHeight
    const observer = new ResizeObserver(() => {
      if (box.clientHeight === lastHeight) return
      lastHeight = box.clientHeight
      setFit((f) => ({ ...f, epoch: f.epoch + 1 }))
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [key])

  return { boxRef, level }
}

export function TvSansFiltre({ room, state }: { room: TvRoomDto; state: SFClientView }) {
  const t = useTranslations('games.sans-filtre.game')
  const submissions = state.phase === 'judging' ? state.submissions ?? [] : []
  const leftPlayer = state.players.find((p) => !p.isBot && p.leftAt)
  const fitKey = `${state.phase}#${state.round}#${submissions.map((s) => s.card).join(',')}#${leftPlayer?.id ?? ''}`
  const { boxRef, level } = useFitLevel(fitKey, ANSWER_LEVELS.length - 1)

  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'
  const nameOf = (id: string | null | undefined) => state.players.find((p) => p.id === id)?.name ?? '—'

  if (state.phase === 'finished') {
    const ranking = [...state.players].sort((a, b) => b.crowns - a.crowns)
    return (
      <TvPodium
        room={room}
        votes={state.rematchVotes}
        title={state.winnerId ? t('victory.winnerIs', { name: nameOf(state.winnerId) }) : t('victory.tie')}
        rows={ranking.map((p) => ({
          id: p.id,
          position: ranking.findIndex((q) => q.crowns === p.crowns) + 1,
          icon: <PlayerAvatarGlyph value={iconOf(p)} />,
          name: p.name,
          value: (
            <>
              {p.crowns}
              <Crown aria-hidden className="h-7 w-7 text-ink" strokeWidth={2.4} />
            </>
          ),
        }))}
      />
    )
  }

  if (state.phase === 'countdown') {
    return (
      <TvCountdown
        kicker={t('round', { n: 1, total: state.totalRounds })}
        title={t('countdown.title')}
        hint={t('countdown.hint')}
        endsAt={state.phaseEndsAt}
        max={SF_COUNTDOWN_MS / 1000}
      />
    )
  }

  const judge = state.players.find((p) => p.isJudge)
  const inRound = state.players.filter((p) => !p.isJudge && !p.leftAt)
  const playedCount = inRound.filter((p) => p.hasPlayed).length
  const totalPhaseMs = state.phase === 'judging' ? SF_JUDGE_MS : SF_SUBMIT_MS
  const fitLevel = ANSWER_LEVELS[state.phase === 'judging' ? level : 0]
  const showTable = state.phase !== 'judging' || fitLevel.table
  const cols = answerCols(
    Math.max(1, submissions.length),
    fitLevel.cardW,
    showTable ? MAIN_W_WITH_TABLE : MAIN_W_FULL
  )
  const crownBoard = showTable ? [] : [...state.players].filter((p) => p.crowns > 0).sort((a, b) => b.crowns - a.crowns)
  const phaseLabel =
    state.phase === 'submit' ? t('phaseSubmit') : state.phase === 'judging' ? t('phaseJudging') : t('phaseReveal')
  const rowRem = rowHeight(state.players.length)
  const nameRem = tvFit(state.players.map((p) => p.name), 9.5, Math.min(2.25, rowRem * 0.72), 1.375)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 px-6 pb-5 pt-3">
      <header className="flex shrink-0 items-center gap-5">
        <span className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">
          {t('round', { n: state.round + 1, total: state.totalRounds })}
        </span>
        <TvPill>{phaseLabel}</TvPill>
        <span className="flex min-w-0 shrink-0 items-center gap-2 text-xl font-bold">
          <Gavel aria-hidden className="h-6 w-6 shrink-0 text-pop" strokeWidth={2.4} />
          {t('judgeIs', { name: judge?.name ?? '—' })}
        </span>
        <TvClock endsAt={state.phaseEndsAt} totalMs={totalPhaseMs} dangerMs={10_000} />
      </header>

      <div className="flex min-h-0 flex-1 gap-6">
        <section className="flex min-w-0 flex-1 flex-col gap-4">
          {leftPlayer?.leftAt && (
            <TvNotice className="self-center">
              <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
                {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
              </PhaseCountdown>
            </TvNotice>
          )}

          {crownBoard.length > 0 && (
            <ol className="flex shrink-0 items-center justify-center gap-2.5 overflow-hidden">
              {crownBoard.map((p) => (
                <li
                  key={p.id}
                  className="flex min-w-0 max-w-[16rem] items-center gap-2 rounded-full border-[0.1875rem] border-line bg-sheet px-3.5 py-0.5 text-xl font-bold"
                >
                  <span className="shrink-0" aria-hidden><PlayerAvatarGlyph value={iconOf(p)} /></span>
                  <span className="min-w-0 truncate">{p.name}</span>
                  <span className="flex shrink-0 items-center gap-1 font-poster text-[1.75rem] leading-none tabular-nums text-pop">
                    {p.crowns}
                    <Crown aria-hidden className="h-6 w-6 text-ink" strokeWidth={2.4} />
                  </span>
                </li>
              ))}
            </ol>
          )}

          {state.black && (
            <div
              className={cn(
                'shrink-0 rounded-[1.75rem] border-[0.1875rem] border-coal bg-coal text-center text-cream',
                state.phase === 'submit' ? 'px-8 pb-7 pt-5' : 'px-7 py-4'
              )}
            >
              {state.phase === 'submit' && <p className="mb-2 text-xl font-bold">{t('blackLabel')}</p>}
              <p
                className={cn(
                  'text-balance font-poster',
                  blackSize(state.black.length, state.phase !== 'submit'),
                  'leading-[1.02]'
                )}
              >
                {typeset(state.black)}
              </p>
            </div>
          )}

          {state.phase === 'submit' && (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6">
              <div className="flex max-w-full flex-wrap justify-center gap-3" aria-hidden>
                {inRound.map((p) => (
                  <span
                    key={p.id}
                    className={cn(
                      'flex items-center justify-center rounded-xl border-[0.1875rem] leading-none transition-colors',
                      inRound.length <= 8 ? 'h-28 w-20 text-5xl' : 'h-20 w-14 text-4xl',
                      p.hasPlayed ? 'border-coal bg-suit-red text-cream' : 'border-dashed border-line/40'
                    )}
                  >
                    {p.hasPlayed && '♣'}
                  </span>
                ))}
              </div>
              <p className="text-balance text-center text-3xl font-bold leading-tight">
                {t('judgeWaits', { count: playedCount, total: inRound.length })}
              </p>
            </div>
          )}

          {state.phase === 'judging' && (
            <div ref={boxRef} className="flex min-h-0 flex-1 flex-col justify-center overflow-hidden">
              <ol
                className="grid shrink-0 gap-3"
                style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
              >
                {submissions.map((s) => (
                  <li
                    key={s.card}
                    className={cn(
                      'flex min-w-0 items-center justify-center rounded-2xl border-[0.1875rem] border-coal bg-carton px-4 pb-3 pt-2.5 text-center font-poster text-coal',
                      fitLevel.size,
                      'leading-none'
                    )}
                  >
                    <span className="min-w-0 text-balance break-words">{typeset(s.text)}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {state.phase === 'reveal' && (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5">
              {state.crowned ? (
                <>
                  <p className="flex items-center gap-4 font-poster text-[3.5rem] leading-none text-pop">
                    <Crown aria-hidden className="h-12 w-12" strokeWidth={2.4} /> {t('crowned.title')}
                  </p>
                  <div
                    className={cn(
                      'w-full text-balance rounded-[1.75rem] border-[0.1875rem] border-coal bg-gold px-8 pb-7 pt-6 text-center font-poster text-coal',
                      state.crowned.text.length <= 40 ? 'text-[5rem]' : 'text-[3.75rem]',
                      'leading-[0.95]'
                    )}
                  >
                    {typeset(state.crowned.text)}
                  </div>
                  <p className="max-w-full truncate text-3xl font-bold">
                    {t('crowned.by', { name: state.crowned.playerName })}
                  </p>
                </>
              ) : (
                <p className="text-balance text-center font-poster text-[3.5rem] leading-[0.95]">{t('crowned.nobody')}</p>
              )}
            </div>
          )}
        </section>

        {showTable && (
          <aside className="flex w-80 shrink-0 flex-col justify-center">
            <ol className="flex min-h-0 flex-col overflow-hidden rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet">
              {state.players.map((p) => (
                <TableRow
                  key={p.id}
                  player={p}
                  icon={iconOf(p)}
                  played={state.phase === 'submit' && !p.isJudge && p.hasPlayed}
                  crownedNow={state.phase === 'reveal' && state.crowned?.playerId === p.id}
                  rowRem={rowRem}
                  nameRem={nameRem}
                />
              ))}
            </ol>
          </aside>
        )}
      </div>
    </div>
  )
}

function TableRow({
  player,
  icon,
  played,
  crownedNow,
  rowRem,
  nameRem,
}: {
  player: SFPlayerView
  icon: string
  played: boolean
  crownedNow: boolean
  rowRem: number
  nameRem: number
}) {
  return (
    <li
      className={cn(
        'flex shrink-0 items-center gap-2.5 border-t-[0.125rem] border-dashed border-line/30 px-4 font-poster first:border-t-0',
        player.leftAt ? 'text-ink/60' : player.isJudge ? 'bg-gold text-coal' : crownedNow && 'text-pop'
      )}
      style={{ height: `${rowRem}rem` }}
    >
      <span className="w-7 shrink-0 text-center text-2xl leading-none" aria-hidden><PlayerAvatarGlyph value={icon} /></span>
      <span className="min-w-0 flex-1 truncate py-[0.08em] leading-none" style={{ fontSize: `${nameRem}rem` }}>{player.name}</span>
      {player.isJudge && <Gavel aria-hidden className="h-6 w-6 shrink-0" strokeWidth={2.4} />}
      {played && <Check aria-hidden className="h-6 w-6 shrink-0 text-emerald-600" strokeWidth={4} />}
      {crownedNow && <span className="shrink-0 text-[1.75rem] leading-none tabular-nums">+1</span>}
      <span className={cn('flex min-w-[2.75rem] shrink-0 items-center justify-end gap-1 text-[1.75rem] leading-none tabular-nums', player.crowns === 0 && !player.isJudge && 'text-ink/60')}>
        {player.crowns}
        <Crown aria-hidden className="h-6 w-6 shrink-0" strokeWidth={2.4} />
      </span>
    </li>
  )
}
