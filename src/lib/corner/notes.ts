/**
 * Les petits mots laissés sur le comptoir d'un autre joueur. Quatre phrases
 * toutes prêtes, enregistrées par leur code et traduites chez celui qui lit
 * (`corner.notes.<code>`) : aucun texte libre, donc rien à modérer.
 */
export const NOTE_CODES = ['deco', 'revanche', 'sante', 'verre'] as const

export type NoteCode = (typeof NOTE_CODES)[number]

/** Le mot que laisse un « Trinquer ». */
export const TOAST_NOTE: NoteCode = 'sante'

/** Un mot s'efface de lui-même (retention-sweep), et ne se lit plus au-delà. */
export const NOTE_DAYS = 30
export const NOTE_TTL_MS = NOTE_DAYS * 24 * 60 * 60 * 1000

/** Ce qu'un comptoir garde : au-delà, les plus anciens s'en vont. */
export const NOTES_PER_CORNER = 20

export function isNoteCode(value: unknown): value is NoteCode {
  return typeof value === 'string' && (NOTE_CODES as readonly string[]).includes(value)
}
