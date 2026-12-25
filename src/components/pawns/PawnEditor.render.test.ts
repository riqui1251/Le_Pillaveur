import { readFileSync } from 'node:fs'
import { createElement, type ComponentProps, type FunctionComponent } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { NextIntlClientProvider, type AbstractIntlMessages } from 'next-intl'
import { describe, expect, it, vi } from 'vitest'
import { xpForLevel } from '@/lib/online/cosmetics'
import { PAWN_CATALOG, PAWN_SLOTS } from '@/lib/pawns/catalog'
import { DEFAULT_PAWN_LOOK } from '@/lib/pawns/look'
import { PawnEditor, type PawnEditorProps } from './PawnEditor'

/** L'écran « Mon pion » rendu côté serveur avec le VRAI catalogue français : aucun texte ne doit manquer. */

vi.mock('@/components/providers/AuthProvider', () => ({
  useAuth: () => ({ user: null, loading: false, unavailable: false, refresh: async () => {}, setAmbianceMode: async () => null }),
}))

type PawnMessages = {
  slots: Record<string, { label: string; hint: string }>
  pieces: Record<string, Record<string, { name: string; desc?: string }>>
  actions: Record<string, string>
  source: Record<string, string>
  lock: Record<string, string>
}
const fr = JSON.parse(readFileSync(new URL('../../../messages/fr.json', import.meta.url), 'utf8')) as AbstractIntlMessages & {
  pawns: PawnMessages
}
const pieces = fr.pawns.pieces

const IntlProvider = NextIntlClientProvider as FunctionComponent<Omit<ComponentProps<typeof NextIntlClientProvider>, 'children'>>

function render(props: Partial<PawnEditorProps>): string {
  const errors: unknown[] = []
  const html = renderToStaticMarkup(
    createElement(
      IntlProvider,
      { locale: 'fr', messages: fr, timeZone: 'Europe/Paris', onError: (error: unknown) => errors.push(error) },
      createElement(PawnEditor, {
        ctx: null,
        initialLook: { ...DEFAULT_PAWN_LOOK },
        stored: false,
        subtitle: 'sous-titre',
        chip: 'pastille',
        onBack: () => {},
        onSave: () => true,
        savedMessage: 'ok',
        ...props,
      })
    )
  )
  expect(errors).toEqual([])
  return html.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
}

describe('écran « Mon pion »', () => {
  it('joueur local : huit onglets, ouvert sur les trois styles, tous gratuits', () => {
    const html = render({ ctx: null })
    for (const slot of PAWN_SLOTS) expect(html).toContain(`>${fr.pawns.slots[slot].label}<`)
    for (const piece of PAWN_CATALOG.style) expect(html).toContain(`"${pieces.style[piece.id].name}, Commun"`)
    expect(html).toContain('3/3')
    expect(html).toContain('6/22')
    expect(html).toContain('8/20')
    expect(html).toContain(fr.pawns.slots.style.hint)
    expect(html).toContain(String(pieces.style.dessin.desc))
    expect(html).toContain('sous-titre')
    expect(html).toContain('pastille')
    expect(html).toContain(fr.pawns.actions.save)
  })

  it('joueur local : les 22 silhouettes, celles de niveau verrouillées avec leur condition courte', () => {
    const html = render({ ctx: null, initialTab: 'shape' })
    for (const piece of PAWN_CATALOG.shape) expect(html).toContain(pieces.shape[piece.id].name)
    expect(html).toContain(`${pieces.shape.roi.name}, Légendaire, verrouillé : Niv. 20`)
    expect(html).toContain(fr.pawns.slots.shape.hint)
  })

  it.each(PAWN_SLOTS)('onglet %s : chaque pièce a son nom', (slot) => {
    const html = render({ ctx: { xp: 0, role: 'fondateur', grantedKeys: new Set() }, initialTab: slot })
    for (const piece of PAWN_CATALOG[slot]) expect(html).toContain(`>${pieces[slot][piece.id].name}<`)
  })

  it('compte de niveau 20 : les silhouettes jusqu’au roi, le détail de la pièce portée', () => {
    const html = render({
      ctx: { xp: xpForLevel(20), role: 'user', grantedKeys: new Set() },
      initialLook: { ...DEFAULT_PAWN_LOOK, shape: 'roi' },
      initialTab: 'shape',
      stored: true,
    })
    // 6 gratuites + chope, bouteille, cavalier, loup, cocktail, quille, tonneau, valet, dame, roi.
    expect(html).toContain('16/22')
    expect(html).toContain(`${pieces.shape.roi.name}, Légendaire"`)
    expect(html).toContain('Niveau 20 du compte')
    expect(html).toContain(String(pieces.shape.roi.desc))
    // Rien de changé sur un pion déjà enregistré : « Enregistrer » attend.
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>[^<]*Enregistrer mon pion/)
  })

  it('pion de base gratuit : aucune condition de déblocage dans le détail', () => {
    const html = render({ ctx: null })
    expect(html).toContain(fr.pawns.source.free)
    expect(html).not.toContain(fr.pawns.lock.local)
  })
})
