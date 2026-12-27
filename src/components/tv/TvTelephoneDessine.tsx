"use client"

import { useTranslations } from 'next-intl'
import { Check, PenLine, Pencil } from 'lucide-react'
import type { TvRoomDto } from '@/lib/online-room'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import {
  TELEPHONE_DRAW_MS,
  TELEPHONE_WRITE_MS,
  type TelephoneClientView,
  type TelephoneContribution,
} from '@/lib/telephone-dessine/engine'
import { PartyCanvas } from '@/components/online/PartyCanvas'
import { PhaseCountdown } from '@/components/online/PhaseCountdown'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { cn } from '@/lib/utils'
import { TvClock, TvCountdown, TvNotice, TvRematch, tvFit } from './tv-shared'

/**
 * TÉLÉPHONE DESSINÉ sur grand écran : pendant les manches, la consigne
 * commune, le minuteur et qui a déjà rendu son maillon (jamais son contenu :
 * la vue spectateur n'en porte aucun) ; au reveal, LA vitrine — la chaîne
 * entière tient d'un coup sur la toile, comme sur les téléphones.
 */

/**
 * Gabarit de la chaîne révélée selon son nombre de maillons (= joueurs, 3 à 8),
 * calculé pour que tout tienne sur la toile 80×39 rem sans défilement. Le
 * dessin est en 4:3 : sa largeur fixe aussi la hauteur des cartes de texte.
 */
type RevealLayout = { cols: string; canvasRem: number; text: readonly [string, string, string, string] }

const TEXT_LARGE = ['text-[4.25rem]', 'text-[3.25rem]', 'text-[2.5rem]', 'text-[2rem]'] as const
const TEXT_MEDIUM = ['text-[3.25rem]', 'text-[2.5rem]', 'text-[2rem]', 'text-[1.625rem]'] as const
const TEXT_COMPACT = ['text-[2.75rem]', 'text-[2.125rem]', 'text-[1.75rem]', 'text-[1.5rem]'] as const

function revealLayout(links: number): RevealLayout {
  if (links <= 3) return { cols: 'grid-cols-3', canvasRem: 22, text: TEXT_LARGE }
  if (links === 4) return { cols: 'grid-cols-4', canvasRem: 16, text: TEXT_MEDIUM }
  if (links <= 6) return { cols: 'grid-cols-3', canvasRem: 14, text: TEXT_COMPACT }
  return { cols: 'grid-cols-4', canvasRem: 13.25, text: TEXT_COMPACT }
}

/** Une phrase de 140 signes doit tenir dans la carte : la taille baisse avec la longueur. */
function textSizeClass(text: string, sizes: RevealLayout['text']): string {
  const len = text.length
  if (len <= 25) return sizes[0]
  if (len <= 60) return sizes[1]
  if (len <= 100) return sizes[2]
  return sizes[3]
}

function RevealLink({
  link,
  index,
  layout,
}: {
  link: TelephoneContribution
  index: number
  layout: RevealLayout
}) {
  const t = useTranslations('games.telephone-dessine.game')
  const contentStyle = { width: `${layout.canvasRem}rem`, height: `${(layout.canvasRem * 3) / 4}rem` }
  const blank = (
    <div style={contentStyle} className="flex max-w-full items-center justify-center text-center">
      <p className="text-xl font-semibold text-ink/70">{t('reveal.blank')}</p>
    </div>
  )
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 rounded-[1.75rem] border-[0.1875rem] border-line bg-sheet px-4 pb-4 pt-3">
      <p className="self-start text-xl font-bold leading-none text-pop">{t('reveal.step', { n: index + 1 })}</p>
      {link.type === 'text' ? (
        link.text.trim() ? (
          <div className="flex w-full flex-1 items-center justify-center text-center" style={{ minHeight: contentStyle.height }}>
            <p className={cn('min-w-0 text-balance break-words font-poster', textSizeClass(link.text, layout.text), 'leading-none')}>
              {link.text}
            </p>
          </div>
        ) : (
          blank
        )
      ) : link.strokes.length > 0 ? (
        <div style={contentStyle} className="max-w-full">
          <PartyCanvas strokes={link.strokes} readOnly />
        </div>
      ) : (
        blank
      )}
    </div>
  )
}

export function TvTelephoneDessine({ room, state }: { room: TvRoomDto; state: TelephoneClientView }) {
  const t = useTranslations('games.telephone-dessine.game')
  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'

  if (state.phase === 'finished') {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-10 text-center">
        <h2 className="text-balance font-poster text-[6.5rem] leading-[0.9]">{t('victory.title')}</h2>
        <p className="text-3xl font-bold text-pop">{t('victory.subtitle')}</p>
        <TvRematch room={room} votes={state.rematchVotes} />
      </div>
    )
  }

  if (state.phase === 'countdown') {
    return <TvCountdown title={t('countdown.title')} hint={t('countdown.hint')} endsAt={state.phaseEndsAt} />
  }

  if (state.phase === 'reveal' && state.revealChain) {
    const layout = revealLayout(state.revealChain.linkCount)
    const leaderName = state.players.find((p) => p.id === room.currentTurnUserId)?.name ?? ''
    const owner = t('reveal.chainOf', { name: state.revealChain.ownerName })
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-3 px-6 pb-4 pt-3">
        <div className="flex shrink-0 items-end justify-between gap-6">
          <h2 className="min-w-0 truncate py-1 font-poster leading-none" style={{ fontSize: `${tvFit(owner, 60, 3.75, 2.25)}rem` }}>{owner}</h2>
          <span className="shrink-0 pb-1.5 text-2xl font-bold text-pop">
            {t('reveal.title', { current: state.revealIdx + 1, total: state.revealOrder.length })}
          </span>
        </div>
        <div className="flex min-h-0 flex-1 items-center">
          <div className={cn('grid w-full gap-4', layout.cols)}>
            {state.revealChain.links.map((link, i) => (
              <RevealLink key={`${state.revealIdx}-${i}`} link={link} index={i} layout={layout} />
            ))}
          </div>
        </div>
        {leaderName && (
          <p className="shrink-0 truncate text-center text-xl font-bold">
            {t('reveal.waitingLeader', { name: leaderName })}
          </p>
        )}
      </div>
    )
  }

  const submitted = new Set(state.submittedIds ?? [])
  const totalMs = state.actionType === 'draw' ? TELEPHONE_DRAW_MS : TELEPHONE_WRITE_MS
  const leftPlayer = state.players.find((p) => !p.isBot && p.leftAt)
  const PhaseIcon = state.actionType === 'draw' ? Pencil : PenLine
  const phaseLabel =
    state.round === 0 ? t('tv.writing') : state.actionType === 'draw' ? t('tv.drawing') : t('tv.guessing')
  const count = state.players.length
  const cols = count === 4 ? 2 : count <= 6 ? 3 : 4
  const nameRem = tvFit(state.players.map((p) => p.name), 72 / cols - 9.5, 2.5)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 px-6 pb-6 pt-3">
      <div className="flex shrink-0 items-center gap-5">
        <span className="shrink-0 font-poster text-[3rem] leading-none tabular-nums">
          {t('tv.round', { current: state.round + 1, total: state.totalRounds })}
        </span>
        <TvClock endsAt={state.phaseEndsAt} totalMs={totalMs} dangerMs={15_000} />
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5 text-center">
        <p className="text-balance font-poster text-[6rem] leading-[0.9]">{phaseLabel}</p>
        <p className="font-poster text-[3rem] leading-none tabular-nums text-pop">
          {t('submittedCount', { count: state.submittedCount, total: state.totalToSubmit })}
        </p>
        {leftPlayer?.leftAt && (
          <TvNotice>
            <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
              {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
            </PhaseCountdown>
          </TvNotice>
        )}
      </div>

      <ul className="grid shrink-0 gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {state.players.map((p) => {
          const done = submitted.has(p.id)
          return (
            <li
              key={p.id}
              className={cn(
                'flex h-[4.75rem] min-w-0 items-center gap-3 rounded-2xl border-[0.1875rem] px-4',
                done ? 'border-coal bg-emerald-600 text-cream' : 'border-line bg-sheet',
                p.leftAt && !done && 'border-line/40 text-ink/60'
              )}
            >
              <span aria-hidden className="w-12 shrink-0 text-center text-[2.25rem] leading-none">
                <PlayerAvatarGlyph value={iconOf(p)} />
              </span>
              <span className="min-w-0 flex-1 truncate py-[0.08em] font-poster leading-none" style={{ fontSize: `${nameRem}rem` }}>{p.name}</span>
              {done ? (
                <Check aria-hidden className="h-9 w-9 shrink-0" strokeWidth={4} />
              ) : (
                <PhaseIcon aria-hidden className="h-8 w-8 shrink-0 text-ink/70" strokeWidth={2.2} />
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
