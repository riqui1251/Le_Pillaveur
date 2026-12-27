"use client"

import { useEffect, useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { BarChart3, Copy, Image as ImageIcon, Share2 } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { Button } from '@/components/ui/button'
import { useLocalizedGames } from '@/lib/games-i18n'
import { cn } from '@/lib/utils'
import { soireeSummary, type SoireeAward, type SoireeMoment } from '@/lib/soiree/summary'
import { readHistory } from '@/lib/soiree/storage'
import type { Soiree } from '@/lib/soiree/state'
import { playGameSound } from '@/lib/sound/game-sounds'
import { gamePoster } from '@/lib/moods'
import { GameBadge, SoireeCta, SoireeHeading, StepHeader, useSoireePlayers, useSoireeUnits } from './soiree-ui'
import { ADDITION_FORMATS, drawAdditionImage, type AdditionFormat } from './share-image'
import { celebrate } from './confetti'
import { SoireeVote } from './SoireeVote'

const AWARD_CARD: Record<SoireeAward['kind'], { rank: string; suit: string; red: boolean }> = {
  pilier: { rank: 'K', suit: '♠', red: false },
  survivant: { rank: '2', suit: '♦', red: true },
  roi: { rank: 'Q', suit: '♥', red: true },
  champion: { rank: 'K', suit: '♥', red: true },
  lanterne: { rank: '2', suit: '♣', red: false },
  'gros-coup': { rank: 'J', suit: '♦', red: true },
  arrose: { rank: '10', suit: '♥', red: true },
}

const PANEL = 'rounded-[18px] border-[2.5px] border-line bg-sheet p-4'
const RULE = 'my-3 border-t-2 border-dashed border-coal/50'

/** La fin de la soirée : le ticket, le palmarès, de quoi le partager et la revanche. */
export function AdditionView({
  soiree,
  onKeepBande,
  onVote,
  onRevanche,
  onNew,
}: {
  soiree: Soiree
  onKeepBande: (name: string) => void
  onVote: (rating: number) => void
  onRevanche: () => void
  onNew: () => void
}) {
  const t = useTranslations('soiree.addition')
  const locale = useLocale()
  const units = useSoireeUnits()
  const playerOf = useSoireePlayers(soiree)
  const games = useLocalizedGames()
  const title = (id: string) => games.find((g) => g.id === id)?.title ?? id
  const name = (id: string | null | undefined) => (id ? soiree.playerNames[id] ?? '?' : '')
  const summary = useMemo(() => soireeSummary(soiree), [soiree])
  const metric = summary.metric
  const date = new Date(soiree.finishedAt ?? soiree.createdAt)
  const nightNumber = soiree.bandeId ? readHistory().filter((e) => e.bandeId === soiree.bandeId).length : 1
  const [bandeName, setBandeName] = useState(soiree.bandeName || t('keep.default', { name: name(soiree.playerIds[0]) }))
  const [image, setImage] = useState<{ url: string; blob: Blob } | null>(null)
  const [format, setFormat] = useState<AdditionFormat>('feed')
  const [status, setStatus] = useState<string | null>(null)

  // L'addition tombe : salve de confettis et fanfare, une fois par soirée affichée.
  useEffect(() => {
    celebrate()
    playGameSound('victory')
  }, [soiree.id])

  const awardText = (a: SoireeAward) => ({
    title: t(`awards.${a.kind}.title`),
    who: a.playerId ? name(a.playerId) : title(a.gameId ?? ''),
    why: t(`awards.${a.kind}.why`, { count: a.value, game: title(a.gameId ?? '') }),
  })
  const momentText = (m: SoireeMoment) => {
    switch (m.kind) {
      case 'round-drinks':
        return m.topValue === m.total && m.total >= 2
          ? t('moments.roundDrinksAll', { game: title(m.gameId), total: m.total, name: name(m.topPlayerId) })
          : t('moments.roundDrinks', { game: title(m.gameId), total: m.total, top: m.topValue, name: name(m.topPlayerId) })
      case 'round-win':
        return t('moments.roundWin', { game: title(m.gameId), name: name(m.playerId) })
      case 'streak':
        return t('moments.streak', { name: name(m.playerId), count: m.count })
      case 'sober':
        return t('moments.sober', { name: name(m.playerId) })
    }
  }
  const payerLine = summary.payerId ? t('receipt.payer', { name: name(summary.payerId) }) : t('receipt.tie')

  const recap = () =>
    [
      t('recap.title', { bande: soiree.bandeName || t('receipt.table'), number: nightNumber }),
      '',
      ...summary.standings.map((s) => `${name(s.playerId)} : ${units(metric, s[metric])}`),
      '',
      summary.payerId ? t('recap.payer', { name: name(summary.payerId) }) : t('receipt.tie'),
      ...summary.awards.slice(0, 4).map((a) => {
        const x = awardText(a)
        return `${x.title} : ${x.who}`
      }),
      '',
      t('recap.footer'),
    ].join('\n')

  const copyRecap = async () => {
    try {
      await navigator.clipboard.writeText(recap())
      setStatus(t('share.copied'))
    } catch {
      setStatus(t('share.copyFailed'))
    }
  }

  const pickFormat = (next: AdditionFormat) => {
    if (next === format) return
    setFormat(next)
    if (image) URL.revokeObjectURL(image.url)
    setImage(null)
    setStatus(null)
  }

  const makeImage = async () => {
    setStatus(t('share.making'))
    try {
      const made = await drawAdditionImage({
        brand: t('receipt.brand'),
        title: t('title'),
        subtitle: t('receipt.night', { bande: soiree.bandeName || t('receipt.table'), number: nightNumber }),
        date: date.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }),
        rows: summary.standings.slice(0, 8).map((s) => ({ name: name(s.playerId), value: t(`receipt.short.${metric}`, { count: s[metric] }) })),
        payer: payerLine,
        awards: summary.awards.slice(0, 3).map((a) => t('share.award', { title: awardText(a).title, who: awardText(a).who })),
        moment: summary.moments[0] ? t('quote', { text: momentText(summary.moments[0]) }) : null,
        footer: t('recap.footer'),
        soft: soiree.soft,
        format,
      })
      setImage(made)
      setStatus(t('share.ready'))
    } catch {
      setStatus(t('share.failed'))
    }
  }

  const shareImage = async () => {
    if (!image) return
    const fileName = format === 'story' ? 'addition-pillaveur-story.png' : 'addition-pillaveur.png'
    const file = new File([image.blob], fileName, { type: 'image/png' })
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: t('title') })
        return
      }
    } catch {
      // Partage annulé ou refusé : l'enregistrement reste possible.
    }
    const a = document.createElement('a')
    a.href = image.url
    a.download = fileName
    a.click()
  }

  return (
    <>
      <StepHeader eyebrow={t('eyebrow')} title={t('title')} />

      <div className="soiree-receipt-edge">
        <div className="soiree-receipt soiree-print bg-carton px-5 pb-8 pt-6 text-[17px] font-medium leading-relaxed text-coal">
          <p className="text-center font-poster text-[34px] leading-none">{t('receipt.brand')}</p>
          <p className="mt-1 text-center text-[15px]">{t('receipt.counter')}</p>
          <hr className={RULE} />
          <p className="text-center">{t('receipt.night', { bande: soiree.bandeName || t('receipt.table'), number: nightNumber })}</p>
          <p className="text-center text-[15px]">
            {t('receipt.date', {
              date: date.toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' }),
              time: date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
            })}
          </p>
          <hr className={RULE} />
          {summary.standings.map((s) => (
            <p key={s.playerId} className="flex items-baseline gap-2">
              <span className="min-w-0 truncate">{name(s.playerId)}</span>
              <span aria-hidden className="dots-leader" />
              <span className="tabular-nums">{t(`receipt.short.${metric}`, { count: s[metric] })}</span>
            </p>
          ))}
          <hr className={RULE} />
          <p className="flex items-baseline gap-2 font-poster text-[30px] leading-[1.15]">
            <span>{t('receipt.total')}</span>
            <span aria-hidden className="dots-leader" />
            <span>{units(metric, metric === 'drinks' ? summary.totalDrinks : summary.totalWins)}</span>
          </p>
          <p className="flex items-baseline gap-2">
            <span>{t('receipt.rounds')}</span>
            <span aria-hidden className="dots-leader" />
            <span className="tabular-nums">{summary.roundsPlayed}/{soiree.rounds.length}</span>
          </p>
          <p className="soiree-stamp mt-5 rounded-lg border-[3px] border-current px-3 py-2.5 text-center font-poster text-[26px] leading-none text-suit-red">{payerLine}</p>
          <p className="mt-4 text-center text-[15px]">{t('receipt.thanks')}</p>
        </div>
      </div>

      <section className={PANEL}>
        <SoireeVote target={{ scope: 'soiree', soireeId: soiree.id }} soft={soiree.soft} value={soiree.vote} onVoted={onVote} />
      </section>

      {summary.games.length > 0 && (
        <section className="space-y-3" aria-label={t('gamesTitle')}>
          <SoireeHeading>{t('gamesTitle')}</SoireeHeading>
          <ul className="space-y-2.5">
            {summary.games.map((g, i) => (
              <li key={g.index} className="soiree-deal relative flex items-center gap-3 overflow-hidden rounded-2xl border-2 border-line bg-sheet p-2.5" style={{ animationDelay: `${i * 70}ms` }}>
                <span aria-hidden className="absolute inset-y-0 left-0 opacity-20" style={{ background: gamePoster(g.gameId).color, width: `${Math.round((g.drinks / Math.max(1, summary.totalDrinks)) * 100)}%` }} />
                <GameBadge gameId={g.gameId} size="sm" className="relative" />
                <span className="relative min-w-0 flex-1">
                  <span className="block font-poster text-[24px] leading-none">{title(g.gameId)}</span>
                  {metric === 'drinks' && g.topPlayerId && g.topDrinks > 0 && (
                    <span className="mt-0.5 block text-sm font-semibold text-ink/75">
                      {g.topDrinks === g.drinks && g.drinks >= 2
                        ? t('gameTopAll', { name: name(g.topPlayerId) })
                        : t('gameTop', { name: name(g.topPlayerId), count: g.topDrinks })}
                    </span>
                  )}
                </span>
                <span className="relative shrink-0 font-poster text-[22px] leading-none">{units(metric, metric === 'drinks' ? g.drinks : g.wins)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {summary.awards.length > 0 && (
        <section className="space-y-3" aria-label={t('awardsTitle')}>
          <SoireeHeading>{t('awardsTitle')}</SoireeHeading>
          <div className="grid grid-cols-2 gap-2.5">
            {summary.awards.map((a, i) => {
              const card = AWARD_CARD[a.kind]
              const x = awardText(a)
              return (
                <div
                  key={a.kind}
                  className="soiree-deal relative flex flex-col items-center gap-1 rounded-[18px] last:odd:col-span-2 border-[2.5px] border-line bg-sheet px-3 pb-3.5 pt-4 text-center"
                  style={{ animationDelay: `${300 + i * 90}ms` }}
                >
                  <span aria-hidden className={cn('absolute left-2.5 top-2 text-center font-poster text-[23px] leading-[0.9]', card.red && 'text-suit-red')}>
                    {card.rank}
                    <span className="block font-sans text-lg leading-none">{card.suit}</span>
                  </span>
                  {a.playerId ? <PlayerPawn look={playerOf(a.playerId).look} height={84} /> : a.gameId && <GameBadge gameId={a.gameId} className="my-3.5" />}
                  <span className="mt-1 text-sm font-bold text-pop">{x.title}</span>
                  <span className="max-w-full truncate font-poster text-[27px] leading-none">{x.who}</span>
                  <span className="text-pretty text-sm font-medium leading-snug">{x.why}</span>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {summary.moments.length > 0 && (
        <section className="space-y-3" aria-label={t('momentsTitle')}>
          <SoireeHeading>{t('momentsTitle')}</SoireeHeading>
          {summary.moments.map((m, i) => (
            <blockquote key={i} className="text-balance rounded-[18px] border-[2.5px] border-line bg-gold px-4 py-3.5 font-poster text-[27px] leading-[1.02] text-coal">
              {t('quote', { text: momentText(m) })}
            </blockquote>
          ))}
        </section>
      )}

      <section className={cn(PANEL, 'space-y-3')} aria-label={t('share.title')}>
        <SoireeHeading>{t('share.title')}</SoireeHeading>
        <div className="grid grid-cols-2 gap-[2.5px] overflow-hidden rounded-2xl border-[2.5px] border-line bg-line" role="group" aria-label={t('share.format')}>
          {ADDITION_FORMATS.map((option) => {
            const active = format === option
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                onClick={() => pickFormat(option)}
                className={cn(
                  'px-2 py-2.5 text-center transition-colors focus-visible:relative focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus',
                  active ? 'bg-gold text-coal' : 'bg-sheet text-ink hover:bg-[#ffeec2]'
                )}
              >
                <span className="block font-poster text-[23px] leading-none">{t(`share.formats.${option}.label`)}</span>
                <span className="mt-1 block text-sm font-semibold">{t(`share.formats.${option}.hint`)}</span>
              </button>
            )
          })}
        </div>
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- image générée sur l'appareil (data/blob)
          <img
            src={image.url}
            alt={t('share.alt')}
            className={cn('rounded-xl border-2 border-line', format === 'story' ? 'mx-auto max-h-[70vh] w-auto' : 'w-full')}
          />
        ) : (
          <Button variant="quiet" size="game" className="w-full" onClick={makeImage}>
            <ImageIcon aria-hidden className="mr-2 h-5 w-5" />
            {t('share.make')}
          </Button>
        )}
        {image && (
          <Button variant="primary" size="game" className="w-full" onClick={shareImage}>
            <Share2 aria-hidden className="mr-2 h-5 w-5" />
            {t('share.share')}
          </Button>
        )}
        <Button variant="quiet" size="game" className="w-full" onClick={copyRecap}>
          <Copy aria-hidden className="mr-2 h-5 w-5" />
          {t('share.copy')}
        </Button>
        {status && <p role="status" className="text-center text-[15px] font-semibold">{status}</p>}
      </section>

      <section className={cn(PANEL, 'space-y-3')} aria-label={t('keep.title')}>
        {soiree.bandeId ? (
          <>
            <SoireeHeading>{soiree.bandeName}</SoireeHeading>
            <p className="text-[15px] font-medium">{t('keep.known', { name: soiree.bandeName, count: nightNumber })}</p>
          </>
        ) : (
          <>
            <SoireeHeading>{t('keep.title')}</SoireeHeading>
            <p className="text-[15px] font-medium">{t('keep.lead')}</p>
            <label className="block text-[15px] font-bold" htmlFor="soiree-bande-name">{t('keep.label')}</label>
            <input
              id="soiree-bande-name"
              value={bandeName}
              onChange={(e) => setBandeName(e.target.value)}
              maxLength={28}
              autoComplete="off"
              className="h-14 w-full rounded-2xl border-[2.5px] border-line bg-sheet px-4 text-lg font-semibold text-ink focus:outline focus:outline-[3px] focus:outline-offset-2 focus:outline-focus"
            />
            <Button variant="primary" size="game" className="w-full" onClick={() => onKeepBande(bandeName.trim() || t('keep.default', { name: name(soiree.playerIds[0]) }))}>
              {t('keep.save')}
            </Button>
          </>
        )}
        <Link href="/soiree/stats" className="inline-flex items-center gap-2 py-1 text-[15px] font-bold underline underline-offset-4">
          <BarChart3 aria-hidden className="h-5 w-5" />
          {t('stats')}
        </Link>
      </section>

      <SoireeCta>
        <Button variant="primary" size="page" className="w-full" onClick={onRevanche}>
          {t('revanche')}
        </Button>
        <div className="grid grid-cols-2 gap-2.5">
          <Button variant="quiet" size="game" onClick={onNew}>{t('new')}</Button>
          <Button variant="quiet" size="game" asChild>
            <Link href="/">{t('home')}</Link>
          </Button>
        </div>
      </SoireeCta>
    </>
  )
}
