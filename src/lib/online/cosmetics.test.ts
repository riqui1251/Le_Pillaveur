import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  COSMETICS,
  DEFAULT_ONLINE_ICON,
  GRANT_ONLY_FRAME_LEVEL,
  ICON_SERIES,
  KNOWN_EFFECT_IDS,
  KNOWN_FRAME_IDS,
  ONLINE_EFFECT_IDS,
  ONLINE_EXCLUSIVE_FRAME_IDS,
  ONLINE_FRAME_IDS,
  ONLINE_ICON_IDS,
  PIONEER_FRAME_ID,
  PIONEER_FRAME_KEY,
  ROLE_FRAME_MIN_RANK,
  VIP_FRAME_IDS,
  VIP_FRAME_LABELS,
  XP_LOSS,
  XP_WIN,
  cosmeticKey,
  effectRarity,
  hasLevelUnlocks,
  isCosmeticUnlocked,
  isDefaultOnlineLook,
  levelForXp,
  nextUnlockForXp,
  progressForXp,
  unlockedCosmeticKeys,
  unlocksBetweenLevels,
  xpForLevel,
} from './cosmetics'

describe('courbe XP', () => {
  it('niveau 1 = 0 XP, croissance strictement monotone', () => {
    expect(xpForLevel(1)).toBe(0)
    for (let n = 2; n <= 50; n++) {
      expect(xpForLevel(n)).toBeGreaterThan(xpForLevel(n - 1))
    }
  })

  it('levelForXp est l’inverse exact de xpForLevel', () => {
    for (let n = 1; n <= 50; n++) {
      const floor = xpForLevel(n)
      expect(levelForXp(floor)).toBe(n)
      // 1 XP sous le seuil → niveau précédent
      if (n > 1) expect(levelForXp(floor - 1)).toBe(n - 1)
    }
  })

  it('xp négative ou nulle → niveau 1', () => {
    expect(levelForXp(0)).toBe(1)
    expect(levelForXp(-100)).toBe(1)
  })

  it('progressForXp cohérent avec la courbe', () => {
    const p = progressForXp(xpForLevel(3) + 10)
    expect(p.level).toBe(3)
    expect(p.current).toBe(10)
    expect(p.required).toBe(xpForLevel(4) - xpForLevel(3))
  })

  it('une victoire rapporte plus qu’une défaite, les deux > 0', () => {
    expect(XP_WIN).toBeGreaterThan(XP_LOSS)
    expect(XP_LOSS).toBeGreaterThan(0)
  })
})

describe('rareté des effets (dérivée du niveau)', () => {
  it('bandes de niveau', () => {
    expect(effectRarity(1)).toBe('commun')
    expect(effectRarity(4)).toBe('commun')
    expect(effectRarity(5)).toBe('rare')
    expect(effectRarity(11)).toBe('rare')
    expect(effectRarity(12)).toBe('epique')
    expect(effectRarity(19)).toBe('epique')
    expect(effectRarity(20)).toBe('legendaire')
    expect(effectRarity(30)).toBe('legendaire')
  })

  it('gold (Nv 12) est épique, galaxy (Nv 16) est épique — inchangés depuis la V1', () => {
    const gold = COSMETICS.find((c) => c.kind === 'effect' && c.id === 'gold')!
    const galaxy = COSMETICS.find((c) => c.kind === 'effect' && c.id === 'galaxy')!
    expect(gold.unlockLevel).toBe(12)
    expect(galaxy.unlockLevel).toBe(16)
    expect(effectRarity(gold.unlockLevel)).toBe('epique')
    expect(effectRarity(galaxy.unlockLevel)).toBe('epique')
  })

  it('toast est le nouvel effet signature légendaire (Nv 30)', () => {
    const toast = COSMETICS.find((c) => c.kind === 'effect' && c.id === 'toast')
    expect(toast).toBeTruthy()
    expect(effectRarity(toast!.unlockLevel)).toBe('legendaire')
  })
})

describe('catalogue cosmétiques', () => {
  it('clés uniques', () => {
    const keys = COSMETICS.map((c) => cosmeticKey(c.kind, c.id))
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('les ids d’effet du catalogue LOCAUX (hors ajouts online-exclusifs) existent dans PLAYER_EFFECTS', () => {
    const onlineExclusive = new Set(['toast'])
    for (const c of COSMETICS.filter((c) => c.kind === 'effect')) {
      if (onlineExclusive.has(c.id)) continue
      expect(KNOWN_EFFECT_IDS).toContain(c.id)
    }
  })

  it('chaque cadre de niveau du catalogue (hors VIP et online-exclusifs) existe dans PLAYER_FRAMES', () => {
    for (const c of COSMETICS.filter((c) => c.kind === 'frame')) {
      if (VIP_FRAME_IDS.includes(c.id)) continue
      if (ONLINE_EXCLUSIVE_FRAME_IDS.includes(c.id)) continue
      expect(KNOWN_FRAME_IDS).toContain(c.id)
    }
  })

  it('les 10 cadres Orbite (aliens) sont online-exclusifs, au niveau de la série Aliens', () => {
    expect(ONLINE_EXCLUSIVE_FRAME_IDS.length).toBe(10)
    const aliens = ICON_SERIES.find((s) => s.id === 'aliens')!
    for (const id of ONLINE_EXCLUSIVE_FRAME_IDS) {
      const c = COSMETICS.find((c) => c.kind === 'frame' && c.id === id)!
      expect(c.unlockLevel).toBe(aliens.unlockLevel)
    }
  })

  it('tous les effets locaux connus sont couverts par le catalogue', () => {
    const catalogEffects = new Set(COSMETICS.filter((c) => c.kind === 'effect').map((c) => c.id))
    for (const id of KNOWN_EFFECT_IDS) {
      expect(catalogEffects.has(id)).toBe(true)
    }
  })

  it('tous les cadres de niveau locaux connus sont couverts, sauf staff (réservé rôle)', () => {
    const catalogFrames = new Set(COSMETICS.filter((c) => c.kind === 'frame').map((c) => c.id))
    for (const id of KNOWN_FRAME_IDS.filter((id) => id !== 'staff')) {
      expect(catalogFrames.has(id)).toBe(true)
    }
    expect(catalogFrames.has('staff')).toBe(false)
  })

  it('les 4 cadres de rôle ne sont PAS dans le catalogue de niveaux (réservés au grade)', () => {
    const catalogFrames = new Set(COSMETICS.filter((c) => c.kind === 'frame').map((c) => c.id))
    for (const id of Object.keys(ROLE_FRAME_MIN_RANK)) {
      expect(catalogFrames.has(id)).toBe(false)
    }
  })
})

describe('cadres VIP (grant-only, Fondateur)', () => {
  it('14 cadres VIP + le cadre Pionnier, tous hors de portée du niveau', () => {
    expect(VIP_FRAME_IDS.filter((id) => id.startsWith('vip-')).length).toBe(14)
    expect(VIP_FRAME_IDS).toContain(PIONEER_FRAME_ID)
    expect(VIP_FRAME_IDS.length).toBe(15)
    for (const id of VIP_FRAME_IDS) {
      const c = COSMETICS.find((c) => c.kind === 'frame' && c.id === id)!
      expect(c.unlockLevel).toBeGreaterThanOrEqual(GRANT_ONLY_FRAME_LEVEL)
    }
  })

  it('aucun cadre VIP dupliqué avec les cadres de niveau ou de rôle', () => {
    const levelFrameIds = new Set(
      COSMETICS.filter((c) => c.kind === 'frame' && !VIP_FRAME_IDS.includes(c.id)).map((c) => c.id)
    )
    for (const id of VIP_FRAME_IDS) {
      expect(levelFrameIds.has(id)).toBe(false)
      expect(id in ROLE_FRAME_MIN_RANK).toBe(false)
    }
  })

  it('un cadre VIP n’est débloqué que par grant, jamais par le niveau', () => {
    const [first] = VIP_FRAME_IDS
    const maxedOut = { xp: xpForLevel(60), role: 'user', grantedKeys: new Set<string>() }
    expect(isCosmeticUnlocked(maxedOut, 'frame', first)).toBe(false)

    const granted = { xp: 0, role: 'user', grantedKeys: new Set([cosmeticKey('frame', first)]) }
    expect(isCosmeticUnlocked(granted, 'frame', first)).toBe(true)
  })
})

describe('cadre Pionnier (grant-only, gagné par les Premiers pas)', () => {
  it('au catalogue des cadres, grant-only comme les VIP', () => {
    const c = COSMETICS.find((c) => c.kind === 'frame' && c.id === PIONEER_FRAME_ID)
    expect(c).toBeTruthy()
    expect(c!.unlockLevel).toBeGreaterThanOrEqual(GRANT_ONLY_FRAME_LEVEL)
    expect(PIONEER_FRAME_KEY).toBe('frame:pionnier')
    // Reconnu par la validation des préférences : il s'équipe une fois accordé.
    expect(ONLINE_FRAME_IDS).toContain(PIONEER_FRAME_ID)
    // Libellé du dialogue d'octroi en Supervision.
    expect(VIP_FRAME_LABELS[PIONEER_FRAME_ID]).toBe('Pionnier')
  })

  it('jamais par le niveau, jamais annoncé comme prochain déblocage', () => {
    const maxedOut = { xp: xpForLevel(60), role: 'user', grantedKeys: new Set<string>() }
    expect(isCosmeticUnlocked(maxedOut, 'frame', PIONEER_FRAME_ID)).toBe(false)
    expect(unlocksBetweenLevels(0, 10_000).frameIds).not.toContain(PIONEER_FRAME_ID)
  })

  it('la ligne CosmeticGrant suffit : unlockedCosmeticKeys le rend, la Collection l’affiche', () => {
    const ctx = { xp: 0, role: 'user', grantedKeys: new Set([PIONEER_FRAME_KEY]) }
    expect(isCosmeticUnlocked(ctx, 'frame', PIONEER_FRAME_ID)).toBe(true)
    expect(unlockedCosmeticKeys(ctx).has(PIONEER_FRAME_KEY)).toBe(true)
    // Un grant VIP n'ouvre pas le Pionnier, et inversement.
    expect(unlockedCosmeticKeys(ctx).has(cosmeticKey('frame', 'vip-jeton'))).toBe(false)
    const vip = { xp: 0, role: 'user', grantedKeys: new Set([cosmeticKey('frame', 'vip-jeton')]) }
    expect(unlockedCosmeticKeys(vip).has(PIONEER_FRAME_KEY)).toBe(false)
  })
})

describe('rendu CSS des cadres (online-cosmetics.css)', () => {
  const css = readFileSync(new URL('../../styles/online-cosmetics.css', import.meta.url), 'utf8')

  it('chaque cadre du catalogue a sa règle .on-frame-<id> (sinon il s’équipe et ne se voit pas)', () => {
    for (const c of COSMETICS.filter((c) => c.kind === 'frame')) {
      expect(css).toMatch(new RegExp(`\\.on-frame-${c.id}\\b`))
    }
  })

  it('le reflet de l’étoile Pionnier s’éteint sous prefers-reduced-motion', () => {
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'))
    expect(reduced).toContain('.on-frame-pionnier::after')
  })
})

describe('séries d’icônes', () => {
  it('icône par défaut débloquée dès le niveau 1 (série Apéro)', () => {
    const apero = ICON_SERIES.find((s) => s.id === 'apero')!
    expect(apero.unlockLevel).toBe(1)
    expect(apero.icons).toContain(DEFAULT_ONLINE_ICON)
  })

  it('chaque icône de série est dans le catalogue avec le niveau de sa série', () => {
    for (const series of ICON_SERIES) {
      for (const icon of series.icons) {
        const c = COSMETICS.find((c) => c.kind === 'icon' && c.id === icon)
        expect(c).toBeTruthy()
        expect(c!.unlockLevel).toBe(series.unlockLevel)
      }
    }
  })

  it('aucune icône dupliquée entre séries', () => {
    const all = ICON_SERIES.flatMap((s) => s.icons)
    expect(new Set(all).size).toBe(all.length)
  })

  it('la série Fondateur est hors de portée par le niveau (grant/rôle uniquement)', () => {
    const fondateur = ICON_SERIES.find((s) => s.id === 'fondateur')!
    const highestOtherRequirement = Math.max(...ICON_SERIES.filter((s) => s.id !== 'fondateur').map((s) => s.unlockLevel))
    expect(fondateur.unlockLevel).toBeGreaterThan(highestOtherRequirement)
  })
})

describe('sources de validation online (séparées du catalogue local)', () => {
  it('ONLINE_EFFECT_IDS inclut toast (online-exclusif) en plus des ids locaux', () => {
    expect(ONLINE_EFFECT_IDS).toContain('toast')
    expect(ONLINE_EFFECT_IDS).toContain('red')
  })

  it('ONLINE_FRAME_IDS inclut staff + les 4 cadres de rôle + les 7 cadres de niveau', () => {
    expect(ONLINE_FRAME_IDS).toContain('staff')
    for (const id of Object.keys(ROLE_FRAME_MIN_RANK)) {
      expect(ONLINE_FRAME_IDS).toContain(id)
    }
    for (const id of KNOWN_FRAME_IDS.filter((id) => id !== 'staff')) {
      expect(ONLINE_FRAME_IDS).toContain(id)
    }
  })

  it('ONLINE_ICON_IDS couvre exactement les icônes des séries', () => {
    const expected = new Set(ICON_SERIES.flatMap((s) => s.icons))
    expect(new Set(ONLINE_ICON_IDS)).toEqual(expected)
  })
})

describe('déblocage', () => {
  const none = new Set<string>()

  it('joueur niveau 1 : effets de base + icônes Apéro seulement', () => {
    const ctx = { xp: 0, role: 'user', grantedKeys: none }
    expect(isCosmeticUnlocked(ctx, 'effect', 'red')).toBe(true)
    expect(isCosmeticUnlocked(ctx, 'effect', 'blue')).toBe(true)
    expect(isCosmeticUnlocked(ctx, 'effect', 'galaxy')).toBe(false)
    expect(isCosmeticUnlocked(ctx, 'icon', 'chope')).toBe(true)
    expect(isCosmeticUnlocked(ctx, 'icon', 'renard')).toBe(false)
    expect(isCosmeticUnlocked(ctx, 'frame', 'silver')).toBe(false)
    expect(isCosmeticUnlocked(ctx, 'frame', 'staff')).toBe(false)
  })

  it('le niveau débloque effets, icônes de série et cadres', () => {
    const ctx = { xp: xpForLevel(10), role: 'user', grantedKeys: none }
    expect(isCosmeticUnlocked(ctx, 'effect', 'neon')).toBe(true)
    expect(isCosmeticUnlocked(ctx, 'frame', 'gold')).toBe(true)
    expect(isCosmeticUnlocked(ctx, 'frame', 'diamond')).toBe(false)
    expect(isCosmeticUnlocked(ctx, 'icon', 'renard')).toBe(true) // Bestiaire Nv 8
    expect(isCosmeticUnlocked(ctx, 'icon', 'couronne')).toBe(false) // Légende Nv 25
  })

  it('un grant manuel débloque sans le niveau (effet, cadre ou icône)', () => {
    const ctx = {
      xp: 0,
      role: 'user',
      grantedKeys: new Set([cosmeticKey('frame', 'diamond'), cosmeticKey('icon', 'filante')]),
    }
    expect(isCosmeticUnlocked(ctx, 'frame', 'diamond')).toBe(true)
    expect(isCosmeticUnlocked(ctx, 'frame', 'royal')).toBe(false)
    expect(isCosmeticUnlocked(ctx, 'icon', 'filante')).toBe(true)
    expect(isCosmeticUnlocked(ctx, 'icon', 'sceau')).toBe(false)
  })

  it('les cadres de rôle sont réservés au grade, jamais au niveau ni au grant', () => {
    const highLevelPlayer = { xp: xpForLevel(50), role: 'user', grantedKeys: none }
    expect(isCosmeticUnlocked(highLevelPlayer, 'frame', 'sentinel')).toBe(false)

    const mod = { xp: 0, role: 'moderator', grantedKeys: none }
    expect(isCosmeticUnlocked(mod, 'frame', 'sentinel')).toBe(true)
    expect(isCosmeticUnlocked(mod, 'frame', 'blade')).toBe(false)

    const admin = { xp: 0, role: 'admin', grantedKeys: none }
    expect(isCosmeticUnlocked(admin, 'frame', 'sentinel')).toBe(true)
    expect(isCosmeticUnlocked(admin, 'frame', 'blade')).toBe(true)
    expect(isCosmeticUnlocked(admin, 'frame', 'prestige')).toBe(false)
  })

  it('prestige est exclusif au fondateur (superadmin l’a via la règle générale, pas admin)', () => {
    const admin = { xp: 0, role: 'admin', grantedKeys: none }
    expect(isCosmeticUnlocked(admin, 'frame', 'prestige')).toBe(false)

    const fondateur = { xp: 0, role: 'fondateur', grantedKeys: none }
    expect(isCosmeticUnlocked(fondateur, 'frame', 'prestige')).toBe(true)
  })

  it('superadmin et fondateur : tout débloqué, y compris icônes et cadres de rôle', () => {
    for (const role of ['superadmin', 'fondateur']) {
      const ctx = { xp: 0, role, grantedKeys: none }
      expect(isCosmeticUnlocked(ctx, 'effect', 'cyber')).toBe(true)
      expect(isCosmeticUnlocked(ctx, 'frame', 'crown')).toBe(true)
      expect(isCosmeticUnlocked(ctx, 'frame', 'staff')).toBe(true)
      expect(isCosmeticUnlocked(ctx, 'frame', 'prestige')).toBe(true)
      expect(isCosmeticUnlocked(ctx, 'icon', 'filante')).toBe(true)
    }
  })

  it('admin et modérateur : cadre staff mais pas tout le catalogue', () => {
    for (const role of ['moderator', 'admin']) {
      const ctx = { xp: 0, role, grantedKeys: none }
      expect(isCosmeticUnlocked(ctx, 'frame', 'staff')).toBe(true)
      expect(isCosmeticUnlocked(ctx, 'frame', 'crown')).toBe(false)
    }
  })

  it('cosmétique inconnu → jamais débloqué', () => {
    const ctx = { xp: xpForLevel(50), role: 'user', grantedKeys: none }
    expect(isCosmeticUnlocked(ctx, 'effect', 'inexistant')).toBe(false)
    expect(isCosmeticUnlocked(ctx, 'icon', 'inexistant')).toBe(false)
  })

  it('unlockedCosmeticKeys : cohérent avec isCosmeticUnlocked, inclut les cadres de rôle', () => {
    const ctx = { xp: xpForLevel(5), role: 'admin', grantedKeys: none }
    const keys = unlockedCosmeticKeys(ctx)
    expect(keys.has(cosmeticKey('effect', 'ocean'))).toBe(true)
    expect(keys.has(cosmeticKey('frame', 'silver'))).toBe(true)
    expect(keys.has(cosmeticKey('frame', 'gold'))).toBe(false)
    expect(keys.has(cosmeticKey('frame', 'staff'))).toBe(true)
    expect(keys.has(cosmeticKey('frame', 'sentinel'))).toBe(true)
    expect(keys.has(cosmeticKey('frame', 'blade'))).toBe(true)
    expect(keys.has(cosmeticKey('frame', 'prestige'))).toBe(false)
  })
})

describe('prochain déblocage (nextUnlockForXp)', () => {
  it('niveau 1 → niveau 2 : la série Trognes, rien d’autre', () => {
    expect(nextUnlockForXp(0)).toEqual({ level: 2, seriesIds: ['trognes'], frameIds: [], effectIds: [] })
    // Juste sous le seuil du niveau 2 : toujours niveau 1, même annonce.
    expect(nextUnlockForXp(xpForLevel(2) - 1)?.level).toBe(2)
  })

  it('niveau 2 → niveau 3 : l’effet Émeraude', () => {
    expect(nextUnlockForXp(xpForLevel(2))).toEqual({
      level: 3,
      seriesIds: [],
      frameIds: [],
      effectIds: ['emerald'],
    })
  })

  it('un niveau sans déblocage est sauté (11 → 12 : effet Or)', () => {
    expect(nextUnlockForXp(xpForLevel(11))).toEqual({
      level: 12,
      seriesIds: [],
      frameIds: [],
      effectIds: ['gold'],
    })
  })

  it('null en fin de catalogue de niveaux (VIP et série Fondateur ne comptent pas)', () => {
    const lastLevel = Math.max(
      ...COSMETICS.filter((c) => c.unlockLevel < GRANT_ONLY_FRAME_LEVEL).map((c) => c.unlockLevel)
    )
    expect(nextUnlockForXp(xpForLevel(lastLevel - 1))?.level).toBe(lastLevel)
    expect(nextUnlockForXp(xpForLevel(lastLevel))).toBeNull()
    expect(nextUnlockForXp(xpForLevel(99))).toBeNull()
  })
})

describe('déblocages d’un passage de niveau (unlocksBetweenLevels)', () => {
  it('1 → 2 : série Trognes', () => {
    expect(unlocksBetweenLevels(1, 2)).toEqual({ seriesIds: ['trognes'], frameIds: [], effectIds: [] })
  })

  it('borne basse exclue, borne haute incluse', () => {
    // Niveau 4 : effet Océan + série Fêtard ; niveau 5 : effet Glace + cadre Argent.
    expect(unlocksBetweenLevels(4, 5)).toEqual({ seriesIds: [], frameIds: ['silver'], effectIds: ['ice'] })
    expect(unlocksBetweenLevels(3, 4)).toEqual({ seriesIds: ['fetard'], frameIds: [], effectIds: ['ocean'] })
  })

  it('un gain qui franchit plusieurs niveaux rend tout, dans l’ordre des niveaux', () => {
    expect(unlocksBetweenLevels(2, 5)).toEqual({
      seriesIds: ['fetard'],
      frameIds: ['silver'],
      effectIds: ['emerald', 'ocean', 'ice'],
    })
  })

  it('niveau sans déblocage ou pas de montée : vide', () => {
    expect(hasLevelUnlocks(unlocksBetweenLevels(10, 11))).toBe(false)
    expect(hasLevelUnlocks(unlocksBetweenLevels(5, 5))).toBe(false)
    expect(hasLevelUnlocks(unlocksBetweenLevels(6, 3))).toBe(false)
    expect(hasLevelUnlocks(unlocksBetweenLevels(1, 2))).toBe(true)
  })

  it('niveau 22 : série Aliens et ses dix cadres Orbite', () => {
    const at22 = unlocksBetweenLevels(21, 22)
    expect(at22.seriesIds).toEqual(['aliens'])
    expect([...at22.frameIds].sort()).toEqual([...ONLINE_EXCLUSIVE_FRAME_IDS].sort())
  })

  it('jamais de VIP, de série Fondateur ni de cadre de rôle — même tout le catalogue d’un coup', () => {
    const all = unlocksBetweenLevels(0, 10_000)
    expect(all.seriesIds).not.toContain('fondateur')
    for (const id of VIP_FRAME_IDS) expect(all.frameIds).not.toContain(id)
    for (const id of [...Object.keys(ROLE_FRAME_MIN_RANK), 'staff']) expect(all.frameIds).not.toContain(id)
    // Tout le reste y est : chaque série de niveau, chaque effet.
    expect(all.seriesIds).toEqual(
      ICON_SERIES.filter((s) => s.unlockLevel < GRANT_ONLY_FRAME_LEVEL).map((s) => s.id)
    )
    expect([...all.effectIds].sort()).toEqual([...ONLINE_EFFECT_IDS].sort())
  })

  it('cohérent avec nextUnlockForXp à chaque niveau', () => {
    for (let level = 1; level <= 45; level++) {
      const next = nextUnlockForXp(xpForLevel(level))
      if (!next) continue
      const { level: nextLevel, ...unlocks } = next
      expect(unlocksBetweenLevels(level, nextLevel)).toEqual(unlocks)
    }
  })
})

describe('look en ligne par défaut (isDefaultOnlineLook)', () => {
  it('rien de choisi, ou la chope nue : look par défaut', () => {
    expect(isDefaultOnlineLook(undefined)).toBe(true)
    expect(isDefaultOnlineLook(null)).toBe(true)
    expect(isDefaultOnlineLook({})).toBe(true)
    expect(isDefaultOnlineLook({ icon: '' })).toBe(true)
    expect(isDefaultOnlineLook({ icon: DEFAULT_ONLINE_ICON, specialEffect: null, iconFrame: null })).toBe(true)
  })

  it('une autre icône, un effet ou un cadre : personnalisé', () => {
    expect(isDefaultOnlineLook({ icon: 'renard' })).toBe(false)
    expect(isDefaultOnlineLook({ icon: DEFAULT_ONLINE_ICON, specialEffect: 'red' })).toBe(false)
    expect(isDefaultOnlineLook({ icon: DEFAULT_ONLINE_ICON, iconFrame: 'silver' })).toBe(false)
    // Le Classique, au comptoir de son coin, garde la chope : seul son pion dit qu'il a été choisi.
    expect(isDefaultOnlineLook({ icon: DEFAULT_ONLINE_ICON, pawn: { shape: 'pion' } })).toBe(false)
  })
})
