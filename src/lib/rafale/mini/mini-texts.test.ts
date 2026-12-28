import { readFileSync } from 'node:fs'
import { createTranslator, type AbstractIntlMessages } from 'next-intl'
import { describe, expect, it } from 'vitest'
import { createRng } from '@/lib/petit-buveur/rng'
import type { RafalePace } from '../bots'
import { RAFALE_MINI_IDS, drawMini, miniBot, miniIdle, miniWord, type RafaleMiniId } from './index'
import { KARAOKE_TUNES } from './karaoke'
import { perfectMini } from './perfect.fixture'

/**
 * Une scène écrit ses mots elle-même, en pleine manche, et le mot de la fin dépend du jeu de chacun :
 * une clé oubliée ne se verrait qu'à l'écran d'un joueur. D'où ce relevé, comparé aux quatre catalogues.
 */

const LOCALES = ['fr', 'en', 'es', 'it'] as const
const PACES: readonly RafalePace[] = ['slow', 'medium', 'fast']

type RoundTexts = { name: string; title: string; sub: string; verb?: string; scene?: Record<string, string>; words: Record<string, string> }
type Catalog = { games: { rafale: { rounds: Record<RafaleMiniId, RoundTexts> } } }
const CATALOGS = LOCALES.map((locale) => {
  const messages = JSON.parse(readFileSync(new URL(`../../../../messages/${locale}.json`, import.meta.url), 'utf8')) as Catalog
  return { locale, messages, rounds: messages.games.rafale.rounds }
})

const sceneOf = (id: RafaleMiniId) =>
  readFileSync(new URL(`../../../app/[locale]/games/rafale/components/mini/scenes/${id}.ts`, import.meta.url), 'utf8')

/** Composées à la volée, ces clés ne se lisent pas dans le code. */
const COMPOSED: Record<string, readonly string[]> = {
  'tune${plan.tune + 1}': Array.from({ length: KARAOKE_TUNES }, (_, i) => `tune${i + 1}`),
}

describe('les textes des mini-jeux', () => {
  it.each(RAFALE_MINI_IDS)('%s : la scène ne dit que des mots traduits, et tous servent', (id) => {
    const scene = sceneOf(id)
    const said = [...scene.matchAll(/arena\.(?:text|say)\((?:'(\w+)'|`([^`]+)`)/g)]
    expect(said, 'un mot que ce relevé ne sait pas lire').toHaveLength(scene.match(/arena\.(?:text|say)\(/g)?.length ?? 0)
    const keys = new Set(said.flatMap(([, key, composed]) => (composed ? COMPOSED[composed] : [key])))
    for (const { locale, rounds } of CATALOGS) {
      expect(Object.keys(rounds[id].scene ?? {}).sort(), locale).toEqual([...keys].sort())
      expect('verb' in rounds[id], `${locale} : le mot du gros bouton`).toBe(scene.includes("pad: 'one'"))
    }
  })

  it.each(RAFALE_MINI_IDS)('%s : chaque mot de la fin se dit dans les quatre langues', (id) => {
    const words = new Map<string, Record<string, number>>()
    for (let seed = 0; seed < 60; seed += 1) {
      const plan = drawMini(id, createRng(`${id}:${seed}`), 1 - (0.3 * (seed % 8)) / 7)
      for (const measure of [miniIdle(plan), perfectMini(plan), ...PACES.map((pace) => miniBot(plan, pace, createRng(seed)))]) {
        const { word, n = 0, total = 0, more = 0 } = miniWord(plan, measure)
        words.set(`${word}:${n}:${more}`, { n, total, more })
      }
    }
    for (const { locale, messages } of CATALOGS) {
      const t = createTranslator({
        locale,
        messages: messages as unknown as AbstractIntlMessages,
        namespace: 'games.rafale',
        onError: (error) => {
          throw error
        },
      }) as unknown as (key: string, values: Record<string, number | string>) => string
      for (const [key, values] of words) {
        const said = t(`rounds.${id}.words.${key.split(':')[0]}`, { ...values, time: '1,00 s' })
        expect(said, `${locale} · ${key}`).toMatch(/\p{L}{2}/u)
        expect(said, `${locale} · ${key}`).not.toMatch(/[{}#]|games\.rafale/)
      }
    }
  })
})
