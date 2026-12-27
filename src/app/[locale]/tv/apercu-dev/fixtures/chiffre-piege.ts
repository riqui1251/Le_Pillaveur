import type { ChiffrePiegeMove } from '@/lib/chiffre-piege/engine'
import type { ChiffrePiegeOnlineState } from '@/lib/chiffre-piege/online-state'
import {
  applyChiffrePiegeRoomAction,
  buildChiffrePiegeState,
  markChiffrePiegePlayerLeft,
  type ChiffrePiegeRoomActionResult,
} from '@/lib/chiffre-piege/server-adapter'
import { phaseKey } from '@/lib/online/phase-clock'
import { PREVIEW_NAMES, onlineRoom, previewMembers, type PreviewMember, type TvPreviewFixture, type TvPreviewStep } from '../fixture-kit'

const GAME = 'chiffre-piege'
/** 16 = maximum de la table : les noms d'aperçu n'en ont que 12, des longs complètent. */
const NAMES = ['Marie-Charlotte', 'Jean-Baptiste', ...PREVIEW_NAMES.filter((n) => !n.includes('-')), 'Pierre-Alexandre', 'Anne-Sophie', 'Gwendoline']

const ENTROPY = () => 20_261_226

function accepted(result: ChiffrePiegeRoomActionResult): ChiffrePiegeOnlineState {
  if (!result.ok) throw new Error(result.error)
  return result.state
}

const step = (label: string, state: ChiffrePiegeOnlineState, members: PreviewMember[]): TvPreviewStep => ({
  label,
  room: onlineRoom(GAME, state, { members, stateVersion: state.version }),
})

/** Coup du joueur au tour ; `now` décalé pour garder l'échéance du BOUM à venir pendant la revue. */
function play(state: ChiffrePiegeOnlineState, input: { type: 'guess'; value: number } | { type: 'pass' }, now: number) {
  return accepted(applyChiffrePiegeRoomAction(state, state.game.playerIds[state.game.turnIndex], input, now, ENTROPY))
}

function table(humans: number, bots: number, trap: number, max: number, names: readonly string[] = NAMES) {
  const members = previewMembers(humans, names)
  const built = buildChiffrePiegeState(
    members.map((m) => ({ userId: m.userId, user: { displayName: m.displayName } })),
    bots,
    'apercu-chiffre-piege',
    { max, rounds: 5 }
  )
  return { members, state: { ...built, game: { ...built.game, trap } } }
}

const patchGame = (state: ChiffrePiegeOnlineState, game: Partial<ChiffrePiegeOnlineState['game']>): ChiffrePiegeOnlineState => ({
  ...state,
  game: { ...state.game, ...game },
})

/** Gorgées déjà prises, inégales, et la moitié des jokers grillés. */
function midGame(state: ChiffrePiegeOnlineState): ChiffrePiegeOnlineState {
  return patchGame(state, {
    roundIndex: 2,
    penalties: Object.fromEntries(state.game.playerIds.map((id, i) => [id, (i * 5) % 8])),
    jokersUsed: Object.fromEntries(state.game.playerIds.map((id, i) => [id, i % 2 === 0])),
  })
}

function lastRoundFinish(state: ChiffrePiegeOnlineState, value: number, now: number): ChiffrePiegeOnlineState {
  const boom = play(patchGame(state, { roundIndex: state.game.roundsTotal - 1 }), { type: 'guess', value }, now)
  return accepted(
    applyChiffrePiegeRoomAction(boom, '__service__', { type: 'advance', phaseKey: phaseKey(boom) }, boom.phaseEndsAt ?? now, ENTROPY)
  )
}

export function build(): TvPreviewFixture[] {
  const now = Date.now()
  const later = now + 10 * 60_000

  const full = table(14, 2, 137, 200)
  const full0 = midGame(full.state)
  let full1 = full0
  for (const value of [40, 180, 77, 161, 100]) full1 = play(full1, { type: 'guess', value }, now)
  full1 = play(full1, { type: 'pass' }, now)
  for (const value of [150, 120, 145]) full1 = play(full1, { type: 'guess', value }, now)
  const actorId = full1.game.playerIds[full1.game.turnIndex]
  const leaverId = full1.players.find((p) => !p.isBot && p.id !== actorId && p.name.includes('-'))?.id ?? 'u1'
  const fullLeft = markChiffrePiegePlayerLeft(full1, leaverId, now) ?? full1
  const fullForced = patchGame(full1, { low: 137, high: 137, turnIndex: 0 })
  const fullBoom = play(patchGame(full1, { turnIndex: 0 }), { type: 'guess', value: 137 }, later)
  const fullEnd = lastRoundFinish(patchGame(full1, { turnIndex: 0 }), 137, now)

  const five = table(4, 1, 42, 100)
  let five1 = midGame(five.state)
  for (const value of [60, 12]) five1 = play(five1, { type: 'guess', value }, now)

  const two = table(2, 0, 7, 50)
  const two1 = play(two.state, { type: 'guess', value: 25 }, now)
  const twoBoom = play(two1, { type: 'guess', value: 7 }, later)
  const longHistory: ChiffrePiegeMove[] = [...full1.game.history]

  return [
    {
      id: 'manche-16',
      label: 'Manche, 16 joueurs (dont 2 bots), noms longs',
      steps: [
        step('aucun essai', full0, full.members),
        step(`${longHistory.length} essais`, full1, full.members),
        step('un joueur parti', fullLeft, full.members),
        step('dernier nombre', fullForced, full.members),
      ],
    },
    {
      id: 'manche-5',
      label: 'Manche, 5 joueurs (dont 1 bot)',
      steps: [step('2 essais', five1, five.members)],
    },
    {
      id: 'manche-2',
      label: 'Manche, 2 joueurs',
      steps: [step('début', two.state, two.members), step('1 essai', two1, two.members)],
    },
    {
      id: 'boum',
      label: 'BOUM',
      steps: [step('nom long, 16 joueurs', fullBoom, full.members), step('2 joueurs', twoBoom, two.members)],
    },
    {
      id: 'fin',
      label: 'Classement final',
      steps: [
        step('16 joueurs, 4 votes de revanche', { ...fullEnd, rematchVotes: ['u1', 'u2', 'u3', 'u7'] }, full.members),
        step('5 joueurs, 2 votes', { ...lastRoundFinish(five1, 42, now), rematchVotes: ['u1', 'u2'] }, five.members),
        step('2 joueurs', lastRoundFinish(two1, 7, now), two.members),
      ],
    },
  ]
}
