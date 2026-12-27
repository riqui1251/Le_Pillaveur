"use client"

import { Suspense, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { useHubGames, type HubGame } from '@/hooks/useHubGames'
import { Notice } from '@/components/ui/Notice'
import { Link } from '@/i18n/navigation'
import { MOOD_IDS, drawableGames, gamePoster, type MoodId } from '@/lib/moods'
import { letteringWidth } from '@/lib/moods/lettering'
import { HUB_CLOSED } from '@/lib/moods/view'
import { AllGames } from './AllGames'
import { GamePoster } from './GamePoster'
import { ChevronIcon, DiceIcon } from './icons'
import { JoinByCode } from './JoinByCode'
import { MoodBands } from './MoodBands'
import { MoodPanel } from './MoodPanel'
import { originOf, type Opened } from './origin'
import { HubViewFromUrl, useHubView } from './useHubView'
import '@/styles/moods.css'

const ALL_GAMES_ID = 'tous-les-jeux'
const scope = 'mood-scope'

/**
 * Le hub des jeux : « On a envie de… » et six réponses. On choisit une
 * envie, puis un jeu parmi cinq à huit, et c'est son affiche qui demande
 * comment on joue et avec qui. Le catalogue entier reste à un toucher, le dé
 * choisit pour ceux qui ne veulent pas choisir, et « J'ai un code » mène droit
 * à la table d'un ami.
 */
export function MoodHub({
  solo,
  children,
}: {
  solo: boolean
  /** Ce qui presse (partie à reprendre, invitation, tables ouvertes), entre le titre et les envies. */
  children?: ReactNode
}) {
  const t = useTranslations('hub.moods')
  const tHub = useTranslations('hub.jeux')
  const hub = useHubGames(solo)
  const { view, sync, open, swap, close } = useHubView()
  const [mood, setMood] = useState<Opened<MoodId> | null>(null)
  const [game, setGame] = useState<Opened<string> | null>(null)
  const [drawn, setDrawn] = useState<string | null>(null)
  const [listed, setListed] = useState(false)
  const foot = useRef<HTMLDivElement>(null)

  // Le mot le plus long donne le corps des six : sur une affiche, ils ont la même taille.
  const widest = Math.max(...MOOD_IDS.map((id) => letteringWidth(t(`names.${id}`), -0.025)))
  const scopeStyle = {
    '--mood-em': widest.toFixed(3),
    // Rangées sur téléphone, tablette et ordinateur : une envie sans jeu (mode solo) laisse sa place aux autres.
    '--rows-1': hub.groups.length,
    '--rows-2': Math.ceil(hub.groups.length / 2),
    '--rows-3': Math.ceil(hub.groups.length / 3),
  } as CSSProperties

  const moodId = hub.groups.some((group) => group.mood.id === view.mood) ? view.mood : null
  const gameId = hub.listed.some((g) => g.id === view.game) ? view.game : null

  const openMood = (id: MoodId, element: HTMLElement) => {
    setMood({ id, origin: originOf(element) })
    open({ ...HUB_CLOSED, mood: id })
  }
  const openGame = (picked: HubGame, element: HTMLElement) => {
    setGame({ id: picked.id, origin: originOf(element) })
    setDrawn(null)
    open({ ...HUB_CLOSED, mood: view.mood, game: picked.id })
  }
  const draw = (element: HTMLElement) => {
    const pool = drawableGames(hub.games, { blocked: hub.isUnplayable, fits: hub.table && !hub.soloBots ? hub.fitsTable : null })
    const others = pool.filter((g) => g.id !== drawn)
    const choices = others.length > 0 ? others : pool
    const picked = choices[Math.floor(Math.random() * choices.length)]
    if (!picked) return
    const origin = originOf(element)
    if (gameId === null) {
      setGame({ id: picked.id, origin })
      open({ ...HUB_CLOSED, game: picked.id })
    } else {
      // Relancé depuis l'affiche : la nouvelle s'ouvre par-dessus l'ancienne,
      // et refermer rend la main au dé du hub.
      setGame((last) => ({ id: picked.id, origin: { ...origin, element: last?.origin.element ?? element, over: gamePoster(gameId).color } }))
      swap({ ...HUB_CLOSED, game: picked.id })
    }
    setDrawn(picked.id)
  }
  const toggleList = () => {
    setListed(!listed)
    if (!listed) requestAnimationFrame(() => foot.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
  }

  const dice = (className: string) => (
    <button type="button" className={className} onClick={(event) => draw(event.currentTarget)}>
      <DiceIcon />
      {t('random')}
    </button>
  )

  return (
    <div className={scope} style={scopeStyle}>
      <Suspense fallback={null}>
        <HubViewFromUrl onChange={sync} />
      </Suspense>

      <div className="mood-top">
        <h2 className="mood-title">{t('title')}</h2>
        {dice('mood-pill mood-top-dice')}
        <button type="button" data-tour="hub-code" className="mood-pill" aria-haspopup="dialog" onClick={() => open({ ...HUB_CLOSED, code: true })}>
          {t('code')}
        </button>
      </div>

      <div className="mood-alerts">
        {hub.soloBots && (
          <Notice>
            <strong className="font-bold">{tHub('soloBanner.title')}</strong> {tHub('soloBanner.text')}{' '}
            <Link href="/jeux" className="whitespace-nowrap font-bold underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line">
              {tHub('soloBanner.showAll')}
            </Link>
          </Notice>
        )}
        {children}
      </div>

      {hub.groups.length > 0 ? (
        <MoodBands moods={hub.groups.map((group) => group.mood)} paused={moodId !== null || gameId !== null || view.code} onOpen={openMood} />
      ) : (
        <p className="px-6 py-16 text-center font-medium text-ink">{tHub('emptyTitle')}</p>
      )}

      <div ref={foot} className="mood-foot">
        {dice('mood-foot-dice')}
        <button type="button" aria-expanded={listed} aria-controls={ALL_GAMES_ID} onClick={toggleList}>
          {t('all')}
          <ChevronIcon />
        </button>
      </div>
      <AllGames id={ALL_GAMES_ID} open={listed} hub={hub} onPick={openGame} />

      <MoodPanel
        moodId={moodId}
        hub={hub}
        opened={mood}
        scope={scope}
        scopeStyle={scopeStyle}
        onPick={openGame}
        onClose={close}
      />
      <GamePoster
        gameId={gameId}
        way={view.way}
        hub={hub}
        opened={game}
        scope={scope}
        onAgain={gameId !== null && gameId === drawn ? draw : null}
        onWay={(way) => open({ ...view, way })}
        onClose={close}
      />
      <JoinByCode open={view.code} onClose={close} />
    </div>
  )
}
