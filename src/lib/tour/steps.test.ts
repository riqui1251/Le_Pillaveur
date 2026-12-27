import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  DEMO_STEPS,
  LOCAL_STEPS,
  TOUR_CHAPTERS,
  chapterProgress,
  followOpened,
  hasLaterScreen,
  resolveBackward,
  resolveForward,
  screenOfPath,
  type TourEnv,
  type TourScreen,
} from './steps'

const index = (id: string) => LOCAL_STEPS.findIndex((step) => step.id === id)

function env(screen: TourScreen | null, anchors: string[], locale = 'fr'): TourEnv {
  return { screen, locale, has: (anchor) => anchors.includes(anchor) }
}

// Les repères présents selon ce que le joueur a ouvert ; l'envie reste montée derrière l'affiche.
const HUB = ['hub-moods', 'nav-burger']
const MOOD_OPEN = [...HUB, 'hub-mood-games', 'hub-mood-close']
const POSTER_OPEN = [...MOOD_OPEN, 'hub-play', 'hub-poster-close']
const NAMING = [...MOOD_OPEN, 'hub-poster-close', 'who-table', 'who-name', 'who-go']
const BENCH = [...MOOD_OPEN, 'hub-poster-close', 'who-table', 'who-add', 'who-bench', 'who-go']

describe('screenOfPath', () => {
  it('reconnaît les deux écrans du parcours, et eux seuls', () => {
    expect(screenOfPath('/jeux')).toBe('hub')
    expect(screenOfPath('/jeux/')).toBe('hub')
    expect(screenOfPath('/games/petit-buveur')).toBe('game')
    // Une page de collection n'est pas le hub ; la landing et le compte non plus.
    expect(screenOfPath('/jeux/sans-alcool')).toBeNull()
    expect(screenOfPath('/')).toBeNull()
    expect(screenOfPath('/joueurs')).toBeNull()
    expect(screenOfPath('/compte')).toBeNull()
    expect(screenOfPath('/games/purple/extra')).toBeNull()
  })
})

describe('resolveForward', () => {
  it('reste sur l’étape en cours tant que son élément est là', () => {
    expect(resolveForward(index('names'), env('hub', NAMING), false)).toBe(index('names'))
  })

  it('passe au premier repère du nouvel écran quand la route change', () => {
    // « C'est parti » vient d'ouvrir le jeu : l'étape en cours est encore sur « Qui joue ? ».
    expect(resolveForward(index('go'), env('game', ['prelobby-rules', 'prelobby-start']), false)).toBe(index('rules'))
    // Un jeu sans prénoms s'ouvre dès l'affiche.
    expect(resolveForward(index('play'), env('game', ['prelobby-start']), true)).toBe(index('launch'))
  })

  it('attend une étape obligatoire dont l’élément n’est pas encore monté', () => {
    expect(resolveForward(0, env('hub', []), true)).toBe(index('pickMood'))
  })

  it('après les prénoms, va au départ sans passer par le rang des joueurs', () => {
    expect(resolveForward(index('names') + 1, env('hub', NAMING), true)).toBe(index('go'))
    expect(resolveForward(index('bench') + 1, env('hub', BENCH), true)).toBe(index('go'))
  })

  it('ne saute une étape facultative absente que sur demande', () => {
    const sansVolet = env('game', ['prelobby-start', 'nav-burger'])
    // Page en train de se monter : on garde l'étape des règles.
    expect(resolveForward(index('rules'), sansVolet, false)).toBe(index('rules'))
    // Page montée, pas de volet de règles (Purple) : on passe au bouton de lancement.
    expect(resolveForward(index('rules'), sansVolet, true)).toBe(index('launch'))
  })

  it('montre la table bulle seule quand la partie est déjà lancée', () => {
    expect(resolveForward(index('rules'), env('game', ['nav-burger']), true)).toBe(index('table'))
  })

  it('saute les étapes du menu « Règles » hors français, et finit', () => {
    const table = env('game', ['game-action', 'nav-burger', 'nav-rules'], 'en')
    expect(resolveForward(index('table') + 1, table, true)).toBeNull()
    expect(hasLaterScreen(index('table') + 1, table)).toBe(false)
    // En français, le menu suit.
    expect(resolveForward(index('table') + 1, env('game', ['nav-burger', 'nav-rules']), true)).toBe(index('menu'))
  })

  it('ne trouve rien hors du parcours', () => {
    expect(resolveForward(0, env(null, HUB), true)).toBeNull()
  })

  it('signale qu’un écran reste à venir tant que le joueur n’a pas navigué', () => {
    // Le départ est donné, la page des jeux encore là : la partie reste à voir.
    expect(resolveForward(index('go') + 1, env('hub', NAMING), true)).toBeNull()
    expect(hasLaterScreen(index('go') + 1, env('hub', NAMING))).toBe(true)
  })
})

describe('resolveBackward', () => {
  it('revient à l’étape précédente du même écran', () => {
    expect(resolveBackward(index('go'), env('hub', NAMING))).toBe(index('names'))
    expect(resolveBackward(index('go'), env('hub', BENCH))).toBe(index('bench'))
  })

  it('saute une étape dont l’élément a disparu', () => {
    // « Qui joue ? » a remplacé le devant de l'affiche : derrière lui, il y a l'envie.
    expect(resolveBackward(index('names'), env('hub', NAMING))).toBe(index('pickGame'))
  })

  it('ne franchit pas un changement d’écran', () => {
    expect(resolveBackward(index('pickMood'), env('hub', HUB))).toBeNull()
    // Partie lancée : ni volet de règles ni bouton de lancement derrière soi.
    expect(resolveBackward(index('table'), env('game', ['game-action', 'nav-burger']))).toBeNull()
  })
})

describe('followOpened', () => {
  it('avance quand le joueur ouvre une envie, une affiche, puis « Qui joue ? »', () => {
    expect(followOpened(index('pickMood'), env('hub', HUB))).toBe(index('pickMood'))
    expect(followOpened(index('pickMood'), env('hub', MOOD_OPEN))).toBe(index('pickGame'))
    expect(followOpened(index('pickGame'), env('hub', POSTER_OPEN))).toBe(index('play'))
    expect(followOpened(index('play'), env('hub', NAMING))).toBe(index('names'))
    expect(followOpened(index('play'), env('hub', BENCH))).toBe(index('bench'))
  })

  it('dans « Qui joue ? », suit le champ de prénom et le rang qui se remplacent', () => {
    expect(followOpened(index('names'), env('hub', NAMING))).toBe(index('names'))
    expect(followOpened(index('names'), env('hub', BENCH))).toBe(index('bench'))
    expect(followOpened(index('bench'), env('hub', NAMING))).toBe(index('names'))
    // Tout le monde est assis : ni champ ni rang, il ne reste que le départ.
    expect(followOpened(index('bench'), env('hub', BENCH.filter((anchor) => anchor !== 'who-bench')))).toBe(index('go'))
    expect(followOpened(index('go'), env('hub', NAMING))).toBe(index('go'))
  })

  it('recule quand il les referme', () => {
    expect(followOpened(index('go'), env('hub', POSTER_OPEN))).toBe(index('play'))
    expect(followOpened(index('play'), env('hub', MOOD_OPEN))).toBe(index('pickGame'))
    expect(followOpened(index('play'), env('hub', HUB))).toBe(index('pickMood'))
    expect(followOpened(index('pickGame'), env('hub', HUB))).toBe(index('pickMood'))
  })

  it('reprend sur l’écran déjà ouvert (page rechargée)', () => {
    expect(followOpened(0, env('hub', MOOD_OPEN))).toBe(index('pickGame'))
    expect(followOpened(0, env('hub', NAMING))).toBe(index('names'))
  })

  it('ne touche à rien ailleurs', () => {
    expect(followOpened(index('launch'), env('game', ['prelobby-start']))).toBe(index('launch'))
    // Le jeu s'ouvre : l'affiche n'est plus là, et pourtant on ne revient pas aux envies.
    expect(followOpened(index('play'), env('game', ['prelobby-start']))).toBe(index('play'))
  })
})

describe('chapterProgress', () => {
  it('compte les étapes dans leur chapitre', () => {
    expect(chapterProgress(LOCAL_STEPS, index('pickMood'))).toEqual({ chapter: 0, step: 1, steps: 3 })
    expect(chapterProgress(LOCAL_STEPS, index('go'))).toEqual({ chapter: 1, step: 3, steps: 3 })
    expect(chapterProgress(DEMO_STEPS, 0)).toEqual({ chapter: 3, step: 1, steps: 3 })
    expect(chapterProgress(DEMO_STEPS, DEMO_STEPS.length - 1)).toEqual({ chapter: 6, step: 9, steps: 9 })
  })

  it('les deux temps couvrent les sept chapitres, dans l’ordre', () => {
    const seen = [...LOCAL_STEPS, ...DEMO_STEPS].map((step) => TOUR_CHAPTERS.indexOf(step.chapter))
    expect([...seen].sort((a, b) => a - b)).toEqual(seen)
    expect(new Set(seen).size).toBe(TOUR_CHAPTERS.length)
  })
})

describe('textes du tuto', () => {
  const read = (locale: string) =>
    JSON.parse(readFileSync(fileURLToPath(new URL(`../../../messages/${locale}.json`, import.meta.url)), 'utf8')).tour

  it.each(['fr', 'en', 'es', 'it'])('chaque étape et chaque chapitre a son texte (%s)', (locale) => {
    const tour = read(locale)
    for (const chapter of TOUR_CHAPTERS) expect(tour.chapters[chapter], chapter).toBeTruthy()
    for (const step of LOCAL_STEPS) {
      expect(tour.local[step.id]?.title, `local.${step.id}`).toBeTruthy()
      expect(tour.local[step.id]?.body, `local.${step.id}`).toBeTruthy()
      if (step.nudge) expect(tour.nudge[step.nudge], `nudge.${step.nudge}`).toBeTruthy()
    }
    for (const step of DEMO_STEPS) {
      expect(tour.demo[step.id]?.title, `demo.${step.id}`).toBeTruthy()
      expect(tour.demo[step.id]?.body, `demo.${step.id}`).toBeTruthy()
    }
    // Aucun texte orphelin : une étape retirée du parcours retire aussi ses textes.
    expect(Object.keys(tour.demo).sort()).toEqual(DEMO_STEPS.map((step) => step.id).sort())
    expect(Object.keys(tour.local).sort()).toEqual([...LOCAL_STEPS.map((step) => step.id), 'again'].sort())
  })
})
