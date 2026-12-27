
/**
 * Les six envies du hub (/jeux). La page montrait trente-trois cartes d'un
 * coup : trop de choix, personne ne savait par où commencer. On choisit
 * maintenant ce qu'on a envie de FAIRE, puis un jeu parmi cinq à huit.
 *
 * Ce module range chaque jeu : son envie, et l'allure de son affiche
 * (couleurs, motif). Son personnage est dans mascots.ts, son accroche dans
 * `games.catalog.<id>.hook`. index.test.ts refuse un jeu publié qui n'aurait
 * pas les trois.
 */

export const MOOD_CREAM = '#fdeccb'
export const MOOD_INK = '#1a100b'

export const MOOD_IDS = ['bluffer', 'deviner', 'parier', 'oser', 'foncer', 'cogiter'] as const
export type MoodId = (typeof MOOD_IDS)[number]

export type Mood = {
  id: MoodId
  color: string
  /** Couleur du texte posé dessus. */
  ink: string
  /** Le jeu dont le personnage tient l'enseigne. */
  face: string
  /** Il la tient seul : son décor chargerait la bande. */
  faceAlone?: boolean
}

export const MOODS: readonly Mood[] = [
  { id: 'bluffer', color: '#bd2c37', ink: MOOD_CREAM, face: 'imposteur', faceAlone: true },
  { id: 'deviner', color: '#3352cc', ink: MOOD_CREAM, face: 'crobard', faceAlone: true },
  { id: 'parier', color: '#17694a', ink: MOOD_CREAM, face: 'pmu' },
  { id: 'oser', color: '#fcbb28', ink: MOOD_INK, face: 'cap-ou-pas-cap' },
  { id: 'foncer', color: '#f2752f', ink: MOOD_INK, face: 'patate-chaude' },
  { id: 'cogiter', color: '#6a39ad', ink: MOOD_CREAM, face: 'vue-de-nez', faceAlone: true },
]

export function isMoodId(value: unknown): value is MoodId {
  return (MOOD_IDS as readonly unknown[]).includes(value)
}

export type PosterPattern = 'rays' | 'sunrise' | 'dots' | 'stripes' | 'target' | 'diamonds' | 'waves' | 'halves'

export type GamePoster = {
  mood: MoodId
  color: string
  /** Seconde teinte du motif, proche de `color` : le texte se lit sur les deux. */
  accent: string
  ink: string
  pattern: PosterPattern
}

const poster = (mood: MoodId, color: string, accent: string, ink: string, pattern: PosterPattern): GamePoster => ({
  mood,
  color,
  accent,
  ink,
  pattern,
})

export const GAME_POSTERS: Readonly<Record<string, GamePoster>> = {
  menteur: poster('bluffer', '#1d6c3d', '#257846', MOOD_CREAM, 'diamonds'),
  imposteur: poster('bluffer', '#f7bf36', '#fbce5d', MOOD_INK, 'stripes'),
  'loup-garou': poster('bluffer', '#1f2c63', '#2a3976', MOOD_CREAM, 'target'),
  bluff: poster('bluffer', '#b22734', '#cc2432', MOOD_CREAM, 'stripes'),
  espion: poster('bluffer', '#ad2f2b', '#bd3d37', MOOD_CREAM, 'target'),

  'front-colle': poster('deviner', '#3352cc', '#3d5fdc', MOOD_CREAM, 'target'),
  tabou: poster('deviner', '#106a66', '#187672', MOOD_CREAM, 'target'),
  crobard: poster('deviner', '#6db9e6', '#85c7ec', MOOD_INK, 'dots'),
  'mots-codes': poster('deviner', '#1b6a4a', '#237856', MOOD_CREAM, 'diamonds'),
  'telephone-dessine': poster('deviner', '#f5ac34', '#f9bd57', MOOD_INK, 'stripes'),

  'monsieur-3': poster('parier', '#f2b430', '#f8c552', MOOD_INK, 'dots'),
  pmu: poster('parier', '#206c3e', '#287947', MOOD_CREAM, 'stripes'),
  'hi-lo': poster('parier', '#f0922b', '#f5a344', MOOD_INK, 'halves'),
  purple: poster('parier', '#52278a', '#61329c', MOOD_CREAM, 'rays'),
  blackjack: poster('parier', '#0f5a42', '#17694f', MOOD_CREAM, 'diamonds'),
  pyramide: poster('parier', '#23306e', '#2d3c82', MOOD_CREAM, 'sunrise'),
  plinko: poster('parier', '#0d6a68', '#147773', MOOD_CREAM, 'dots'),
  '1220': poster('parier', '#f5a02c', '#f9b14a', MOOD_INK, 'diamonds'),

  'petit-buveur': poster('oser', '#b22933', '#c82d38', MOOD_CREAM, 'rays'),
  'cap-ou-pas-cap': poster('oser', '#fcbb28', '#ffca50', MOOD_INK, 'rays'),
  'coupe-du-roi': poster('oser', '#17694a', '#1f7857', MOOD_CREAM, 'diamonds'),
  'doigt-du-destin': poster('oser', '#1c2d72', '#273a86', MOOD_CREAM, 'dots'),
  'sans-filtre': poster('oser', '#2a2530', '#38323f', MOOD_CREAM, 'stripes'),
  dilemmes: poster('oser', '#2f4fd0', '#c82c3a', MOOD_CREAM, 'halves'),

  rafale: poster('foncer', '#2f4fd0', '#3b5de2', MOOD_CREAM, 'rays'),
  'patate-chaude': poster('foncer', '#34204a', '#42295c', MOOD_CREAM, 'rays'),
  'pile-poil': poster('foncer', '#f2812f', '#f79247', MOOD_INK, 'target'),
  degaine: poster('foncer', '#ae321d', '#c4351a', MOOD_CREAM, 'sunrise'),

  'chiffre-piege': poster('cogiter', '#8f1d2d', '#a02a3a', MOOD_CREAM, 'target'),
  'vue-de-nez': poster('cogiter', '#f283a4', '#f796b3', MOOD_INK, 'dots'),
  'toucher-coule': poster('cogiter', '#7cc4e8', '#92d0ee', MOOD_INK, 'waves'),
  quiz: poster('cogiter', '#6a39ad', '#7947bd', MOOD_CREAM, 'rays'),
  'petit-bac': poster('cogiter', '#7842b4', '#864ec5', MOOD_CREAM, 'dots'),
  president: poster('cogiter', '#1f3190', '#2b40a5', MOOD_CREAM, 'rays'),
}

const FALLBACK_POSTER = poster('oser', '#0f332a', '#15402f', MOOD_CREAM, 'diamonds')

export function gamePoster(id: string): GamePoster {
  return GAME_POSTERS[id] ?? FALLBACK_POSTER
}

/**
 * Le motif d'une affiche, en dégradés CSS. Rayons et cibles se centrent
 * derrière le personnage : l'écran dit où il est avec `--poster-x` et
 * `--poster-y` (src/styles/moods.css).
 */
export function posterBackground({ color: a, accent: b, pattern }: GamePoster): string {
  const x = 'var(--poster-x, 50%)'
  const y = 'var(--poster-y, 42%)'
  switch (pattern) {
    case 'rays':
      return `repeating-conic-gradient(from 6deg at ${x} ${y}, ${a} 0 11.25deg, ${b} 11.25deg 22.5deg)`
    case 'sunrise':
      return `repeating-conic-gradient(from 0deg at ${x} 74%, ${a} 0 9deg, ${b} 9deg 18deg)`
    case 'dots':
      return `radial-gradient(circle, ${b} 0 30%, transparent 31%) 0 0/46px 46px, radial-gradient(circle, ${b} 0 30%, transparent 31%) 23px 23px/46px 46px, ${a}`
    case 'stripes':
      return `repeating-linear-gradient(-45deg, ${a} 0 26px, ${b} 26px 52px)`
    case 'target':
      return `repeating-radial-gradient(circle at ${x} ${y}, ${a} 0 44px, ${b} 44px 88px)`
    case 'diamonds':
      return `conic-gradient(from 45deg, ${b} 25%, ${a} 0 50%, ${b} 0 75%, ${a} 0) 0 0/64px 64px`
    case 'waves':
      return `radial-gradient(circle at 50% 100%, transparent 0 34px, ${b} 35px 41px, transparent 42px) 0 0/72px 40px, ${a}`
    case 'halves':
      return `linear-gradient(100deg, ${a} 50%, ${b} 50.2%)`
  }
}

export type MoodGroup<G> = { mood: Mood; games: G[] }

/** Les jeux affichés, rangés par envie. Une envie sans jeu (mode solo, Sans alcool) disparaît. */
export function groupByMood<G extends { id: string }>(games: readonly G[]): MoodGroup<G>[] {
  return MOODS.map((mood) => ({ mood, games: games.filter((game) => gamePoster(game.id).mood === mood.id) })).filter(
    (group) => group.games.length > 0
  )
}

/**
 * L'ordre des jeux dans leur envie : ceux qu'on peut lancer tout de suite, puis
 * ceux que l'équipe met à la une, puis les plus joués, puis l'ordre du catalogue.
 */
export function orderMoodGames<G extends { id: string }>(
  games: readonly G[],
  {
    featuredIds,
    popularIds,
    comesLast,
  }: { featuredIds: readonly string[]; popularIds: readonly string[]; comesLast: (game: G) => boolean }
): G[] {
  const rankIn = (ids: readonly string[], id: string) => {
    const at = ids.indexOf(id)
    return at === -1 ? ids.length : at
  }
  return games
    .map((game, index) => ({
      game,
      rank: [Number(comesLast(game)), rankIn(featuredIds, game.id), rankIn(popularIds, game.id), index],
    }))
    .sort((a, b) => {
      const at = a.rank.findIndex((value, k) => value !== b.rank[k])
      return at === -1 ? 0 : a.rank[at] - b.rank[at]
    })
    .map(({ game }) => game)
}

/** Deux classements en un : le premier de chacun, puis les deuxièmes… sans doublon. */
export function interleave(a: readonly string[], b: readonly string[]): string[] {
  const mixed = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]]).flat()
  return [...new Set(mixed.filter((id): id is string => id !== undefined))]
}

/**
 * Le tirage « Au hasard » : jamais un jeu que la table ne peut pas lancer.
 * Toute la liste si rien ne lui convient, pour que le dé serve toujours.
 */
export function drawableGames<G>(games: readonly G[], { blocked, fits }: { blocked: (game: G) => boolean; fits: ((game: G) => boolean) | null }): G[] {
  const open = games.filter((game) => !blocked(game))
  const fitting = fits ? open.filter(fits) : open
  return fitting.length > 0 ? fitting : open
}
