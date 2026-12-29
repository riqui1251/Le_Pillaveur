import type { Act, Tone } from './temperaments'

/**
 * Les huit réactions qu'on se lance à la table et qu'on laisse sur un comptoir.
 * Des codes, traduits chez celui qui lit (`corner.reactions.<code>`).
 */
export const REACTIONS = ['sante', 'facile', 'triche', 'rire', 'quoi', 'revanche', 'aime', 'dodo'] as const
export type Reaction = (typeof REACTIONS)[number]

const ACTS: Readonly<Record<Reaction, Act & { tone: Tone }>> = {
  sante: { face: 'clin', gesture: 'sante', tone: 'usual' },
  facile: { face: 'fier', gesture: 'pouce', tone: 'teased' },
  triche: { face: 'fache', gesture: 'doigt', tone: 'teased' },
  rire: { face: 'rire', gesture: 'hourra', tone: 'usual' },
  quoi: { face: 'choc', gesture: 'salut', tone: 'usual' },
  revanche: { face: 'fache', gesture: 'pouce', tone: 'teased' },
  aime: { face: 'coeur', gesture: 'salut', tone: 'usual' },
  dodo: { face: 'dort', gesture: null, tone: 'usual' },
}

export function isReaction(value: unknown): value is Reaction {
  return typeof value === 'string' && (REACTIONS as readonly string[]).includes(value)
}

export const reactionAct = (reaction: Reaction): Act => ({ face: ACTS[reaction].face, gesture: ACTS[reaction].gesture })

/** Sur quel ton on y répond. */
export const answerTone = (reaction: Reaction): Tone => ACTS[reaction].tone
