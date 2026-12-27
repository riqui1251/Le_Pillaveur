/**
 * Tuto des nouveaux joueurs — le parcours, en données.
 *
 * Deux temps (choix validés le 20/11/2026) :
 * - « sur un téléphone » : le tuto GUIDE sur les vrais écrans. Chaque étape
 *   vise un élément réel par son attribut `data-tour` ; le joueur choisit son
 *   vrai jeu, dit qui joue et lance sa vraie partie ;
 * - « en ligne » : une DÉMONSTRATION sur des écrans d'exemple
 *   (src/components/tour/TourDemo.tsx), sans vraie table ni vraie invitation.
 *
 * Ce module est pur (ni DOM, ni React) : la navigation entre étapes se teste
 * sans navigateur (steps.test.ts).
 */

export const TOUR_CHAPTERS = ['games', 'players', 'table', 'online', 'friends', 'voice', 'ingame'] as const
export type TourChapter = (typeof TOUR_CHAPTERS)[number]

/** Les écrans réels que traverse la partie « sur un téléphone ». */
export type TourScreen = 'hub' | 'game'

/**
 * Ce que le joueur ouvre sur la page des jeux, du dessous vers le dessus : une
 * envie, l'affiche d'un jeu, « Qui joue ? ». `shown` : le repère présent tant
 * que l'écran l'est ; `closedBy` : celui du bouton qui le referme.
 */
export const HUB_LAYERS = [
  { id: 'mood', shown: 'hub-mood-games', closedBy: 'hub-mood-close' },
  { id: 'poster', shown: 'hub-play', closedBy: 'hub-poster-close' },
  { id: 'who', shown: 'who-go', closedBy: 'hub-poster-close' },
] as const

export type HubLayer = (typeof HUB_LAYERS)[number]['id']

export type LocalStep = {
  /** Clé des textes : `tour.local.<id>`. */
  id: string
  chapter: Extract<TourChapter, 'games' | 'players' | 'table'>
  screen: TourScreen
  /** Valeur de l'attribut `data-tour` de l'élément visé. */
  anchor: string
  /** Le joueur agit lui-même sur l'élément (le voile laisse passer le doigt). */
  interactive: boolean
  /** Élément absent de certains écrans (volet de règles, champ de prénom refermé) : l'étape est alors sautée. */
  optional?: boolean
  /** Sans son élément, l'étape s'affiche quand même, bulle seule. */
  floating?: boolean
  /** Étape propre au français (les pages de règles n'existent qu'en français). */
  frOnly?: boolean
  /** « Suivant » touche l'élément à la place du joueur, au lieu de passer à l'étape suivante. */
  nextClicks?: boolean
  /** L'élément vit dans un écran que l'étape d'avant fait ouvrir : c'est lui qui commande l'étape (`followOpened`). */
  layer?: HubLayer
  /** Message de « Suivant » quand l'étape ne peut pas encore avancer (`tour.nudge.<clé>`). */
  nudge?: 'needPlayers' | 'pickMood' | 'pickGame' | 'notReady'
}

export const LOCAL_STEPS: readonly LocalStep[] = [
  { id: 'pickMood', chapter: 'games', screen: 'hub', anchor: 'hub-moods', interactive: true, nudge: 'pickMood' },
  { id: 'pickGame', chapter: 'games', screen: 'hub', anchor: 'hub-mood-games', interactive: true, layer: 'mood', nudge: 'pickGame' },
  { id: 'play', chapter: 'games', screen: 'hub', anchor: 'hub-play', interactive: true, layer: 'poster', nextClicks: true },
  // Le champ de prénom et le rang des joueurs déjà connus se remplacent : une seule de ces deux étapes a son élément.
  { id: 'names', chapter: 'players', screen: 'hub', anchor: 'who-name', interactive: true, layer: 'who', optional: true, nudge: 'needPlayers' },
  { id: 'bench', chapter: 'players', screen: 'hub', anchor: 'who-bench', interactive: true, layer: 'who', optional: true, nudge: 'needPlayers' },
  { id: 'go', chapter: 'players', screen: 'hub', anchor: 'who-go', interactive: true, layer: 'who', nextClicks: true, nudge: 'needPlayers' },
  { id: 'rules', chapter: 'table', screen: 'game', anchor: 'prelobby-rules', interactive: true, optional: true },
  { id: 'launch', chapter: 'table', screen: 'game', anchor: 'prelobby-start', interactive: true, optional: true, nextClicks: true, nudge: 'notReady' },
  { id: 'table', chapter: 'table', screen: 'game', anchor: 'game-action', interactive: false, floating: true },
  { id: 'menu', chapter: 'table', screen: 'game', anchor: 'nav-burger', interactive: true, nextClicks: true, frOnly: true },
  { id: 'menuRules', chapter: 'table', screen: 'game', anchor: 'nav-rules', interactive: false, frOnly: true },
]

/** Étapes de la démonstration en ligne, dans l'ordre. Clé des textes : `tour.demo.<id>`. */
export const DEMO_STEPS = [
  { id: 'pickOnline', chapter: 'online' },
  { id: 'openTable', chapter: 'online' },
  { id: 'code', chapter: 'online' },
  { id: 'friendsMenu', chapter: 'friends' },
  { id: 'menuFriends', chapter: 'friends' },
  { id: 'addFriend', chapter: 'friends' },
  { id: 'accept', chapter: 'friends' },
  { id: 'inviteOpen', chapter: 'friends' },
  { id: 'invite', chapter: 'friends' },
  { id: 'mic', chapter: 'voice' },
  { id: 'join', chapter: 'voice' },
  { id: 'controls', chapter: 'voice' },
  { id: 'bots', chapter: 'ingame' },
  { id: 'launch', chapter: 'ingame' },
  { id: 'briefing', chapter: 'ingame' },
  { id: 'bulb', chapter: 'ingame' },
  { id: 'howTo', chapter: 'ingame' },
  { id: 'chatMenu', chapter: 'ingame' },
  { id: 'menuChat', chapter: 'ingame' },
  { id: 'write', chapter: 'ingame' },
  { id: 'private', chapter: 'ingame' },
] as const satisfies readonly { id: string; chapter: TourChapter }[]

export type DemoStepId = (typeof DEMO_STEPS)[number]['id']

/** Ce que le moteur sait de la page à un instant donné. */
export type TourEnv = {
  screen: TourScreen | null
  locale: string
  /** L'élément `data-tour` de ce nom est à l'écran. */
  has: (anchor: string) => boolean
}

/**
 * L'écran du tuto auquel correspond un chemin (sans préfixe de langue), ou
 * null : `/jeux/<collection>` et tout le reste du site ne font pas partie du
 * parcours.
 */
export function screenOfPath(pathname: string): TourScreen | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname
  if (path === '/jeux') return 'hub'
  if (/^\/games\/[^/]+$/.test(path)) return 'game'
  return null
}

function eligible(step: LocalStep, env: TourEnv): boolean {
  return !step.frOnly || env.locale === 'fr'
}

/** L'étape peut s'afficher telle quelle : son élément est là, ou elle s'en passe. */
function showable(step: LocalStep, env: TourEnv): boolean {
  return step.floating === true || env.has(step.anchor)
}

/**
 * Première étape affichable à partir de `from` (comprise) sur l'écran courant.
 * Une étape obligatoire dont l'élément n'est pas encore monté est rendue telle
 * quelle (le moteur attend l'élément) ; une étape facultative absente est
 * sautée seulement si `skipMissingOptional` — le moteur ne le demande qu'après
 * avoir laissé à la page le temps de se monter.
 *
 * `null` : plus rien à montrer sur cet écran. Si aucune étape ultérieure ne
 * vise un autre écran, la partie « sur un téléphone » est finie.
 */
export function resolveForward(
  from: number,
  env: TourEnv,
  skipMissingOptional: boolean,
  steps: readonly LocalStep[] = LOCAL_STEPS
): number | null {
  if (env.screen === null) return null
  for (let k = Math.max(0, from); k < steps.length; k++) {
    const step = steps[k]
    if (step.screen !== env.screen || !eligible(step, env)) continue
    if (showable(step, env)) return k
    if (!step.optional) return k
    if (!skipMissingOptional) return k
  }
  return null
}

/**
 * L'étape suit ce que le joueur ouvre et referme sur la page des jeux : une
 * envie ouverte, c'est choisir un jeu ; une affiche, c'est « Jouer » ; « Qui
 * joue ? », ce sont les prénoms ; plus rien d'ouvert, retour à l'étape qui les
 * ouvre. Dans un même écran, elle ne change que si son élément a disparu.
 * Ailleurs, l'étape ne bouge pas.
 */
export function followOpened(index: number, env: TourEnv, steps: readonly LocalStep[] = LOCAL_STEPS): number {
  if (env.screen !== 'hub') return index
  const opened = HUB_LAYERS.filter((layer) => env.has(layer.shown)).at(-1)?.id
  if (!opened) {
    let k = index
    while (k > 0 && steps[k].layer) k--
    return k
  }
  if (steps[index].layer === opened && env.has(steps[index].anchor)) return index
  const first = steps.findIndex((step) => step.layer === opened && env.has(step.anchor))
  return first === -1 ? index : first
}

/** Reste-t-il, après `from`, une étape sur un AUTRE écran que l'écran courant ? */
export function hasLaterScreen(from: number, env: TourEnv, steps: readonly LocalStep[] = LOCAL_STEPS): boolean {
  return steps.slice(Math.max(0, from)).some((step) => step.screen !== env.screen && eligible(step, env))
}

/**
 * Étape précédente affichable sur le même écran, ou null. Le retour d'un écran
 * au précédent (jeu → page des jeux) est une navigation : il se décide dans le
 * composant, pas ici.
 */
export function resolveBackward(
  from: number,
  env: TourEnv,
  steps: readonly LocalStep[] = LOCAL_STEPS
): number | null {
  for (let k = Math.min(from, steps.length) - 1; k >= 0; k--) {
    const step = steps[k]
    if (step.screen !== env.screen) return null
    if (eligible(step, env) && showable(step, env)) return k
  }
  return null
}

export type ChapterProgress = {
  /** Rang du chapitre dans TOUR_CHAPTERS. */
  chapter: number
  /** Rang de l'étape dans son chapitre, à partir de 1. */
  step: number
  /** Nombre d'étapes du chapitre. */
  steps: number
}

/** Où en est-on dans le chapitre de l'étape `index` ? */
export function chapterProgress(
  steps: readonly { chapter: TourChapter }[],
  index: number
): ChapterProgress {
  const chapter = steps[index].chapter
  const inChapter = steps.map((step, k) => (step.chapter === chapter ? k : -1)).filter((k) => k >= 0)
  return {
    chapter: TOUR_CHAPTERS.indexOf(chapter),
    step: inChapter.indexOf(index) + 1,
    steps: inChapter.length,
  }
}
