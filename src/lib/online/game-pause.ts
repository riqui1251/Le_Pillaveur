import type { TimedPhaseState } from '@/lib/online/phase-clock'

/**
 * Ce qu'un jeu en ligne dit de ses PAUSES (champ `pause` de son GameAdapter) :
 * quand la table attend un joueur qui a perdu la connexion, et comment son
 * horloge encaisse le temps perdu. L'orchestration vit dans reconnect-pause.ts.
 */
export type GamePause = {
  /**
   * La partie bute sur ce joueur : elle s'arrête dès qu'il se coupe. Au tour
   * par tour, vrai pour quiconque joue encore. Dans un jeu à manches, pour le
   * seul dont la table dépend (dessinateur, juge, meneur du bilan…) : sans les
   * autres, la manche va au bout de son chrono.
   */
  awaits(state: unknown, userId: string): boolean
  /**
   * Jeu à manches : le coup qui mène de `before` à `after` ouvre une manche. La
   * pause se prend AVANT de l'écrire : le joueur coupé a eu tout le bilan pour
   * revenir et ne manque pas la question suivante. Absent : pas de manches.
   */
  opensRound?(before: unknown, after: unknown): boolean
  /**
   * Repousse toutes les échéances de `ms` (négatif : les avance) ; `now`, heure
   * de l'écriture. Ne touche ni au numéro de version du moteur ni à `leftAt` :
   * rien n'a été joué, et la grâce d'un joueur parti court en temps réel.
   */
  shiftClock(state: unknown, ms: number, now: number): unknown
}

/** Manche ouverte à chaque entrée dans cette phase. */
export const opensPhase =
  (phase: string) =>
  (before: unknown, after: unknown): boolean => {
    const from = before as TimedPhaseState
    const to = after as TimedPhaseState
    return to.phase === phase && to.phaseSeq !== from.phaseSeq
  }

/** Horodatage décalé ; absent, il le reste. */
export const shiftAt = <T extends number | null | undefined>(at: T, ms: number): T =>
  (typeof at === 'number' ? at + ms : at) as T

/** Horloge d'un jeu dont la seule échéance est celle de sa phase. */
export const shiftPhaseClock = <S extends Pick<TimedPhaseState, 'phaseEndsAt'>>(state: S, ms: number): S => ({
  ...state,
  phaseEndsAt: shiftAt(state.phaseEndsAt, ms),
})

/** `shiftClock` prêt à poser pour ces jeux-là. */
export const phaseClockOnly = (state: unknown, ms: number): unknown =>
  shiftPhaseClock(state as TimedPhaseState, ms)
