import { describe, expect, it } from 'vitest'
import { DEFAULT_ONLINE_ICON } from '@/lib/online/cosmetics'
import { DEFAULT_ONLINE_PREFERENCES, parseOnlinePreferences, sanitizeOnlinePreferences } from './online-preferences'

describe('sanitizeOnlinePreferences', () => {
  it('icône connue du catalogue online → conservée', () => {
    const out = sanitizeOnlinePreferences({ icon: 'renard' })
    expect(out.icon).toBe('renard')
  })

  it('icône inconnue ou absente → défaut chope (jamais undefined)', () => {
    expect(sanitizeOnlinePreferences({ icon: 'pizza' }).icon).toBe(DEFAULT_ONLINE_ICON)
    expect(sanitizeOnlinePreferences({}).icon).toBe(DEFAULT_ONLINE_ICON)
  })

  it('icône du catalogue LOCAL (hors séries online) est rejetée', () => {
    // 🍕 existe dans PLAYER_ICONS (local) mais dans aucune série online.
    expect(sanitizeOnlinePreferences({ icon: '🍕' }).icon).toBe(DEFAULT_ONLINE_ICON)
  })

  it('effet online-exclusif (toast) accepté', () => {
    expect(sanitizeOnlinePreferences({ specialEffect: 'toast' }).specialEffect).toBe('toast')
  })

  it('effet inconnu → null', () => {
    expect(sanitizeOnlinePreferences({ specialEffect: 'inexistant' as never }).specialEffect).toBeNull()
  })

  it('cadre de rôle (sentinel) accepté structurellement', () => {
    expect(sanitizeOnlinePreferences({ iconFrame: 'sentinel' }).iconFrame).toBe('sentinel')
  })

  it('cadre staff accepté structurellement', () => {
    expect(sanitizeOnlinePreferences({ iconFrame: 'staff' }).iconFrame).toBe('staff')
  })

  it('cadre inconnu → null', () => {
    expect(sanitizeOnlinePreferences({ iconFrame: 'inexistant' as never }).iconFrame).toBeNull()
  })

  it('la couleur est toujours forcée au défaut', () => {
    expect(sanitizeOnlinePreferences({ color: 'bg-red-500' }).color).toBe(DEFAULT_ONLINE_PREFERENCES.color)
  })
})

describe('parseOnlinePreferences', () => {
  it('json absent → défauts', () => {
    expect(parseOnlinePreferences(null)).toEqual(DEFAULT_ONLINE_PREFERENCES)
    expect(parseOnlinePreferences(undefined)).toEqual(DEFAULT_ONLINE_PREFERENCES)
  })

  it('json invalide → défauts (pas d’exception)', () => {
    expect(parseOnlinePreferences('{not json')).toEqual(DEFAULT_ONLINE_PREFERENCES)
  })

  it('json valide → préférences sanitizées', () => {
    const json = JSON.stringify({ icon: 'renard', specialEffect: 'fire', iconFrame: 'gold' })
    expect(parseOnlinePreferences(json)).toEqual({
      color: DEFAULT_ONLINE_PREFERENCES.color,
      icon: 'renard',
      specialEffect: 'fire',
      iconFrame: 'gold',
    })
  })

  it('icône emoji V1/V2 (pré-migration SVG) retombe silencieusement sur le défaut', () => {
    // Simule une préférence stockée avant le passage aux ids SVG stables.
    const json = JSON.stringify({ icon: '🦊', specialEffect: null, iconFrame: null })
    expect(parseOnlinePreferences(json).icon).toBe(DEFAULT_ONLINE_ICON)
  })
})

describe('caractère dans les préférences en ligne', () => {
  it('connu → conservé, inconnu ou absent → aucune clé', () => {
    const voice = { temper: 'sage' as const, lines: { boit: 'plus1' as const } }
    expect(sanitizeOnlinePreferences({ voice }).voice).toEqual(voice)
    expect(sanitizeOnlinePreferences({ voice: { temper: 'inconnu' } as never })).not.toHaveProperty('voice')
    expect(sanitizeOnlinePreferences({})).not.toHaveProperty('voice')
  })
})

describe('pion dans les préférences en ligne', () => {
  const look = { style: 'email', shape: 'cavalier', finish: 'rouge', hat: 'none', acc: 'noeud', base: 'jeton', trail: 'confettis', win: 'toupie' }

  it('pion valide → conservé tel quel', () => {
    expect(sanitizeOnlinePreferences({ pawn: look }).pawn).toEqual(look)
  })

  it('pion absent ou null → aucune clé (pion par défaut)', () => {
    expect('pawn' in sanitizeOnlinePreferences({})).toBe(false)
    expect('pawn' in sanitizeOnlinePreferences({ pawn: null as never })).toBe(false)
  })

  it('pièce inconnue → valeur par défaut de l’emplacement, le reste gardé', () => {
    const out = sanitizeOnlinePreferences({ pawn: { ...look, hat: 'casquette' } }).pawn
    expect(out?.shape).toBe('cavalier')
    expect(out?.hat).not.toBe('casquette')
  })

  it('survit à un aller-retour JSON', () => {
    expect(parseOnlinePreferences(JSON.stringify({ icon: 'renard', pawn: look })).pawn).toEqual(look)
  })
})
