import { describe, expect, it } from 'vitest'
import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser'
import { createTranslator } from 'next-intl'
import en from '../../messages/en.json'
import es from '../../messages/es.json'
import fr from '../../messages/fr.json'
import itMessages from '../../messages/it.json'
import { typeset, typesetMessages } from './typography'

/** Le squelette d'un message : ses arguments et leurs options, sans le texte. */
const skeleton = (elements: MessageFormatElement[]): unknown[] =>
  elements.flatMap((el): unknown[] => {
    if (el.type === TYPE.literal || el.type === TYPE.pound) return []
    if (el.type === TYPE.select || el.type === TYPE.plural) {
      return [[el.value, Object.entries(el.options).map(([key, option]) => [key, skeleton(option.value)])]]
    }
    return el.type === TYPE.tag ? [[el.value, skeleton(el.children)]] : [el.value]
  })

describe('typographie des textes', () => {
  it('tient la ponctuation double et les guillemets à leur mot', () => {
    expect(typeset('Personne sous la main ? Joue !')).toBe('Personne sous la main\u00a0? Joue\u00a0!')
    expect(typeset('Le jeu : « Tu préfères » ;')).toBe('Le jeu\u00a0: «\u00a0Tu préfères\u00a0»\u00a0;')
  })

  it('courbe l’apostrophe entre deux lettres, même doublée pour ICU', () => {
    expect(typeset("L'espion s'échappe")).toBe('L’espion s’échappe')
    expect(typeset("l''espion")).toBe('l’espion')
  })

  it('garde un pronom inversé à son verbe', () => {
    expect(typeset('Qui élisez-vous maire ?')).toBe('Qui élisez-\u2060vous maire\u00a0?')
    expect(typeset('Finira-t-il son verre ?')).toBe('Finira-\u2060t-\u2060il son verre\u00a0?')
    expect(typeset('un après-midi au rez-de-chaussée')).toBe('un après-midi au rez-de-chaussée')
  })

  it('laisse les adresses, les heures et la syntaxe ICU', () => {
    expect(typeset('https://lepillaveur.fr/tv à 21:30')).toBe('https://lepillaveur.fr/tv à 21:30')
    expect(typeset('{n, number, ::currency/EUR}')).toBe('{n, number, ::currency/EUR}')
    expect(typeset("les accolades '{' et '}'")).toBe("les accolades '{' et '}'")
  })

  it('parcourt un catalogue sans le modifier', () => {
    const messages = { a: 'Quoi ?', b: { c: ['Oui !', 3, null] } }
    expect(typesetMessages(messages)).toEqual({ a: 'Quoi\u00a0?', b: { c: ['Oui\u00a0!', 3, null] } })
    expect(messages.a).toBe('Quoi ?')
  })

  it('ne change ni les clés ni la lecture des catalogues', () => {
    const shape = (value: unknown): unknown =>
      value && typeof value === 'object'
        ? Object.entries(value).map(([key, child]) => [key, shape(child)])
        : typeof value === 'string'
          ? skeleton(parse(value))
          : typeof value
    for (const messages of [fr, en, es, itMessages]) expect(shape(typesetMessages(messages))).toEqual(shape(messages))
    const t = createTranslator({ locale: 'fr', messages: typesetMessages(fr), namespace: 'landing.catalog' })
    expect(t('count', { count: 3 })).toBe('3 jeux')
  })
})
