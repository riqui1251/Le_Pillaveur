"use client"

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronRight } from 'lucide-react'
import { AmbianceModeToggle } from '@/components/auth/AmbianceModeToggle'
import { useHiddenGamesPurge } from '@/components/soiree/useHiddenGamesPurge'
import { useSoiree } from '@/components/soiree/useSoiree'
import { useGameCatalog } from '@/hooks/useGameCatalog'
import { useAuth } from '@/hooks/useAuth'
import { Link } from '@/i18n/navigation'
import { isGameInCatalog, isGameListed } from '@/lib/game-catalog'
import { GAMES } from '@/lib/games'
import { readBandes, readHistory, type SoireeBande } from '@/lib/soiree/storage'
import { seatedIds } from '@/lib/soiree/state'
import type { SoireeHistoryEntry } from '@/lib/soiree/summary'
import { getSafeStorage } from '@/lib/storage'
import { HandOfCards, ModeNames } from './HandOfCards'
import { LibreDetail, RafaleDetail, SoireeDetail } from './HomeDetails'
import { DEFAULT_HOME_PICK, HOME_PICK_KEY, HOME_PICK_PARAM, SOIREE_PLAYERS, initialHomePick, parseHomePick, type HomePick } from './home-choice'
import '@/styles/home.css'

type LastBande = { bande: SoireeBande; night: number; last: SoireeHistoryEntry | null }

function readStoredPick(): HomePick | null {
  try {
    return parseHomePick(getSafeStorage()?.getItem(HOME_PICK_KEY) ?? null)
  } catch {
    return null
  }
}

function storePick(pick: HomePick) {
  try {
    getSafeStorage()?.setItem(HOME_PICK_KEY, pick)
  } catch {
    // Stockage refusé (navigation privée) : le choix vaut pour cette visite.
  }
}

const bannerClass =
  'mx-auto mb-3 flex w-full max-w-[560px] items-center gap-3 rounded-2xl border-[2.5px] border-line bg-gold px-4 py-2.5 text-coal transition-colors hover:bg-gold-strong lg:mx-0'

function Banner({ title, text }: { title: string; text: string }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-poster text-[25px] leading-none">{title}</span>
        <span className="mt-0.5 block truncate text-sm font-semibold">{text}</span>
      </span>
      <ChevronRight aria-hidden className="h-6 w-6 shrink-0" strokeWidth={3} />
    </>
  )
}

/** La reprise d'une soirée en cours, sinon la revanche de la dernière bande. */
function SoireeBanners() {
  const t = useTranslations('soiree.home')
  const { soiree, ready, save } = useSoiree()
  useHiddenGamesPurge(soiree, save)
  const [lastBande, setLastBande] = useState<LastBande | null>(null)

  useEffect(() => {
    const bande = readBandes()[0]
    if (!bande) return
    const history = readHistory().filter((entry) => entry.bandeId === bande.id)
    setLastBande({ bande, night: history.length + 1, last: history[0] ?? null })
  }, [])

  const inProgress = ready && soiree !== null && soiree.phase !== 'finished'
  const lastPayer = lastBande?.last?.payerId
    ? lastBande.last.players.find((p) => p.id === lastBande.last?.payerId)?.name ?? null
    : null

  if (inProgress && soiree) {
    return (
      <Link href="/soiree" className={bannerClass}>
        <Banner
          title={t('resume.title', { round: Math.min(soiree.current + 1, soiree.rounds.length), total: soiree.rounds.length })}
          text={seatedIds(soiree).map((id) => soiree.playerNames[id]).join(', ')}
        />
      </Link>
    )
  }

  if (!lastBande) return null
  return (
    <Link href={{ pathname: '/soiree', query: { bande: lastBande.bande.id } }} className={bannerClass}>
      <Banner
        title={`${t('revenge.eyebrow')} ${t('revenge.title', { name: lastBande.bande.name, number: lastBande.night })}`}
        text={lastBande.last ? (lastPayer ? t('revenge.lastPayer', { name: lastPayer }) : t('revenge.lastTie')) : t('revenge.ready')}
      />
    </Link>
  )
}

/** Le carton suit la hauteur de ce qu'il porte, sans à-coup : la main posée dessus descend avec lui. */
function Unfolding({ children }: { children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number>()
  useEffect(() => {
    const el = inner.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setHeight(el.offsetHeight))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return (
    <div style={{ height }} className="transition-[height] duration-500 motion-reduce:transition-none">
      <div ref={inner}>{children}</div>
    </div>
  )
}

/** L'accueil : une main montre une carte, Mode Soirée, La Rafale ou Jeu libre, les autres derrière ; le carton du bas suit celle de devant. */
export function HomeLanding() {
  const t = useTranslations('soiree.home')
  const tNav = useTranslations('nav')
  const { user, loading } = useAuth()
  const { hiddenIds } = useGameCatalog()
  const gameCount = useMemo(() => GAMES.filter((game) => isGameInCatalog(game, hiddenIds)).length, [hiddenIds])
  const rafale = useMemo(() => GAMES.some((game) => game.id === 'rafale' && isGameListed(game, hiddenIds)), [hiddenIds])

  const [picked, setPick] = useState<HomePick>(DEFAULT_HOME_PICK)
  const pick = picked === 'rafale' && !rafale ? 'soiree' : picked
  const [count, setCount] = useState<number>(SOIREE_PLAYERS.initial)
  const [choiceReady, setChoiceReady] = useState(false)
  const [announce, setAnnounce] = useState('')
  const [revealOnPick, setRevealOnPick] = useState(false)
  const sheet = useRef<HTMLDivElement>(null)
  const playMode = user?.playMode ?? null

  // Le stockage et la session ne se lisent qu'après montage : le premier rendu
  // reste celui du serveur, sans écart d'hydratation.
  useEffect(() => {
    if (loading || choiceReady) return
    const asked = parseHomePick(new URLSearchParams(window.location.search).get(HOME_PICK_PARAM))
    setPick(asked ?? initialHomePick({ playMode, stored: readStoredPick() }))
    setChoiceReady(true)
  }, [loading, choiceReady, playMode])

  // Écran trop bas pour que le carton y tienne sous les cartes : on descend jusqu'à lui.
  useEffect(() => {
    if (!revealOnPick) return
    setRevealOnPick(false)
    const el = sheet.current
    if (!el || getComputedStyle(el).position !== 'relative' || el.getBoundingClientRect().top <= window.innerHeight - 260) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'end' })
  }, [revealOnPick, pick])

  const choose = (next: HomePick) => {
    if (next === pick) return
    // Un geste passe avant le choix gardé, que la session n'a peut-être pas encore laissé lire.
    setChoiceReady(true)
    setPick(next)
    storePick(next)
    setAnnounce(t(`modes.picked.${next}`))
    setRevealOnPick(true)
  }

  return (
    <div className="home">
      <div className="home-top">
        <SoireeBanners />
        <h1 className="home-title">{tNav('brand')}</h1>
      </div>

      <HandOfCards pick={pick} onPick={choose} gameCount={gameCount} rafale={rafale} />
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      <div ref={sheet} className="home-sheet">
        <ModeNames pick={pick} onPick={choose} rafale={rafale} />
        <AmbianceModeToggle hint="app" />
        <Unfolding>
          {pick === 'soiree' ? (
            <SoireeDetail count={count} onCount={setCount} />
          ) : pick === 'rafale' ? (
            <RafaleDetail />
          ) : (
            <LibreDetail gameCount={gameCount} />
          )}
        </Unfolding>
      </div>
    </div>
  )
}
