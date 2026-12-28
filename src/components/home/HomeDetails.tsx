"use client"

import { useCallback, useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { Minus, Plus } from 'lucide-react'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { useAuth } from '@/hooks/useAuth'
import { useOnlineEntry } from '@/hooks/useOnlineEntry'
import { Link, useRouter } from '@/i18n/navigation'
import { gameTableHref } from '@/lib/moods/view'
import { lineupPawns } from '@/lib/pawns/look'
import { cn } from '@/lib/utils'
import { SOIREE_PLAYERS } from './home-choice'

/** Mode Soirée : combien on est, et on y va. */
export function SoireeDetail({ count, onCount }: { count: number; onCount: (count: number) => void }) {
  const t = useTranslations('soiree.home')
  const router = useRouter()
  const pawns = useMemo(() => lineupPawns(SOIREE_PLAYERS.max), [])

  return (
    <section aria-labelledby="home-detail-title" className="home-detail">
      <div className="home-count" role="group" aria-label={t('countLabel')}>
        <h2 id="home-detail-title">{t('title')}</h2>
        <button
          type="button"
          onClick={() => onCount(Math.max(SOIREE_PLAYERS.min, count - 1))}
          disabled={count <= SOIREE_PLAYERS.min}
          aria-label={t('less')}
        >
          <Minus aria-hidden className="h-6 w-6" strokeWidth={3.6} />
        </button>
        <output aria-live="polite">
          {count}
          <span className="sr-only"> {t('players', { count })}</span>
        </output>
        <button
          type="button"
          onClick={() => onCount(Math.min(SOIREE_PLAYERS.max, count + 1))}
          disabled={count >= SOIREE_PLAYERS.max}
          aria-label={t('more')}
        >
          <Plus aria-hidden className="h-6 w-6" strokeWidth={3.6} />
        </button>
      </div>
      <div aria-hidden className="home-crew">
        {pawns.slice(0, count).map((look, i) => (
          <span key={i}>
            <PlayerPawn look={look} height={62} className="!h-[var(--pawn-h)] !w-[calc(var(--pawn-h)*0.704)]" />
          </span>
        ))}
      </div>
      <button type="button" className="home-cta" onClick={() => router.push(`/soiree?joueurs=${count}`)}>
        {t('start')}
      </button>
    </section>
  )
}

/** La Rafale : la série de la semaine tout seul, ou une table où chacun a son téléphone. */
export function RafaleDetail() {
  const t = useTranslations('soiree.home.rafale')
  const router = useRouter()
  const { user } = useAuth()
  const online = useOnlineEntry(useCallback(() => router.push('/games/rafale'), [router]))
  return (
    <section aria-labelledby="home-detail-title" className="home-detail home-libre">
      <h2 id="home-detail-title">{t('title')}</h2>
      <p>{t('lead')}</p>
      <div className="home-ctas">
        <Link href="/games/rafale?solo=1" className="home-cta">
          {t('solo')}
        </Link>
        {user ? (
          <button
            type="button"
            className="home-cta home-cta-blue"
            disabled={online.busy}
            onClick={() => online.ask({ kind: 'open', gameId: 'rafale', bots: 0 })}
          >
            {t('table')}
          </button>
        ) : (
          <Link href={gameTableHref('rafale', 'chacun')} className="home-cta home-cta-blue">
            {t('table')}
          </Link>
        )}
      </div>
      {online.refusal && (
        <p role="alert" className="mt-2 text-center text-[15px] font-bold text-pop">
          {online.refusal}
        </p>
      )}
    </section>
  )
}

/** Rien à choisir ici : c'est l'affiche du jeu qui demande comment on y joue, et avec qui. */
export function LibreDetail({ gameCount }: { gameCount: number }) {
  const t = useTranslations('soiree.home')
  return (
    <section aria-labelledby="home-detail-title" className="home-detail home-libre">
      <h2 id="home-detail-title">{t('libre.title')}</h2>
      <p>{t('libre.lead')}</p>
      <Link href="/jeux" className={cn('home-cta', 'home-cta-blue')}>
        {t('libre.cta', { count: gameCount })}
      </Link>
    </section>
  )
}
