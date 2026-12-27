/**
 * Les trois bots de La Rafale : quatre manches ne se jouent pas seul (Dégaine, Patate Chaude,
 * Ballon Surprise, Course PMU). Ce sont les personnages des tables en ligne (bot-personas.ts), avec
 * leur nom et leur tempérament ; ici chacun a aussi son pion.
 *
 * Un vif, un posé, un lent, les mêmes toute la série : on apprend vite lequel surveiller. Ils
 * viennent de la graine, donc le serveur retrouve les mêmes quand il recalcule les points.
 */

import { BOT_PERSONAS } from '@/lib/online/bot-personas'
import { PAWN_STYLES } from '@/lib/pawns/catalog'
import { DEFAULT_PAWN_LOOK, defaultPawnLook, type PawnLook } from '@/lib/pawns/look'
import { createRng } from '@/lib/petit-buveur/rng'

export type RafalePace = 'fast' | 'medium' | 'slow'
export type RafaleBot = { name: string; pace: RafalePace; look: PawnLook }

const PACES: readonly RafalePace[] = ['fast', 'medium', 'slow']
export const RAFALE_BOTS = PACES.length

const dressed = (shape: string, finish: string, extra: Partial<PawnLook> = {}): PawnLook => ({
  ...DEFAULT_PAWN_LOOK,
  shape,
  finish,
  ...extra,
})

/** Le costume de chaque personnage. Son style, lui, vient de la table : il change d'une partie à l'autre. */
export const RAFALE_BOT_PAWNS: Readonly<Record<string, PawnLook>> = {
  Barnabé: dressed('bouteille', 'encre', { acc: 'lunettes' }),
  Gépéto: dressed('joker', 'or'),
  Raoul: dressed('loup', 'argent'),
  Suzette: dressed('pion', 'rose', { acc: 'noeud' }),
  Marcel: dressed('chope', 'ambre', { acc: 'moustache' }),
  Gaston: dressed('boule', 'argent', { hat: 'beret' }),
  Bernadette: dressed('pion', 'violet', { acc: 'coeur' }),
  Norbert: dressed('de', 'bleu', { acc: 'lunettes' }),
  Ginette: dressed('dame', 'rouge', { hat: 'couronne' }),
  Roger: dressed('bouchon', 'bois'),
  Paulette: dressed('cocktail', 'ambre'),
  Dédé: dressed('jeton', 'rouge', { acc: 'soleil' }),
  Huguette: dressed('dame', 'ivoire', { acc: 'medaille' }),
  Kéké: dressed('alien', 'neon'),
  Mauricette: dressed('cavalier', 'ivoire'),
  Firmin: dressed('bouteille', 'vert', { hat: 'aureole' }),
  Josiane: dressed('shooter', 'rose'),
  Lucien: dressed('quille', 'nacre'),
  Germaine: dressed('tonneau', 'bois'),
  Bricole: dressed('quille', 'cuivre', { hat: 'beret' }),
}

/** Le tempo d'un personnage aux tables en ligne donne sa vitesse ici. */
export function rafalePace(tempoMinMs: number): RafalePace {
  if (tempoMinMs <= 1_400) return 'fast'
  return tempoMinMs <= 2_000 ? 'medium' : 'slow'
}

/** Les adversaires de la série, dans l'ordre des places 1 à 3 : un par style de pion. */
export function rafaleBots(seed: string): RafaleBot[] {
  const rng = createRng(`${seed}:bots`)
  const drawn = PACES.map((pace): RafaleBot => {
    const { name } = rng.pick(BOT_PERSONAS.filter((persona) => rafalePace(persona.tempoMinMs) === pace))
    return { name, pace, look: RAFALE_BOT_PAWNS[name] ?? defaultPawnLook(name) }
  })
  const seated = rng.shuffle(drawn)
  const styles = rng.shuffle(PAWN_STYLES)
  return seated.map((bot, i) => ({ ...bot, look: { ...bot.look, style: styles[i % styles.length] } }))
}
