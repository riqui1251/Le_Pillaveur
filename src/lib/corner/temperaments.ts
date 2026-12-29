import { isPawnFace, type PawnFace, type PawnGesture } from '@/lib/pawns/expressions'
import { hashSeed } from '@/lib/pawns/look'

/**
 * Le caractère d'un pion : ce qu'il dit, la tête qu'il fait et ce qu'il fait
 * de ses mains quand il arrive, gagne, boit ou perd.
 *
 * Des codes seulement, jamais de texte libre, donc rien à modérer : les
 * répliques sont écrites d'avance et traduites (`corner.lines.<moment>.<code>`).
 * Module partagé client/serveur, sans DOM, React ni Prisma.
 */

export const MOMENTS = ['arrive', 'gagne', 'boit', 'perd'] as const
export type Moment = (typeof MOMENTS)[number]

export const TEMPERS = ['genereux', 'frimeur', 'raleur', 'timide', 'charmeur', 'sage', 'dormeur', 'hurleur'] as const
export type Temper = (typeof TEMPERS)[number]

/** Une tête et ce que font les mains. */
export type Act = { face: PawnFace; gesture: PawnGesture | null }

const act = (face: PawnFace, gesture: PawnGesture | null = null): Act => ({ face, gesture })

/** Le ton d'une réponse : d'habitude, ou à qui vient de le taquiner ou de perdre (`corner.answers.<caractère>.<ton>`). */
export type Tone = 'usual' | 'teased'

type Nature = Readonly<Record<Moment, Act>> & {
  /** Le niveau qui l'ouvre à qui veut le choisir ; un personnage, lui, arrive avec le sien. */
  level: number
  /** La tête qu'il fait quand il ne dit rien. */
  idle: PawnFace
}

const NATURES: Readonly<Record<Temper, Nature>> = {
  genereux: { level: 1, idle: 'rire', arrive: act('clin', 'sante'), gagne: act('rire', 'hourra'), boit: act('clin', 'sante'), perd: act('rire', 'pouce') },
  frimeur: { level: 1, idle: 'fier', arrive: act('fier', 'pouce'), gagne: act('fier', 'hourra'), boit: act('clin', 'pouce'), perd: act('fier', 'doigt') },
  raleur: { level: 1, idle: 'fache', arrive: act('fache', 'doigt'), gagne: act('fier', 'pouce'), boit: act('fache', 'doigt'), perd: act('fache', 'hourra') },
  timide: { level: 1, idle: 'choc', arrive: act('choc', 'salut'), gagne: act('choc'), boit: act('dort', 'sante'), perd: act('triste', 'salut') },
  charmeur: { level: 4, idle: 'coeur', arrive: act('coeur', 'salut'), gagne: act('clin', 'pouce'), boit: act('coeur', 'sante'), perd: act('coeur', 'salut') },
  sage: { level: 5, idle: 'clin', arrive: act('fier', 'doigt'), gagne: act('dort', 'pouce'), boit: act('fier', 'sante'), perd: act('dort', 'doigt') },
  dormeur: { level: 6, idle: 'dort', arrive: act('dort', 'salut'), gagne: act('choc', 'hourra'), boit: act('vapes', 'sante'), perd: act('dort') },
  hurleur: { level: 9, idle: 'rire', arrive: act('rire', 'hourra'), gagne: act('rire', 'hourra'), boit: act('fache', 'sante'), perd: act('triste') },
}

/** Ce qu'il fait en répondant sur ce ton-là ; d'habitude, comme en arrivant. */
const TEASED: Readonly<Record<Temper, Act>> = {
  genereux: act('clin', 'sante'),
  frimeur: act('fier', 'doigt'),
  raleur: act('fier', 'pouce'),
  timide: act('triste', 'salut'),
  charmeur: act('coeur', 'salut'),
  sage: act('dort', 'doigt'),
  dormeur: act('choc', 'hourra'),
  hurleur: act('triste'),
}

export const answerAct = (temper: Temper, tone: Tone): Act => (tone === 'teased' ? TEASED[temper] : NATURES[temper].arrive)

export const temperLevel = (temper: Temper): number => NATURES[temper].level
export const idleFace = (temper: Temper): PawnFace => NATURES[temper].idle

/** Pour chaque moment, la réplique de chaque caractère, et deux de plus. */
export const LINES = [...TEMPERS, 'plus1', 'plus2'] as const
export type Line = (typeof LINES)[number]

/** « Ta tête » les passe dans cet ordre ; chacune vient avec son geste. */
const FACES: readonly Act[] = [
  act('clin', 'sante'),
  act('rire', 'hourra'),
  act('fier', 'pouce'),
  act('fache', 'doigt'),
  act('choc', 'salut'),
  act('coeur', 'salut'),
  act('vapes', 'sante'),
  act('triste'),
  act('dort'),
]

const actOf = (face: PawnFace): Act => FACES.find((a) => a.face === face) ?? act(face)

/** Un caractère, et ce que le joueur y a retouché, moment par moment. */
export type Voice = {
  temper: Temper
  lines?: Partial<Record<Moment, Line>>
  faces?: Partial<Record<Moment, PawnFace>>
}

export type Speech = Act & { line: Line }

export function speechOf(voice: Voice, moment: Moment): Speech {
  const face = voice.faces?.[moment]
  return { ...(face ? actOf(face) : NATURES[voice.temper][moment]), line: voice.lines?.[moment] ?? voice.temper }
}

/** Le joueur y a mis du sien. */
export const isReworked = (voice: Voice): boolean => MOMENTS.some((moment) => voice.lines?.[moment] || voice.faces?.[moment])

export function sameVoice(a: Voice, b: Voice): boolean {
  return a.temper === b.temper && MOMENTS.every((m) => a.lines?.[m] === b.lines?.[m] && a.faces?.[m] === b.faces?.[m])
}

const known = <T extends string>(list: readonly T[], value: unknown): value is T => (list as readonly unknown[]).includes(value)
export const isTemper = (value: unknown): value is Temper => known(TEMPERS, value)

/** Retient une retouche ; revenue à ce que le caractère fait de lui-même, elle s'efface. */
function rework(voice: Voice, moment: Moment, part: { line?: Line; face?: PawnFace }): Voice {
  const lines = { ...voice.lines }
  const faces = { ...voice.faces }
  if (part.line === voice.temper) delete lines[moment]
  else if (part.line) lines[moment] = part.line
  if (part.face === NATURES[voice.temper][moment].face) delete faces[moment]
  else if (part.face) faces[moment] = part.face
  return {
    temper: voice.temper,
    ...(Object.keys(lines).length > 0 ? { lines } : {}),
    ...(Object.keys(faces).length > 0 ? { faces } : {}),
  }
}

/** Valide la FORME d'un caractère reçu ou relu ; les niveaux sont l'affaire de gateVoice (corner.ts). */
export function sanitizeVoice(input: unknown): Voice | null {
  if (typeof input !== 'object' || input === null) return null
  const raw = input as { temper?: unknown; lines?: unknown; faces?: unknown }
  if (!isTemper(raw.temper)) return null
  const lines = Object(raw.lines) as Record<string, unknown>
  const faces = Object(raw.faces) as Record<string, unknown>
  return MOMENTS.reduce<Voice>(
    (voice, moment) => {
      const line = lines[moment]
      const face = faces[moment]
      return rework(voice, moment, { line: known(LINES, line) ? line : undefined, face: isPawnFace(face) ? face : undefined })
    },
    { temper: raw.temper }
  )
}

/** La réplique suivante (ou d'avant) à ce moment-là, parmi celles que `open` laisse prendre. */
export function turnLine(voice: Voice, moment: Moment, step: 1 | -1, open: (line: Line) => boolean): Voice {
  const current = speechOf(voice, moment).line
  const lines = LINES.filter((line) => line === current || open(line))
  return rework(voice, moment, { line: lines[(lines.indexOf(current) + step + lines.length) % lines.length] })
}

/** « Ta tête » : la suivante. */
export function turnFace(voice: Voice, moment: Moment): Voice {
  const at = FACES.findIndex((a) => a.face === speechOf(voice, moment).face)
  return rework(voice, moment, { face: FACES[(at + 1) % FACES.length].face })
}

const FREE = TEMPERS.filter((temper) => NATURES[temper].level === 1)

/** Le caractère de qui n'en a jamais choisi, toujours le même pour le même joueur. */
export function drawnTemper(seed: string): Temper {
  return FREE[hashSeed(`caractere ${seed}`) % FREE.length]
}
