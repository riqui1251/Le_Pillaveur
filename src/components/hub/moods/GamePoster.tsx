"use client"

import { useCallback, useRef, useState, type CSSProperties, type MutableRefObject } from 'react'
import { useTranslations } from 'next-intl'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { requestAgeVerification } from '@/components/legal/AgeGate'
import { PawnFigure, type TablePawn } from '@/components/table-scene/TableScene'
import { useAuth } from '@/hooks/useAuth'
import { useGameDifficulty, useGameDrinkLevel } from '@/hooks/useGameCatalog'
import type { HubGame, HubGames } from '@/hooks/useHubGames'
import { useLocalTable } from '@/hooks/useLocalTable'
import { useOnlineEntry } from '@/hooks/useOnlineEntry'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { useOnlineTablePawns } from '@/hooks/useTablePawns'
import { useRouter } from '@/i18n/navigation'
import { getGameById, soloBotsCount } from '@/lib/games'
import { enterLocalPlay } from '@/lib/local-play-client'
import { gamePoster, posterBackground } from '@/lib/moods'
import { fitTitle } from '@/lib/moods/lettering'
import { asksWho, seatsOf, type TableWay } from '@/lib/moods/ways'
import { isCapacitorApp } from '@/lib/native-app'
import { noteTableHere } from '@/lib/table-here'
import { tablePawnOf } from '@/lib/table-pawns'
import { cn } from '@/lib/utils'
import { AlcoholPill } from './AlcoholPill'
import { Hero } from './Hero'
import { BackIcon, DiceIcon } from './icons'
import { Mascot } from './Mascot'
import { originFor, originStyle, type Box, type Opened, type Origin } from './origin'
import { useDevice } from './useDevice'
import { useHubDialog } from './useHubDialog'
import { OnlyWay, SetTable, WayCards } from './Ways'
import { WhoOpens } from './WhoOpens'
import { WhoPlays } from './WhoPlays'

/** Corps d'un titre selon son nombre de lignes, sur la maquette (390 px de large, 344 utiles). */
const TITLE_SPACE = { width: 344, cap: (lines: number) => (lines === 1 ? 124 : lines === 2 ? 104 : 84), tracking: -0.02 }

/** Affiché en grand le temps d'ouvrir la page du jeu. */
type Departure = { text: string; pawns: readonly TablePawn[] }

/**
 * L'affiche d'un jeu : son personnage en grand, son nom, ce qu'il faut savoir,
 * et comment on y joue. C'est ici, au moment de jouer, qu'on demande qui joue :
 * jamais avant, et jamais pour un jeu qui n'en a pas besoin.
 */
export function GamePoster({
  gameId,
  way,
  hub,
  opened,
  scope,
  onAgain,
  onWay,
  onClose,
}: {
  gameId: string | null
  /** Façon de jouer choisie, dont on réunit la table. */
  way: TableWay | null
  hub: HubGames
  opened: Opened<string> | null
  scope: string
  /** Affiche tirée au sort : de quoi relancer le dé sans revenir en arrière. */
  onAgain: ((element: HTMLElement) => void) | null
  onWay: (way: TableWay) => void
  onClose: () => void
}) {
  const { modal, contentProps } = useHubDialog(gameId !== null)
  const [last, setLast] = useState(gameId)
  if (gameId && gameId !== last) setLast(gameId)
  const shown = gameId ?? last
  const origin = originFor(opened, shown)
  const game = hub.listed.find((g) => g.id === shown)

  return (
    <DialogPrimitive.Root open={gameId !== null} onOpenChange={(open) => !open && onClose()} modal={modal}>
      <DialogPrimitive.Portal>
        {game && (
          <DialogPrimitive.Content
            data-from={origin ? 'element' : undefined}
            className={cn(scope, 'mood-poster')}
            style={{ ...originStyle(origin), '--mood-color': gamePoster(game.id).color, '--mood-ink': gamePoster(game.id).ink } as CSSProperties}
            {...contentProps}
            onOpenAutoFocus={(event) => {
              // « Changer » précède « Jouer à 4 » dans la page : au clavier, jouer d'abord.
              const play = event.currentTarget instanceof HTMLElement ? event.currentTarget.querySelector<HTMLElement>('.mood-table .mood-play') : null
              if (!play) return
              event.preventDefault()
              play.focus({ preventScroll: true })
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              origin?.element.focus({ preventScroll: true })
            }}
          >
            <Poster key={game.id} game={game} way={way} hub={hub} origin={origin} onAgain={onAgain} onWay={onWay} />
          </DialogPrimitive.Content>
        )}
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

function Poster({
  game,
  way,
  hub,
  origin,
  onAgain,
  onWay,
}: {
  game: HubGame
  way: TableWay | null
  hub: HubGames
  origin: Origin | null
  onAgain: ((element: HTMLElement) => void) | null
  onWay: (way: TableWay) => void
}) {
  const t = useTranslations('hub.moods')
  const tTable = useTranslations('hub.table')
  const tCommon = useTranslations('common')
  const router = useRouter()
  const { user, setPlayMode } = useAuth()
  const [departure, setDeparture] = useState<Departure | null>(null)
  const [refusal, setRefusal] = useState<string | null>(null)
  const seen = useRef<Box | null>(origin?.head ?? null)
  // Une adresse peut demander l'impossible (un jeu qui n'existe qu'en ligne, un autre sans prénoms) : l'affiche reste.
  const asking = way !== null && hub.waysOf(game).includes(way) && asksWho(game, way) ? way : null
  const screen = asking === 'ici' ? 'who' : asking === 'chacun' && !user ? 'name' : 'poster'
  // « Qui joue ? » laisse sa place à la page du jeu : revenir en arrière rend l'affiche, table réunie.
  const covers = screen !== 'poster'
  const openPage = useCallback((path: string) => (covers ? router.replace(path) : router.push(path)), [router, covers])
  const online = useOnlineEntry(useCallback((gameId: string) => openPage(getGameById(gameId)?.path ?? '/jeux'), [openPage]))

  const background = posterBackground(gamePoster(game.id))

  /** Autour de cet appareil : la table est prête, on y va. */
  const playHere = async (seated: readonly TablePawn[]) => {
    setRefusal(null)
    setDeparture({ text: t('go'), pawns: seated })
    if (game.soloRanked) return openPage(`${game.path}?solo=1`)
    if (user?.playMode === 'online') {
      const refused = await setPlayMode('local')
      if (refused) {
        setDeparture(null)
        return setRefusal(refused)
      }
    }
    // Un visiteur garde ainsi l'accès à ses joueurs (icônes, couleurs) : rien n'attend cette réponse.
    if (!user) void enterLocalPlay().catch(() => undefined)
    if (seated.length > 0) noteTableHere()
    openPage(game.path)
  }
  const openTable = () => online.ask({ kind: 'open', gameId: game.id, bots: hub.soloBots ? soloBotsCount(game) : 0 })
  const choose = async (next: TableWay) => {
    if (next === 'ici') return asksWho(game, 'ici') ? onWay('ici') : playHere([])
    if (user) return openTable()
    if (await requestAgeVerification()) onWay('chacun')
  }

  return (
    <>
      <div className="mood-poster-ground" style={{ background }} />
      <div className="mood-poster-scroll" data-screen={screen}>
        {screen === 'who' ? (
          <WhoPlays game={game} seen={seen} refusal={refusal} onGo={(seated) => void playHere(seated)} />
        ) : screen === 'name' ? (
          <WhoOpens game={game} seen={seen} onNamed={openTable} />
        ) : (
          <Front
            game={game}
            hub={hub}
            seen={seen}
            refusal={refusal ?? online.refusal}
            onPick={(next) => void choose(next)}
            onPlayHere={(seated) => void playHere(seated)}
          />
        )}
      </div>
      <DialogPrimitive.Close
        data-tour="hub-poster-close"
        // Une table qui tarde à s'ouvrir (réseau lent) : on peut toujours revenir.
        data-over={(online.busy && !departure) || undefined}
        className="mood-round mood-round-left"
        aria-label={tCommon('back')}
      >
        <BackIcon />
      </DialogPrimitive.Close>
      {screen === 'poster' && (
        <>
          {onAgain && (
            <button type="button" className="mood-round mood-round-again" aria-label={t('again')} onClick={(event) => onAgain(event.currentTarget)}>
              <DiceIcon />
            </button>
          )}
          <AlcoholPill />
        </>
      )}
      {(departure || online.busy) && (
        <div role="status" data-waiting={!departure || undefined} className="mood-go" style={{ background }}>
          <Mascot id={game.id} />
          <p>{departure?.text ?? tTable('opening')}</p>
          {departure && departure.pawns.length > 0 && (
            <span aria-hidden className="mood-go-pawns">
              {departure.pawns.map((pawn, index) => (
                <span key={pawn.id} style={{ '--turn': index } as CSSProperties}>
                  <PawnFigure look={pawn.look} />
                </span>
              ))}
            </span>
          )}
        </div>
      )}
    </>
  )
}

/** Le devant de l'affiche : le jeu, et comment on y joue. */
function Front({
  game,
  hub,
  seen,
  refusal,
  onPick,
  onPlayHere,
}: {
  game: HubGame
  hub: HubGames
  seen: MutableRefObject<Box | null>
  refusal: string | null
  onPick: (way: TableWay) => void
  onPlayHere: (seated: readonly TablePawn[]) => void
}) {
  const t = useTranslations('hub.moods')
  const tTable = useTranslations('hub.table')
  const tHub = useTranslations('hub.jeux')
  const tCatalog = useTranslations('games.catalog')
  const tCommon = useTranslations('common')
  const tOffline = useTranslations('offline')
  const tAmbiance = useTranslations('hub.ambianceMode')
  const device = useDevice()
  const difficultyOf = useGameDifficulty()
  const drinkLevelOf = useGameDrinkLevel()
  const local = useLocalTable()
  const { room } = useOnlineRoom()
  const onlinePlayers = (room?.members ?? []).map((member) => ({ id: member.userId, name: member.displayName }))
  const onlinePawns = useOnlineTablePawns(onlinePlayers, room?.members ?? [])
  // « Changer » : la table est prête, mais on veut quand même choisir.
  const [asking, setAsking] = useState(false)

  const title = fitTitle(game.title, TITLE_SPACE)
  const ways = hub.waysOf(game)
  const only = ways.length === 1 ? ways[0] : null
  const table = !asking && hub.fitsTable(game) ? hub.table : null
  const unplayable = hub.isUnplayable(game)
  const seats = seatsOf(game, ways.length > 0 ? ways : ['ici'])

  const facts = [
    seats.max === undefined
      ? t('facts.from', { min: seats.min })
      : seats.max === seats.min
        ? t('facts.exact', { count: seats.min })
        : t('facts.range', { min: seats.min, max: seats.max }),
    tCommon(`difficulty.levels.${difficultyOf(game.id)}`),
    !hub.isSoft && tCommon(`drinkLevel.short.${drinkLevelOf(game.id)}`),
    only === 'chacun' && game.botsFillable && tHub('botsBadge'),
    game.beta && tHub('betaHint'),
  ].filter((fact): fact is string => Boolean(fact))

  const reason = hub.soloBots
    ? tTable('why.bots')
    : game.onlineOnly || !game.onlineReady
      ? tCatalog(`${game.id}.why`, { one: tTable(`one.${device}`) })
      : tTable('why.soft', { one: tTable(`one.${device}`) })

  return (
    <>
      <div className="mood-stage">
        <Hero id={game.id} seen={seen} />
      </div>
      <div className="mood-copy">
        <DialogPrimitive.Title
          className="mood-poster-title"
          data-lines={title.lines.length}
          data-roofed={title.roofed || undefined}
          style={{ '--title-em': title.em.toFixed(3) } as CSSProperties}
        >
          {title.lines.map((line) => (
            <span key={line}>{line} </span>
          ))}
        </DialogPrimitive.Title>
        <DialogPrimitive.Description className="mood-poster-text">{game.description}</DialogPrimitive.Description>
        <p className="mood-facts">
          {facts.map((fact, k) => (
            <span key={k}>
              {fact}
              {k < facts.length - 1 && ' · '}
            </span>
          ))}
        </p>
        {refusal && (
          <p role="alert" className="mood-refusal">
            {refusal}
          </p>
        )}
        {table ? (
          <SetTable
            way={table.way}
            names={table.names}
            count={table.count}
            pawns={
              table.way === 'ici'
                ? local.seated
                : onlinePlayers.map((player) => ({ ...player, look: tablePawnOf(onlinePawns, player.id, player.name).look }))
            }
            // Une table en ligne se change depuis sa salle : rien à demander ici si le jeu n'existe qu'en ligne.
            onChange={only === 'chacun' ? null : () => (only ? onPick(only) : setAsking(true))}
          >
            <button
              type="button"
              data-tour="hub-play"
              className="mood-play"
              onClick={() => (table.way === 'ici' ? onPlayHere(local.seated) : onPick('chacun'))}
            >
              {tTable('set.play', { count: table.count })}
            </button>
          </SetTable>
        ) : ways.length > 1 ? (
          <WayCards game={game} off={hub.browserOnline ? {} : { chacun: tOffline('title') }} onPick={onPick} />
        ) : only ? (
          <OnlyWay way={only} reason={unplayable ? tOffline('unavailable') : reason}>
            <button
              type="button"
              data-tour="hub-play"
              aria-disabled={unplayable || undefined}
              className="mood-play"
              data-off={unplayable || undefined}
              onClick={() => !unplayable && onPick(only)}
            >
              {unplayable ? tOffline('title') : t('play')}
            </button>
          </OnlyWay>
        ) : (
          <button type="button" aria-disabled className="mood-play" data-off>
            {tHub('frOnlyHint')}
          </button>
        )}
        {/* Condition posée par Google Play pour garder l'ambiance avec alcool dans l'app. */}
        {!hub.isSoft && isCapacitorApp() && <p className="mood-notes">{tAmbiance('moderation')}</p>}
      </div>
    </>
  )
}
