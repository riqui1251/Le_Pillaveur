import { readFileSync } from 'node:fs'
import { createElement, type ComponentProps, type FunctionComponent, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useArenaBody } from '@/app/[locale]/games/rafale/components/use-arena-body'
import { useRafaleText } from '@/app/[locale]/games/rafale/components/use-rafale-text'
import { RafaleOnline } from '@/components/online/RafaleOnline'
import { RevealStage } from '@/components/online/rafale/reveal-stage'
import {
  RAFALE_TV_LANE_GAP_REM,
  RAFALE_TV_LANES_BUDGET_REM,
  RAFALE_TV_LIST_BUDGET_REM,
  TvRafale,
  rafaleTvLaneRem,
  rafaleTvRowTier,
} from '@/components/tv/TvRafale'
import { phaseKey } from '@/lib/online/phase-clock'
import type { TvRoomDto } from '@/lib/online-room'
import { TUTORIAL_VISUALS } from '@/lib/online/tutorial-visuals'
import { RAFALE_ONLINE_MAX_PLAYERS, RAFALE_ONLINE_MIN_PLAYERS } from './online-view'
import { RAFALE_ROUNDS, RAFALE_ROUND_IDS, type RafaleRoundId } from './rounds'
import {
  applyRafaleRoomAction,
  buildRafaleOnlineState,
  markRafalePlayerLeft,
  rafaleSpectatorViewJson,
  toRafaleClientView,
  type RafaleOnlineState,
  type RafaleRoomActionInput,
} from './server-adapter'
import { rafaleTableSeats } from './table-seats'

/**
 * Les écrans en ligne rendus sans navigateur (téléphone, salle simulée, et TV), dans les 4 langues et
 * les 2 ambiances : une clé de texte absente ou un écran qui lève casse le test. Le rendu s'arrête au
 * premier affichage ; ce qui bouge ensuite se vérifie à l'écran.
 */

const ctx = vi.hoisted(() => ({ room: null as unknown, viewer: 'u1', ambiance: 'alcool' as 'alcool' | 'soft' }))

vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => ({ user: { id: ctx.viewer, ambianceMode: ctx.ambiance }, setAmbianceMode: async () => {} }),
}))
vi.mock('@/hooks/useOnlineRoom', () => ({
  useOnlineRoom: () => ({ room: ctx.room, roomResolved: true, voteRematch: async () => {}, leaveRoom: async () => {} }),
}))
vi.mock('@/hooks/useGameAction', () => ({
  useGameAction: () => ({ busy: false, actionError: null, sendAction: async () => null }),
}))
vi.mock('@/hooks/useBotReferee', () => ({ useBotReferee: () => {}, useAdvanceTick: () => {} }))
vi.mock('@/i18n/navigation', () => ({ Link: () => null, usePathname: () => '/', useRouter: () => ({ push: () => {} }) }))
vi.mock('@/components/online/GameTutorialModal', () => ({
  useGameTutorial: () => ({ open: false }),
  GameTutorialModal: () => null,
  TutorialReopenButton: () => null,
}))
vi.mock('@/components/online/GameOnlineLobby', () => ({ GameOnlineLobby: () => null }))
vi.mock('@/components/online/XpGainBanner', () => ({ XpGainBanner: () => null }))
vi.mock('@/components/online/OnlineEndScreen', async () => {
  const react = await import('react')
  return {
    OnlineEndScreen: (props: { header: ReactNode; ranking?: ReactNode }) => react.createElement('div', null, props.header, props.ranking),
  }
})

const LOCALES = ['fr', 'en', 'es', 'it'] as const
type Locale = (typeof LOCALES)[number]
const CATALOGS = Object.fromEntries(
  LOCALES.map((locale) => [locale, JSON.parse(readFileSync(new URL(`../../../messages/${locale}.json`, import.meta.url), 'utf8'))])
) as Record<Locale, AbstractIntlMessages>
const IntlProvider = NextIntlClientProvider as FunctionComponent<Omit<ComponentProps<typeof NextIntlClientProvider>, 'children'>>

const T0 = 1_700_000_000_000
const IDS = ['u1', 'u2', 'u3']
const memberOf = (id: string) => ({
  userId: id,
  displayName: `Joueur ${id}`,
  isHost: id === 'u1',
  isReady: true,
  isSelf: false,
  preferences: {},
  level: 1,
  role: 'user',
  present: true,
})

/* ── Parties ── */

function act(state: RafaleOnlineState, userId: string, input: RafaleRoomActionInput, now = state.at + 10): RafaleOnlineState {
  const result = applyRafaleRoomAction(state, userId, input, now)
  if (!result.ok) throw new Error(`refus inattendu : ${result.error}`)
  return result.state
}
const advance = (state: RafaleOnlineState) => act(state, '__service__', { type: 'advance', phaseKey: phaseKey(state) }, state.phaseEndsAt!)

const start = (botsCount = 0, ids = IDS) =>
  buildRafaleOnlineState(ids.map((id) => ({ userId: id, user: { displayName: `Joueur ${id}` } })), { seed: 'rendu', botsCount, now: T0 })

/** La première manche de la partie, choisie. */
function roundOf(id: RafaleRoundId, botsCount = 0): RafaleOnlineState {
  const state = start(botsCount)
  return advance({ ...state, order: [id, ...state.order.filter((other) => other !== id)].slice(0, RAFALE_ROUNDS) })
}
/** Vingt coups : u1 le plus vite, u3 le dernier. */
function sprint(): RafaleOnlineState {
  return IDS.reduce(
    (state, id, i) => act(state, id, { type: 'measure', index: 0, measure: { id: 'coups', taps: 20, ms: 2_000 + 1_000 * i } }),
    roundOf('coups')
  )
}
/** Personne ne répond : chaque manche se ferme à son échéance. */
const silent = (state: RafaleOnlineState) => {
  let next = advance(state)
  while (next.phase === 'round') next = advance(next)
  return next
}
function finished(ids = IDS, botsCount = 0): RafaleOnlineState {
  let state = start(botsCount, ids)
  while (state.phase !== 'finished') state = advance(state)
  return state
}
const boomed = () => {
  const state = roundOf('patate')
  return act(state, state.relay!.holder!, { type: 'pass', index: 0, seq: 0, ms: 0, boom: true })
}

/* ── Rendus ── */

function withProvider(locale: Locale, child: ReturnType<typeof createElement>, missing: string[]): string {
  const onMissing = ({ namespace, key }: { namespace?: string; key: string }) => {
    const path = namespace ? `${namespace}.${key}` : key
    missing.push(path)
    return path
  }
  return renderToStaticMarkup(
    createElement(
      IntlProvider,
      { locale, messages: CATALOGS[locale], timeZone: 'Europe/Paris', onError: () => {}, getMessageFallback: onMissing },
      child
    )
  )
}
type Shot = { html: string; missing: string[] }

function phone(state: RafaleOnlineState, viewer = 'u1', locale: Locale = 'fr'): Shot {
  vi.setSystemTime(state.at)
  ctx.viewer = viewer
  ctx.room = {
    id: 'r',
    gameId: 'rafale',
    status: 'playing',
    stateVersion: state.version,
    currentTurnUserId: null,
    members: IDS.map(memberOf),
    gameStateJson: JSON.stringify(toRafaleClientView(state, viewer)),
  }
  const missing: string[] = []
  return { html: withProvider(locale, createElement(RafaleOnline, { onSolo: () => {} }), missing), missing }
}

function tv(state: RafaleOnlineState, locale: Locale = 'fr'): Shot {
  vi.setSystemTime(state.at)
  const room = { code: 'ABCDEF', gameId: 'rafale', status: 'playing', members: IDS.map(memberOf) } as unknown as TvRoomDto
  const missing: string[] = []
  return { html: withProvider(locale, createElement(TvRafale, { room, state: JSON.parse(rafaleSpectatorViewJson(state)) }), missing), missing }
}

/** Les résultats une fois les pions arrivés : l'effet qui le dit ne tourne pas sans navigateur. */
function results(state: RafaleOnlineState, viewer: string, locale: Locale = 'fr'): Shot {
  vi.setSystemTime(state.at)
  const view = toRafaleClientView(state, viewer)
  const seats = rafaleTableSeats(view.players, { looks: new Map(), duplicates: new Set() })
  const Results = () =>
    createElement(RevealStage, {
      view,
      reveal: view.reveal!,
      me: seats.find((seat) => seat.id === viewer) ?? null,
      others: seats.filter((seat) => seat.id !== viewer),
      body: useArenaBody({ atTable: true }),
      text: useRafaleText({ atTable: true }),
      soft: ctx.ambiance === 'soft',
      serverNow: () => state.at,
      say: () => {},
      arrived: true,
      onArrived: () => {},
    })
  const missing: string[] = []
  return { html: withProvider(locale, createElement(Results), missing), missing }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  ctx.ambiance = 'alcool'
  // La carte mesure son texte avant de s'afficher : sans navigateur, React le rappelle à chaque rendu.
  const { error } = console
  vi.spyOn(console, 'error').mockImplementation((...args) => {
    if (!String(args[0]).includes('useLayoutEffect')) error(...args)
  })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const SCENES: Record<string, () => RafaleOnlineState> = {
  'tout le monde arrive': () => start(2),
  ...Object.fromEntries(RAFALE_ROUND_IDS.map((id) => [`manche ${id}`, () => roundOf(id, 1)])),
  ...Object.fromEntries(RAFALE_ROUND_IDS.map((id) => [`révélation ${id}`, () => silent(roundOf(id, 1))])),
  'manche envoyée': () => act(roundOf('compte'), 'u1', { type: 'measure', index: 0, measure: { id: 'compte', taps: 5 } }),
  'patate explosée': boomed,
  'un joueur parti': () => markRafalePlayerLeft(roundOf('coups'), 'u2', T0)!,
  fin: () => finished(),
}

describe('aucun texte ne manque', () => {
  for (const locale of LOCALES) {
    for (const ambiance of ['alcool', 'soft'] as const) {
      it(`${locale} · ${ambiance}`, () => {
        for (const [name, build] of Object.entries(SCENES)) {
          ctx.ambiance = ambiance
          const state = build()
          const shots = [phone(state, 'u1', locale), phone(state, 'curieux', locale), tv(state, locale)]
          if (state.phase === 'reveal') shots.push(results(state, 'u1', locale), results(state, 'u3', locale))
          for (const { html, missing } of shots) {
            expect(missing, name).toEqual([])
            expect(html, name).not.toContain('games.rafale')
          }
        }
      })
    }
  }
})

describe('téléphone', () => {
  it('la consigne, son pion, et rien des autres tant que la manche se joue', () => {
    const { html } = phone(roundOf('coups'))
    expect(html).toContain('Vingt coups')
    expect(html).toContain('Plus vite que les autres')
    expect(html).not.toContain('bots')
    expect(html).toContain('Mon pion')
    expect(html).not.toContain('Joueur u2')
  })

  it('manche envoyée : on attend les autres, visibles à la table', () => {
    const { html } = phone(SCENES['manche envoyée']())
    expect(html).toContain('On attend les autres…')
    expect(html).toContain('Joueur u2')
  })

  it('manche trop avancée : il reprend à la suivante', () => {
    const state = roundOf('coups')
    expect(phone({ ...state, at: state.playAt! + 4_000 }).html).toContain('Tu reprends à la prochaine manche')
  })

  it('un curieux regarde, sans pion à toucher', () => {
    const { html } = phone(roundOf('coups'), 'curieux')
    expect(html).toContain('Tu regardes la partie')
    expect(html).not.toContain('Mon pion')
  })

  it('résultats : à chacun sa phrase, selon l’ambiance de CE téléphone', () => {
    const state = sprint()
    expect(results(state, 'u3').html).toContain('Tu bois une gorgée')
    expect(results(state, 'u1').html).toContain('Joueur u3 boit une gorgée')
    ctx.ambiance = 'soft'
    expect(results(state, 'u3').html).toContain('La dernière place est pour toi')
    expect(results(state, 'u1').html).toMatch(/Dernière place\s: Joueur u3/)
    expect(results(state, 'u1').html).not.toMatch(/gorgée|boi/)
  })

  it('un but à deux chiffres s’écrit court, pour que ses croix tiennent dans la case', () => {
    const state = roundOf('taupes')
    const { plan } = toRafaleClientView(state, 'u1')
    if (plan?.id !== 'taupes') throw new Error('manche inattendue')
    const hits = plan.pops.map(([, , who]) => (who > 0 ? 300 : null))
    const shown = silent(act(state, 'u1', { type: 'measure', index: 0, measure: { id: 'taupes', hits } }))
    expect(results(shown, 'u1').html).toMatch(/>0\/13\s✗✗✗</)
    expect(tv(shown).html).toMatch(/>0\/13\s✗✗✗</)
  })

  it('toute la table à zéro : tout le monde boit, au téléphone comme à la télé', () => {
    const state = IDS.reduce(
      (now, id) => act(now, id, { type: 'measure', index: 0, measure: { id: 'coups', taps: 0, ms: null } }),
      roundOf('coups')
    )
    expect(results(state, 'u1').html).toContain('Tout le monde boit une gorgée')
    expect(tv(state).html).toContain('Tout le monde boit une gorgée')
    ctx.ambiance = 'soft'
    expect(results(state, 'u1').html).toContain('Zéro point pour tout le monde')
    expect(tv(state).html).toContain('Zéro point pour tout le monde')
  })

  it('fin de partie : le classement ; sans alcool, aucune gorgée', () => {
    const state = { ...finished(), scores: { u1: 500, u2: 300, u3: 100 }, sips: { u1: 1, u2: 2, u3: 5 } }
    const { html } = phone(state)
    expect(html).toContain('Joueur u1 gagne')
    expect(html).toContain('>500<')
    expect(html).toMatch(/5\sgorgées/)
    ctx.ambiance = 'soft'
    expect(phone(state).html).not.toMatch(/gorgée/)
  })
})

describe('TV', () => {
  it('lisible à trois mètres : ni petit texte, ni taille en px, ni opacité morte', () => {
    for (const [name, build] of Object.entries(SCENES)) {
      // Les classes seulement : « 10/15 » écrit à l'écran n'est pas une opacité.
      const classes = tv(build()).html.match(/class="[^"]*"/g)?.join(' ') ?? ''
      expect(classes, name).toContain('font-poster')
      expect(classes, name).not.toMatch(/\btext-(?:xs|sm|base|lg)\b/)
      expect(classes, name).not.toMatch(/\[\d+px\]/)
      expect(classes, name).not.toMatch(/\bopacity-(?:15|35|45|55|65|85)\b|\/(?:8|12|15|35)\b/)
    }
  })

  it('pendant la manche : la consigne, et qui a fini', () => {
    const { html } = tv(SCENES['manche envoyée']())
    expect(html).toContain('Sur vos téléphones')
    expect(html).toContain('Manche 1 sur 8')
    expect(html).toMatch(/1<!-- -->\/<!-- -->3|1\/3/)
  })

  it('révélation : les couloirs, puis qui boit, selon l’ambiance de la TV', () => {
    const state = sprint()
    expect(tv(state).html).toContain('Joueur u3 boit une gorgée')
    ctx.ambiance = 'soft'
    expect(tv(state).html).toMatch(/Dernière place\s: Joueur u3/)
  })

  it('le classement ne trahit pas la manche tant que les pions courent', () => {
    const state = sprint()
    const standings = tv(state).html.split('<aside')[1]
    expect(state.scores.u1).toBeGreaterThan(0)
    expect(standings).not.toContain(`>${state.scores.u1}<`)
  })

  it('tient de deux à douze joueurs', () => {
    for (let count = RAFALE_ONLINE_MIN_PLAYERS; count <= RAFALE_ONLINE_MAX_PLAYERS; count += 1) {
      const row = rafaleTvRowTier(count)
      expect(count * row.rowRem, `classement, ${count}`).toBeLessThanOrEqual(RAFALE_TV_LIST_BUDGET_REM)
      expect(row.pawnRem, `pion du classement, ${count}`).toBeLessThan(row.rowRem)
      const lane = rafaleTvLaneRem(count)
      expect(count * lane + (count - 1) * RAFALE_TV_LANE_GAP_REM, `couloirs, ${count}`).toBeLessThanOrEqual(RAFALE_TV_LANES_BUDGET_REM + 0.001)
      // Un prénom d’un rem et quart y tient encore.
      expect(lane, `hauteur d’un couloir, ${count}`).toBeGreaterThanOrEqual(1.75)
    }
  })

  it('douze joueurs : tout le monde a sa ligne, sur deux colonnes à la fin', () => {
    const ids = Array.from({ length: RAFALE_ONLINE_MAX_PLAYERS }, (_, i) => `u${i + 1}`)
    const { html } = tv(finished(ids))
    expect(html.match(/<li /g)).toHaveLength(RAFALE_ONLINE_MAX_PLAYERS)
    expect(html).toContain('grid-template-columns:repeat(2')
    expect(tv(finished()).html).toContain('grid-template-columns:repeat(1')
  })
})

describe('tutoriel', () => {
  it('une vignette par étape, dans les 4 langues', () => {
    for (const locale of LOCALES) {
      const games = CATALOGS[locale].games as unknown as { rafale: { tutorial: { steps: unknown[] } } }
      expect(games.rafale.tutorial.steps, locale).toHaveLength(TUTORIAL_VISUALS.rafale.length)
    }
    for (const visual of TUTORIAL_VISUALS.rafale) expect(withProvider('fr', createElement('div', null, visual), [])).toContain('<img')
  })
})
