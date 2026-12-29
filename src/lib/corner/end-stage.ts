import { fitTitle } from '@/lib/moods/lettering'
import { personaForBotName, type BotTrait } from '@/lib/online/bot-personas'
import { TAIL, speechBox, type SpeechBox } from './speech'
import { drawnTemper, type Line, type Moment, type Temper, type Voice } from './temperaments'

/**
 * L'estrade de fin de partie : qui monte dessus, sur quelle marche, et ce que
 * chacun y dit. Chaque écran de fin en ligne donne sa règle en une ligne
 * (`ranked`, `scored`, `listed`, `sided` ou `together`), la même que celle du
 * classement écrit dessous.
 *
 * Sans DOM ni React : EndStage.tsx mesure la scène et fait parler les pions.
 */

type Player = { id: string; name: string; isBot?: boolean }

/** Un joueur, et ce que la partie a fait de lui. */
export type Finisher = {
  id: string
  name: string
  isBot: boolean
  moment: Exclude<Moment, 'arrive'>
  /** Sa place, quand le jeu en donne une. */
  place?: number
}

const finisher = ({ id, name, isBot }: Player, moment: Finisher['moment'], place?: number): Finisher => ({
  id,
  name,
  isBot: Boolean(isBot),
  moment,
  place,
})

/** Le jeu ne départage personne : on trinque, tous sur la même marche. */
export function together(players: readonly Player[]): Finisher[] {
  return players.map((player) => finisher(player, 'boit'))
}

/** Chacun à sa place : le premier gagne, le dernier perd, les autres trinquent. Hors classement (place 0) : dernier. */
export function ranked<P extends Player>(players: readonly P[], placeOf: (player: P) => number): Finisher[] {
  const places = players.map((player) => placeOf(player) || players.length)
  const last = Math.max(...places)
  if (last <= 1) return together(players)
  return players.map((player, i) => finisher(player, places[i] === 1 ? 'gagne' : places[i] === last ? 'perd' : 'boit', places[i]))
}

/** Au score, le plus haut d'abord ; à égalité, la même marche. */
export function scored<P extends Player>(players: readonly P[], scoreOf: (player: P) => number): Finisher[] {
  const scores = players.map(scoreOf)
  return ranked(players, (player) => 1 + scores.filter((score) => score > scoreOf(player)).length)
}

/** Le classement que le jeu a déjà fait. Personne n'y a gagné (aucun point) : le premier trinque aussi. */
export function listed(players: readonly Player[], rows: readonly { playerId: string; rank: number; won?: boolean }[]): Finisher[] {
  const crowned = rows.some(({ won }) => won !== false)
  return ranked(players, ({ id }) => rows.find(({ playerId }) => playerId === id)?.rank ?? 0).map((one) =>
    one.moment === 'gagne' && !crowned ? { ...one, moment: 'boit' } : one
  )
}

/** Un camp gagne, l'autre perd (`others` : ou trinque). Personne n'a gagné : on trinque. */
export function sided<P extends Player>(players: readonly P[], won: (player: P) => boolean, others: Finisher['moment'] = 'perd'): Finisher[] {
  if (!players.some(won)) return together(players)
  return players.map((player) => finisher(player, won(player) ? 'gagne' : others))
}

const SEATS = { min: 4, max: 6, width: 84 }

/** Combien de pions tiennent côte à côte sur une estrade de cette largeur. */
export const stageSeats = (width: number): number => Math.max(SEATS.min, Math.min(SEATS.max, Math.floor(width / SEATS.width)))

/**
 * Ceux qui montent, dans l'ordre où ils parlent : du premier au dernier. Quand
 * il n'y a pas la place, les premiers, un perdant, et toujours soi ; à égalité,
 * les gens avant les bots.
 */
export function onStage<F extends Finisher>(finishers: readonly F[], selfId: string | undefined, seats: number): F[] {
  const place = ({ place, moment }: Finisher) => place ?? (moment === 'gagne' ? 1 : 2)
  const guest = ({ id, isBot }: Finisher) => (id === selfId ? 0 : isBot ? 2 : 1)
  const order = [...finishers].sort((a, b) => place(a) - place(b) || guest(a) - guest(b))
  if (order.length <= seats) return order
  const chosen = new Set(order.filter((one) => one.id === selfId || one === order.find(({ moment }) => moment === 'perd')))
  for (const one of order) if (chosen.size < seats) chosen.add(one)
  return order.filter((one) => chosen.has(one))
}

/** Le premier au milieu, les autres de part et d'autre ; à deux, le gagnant d'abord. */
const LINEUP = [[0], [0, 1], [1, 0, 2], [1, 0, 2, 3], [3, 1, 0, 2, 4], [3, 1, 0, 2, 4, 5]] as const

/** Les marches, en parts de la hauteur : celles d'un classement, puis celles de deux camps, et la table où l'on trinque. */
const STEPS = [0.338, 0.27, 0.228, 0.196]
const CAMPS = { gagne: 0.31, perd: 0.214, boit: 0.24 }

const GOLD = { ground: '#fcbb28', ink: '#1a100b' }
const TONES = ['#bd2c37', '#3352cc', '#17694a'].map((ground) => ({ ground, ink: '#fdeccb' }))

/** L'estrade de la maquette : tout grandit avec sa hauteur. */
const STAGE = { height: 285, speech: 79, letters: 30, name: 24, widest: 118 }
const BORDER = 2.5
/** Les pieds mordent un peu sur la marche. */
const BITE = 3
const PAWN_RATIO = 1.42

export type StageSpot = {
  /** Milieu de la marche. */
  cx: number
  left: number
  width: number
  height: number
  ground: string
  ink: string
  label: { lines: string[]; size: number }
}

export type StageLayout = {
  /** Largeur d'un pion, la même pour tous. */
  pawn: number
  /** Une marche par personne, dans l'ordre de `onStage`. */
  spots: readonly StageSpot[]
  bubble: (index: number, text: string) => SpeechBox
}

/** Le nom écrit sur la marche, aussi grand qu'elle le permet. */
function labelOf(text: string, width: number, max: number): StageSpot['label'] {
  const { lines, em } = fitTitle(text, { width, cap: (count) => (count === 1 ? max : count === 2 ? max * 0.8 : 0), capitals: false })
  return { lines, size: Math.max(12, Math.floor(Math.min(lines.length === 1 ? max : max * 0.8, width / em) * 10) / 10) }
}

/** `names` : ce qui s'écrit sur la marche de chacun, dans le même ordre. */
export function stageLayout(width: number, height: number, cast: readonly Finisher[], names: readonly string[]): StageLayout {
  const zoom = height / STAGE.height
  const pitch = Math.min((width - 6) / cast.length, STAGE.widest * zoom)
  const left = (width - pitch * cast.length - 2) / 2
  const speech = STAGE.speech * zoom
  const line: readonly number[] = LINEUP[cast.length - 1] ?? cast.map((_, i) => i)
  const spots: StageSpot[] = []
  let tone = 0
  cast.forEach(({ moment, place }, i) => {
    const at = left + line.indexOf(i) * pitch
    spots.push({
      cx: at + pitch / 2 + 1,
      left: at,
      width: pitch + 2,
      height: height * (place === undefined ? CAMPS[moment] : STEPS[Math.min(place, STEPS.length) - 1]),
      ...(moment === 'gagne' ? GOLD : TONES[tone++ % TONES.length]),
      label: labelOf(place === undefined ? names[i] : `${place}. ${names[i]}`, pitch - 12, STAGE.name * zoom),
    })
  })
  const tallest = Math.max(...spots.map((spot) => spot.height))
  return {
    pawn: Math.min(pitch * 0.92, (height - speech - tallest + BITE) / PAWN_RATIO),
    spots,
    bubble: (index, text) =>
      speechBox(text, {
        cx: spots[index].cx,
        bottom: speech - TAIL - 2,
        left: 6,
        right: width - 6,
        top: 6,
        max: STAGE.letters * zoom,
        place: width - 12 - 2 * BORDER,
      }),
  }
}

const TRAIT_TEMPER: Readonly<Record<BotTrait, Temper>> = { prudent: 'timide', farceur: 'charmeur', suiveur: 'sage', agressif: 'raleur' }

/** Un bot parle comme il joue ; qui n'a pas de caractère à lui en reçoit un, toujours le même. */
export function strangerVoice({ id, name, isBot }: Finisher): Voice {
  const persona = isBot ? personaForBotName(name) : null
  return { temper: persona ? TRAIT_TEMPER[persona.trait] : drawnTemper(id) }
}

export type StageWords = {
  line: (voice: Voice, moment: Moment) => string
  /** Quand sa réplique vient d'être dite. */
  echo: (temper: Temper) => string
}

const SPARE: readonly Line[] = ['plus1', 'plus2']

/** Ce que dira chacun, sans répéter un autre : le joueur suivant le fait remarquer, un bot en dit une autre. */
export function stageLines(cast: readonly (Finisher & { voice: Voice })[], { line, echo }: StageWords): ReadonlyMap<string, string> {
  const told = new Set<string>()
  const lines = new Map<string, string>()
  for (const { id, isBot, moment, voice } of [...cast.filter((one) => !one.isBot), ...cast.filter((one) => one.isBot)]) {
    const own = line(voice, moment)
    const spare = SPARE.map((other) => line({ temper: voice.temper, lines: { [moment]: other } }, moment))
    const again = echo(voice.temper)
    const text = [own, ...(isBot ? [...spare, again] : [again, ...spare])].find((words) => !told.has(words)) ?? own
    told.add(text)
    lines.set(id, text)
  }
  return lines
}
