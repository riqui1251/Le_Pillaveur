import React, { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { describe, expect, it } from 'vitest'
import fr from '../../../messages/fr.json'
import type { PmuCastFrame, PmuCastState } from '@/lib/cast-types'
import { build } from '@/app/[locale]/tv/apercu-dev/fixtures/pmu'
import { horseTrailWidth } from '@/components/game/RaceHorse'
import { castWinnerKeys, fitRiders, TvPmu } from './TvPmu'

;(globalThis as { React?: typeof React }).React = React

const fixtures = build()
const steps = fixtures.flatMap((f) => f.steps.map((s) => ({ ...s, fixture: f.id })))

function render(step: (typeof steps)[number]): { html: string; state: PmuCastState } {
  const state = JSON.parse(step.room!.gameStateJson!) as PmuCastState
  const html = renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      { locale: 'fr', messages: fr as unknown as AbstractIntlMessages, timeZone: 'Europe/Paris' } as ComponentProps<typeof NextIntlClientProvider>,
      createElement(TvPmu, { state, frame: (step.frame ?? null) as PmuCastFrame | null })
    )
  )
  return { html, state }
}

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')

describe('TvPmu — écran TV de la Course PMU', () => {
  it('couvre attente, paris, course, distribution et résultats', () => {
    const seen = new Set(steps.map((s) => {
      const st = JSON.parse(s.room!.gameStateJson!) as PmuCastState
      return `${st.phase}:${st.stage ?? '-'}`
    }))
    expect([...seen].sort()).toEqual(['finished:-', 'finished:payout', 'finished:results', 'racing:-', 'waiting:betting', 'waiting:setup'])
  })

  it('aucune classe illisible ni taille en px', () => {
    for (const step of steps) {
      const { html } = render(step)
      expect(html).not.toMatch(/text-(xs|sm)\b|text-\[\d+px\]|\d+px/)
    }
  })

  it('n’annonce pas de vainqueur pendant l’attente ni la course', () => {
    for (const step of steps) {
      const { html, state } = render(step)
      if (state.phase === 'finished') continue
      expect(text(html)).not.toContain('a gagné')
      expect(text(html)).not.toContain('Classement')
    }
  })

  it('montre les mises en mode paris, comme le téléphone', () => {
    const betting = steps.find((s) => s.fixture === 'paris-12' && s.label === 'paris')!
    const { html, state } = render(betting)
    expect(text(html)).toContain(fr.games.pmu.titleBetting)
    expect(text(html)).toContain(`${state.horses[0].players[0]} ${state.horses[0].bets![0]}`)
    const setup = render(steps.find((s) => s.fixture === 'paris-12' && s.label.startsWith('attente'))!)
    expect(setup.state.horses.every((h) => h.bets === undefined)).toBe(true)
  })

  it('suit les cibles choisies sur le téléphone pendant la distribution', () => {
    const payout = steps.find((s) => s.fixture === 'paris-12' && s.label === 'distribution (cibles pas encore choisies)')!
    const partial = steps.find((s) => s.fixture === 'paris-12' && s.label === 'distribution (une cible choisie)')!
    const results = steps.find((s) => s.fixture === 'paris-12' && s.label === 'résultats')!
    const p = render(payout)
    expect(p.state.payouts!.every((x) => x.target === null)).toBe(true)
    expect(text(p.html).split(fr.games.pmu.results.toWhom).length - 1).toBe(p.state.payouts!.length)
    const q = render(partial)
    const chosen = q.state.payouts!.filter((x) => x.target)
    expect(chosen).toHaveLength(1)
    expect(text(q.html)).toContain(`${fr.games.pmu.results.giveTo} ${chosen[0].target}`)
    expect(text(q.html).split(fr.games.pmu.results.toWhom).length - 1).toBe(q.state.payouts!.length - 1)
    const r = render(results)
    expect(r.state.payouts!.every((x) => x.target)).toBe(true)
    expect(text(r.html)).not.toContain(fr.games.pmu.results.toWhom)
    expect(text(r.html)).toContain(r.state.payouts![0].target!)
  })

  it('annonce « Tous les joueurs sont gagnants » au lieu des « À qui ? »', () => {
    const payout = steps.find((s) => s.fixture === 'paris-tous-gagnants' && s.label.startsWith('distribution'))!
    const { html, state } = render(payout)
    expect(state.noTargets).toBe(true)
    expect(text(html)).toContain(fr.games.pmu.results.allWinners)
    expect(text(html)).not.toContain(fr.games.pmu.results.toWhom)
  })

  it('montre « Aucun joueur sur ce cheval » quand le gagnant n’a pas de parieur (paris)', () => {
    for (const label of ['distribution (cibles pas encore choisies)', 'résultats']) {
      const step = steps.find((s) => s.fixture === 'paris-gagnant-sans-parieur' && s.label === label)!
      expect(text(render(step).html)).toContain(fr.games.pmu.results.noRider)
    }
  })

  it('donne le nom du cheval en mode libre quand le gagnant n’a pas de parieur', () => {
    const step = steps.find((s) => s.fixture === 'libre-gagnant-sans-parieur' && s.label === 'résultats')!
    expect(text(render(step).html)).toContain(`${fr.games.pmu.horses.eclair} gagne ! Distribuez 4 gorgées`)
  })

  it('résume en « +N » les gains au-delà de 16 gagnants', () => {
    for (const s of steps.filter((x) => x.fixture === 'paris-22-gagnants' && JSON.parse(x.room!.gameStateJson!).phase === 'finished')) {
      const { html, state } = render(s)
      expect(state.payouts).toHaveLength(20)
      expect(text(html)).toContain('+5')
      expect(html.match(/lucide-beer/g)?.length).toBe(15)
    }
  })

  it('les étapes d’attente suivent une revanche (course déjà jouée, trame ignorée)', () => {
    for (const s of steps.filter((x) => JSON.parse(x.room!.gameStateJson!).phase === 'waiting')) {
      const { html, state } = render(s)
      expect(state.race).toBeGreaterThanOrEqual(1)
      expect(text(html).match(/\b0%/g)?.length).toBe(4)
    }
  })

  it('affiche les gorgées du mode libre aux résultats', () => {
    const { html, state } = render(steps.find((s) => s.fixture === 'libre-3' && s.label === 'résultats')!)
    const riders = castWinnerKeys(state).flatMap((k) => state.horses.find((h) => h.key === k)!.players)
    expect(text(html)).toMatch(/\b6 gorgées/)
    const names = new Intl.ListFormat('fr', { type: 'conjunction' }).format(riders)
    expect(text(html)).toContain(
      riders.length > 1 ? `${names} distribuent 6 gorgées` : riders.length === 1 ? `${names} distribue 6 gorgées` : 'Distribuez 6 gorgées'
    )
  })

  it('arrivée ex æquo (paris) : les deux chevaux gagnent et tous leurs parieurs distribuent', () => {
    const results = steps.find((s) => s.fixture === 'paris-ex-aequo' && s.label === 'résultats')!
    const { html, state } = render(results)
    const keys = castWinnerKeys(state)
    expect(keys.length).toBeGreaterThan(1)
    const winners = state.horses.filter((h) => keys.includes(h.key))
    expect(text(html)).toContain(`${winners.map((h) => h.name).join(' et ')} ont gagné`)
    expect(text(html)).toContain('Arrivée ex æquo')
    // Tous les parieurs des chevaux gagnants distribuent, chacun le double de sa mise.
    expect(state.payouts!.map((p) => p.name)).toEqual(winners.flatMap((h) => h.players))
    expect(html.match(/truncate py-\[0\.08em\] text-pop"/g)?.length).toBe(winners.length)
    expect(html.split('aria-label="#1"').length - 1).toBe(winners.length)
    // 100 % : les vainqueurs, et eux seuls.
    expect(text(html).match(/\b100%/g)?.length).toBe(winners.length)
  })

  it('arrivée ex æquo (libre) : les parieurs des deux chevaux distribuent les gorgées', () => {
    const { html, state } = render(steps.find((s) => s.fixture === 'libre-ex-aequo' && s.label === 'résultats')!)
    const keys = castWinnerKeys(state)
    expect(keys.length).toBeGreaterThan(1)
    const riders = state.horses.filter((h) => keys.includes(h.key)).flatMap((h) => h.players)
    const names = new Intl.ListFormat('fr', { type: 'conjunction' }).format(riders)
    expect(text(html)).toContain(
      riders.length > 1 ? `${names} distribuent 5 gorgées` : riders.length === 1 ? `${names} distribue 5 gorgées` : 'gagnent ! Distribuez 5 gorgées'
    )
  })

  it('un ancien téléphone (sans winnerKeys) garde son vainqueur unique', () => {
    expect(castWinnerKeys({ winnerKey: 'eclair' })).toEqual(['eclair'])
    expect(castWinnerKeys({ winnerKey: null })).toEqual([])
    expect(castWinnerKeys({ winnerKey: 'eclair', winnerKeys: ['eclair', 'ouragan'] })).toEqual(['eclair', 'ouragan'])
  })

  it('ignore une trame d’une course précédente', () => {
    const step = steps.find((s) => s.fixture === 'rejouer-trame-perimee')!
    const html = text(render(step).html)
    expect(html).not.toMatch(/\b(9\d|100)%/)
    expect(html.match(/\b0%/g)?.length).toBe(4)
  })

  it('résume en « +N » les parieurs d’un cheval trop chargé', () => {
    const step = steps.find((s) => s.fixture === 'paris-16-foule')!
    expect(text(render(step).html)).toMatch(/\+\d+/)
    const names = Array.from({ length: 10 }, () => 'Marie-Charlotte')
    const { visible, hidden } = fitRiders(names, names.map(() => 2))
    expect(visible).toBeGreaterThan(0)
    expect(visible + hidden).toBe(10)
    expect(fitRiders(['Léa'], [undefined])).toEqual({ visible: 1, hidden: 0 })
  })

  it('reste compatible avec un payload sans champs optionnels', () => {
    const step = steps.find((s) => s.fixture === 'ancien-payload')!
    const { html: raw } = render(step)
    const html = text(raw)
    expect(html).toContain('Tonnerre a gagné')
    expect(html).toContain('Classement')
    // Ancien téléphone, sans `seats` : pas de pion.
    expect(raw).not.toContain('data:image/svg+xml')
  })

  const pawnImgs = (html: string) => html.match(/<img src="data:image\/svg\+xml/g)?.length ?? 0

  it('les pions des parieurs derrière leur cheval, la couleur de leur siège dans leur pastille', () => {
    const betting = render(steps.find((s) => s.fixture === 'paris-12' && s.label === 'paris')!)
    // Une pastille par parieur affiché (les autres passent dans « +N »), le point de son siège dans chacune.
    const chips = betting.html.match(/rounded-full border-\[0\.125rem\] border-line bg-sheet px-2\.5 text-xl font-bold/g)?.length ?? 0
    expect(chips).toBeGreaterThanOrEqual(10)
    expect(betting.html.match(/h-3\.5 w-3\.5 shrink-0 rounded-full/g)?.length).toBe(chips)
    // Trois parieurs par cheval : les douze pions suivent les chevaux.
    expect(pawnImgs(betting.html)).toBe(12)
    const results = render(steps.find((s) => s.fixture === 'paris-12' && s.label === 'résultats')!)
    expect(pawnImgs(results.html)).toBe(results.state.payouts!.length * 2)
  })

  it('trois pions au plus derrière un cheval, le reste en « +N » au-dessus de la file', () => {
    const { html, state } = render(steps.find((s) => s.fixture === 'paris-16-foule' && s.label === 'paris')!)
    const crowd = state.horses.find((h) => h.players.length > 3)!
    expect(pawnImgs(html)).toBe(state.horses.reduce((n, h) => n + Math.min(3, h.players.length), 0))
    expect(html).toMatch(new RegExp(`ring-coal"[^>]*>\\+${crowd.players.length - 3}<`))
  })

  it('chaque couloir réserve au départ la place de la plus longue file de pions', () => {
    const startOf = (html: string) => [...html.matchAll(/left:calc\(([\d.]+)rem \+ \(100% - ([\d.]+)rem\)/g)].map((m) => [Number(m[1]), Number(m[2])])
    const round = (v: number) => Math.round(v * 1000) / 1000
    // Trois parieurs sur chaque cheval, puis un au plus (un cheval sans parieur).
    for (const [fixture, riders] of [['paris-12', 3], ['libre-3', 1]] as const) {
      const { html } = render(steps.find((s) => s.fixture === fixture && s.label === 'course 35 %')!)
      const trail = round(horseTrailWidth(riders, 7))
      expect(trail).toBeGreaterThan(0)
      expect(startOf(html)).toEqual(Array.from({ length: 4 }, () => [trail, round(7 + trail)]))
    }
    expect(horseTrailWidth(1, 7)).toBeLessThan(horseTrailWidth(3, 7))
    expect(horseTrailWidth(12, 7)).toBe(horseTrailWidth(3, 7))
    expect(horseTrailWidth(0, 7)).toBe(0)
  })

  it('la barre de progression finit au nez du cheval : il court dessus avec ses pions', () => {
    const patterns = {
      left: /left:calc\(([\d.]+)rem \+ \(100% - ([\d.]+)rem\) \* ([\d.]+)\)/g,
      width: /width:calc\(([\d.]+)rem \+ \(100% - ([\d.]+)rem\) \* ([\d.]+)\)/g,
    }
    const calcs = (html: string, prop: keyof typeof patterns) => [...html.matchAll(patterns[prop])].map((m) => m.slice(1).map(Number))
    for (const label of ['départ (sans trame)', 'course 35 %', 'avant l’arrivée']) {
      const { html } = render(steps.find((s) => s.fixture === 'paris-12' && s.label === label)!)
      const horses = calcs(html, 'left')
      const bars = calcs(html, 'width')
      expect(horses).toHaveLength(4)
      // Départ du cheval + sa largeur (7 rem), même rail et même avancée.
      expect(bars).toEqual(horses.map(([start, rail, p]) => [Math.round((start + 7) * 1000) / 1000, rail, p]))
    }
  })

  it('un cheval numéroté par couloir, qui ne galope que pendant la course', () => {
    for (const step of steps) {
      const { html, state } = render(step)
      if (state.phase === 'finished') continue
      expect(html.match(/class="rh-svg /g)?.length).toBe(4)
      expect(html.match(/rh-svg [^"]*rh-run"/g)?.length ?? 0).toBe(state.phase === 'racing' ? 4 : 0)
      for (const n of [1, 2, 3, 4]) expect(html).toMatch(new RegExp(`<text [^>]*>${n}</text>`))
    }
  })
})
