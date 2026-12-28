"use client"

import type { ReactNode } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import {
  Check,
  ChevronDown,
  EyeOff,
  Flag,
  Hourglass,
  Lightbulb,
  LogOut,
  Menu,
  MessageCircle,
  Mic,
  PhoneOff,
  Send,
  Users,
  Volume2,
  X,
} from 'lucide-react'
import { BrandMark } from '@/components/brand/BrandLogo'
import { GameBadge } from '@/components/game/GameBadge'
import { PlusIcon } from '@/components/hub/moods/icons'
import { Mascot } from '@/components/hub/moods/Mascot'
import { useDevice } from '@/components/hub/moods/useDevice'
import { OnlyWay } from '@/components/hub/moods/Ways'
import { AwningFringe } from '@/components/layout/AwningFringe'
import { panelTitle } from '@/components/layout/BarPanel'
import { MenuCount, MenuTitle, menuCourse, menuExtra } from '@/components/layout/MenuCard'
import { LobbyPoster, LobbySeats, LobbyTicket, lobbyPosterStyle } from '@/components/online/LobbyTable'
import { StepDots } from '@/components/online/StepDots'
import { BistroCard } from '@/components/ui/BistroCard'
import { buttonVariants } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import { PlayingCard } from '@/components/ui/PlayingCard'
import { VOICE_CONTROL } from '@/components/voice/VoiceDockButton'
import { isGameInCatalog } from '@/lib/game-catalog'
import { useAuth } from '@/hooks/useAuth'
import { useGameCatalog } from '@/hooks/useGameCatalog'
import { useLocalizedGames } from '@/lib/games-i18n'
import { MOODS, gamePoster, posterBackground } from '@/lib/moods'
import { fitTitle, letteringWidth } from '@/lib/moods/lettering'
import { DEFAULT_PAWN_LOOK } from '@/lib/pawns/look'
import { waitingTablePawns } from '@/lib/table-pawns'
import { cn } from '@/lib/utils'
import '@/styles/moods.css'

/**
 * Écrans d'EXEMPLE de la démonstration du jeu en ligne (second temps du tuto).
 *
 * Ce ne sont pas les vrais écrans : aucune table n'est ouverte, aucune
 * invitation ne part, aucun micro ne s'allume. Ils en reprennent l'allure
 * (mêmes classes, mêmes icônes) et surtout les LIBELLÉS, lus dans les mêmes
 * clés de traduction que le lobby, le chat, les amis et le vocal : un bouton
 * renommé là-bas l'est aussi ici. Ce qui change de forme dans un vrai écran
 * se reporte ici à la main.
 */

export type DemoState = {
  route: 'hub' | 'poster' | 'lobby' | 'briefing' | 'game'
  drawer: boolean
  sheet: 'voice' | null
  panel: 'friends' | 'chat' | null
  inviteOpen: boolean
  invited: boolean
  friendIn: boolean
  bots: number
  friendCode: boolean
  friendSent: boolean
  friendOk: boolean
  voice: boolean
  howTo: boolean
  draft: boolean
  sent: boolean
}

export const DEMO_GAME = 'espion'
/** Joueurs qu'il faut au jeu de démonstration. */
const DEMO_MIN = 3
const TABLE_CODE = 'K7P2QM'
const FRIEND_CODE = 'LP-7K2M9Q'
const AVATAR = { me: '👑', friend: '🦄', bot: '🎩' }

function Avatar({ glyph, className }: { glyph: string; className?: string }) {
  return (
    <span aria-hidden className={cn('flex h-9 w-9 shrink-0 items-center justify-center text-2xl', className)}>
      {glyph}
    </span>
  )
}

function Dot({ on = true }: { on?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn('h-3 w-3 shrink-0 rounded-full border-2 border-line', on ? 'bg-emerald-600' : 'bg-transparent')}
    />
  )
}

/** Barre du site, avec la pastille « Démonstration » : le joueur sait qu'il ne touche à rien de vrai. */
export function DemoNavbar({ state }: { state: DemoState }) {
  const t = useTranslations('tour')
  const tNav = useTranslations('nav')
  const tCatalog = useTranslations('games.catalog')
  return (
    <header className="relative z-[2] mb-[var(--fringe-h)] shrink-0 bg-action text-cream">
      <div className="flex h-[var(--bar-h)] items-center gap-1.5 pl-1.5 pr-3">
        <span data-tour="d-burger" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl">
          <Menu className="h-[22px] w-[22px]" strokeWidth={2.8} aria-hidden />
        </span>
        <span className="mr-1 h-[34px] w-[27px] shrink-0">
          <BrandMark />
        </span>
        <span className="min-w-0 flex-1 truncate font-poster text-[25px] leading-[1.15]">
          {state.route === 'hub' ? tNav('pages.jeux.title') : tCatalog(`${DEMO_GAME}.title`)}
        </span>
        <span className="shrink-0 rounded-full border-2 border-coal bg-gold px-2.5 py-0.5 text-sm font-bold text-coal">
          {t('demoBadge')}
        </span>
      </div>
      <AwningFringe compact className="absolute inset-x-0 top-full" />
    </header>
  )
}

/** L'exemple tient dans un cadre de téléphone, même sur grand écran. */
const FRAME = 'min(100vw, 400px)'

/** Le hub, ouvert sur l'envie du jeu de démonstration. */
function HubView() {
  const t = useTranslations('hub')
  const games = useLocalizedGames()
  const { hiddenIds } = useGameCatalog()
  const widest = Math.max(...MOODS.map((mood) => letteringWidth(t(`moods.names.${mood.id}`), -0.025)))
  const mood = MOODS.find((m) => m.id === gamePoster(DEMO_GAME).mood) ?? MOODS[0]
  // Même visibilité que le vrai hub : un jeu caché par l'équipe n'apparaît pas non plus dans la démonstration.
  const listed = games.filter((g) => gamePoster(g.id).mood === mood.id && isGameInCatalog(g, hiddenIds))
  // Le jeu de démonstration en tête, sous le mot de l'envie. Si l'équipe le
  // cache, l'étape « choisir un jeu » vise le premier de la liste (les écrans
  // suivants montrent toujours `DEMO_GAME`, dont les textes du tuto parlent).
  const shown = [...listed.filter((g) => g.id === DEMO_GAME), ...listed.filter((g) => g.id !== DEMO_GAME)]
  return (
    <div className="-mb-[320px] pb-[320px]" style={{ background: mood.color, color: mood.ink }}>
      <p
        className="px-[18px] pt-5 uppercase"
        style={{ font: `900 calc(${FRAME} * 0.714 / ${widest.toFixed(3)}) / 0.8 var(--font-poster)`, letterSpacing: '-0.025em' }}
      >
        {t(`moods.names.${mood.id}`)}
      </p>
      <p className="px-5 pb-1 pt-2.5 text-lg font-semibold leading-tight">{t(`moods.hints.${mood.id}`)}</p>
      {shown.map((game, k) => (
        <div key={game.id} data-tour={k === 0 ? 'd-game' : undefined} className="flex items-center gap-3 py-1.5 pl-3 pr-4">
          <Mascot id={game.id} className="h-[84px] w-[84px]" />
          <div className="min-w-0">
            <p style={{ font: '900 36px / 0.9 var(--font-poster)' }}>{game.title}</p>
            <p className="mt-1 text-[15px] font-semibold leading-tight">{game.hook}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

/** L'affiche du jeu choisi : c'est son bouton qui ouvre la table. */
function PosterView() {
  const t = useTranslations('hub')
  const tCatalog = useTranslations('games.catalog')
  const device = useDevice()
  const poster = gamePoster(DEMO_GAME)
  const title = fitTitle(tCatalog(`${DEMO_GAME}.title`), { width: 352, cap: () => 96, tracking: -0.02 })
  return (
    <div
      className="-mb-[320px] px-5 pb-[320px]"
      style={{ background: posterBackground(poster), color: poster.ink }}
    >
      <Mascot id={DEMO_GAME} className="mx-auto h-[176px] w-[176px]" />
      <p
        className="mt-1 uppercase"
        style={{ font: `900 min(calc(${FRAME} * 0.88 / ${title.em.toFixed(3)}), 96px) / 0.82 var(--font-poster)`, letterSpacing: '-0.02em' }}
      >
        {title.lines.map((line) => (
          <span key={line} className="block whitespace-nowrap">
            {line}
          </span>
        ))}
      </p>
      <p className="mood-poster-text">{tCatalog(`${DEMO_GAME}.description`)}</p>
      <OnlyWay way="chacun" reason={tCatalog(`${DEMO_GAME}.why`, { one: t(`table.one.${device}`) })}>
        {/* Pas collé au bas comme le vrai : le guide fait défiler jusqu'à sa place dans la page. */}
        <span data-tour="d-open-table" className="mood-play" style={{ position: 'static' }}>
          {t('moods.play')}
        </span>
      </OnlyWay>
    </div>
  )
}

/** Faux QR : un motif fixe, purement décoratif — il ne mène nulle part. */
function FakeQr() {
  const cells: ReactNode[] = []
  let seed = 7
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let y = 0; y < 21; y++) {
    for (let x = 0; x < 21; x++) {
      const corner = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13)
      if (!corner && next() > 0.52) cells.push(<rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" />)
    }
  }
  const eye = (x: number, y: number) => (
    <g key={`eye-${x}-${y}`}>
      <rect x={x} y={y} width="7" height="7" />
      <rect x={x + 1} y={y + 1} width="5" height="5" fill="#fdeccb" />
      <rect x={x + 2} y={y + 2} width="3" height="3" />
    </g>
  )
  return (
    <span aria-hidden>
      <svg viewBox="0 0 21 21" fill="#1a100b" shapeRendering="crispEdges">
        {cells}
        {eye(0, 0)}
        {eye(14, 0)}
        {eye(0, 14)}
      </svg>
    </span>
  )
}

function VoiceButton({ state, anchor, onPoster = false }: { state: DemoState; anchor?: string; onPoster?: boolean }) {
  return (
    <span
      data-tour={anchor}
      className={cn(
        'relative flex h-11 w-11 shrink-0 items-center justify-center border-2',
        onPoster ? 'rounded-full border-coal' : 'rounded-xl border-line',
        state.voice ? 'bg-emerald-700 text-cream' : onPoster ? 'bg-coal text-cream' : 'bg-sheet'
      )}
    >
      <Mic className="h-5 w-5" strokeWidth={2.4} aria-hidden />
      {state.voice && (
        <span className="absolute -right-1.5 -top-1.5 flex h-[22px] min-w-[22px] items-center justify-center rounded-full border-2 border-coal bg-carton px-1 text-sm font-bold leading-none tabular-nums text-coal">
          2
        </span>
      )}
    </span>
  )
}

/** Qui est à la table : toi, l'ami invité, les bots. */
function demoSeats(state: DemoState): number {
  return 1 + (state.friendIn ? 1 : 0) + state.bots
}

function LobbyView({ state, me }: { state: DemoState; me: string }) {
  const t = useTranslations('onlineLobby')
  const tWho = useTranslations('hub.table.who')
  const tTv = useTranslations('tv')
  const tTour = useTranslations('tour')
  const tCatalog = useTranslations('games.catalog')
  const { user } = useAuth()
  const friend = tTour('sample.friend')
  const total = demoSeats(state)
  const missing = Math.max(0, DEMO_MIN - total)
  const looks = waitingTablePawns(
    'demo',
    [
      { userId: 'me', displayName: me, preferences: user?.onlinePreferences },
      { userId: 'friend', displayName: friend },
    ],
    Array.from({ length: state.bots }, (_, bot) => bot)
  )
  const seat = (id: string, name: string) => ({ id, name, look: looks.get(id) ?? DEFAULT_PAWN_LOOK, ready: true })

  return (
    <>
      <LobbyPoster
        gameId={DEMO_GAME}
        title={total === 1 ? t('table.alone') : tWho('titleMany', { count: total })}
        text={
          <>
            {t('table.hint', { game: tCatalog(`${DEMO_GAME}.title`), min: DEMO_MIN })}{' '}
            <span className="lobby-table-link">{t('gameSwitch.cta')}</span>
          </>
        }
        tools={
          <>
            <span className="lobby-table-quit">
              <LogOut aria-hidden />
              {t('quit')}
            </span>
            <VoiceButton state={state} anchor="d-voice-btn" onPoster />
          </>
        }
      >
        <LobbySeats
          seats={[
            seat('me', t('seat.you')),
            ...(state.friendIn ? [seat('friend', friend)] : []),
            ...Array.from({ length: state.bots }, (_, bot) => seat(`bot-${bot}`, t('seat.bot'))),
          ]}
          missing={missing}
          renderSeat={(_, figure) => (
            <span data-pawn className="lobby-seat">
              {figure}
            </span>
          )}
        />
        <div className="lobby-table-note">{total === 1 && <p>{t('seat.customizeHint')}</p>}</div>
        <LobbyTicket
          code={TABLE_CODE}
          qr={<FakeQr />}
          note={t('table.scan')}
          anchor="d-code"
          action={<span className="lobby-ticket-send">{t('table.send')}</span>}
        />
        <span data-tour="d-bots" className="lobby-table-bot">
          <PlusIcon />
          {missing > 0 ? t('table.addBots', { count: missing }) : t('table.oneMoreBot')}
        </span>
      </LobbyPoster>

      <div className="px-4 pt-5">
        <div className="mb-4 flex gap-2.5">
          {[{ label: tTv('modeTv') }, { label: t('invites.inviteFriend'), anchor: 'd-invite-btn' }].map(({ label, anchor }) => (
            <span
              key={label}
              data-tour={anchor}
              className={buttonVariants({ variant: 'quiet', size: 'game', className: 'min-w-0 flex-1' })}
            >
              {label}
            </span>
          ))}
        </div>

        {state.inviteOpen && (
          <div className="mb-4 rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
            <p className="mb-1.5 font-poster text-[28px] leading-none text-pop">{t('invites.inviteFriend')}</p>
            <div data-tour="d-invite-row" className="-mx-2 mt-1 flex items-center justify-between gap-3 px-2 py-1">
              <span className="flex min-w-0 items-center gap-2.5 text-[17px] font-bold">
                <Dot />
                <span className="truncate">{friend}</span>
              </span>
              {state.invited ? (
                <span className="flex min-h-[48px] shrink-0 items-center text-[15px] font-bold text-emerald-300">
                  {t('invites.pending')}
                </span>
              ) : (
                <span className={buttonVariants({ variant: 'quiet', size: 'game', className: 'shrink-0' })}>
                  {t('invites.invite')}
                </span>
              )}
            </div>
          </div>
        )}

        <div className="flex min-h-[56px] items-center gap-3 rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-2.5">
          <span className="flex-1 font-poster text-[28px] leading-none text-pop">{t('settings.title')}</span>
          <ChevronDown className="h-5 w-5" strokeWidth={2.6} aria-hidden />
        </div>
      </div>
    </>
  )
}

function BriefingView({ me }: { me: string }) {
  const t = useTranslations('briefing')
  const tTour = useTranslations('tour')
  const line = 'flex items-center gap-3 border-t-2 border-dashed border-line/40 py-2 first:border-t-0'
  return (
    <div className="space-y-5 px-4 pt-4">
      <div className="flex items-center gap-3.5">
        <GameBadge gameId={DEMO_GAME} />
        <div className="min-w-0">
          <p className="font-poster text-[40px] leading-[0.9]">{t('title')}</p>
          <p className="mt-1 text-[15px] font-medium leading-snug">{t('subtitle')}</p>
        </div>
      </div>
      <div data-tour="d-briefing" className="rounded-[22px] border-[3px] border-line bg-sheet p-4">
        <div className="h-3.5 overflow-hidden rounded-full border-2 border-line bg-paper">
          <span className="block h-full w-[72%] border-r-2 border-line bg-gold" />
        </div>
        <p className="mt-1.5 flex justify-between gap-3 text-[15px] font-semibold">
          <span className="text-pop">{t('stepCounter', { n: 1, total: 3 })}</span>
          <span>{tTour('sample.autoStart')}</span>
        </p>
        <p className="mt-3 text-center font-poster text-[34px] leading-[0.95]">{tTour('sample.rulesTitle')}</p>
        <p className="mt-1.5 text-pretty text-center text-base font-medium leading-snug">{tTour('sample.rulesBody')}</p>
        <StepDots count={3} current={0} className="mt-3 justify-center" />
        <span className={buttonVariants({ variant: 'primary', size: 'page', className: 'mt-4 w-full' })}>{t('next')}</span>
        <p className="flex min-h-[44px] items-center justify-center text-[15px] font-bold underline decoration-line/40 decoration-2 underline-offset-4">
          {t('skip')}
        </p>
      </div>
      <div>
        <p className="font-poster text-[34px] leading-[0.95] text-pop">{t('waitingCount', { n: 1, total: 2 })}</p>
        <ul className="mt-1.5">
          <li className={line}>
            <Avatar glyph={AVATAR.me} />
            <span className="min-w-0 flex-1 truncate text-base font-bold">
              {me} <span className="font-medium">{t('you')}</span>
            </span>
            <span className="shrink-0 text-[15px] font-medium text-ink/75">{t('reading')}</span>
          </li>
          <li className={line}>
            <Avatar glyph={AVATAR.friend} />
            <span className="min-w-0 flex-1 truncate text-base font-bold">{tTour('sample.friend')}</span>
            <span className="flex shrink-0 items-center gap-1 text-[15px] font-bold text-emerald-300">
              <Check className="h-4 w-4" strokeWidth={3} aria-hidden />
              {t('done')}
            </span>
          </li>
        </ul>
      </div>
    </div>
  )
}

function GameView({ state, me }: { state: DemoState; me: string }) {
  const t = useTranslations('tour')
  const friend = t('sample.friend')
  return (
    <div className="px-4 pt-3">
      <div className="border-b-2 border-dashed border-line/40 pb-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-bold text-pop">{t('sample.round', { n: 1, spy: 0, crew: 0 })}</div>
            <div className="py-1 font-poster text-[30px] leading-[0.95]">{t('sample.phase')}</div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <VoiceButton state={state} />
            <span
              data-tour="d-bulb"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-line bg-sheet"
            >
              <Lightbulb className="h-5 w-5" strokeWidth={2.4} aria-hidden />
            </span>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <span className="h-4 flex-1 overflow-hidden rounded-full border-[2.5px] border-line bg-sheet">
            <span className="block h-full w-[78%] border-r-[2.5px] border-line bg-gold" />
          </span>
          <span className="font-poster text-[28px] leading-none">6:14</span>
        </div>
      </div>
      <p className="mt-3 flex items-center gap-2.5 rounded-[18px] border-[2.5px] border-line bg-sheet px-3.5 py-2.5 text-base font-bold leading-snug">
        <Avatar glyph={AVATAR.friend} />
        <span className="min-w-0 flex-1">{t('sample.askTurn', { name: friend })}</span>
        <Hourglass className="h-5 w-5 shrink-0" strokeWidth={2.4} aria-hidden />
      </p>
      <div className="relative mt-3">
        <PlayingCard suit="spade" rank="Q">
          <div className="px-10 py-5 text-center text-coal">
            <p className="text-[15px] font-bold">{t('sample.locationLabel')}</p>
            <p className="py-0.5 font-poster text-[38px] leading-[0.95]">{t('sample.place')}</p>
            <p className="mt-0.5 text-base font-bold">{t('sample.crewRole')}</p>
            <p className="mt-1.5 text-[15px] font-medium leading-snug">{t('sample.crewHint')}</p>
          </div>
        </PlayingCard>
        <span
          aria-hidden
          className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-xl border-2 border-coal bg-carton text-coal"
        >
          <EyeOff className="h-5 w-5" />
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {[
          { glyph: AVATAR.me, name: me },
          { glyph: AVATAR.friend, name: friend },
          { glyph: AVATAR.bot, name: t('sample.bot'), tag: t('sample.botTag') },
        ].map((p) => (
          <span
            key={p.name}
            className="flex items-center gap-1.5 rounded-full border-2 border-line bg-sheet py-0.5 pl-1.5 pr-3 text-[15px] font-bold"
          >
            <Avatar glyph={p.glyph} className="h-7 w-7 text-lg" />
            {p.name}
            {p.tag && <span className="font-medium">{p.tag}</span>}
          </span>
        ))}
      </div>
    </div>
  )
}

export function DemoView({ state, me }: { state: DemoState; me: string }) {
  if (state.route === 'hub') return <HubView />
  if (state.route === 'poster') return <PosterView />
  if (state.route === 'lobby') return <LobbyView state={state} me={me} />
  if (state.route === 'briefing') return <BriefingView me={me} />
  return <GameView state={state} me={me} />
}

/** Barre d'action du bas, propre à chaque écran d'exemple. */
export function DemoBar({ state }: { state: DemoState }) {
  const tWho = useTranslations('hub.table.who')
  const tTour = useTranslations('tour')

  if (state.route === 'lobby') {
    const total = demoSeats(state)
    const missing = Math.max(0, DEMO_MIN - total)
    return (
      <div className="lobby-bar relative z-[2] shrink-0 px-3.5 py-3" style={lobbyPosterStyle(DEMO_GAME)}>
        <span data-tour={missing === 0 ? 'd-launch' : undefined} data-short={missing > 0 || undefined} className="lobby-go">
          {missing > 0 ? tWho('more', { count: missing }) : tWho('go', { count: total })}
        </span>
      </div>
    )
  }

  if (state.route === 'game') {
    return (
      <div className="relative z-[2] shrink-0 border-t-[2.5px] border-line bg-sheet px-3 py-3">
        <span className={buttonVariants({ variant: 'danger', size: 'gameLg', className: 'w-full' })}>
          {tTour('sample.accuse')}
        </span>
      </div>
    )
  }

  return null
}

function Veil() {
  return <div aria-hidden className="absolute inset-0 z-10 bg-coal/60" />
}

function Drawer({ state }: { state: DemoState }) {
  const t = useTranslations('nav')
  const locale = useLocale()
  const courses = [
    'accueil',
    // Les pages de règles n'existent qu'en français.
    ...(locale === 'fr' ? (['regles'] as const) : []),
    'classement',
    'compte',
  ] as const
  return (
    <div className="absolute inset-0 z-[11] flex flex-col bg-paper text-ink">
      <div className="relative z-10 shrink-0 bg-action text-cream">
        <div className="flex h-[var(--bar-h)] items-center pl-1.5">
          <span className="flex h-11 w-11 items-center justify-center">
            <X className="h-[22px] w-[22px]" strokeWidth={3} aria-hidden />
          </span>
        </div>
        <AwningFringe compact className="absolute inset-x-0 top-full" />
      </div>
      <div className="min-h-0 flex-1 overflow-hidden px-3.5 pb-3.5 pt-[calc(var(--fringe-h)+0.875rem)]">
        <BistroCard className="flex h-full flex-col justify-end overflow-hidden px-5 pb-6 pt-7">
          <MenuTitle>{t('menuTitle')}</MenuTitle>
          <ul className="mt-3">
            {courses.map((key) => (
              <li key={key} className="[&:not(:first-child)]:dots-top">
                <span className={menuCourse}>{t(`links.${key}.label`)}</span>
              </li>
            ))}
          </ul>
          <ul className="dots-top pt-3">
            <li data-tour="d-menu-friends" className={menuExtra}>
              <Users aria-hidden />
              {t('manageFriends')}
              {state.friendOk && <MenuCount className="bg-emerald-300">1</MenuCount>}
            </li>
            <li data-tour="d-menu-chat" className={menuExtra}>
              <MessageCircle aria-hidden />
              {t('chat')}
              {state.route === 'game' && !state.sent && <MenuCount>2</MenuCount>}
            </li>
          </ul>
        </BistroCard>
      </div>
    </div>
  )
}

function VoiceSheet({ state, me }: { state: DemoState; me: string }) {
  const t = useTranslations('voice')
  const tTour = useTranslations('tour')
  const line = 'flex min-h-[56px] items-center gap-2.5 border-t-2 border-dashed border-line/40 py-1'
  return (
    <>
      <Veil />
      <div className="absolute inset-x-0 bottom-0 z-[11] rounded-t-[26px] border-x-[3px] border-t-[3px] border-line bg-sheet px-5 pb-4 text-ink">
        <div className="flex items-center gap-3 pb-2 pt-3">
          <p className="min-w-0 flex-1 truncate py-1 font-poster text-[36px] leading-none">{t('title')}</p>
          <X className="m-3 mr-0 h-5 w-5" strokeWidth={2.6} aria-hidden />
        </div>
        {state.voice ? (
          <>
            <div data-tour="d-voice-controls" className="grid grid-cols-3 gap-2">
              {[
                { Icon: Mic, label: t('micMute') },
                { Icon: Volume2, label: t('deafen') },
                { Icon: PhoneOff, label: t('leave'), danger: true },
              ].map(({ Icon, label, danger }) => (
                <span key={label} className={cn(VOICE_CONTROL, danger ? 'bg-coal text-cream' : 'bg-sheet')}>
                  <Icon aria-hidden />
                  {label}
                </span>
              ))}
            </div>
            <div className="my-1.5 flex min-h-[48px] items-center justify-between gap-3 text-base font-bold">
              {t('speaker')}
              <span className="shrink-0 rounded-full border-2 border-line bg-emerald-700 px-3 py-0.5 text-[15px] text-cream">
                {t('on')}
              </span>
            </div>
          </>
        ) : (
          <span
            data-tour="d-voice-join"
            className={buttonVariants({ variant: 'primary', size: 'page', className: 'mb-3 w-full' })}
          >
            {t('join')}
          </span>
        )}
        <ul>
          <li className={line}>
            <Avatar glyph={AVATAR.me} />
            <span className="min-w-0 flex-1 truncate text-[17px] font-bold">
              {me} <span className="font-medium">{t('you')}</span>
            </span>
            {state.voice ? <Dot /> : <span className="shrink-0 text-[15px] font-medium text-ink/80">{t('notInVoice')}</span>}
          </li>
          <li className={line}>
            <Avatar glyph={AVATAR.friend} />
            <span className="min-w-0 flex-1 truncate text-[17px] font-bold">{tTour('sample.friend')}</span>
            <Dot />
          </li>
        </ul>
        {!state.voice && <p className="text-pretty text-[15px] font-medium">{t('joinHint')}</p>}
      </div>
    </>
  )
}

/** Panneau sous la barre du site (BarPanel) : les amis, la discussion. */
function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <Veil />
      <div className="absolute left-3 right-3 top-[calc(var(--bar-h)+var(--fringe-h)+0.5rem)] z-[11] overflow-hidden rounded-[22px] border-[3px] border-line bg-sheet text-ink">
        <div className="flex items-center justify-between border-b-2 border-dashed border-line/40 py-1 pl-4 pr-1">
          <p className={panelTitle}>{title}</p>
          <X className="m-3 h-5 w-5" strokeWidth={2.6} aria-hidden />
        </div>
        {children}
      </div>
    </>
  )
}

function FriendsPanel({ state }: { state: DemoState }) {
  const t = useTranslations('account.friends')
  const tTour = useTranslations('tour')
  const friend = tTour('sample.friend')
  return (
    <Panel title={t('title')}>
      <div className="space-y-3 p-4">
        <div data-tour="d-friend-add" className="flex gap-2">
          <span className="flex h-[58px] min-w-0 flex-1 items-center rounded-2xl border-[2.5px] border-line bg-paper px-4 font-mono text-base font-semibold">
            <span className={cn('truncate', !state.friendCode && 'text-ink/75')}>
              {state.friendCode ? FRIEND_CODE : t('addPlaceholder')}
            </span>
          </span>
          <span className={buttonVariants({ variant: 'primary', size: 'game', className: 'h-[58px] shrink-0' })}>{t('add')}</span>
        </div>
        {state.friendSent && !state.friendOk && <Notice tone="success">{t('addSuccessSent')}</Notice>}
        {!state.friendOk && (
          <div>
            <p className="font-poster text-[26px] leading-none text-pop">{t('incomingRequests')}</p>
            <div className="flex items-center justify-between gap-3 py-2.5">
              <span className="truncate text-[17px] font-bold">{friend}</span>
              <span className="flex shrink-0 items-center gap-1.5">
                <span data-tour="d-friend-accept" className={buttonVariants()}>
                  {t('accept')}
                </span>
                <span className={buttonVariants({ variant: 'outline' })}>{t('decline')}</span>
              </span>
            </div>
          </div>
        )}
        {state.friendSent && (
          <div>
            <p className="font-poster text-[26px] leading-none">{t('outgoingRequests')}</p>
            <p className="flex items-center justify-between py-2.5 text-[17px] font-medium">
              {tTour('sample.friend2')}
              <X className="h-5 w-5" strokeWidth={2.4} aria-hidden />
            </p>
          </div>
        )}
        {state.friendOk ? (
          <p className="flex items-center gap-2.5 border-t-2 border-dashed border-line/40 pt-3 text-[17px] font-bold">
            <Dot />
            {friend}
            <span className="text-[15px] text-emerald-300">{t('online')}</span>
          </p>
        ) : (
          <p className="text-[15px] font-medium text-ink/80">{t('empty')}</p>
        )}
      </div>
    </Panel>
  )
}

function ChatPanel({ state, me }: { state: DemoState; me: string }) {
  const t = useTranslations('chat')
  const tTour = useTranslations('tour')
  const friend = tTour('sample.friend')
  const message = (text: string, time: string) => (
    <div className="max-w-[80%] self-start rounded-2xl rounded-bl-[4px] border-2 border-line bg-paper px-3 py-1.5">
      <p className="flex items-center gap-1 text-[15px] font-bold text-pop">
        <span aria-hidden>{AVATAR.friend}</span>
        {friend}
        <Flag className="ml-auto h-4 w-4 text-ink" strokeWidth={2.4} aria-hidden />
      </p>
      <p className="break-words text-base font-medium leading-snug">{text}</p>
      <p className="mt-0.5 text-right text-sm tabular-nums text-ink/80">{time}</p>
    </div>
  )
  return (
    <Panel title={t('title')}>
      <div className="grid grid-cols-2 gap-[2.5px] border-b-[2.5px] border-line bg-line">
        <span className="flex min-h-[48px] items-center justify-center bg-gold text-base font-bold text-coal">{t('tabGame')}</span>
        <span data-tour="d-tab-friends" className="flex min-h-[48px] items-center justify-center bg-sheet text-base font-bold">
          {t('tabFriends')}
        </span>
      </div>
      <div className="flex h-[200px] flex-col justify-end gap-2 overflow-hidden p-3">
        {message(tTour('sample.chat1', { bot: tTour('sample.bot') }), '21:42')}
        {message(tTour('sample.chat2', { name: me }), '21:43')}
        {state.sent && (
          <div className="max-w-[80%] self-end rounded-2xl rounded-br-[4px] border-2 border-line bg-gold px-3 py-1.5 text-coal">
            <p className="break-words text-base font-medium leading-snug">{tTour('sample.chatMine')}</p>
            <p className="mt-0.5 text-right text-sm tabular-nums text-ink/80">21:43</p>
          </div>
        )}
      </div>
      <div data-tour="d-compose" className="flex items-center gap-2 border-t-2 border-dashed border-line/40 p-2.5">
        <span className="flex h-12 min-w-0 flex-1 items-center rounded-xl border-[2.5px] border-line bg-paper px-3 text-base font-medium">
          <span className={cn('truncate', !state.draft && 'text-ink/75')}>
            {state.draft ? tTour('sample.chatMine') : t('placeholder')}
          </span>
        </span>
        <span className={buttonVariants({ variant: 'primary', className: cn('h-12 w-12 shrink-0 px-0', !state.draft && 'opacity-40') })}>
          <Send className="h-5 w-5" strokeWidth={2.4} aria-hidden />
        </span>
      </div>
    </Panel>
  )
}

function HowToModal() {
  const t = useTranslations('gameTutorial')
  const tTour = useTranslations('tour')
  return (
    <div className="absolute inset-0 z-10 flex items-start justify-center bg-coal/70 px-4 pb-4 pt-[calc(var(--bar-h)+var(--fringe-h)+1rem)]">
      <div data-tour="d-howto" className="w-full max-w-sm rounded-[22px] border-[3px] border-line bg-sheet p-5 text-ink">
        <div className="flex items-center justify-between">
          <span className="text-[15px] font-bold text-pop">{t('stepCounter', { n: 1, total: 3 })}</span>
          <X className="h-5 w-5" strokeWidth={2.6} aria-hidden />
        </div>
        <div className="mt-3 text-center">
          <p className="font-poster text-[34px] leading-[0.95]">{tTour('sample.rulesTitle')}</p>
          <p className="mt-1.5 text-pretty text-base font-medium leading-snug">{tTour('sample.rulesBody')}</p>
        </div>
        <div className="mt-4 flex items-center justify-between gap-2">
          <StepDots count={3} current={0} />
          <span className={buttonVariants({ variant: 'primary', size: 'game' })}>{t('next')}</span>
        </div>
      </div>
    </div>
  )
}

/** Ce qui recouvre l'écran d'exemple : menu, feuilles du bas, panneaux, modale des règles. */
export function DemoOverlay({ state, me }: { state: DemoState; me: string }) {
  if (state.drawer) return <Drawer state={state} />
  if (state.sheet === 'voice') return <VoiceSheet state={state} me={me} />
  if (state.panel === 'friends') return <FriendsPanel state={state} />
  if (state.panel === 'chat') return <ChatPanel state={state} me={me} />
  if (state.howTo) return <HowToModal />
  return null
}
