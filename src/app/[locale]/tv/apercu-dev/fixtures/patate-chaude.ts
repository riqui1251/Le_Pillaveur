import { phaseKey } from '@/lib/online/phase-clock'
import type { PcChallenge } from '@/lib/patate-chaude/engine'
import type { PcOnlineState } from '@/lib/patate-chaude/online-shared'
import { applyPcRoomAction, buildPcState, markPcPlayerLeft, type PcRoomActionInput } from '@/lib/patate-chaude/server-adapter'
import { PREVIEW_NAMES, onlineRoom, previewMembers, type PreviewMember, type TvPreviewFixture, type TvPreviewStep } from '../fixture-kit'

const GAME = 'patate-chaude'
/** 12 = maximum du jeu ; les noms longs d'abord, ils tiennent la bombe les premiers. */
const NAMES = ['Marie-Charlotte', 'Jean-Baptiste', ...PREVIEW_NAMES.filter((n) => !n.includes('-'))]

const LONG_THEME: PcChallenge = { kind: 'theme', id: 'apercu-long', value: 'Quelque chose qu’on trouve au fond d’un sac à main' }
const SHORT_THEME: PcChallenge = { kind: 'theme', id: 'apercu-court', value: 'Un fruit' }
const LETTER: PcChallenge = { kind: 'letter', value: 'M' }
const SYLLABLE: PcChallenge = { kind: 'syllable', value: 'ON' }

const WORDS = ['mouchoir', 'trousseau de clés', 'rouge à lèvres', 'chewing-gum', 'ticket de caisse', 'parapluie', 'stylo', 'miettes de biscuit', 'chargeur']

const step = (label: string, state: PcOnlineState, members: PreviewMember[]): TvPreviewStep => ({
  label,
  room: onlineRoom(GAME, state, { members, stateVersion: state.version }),
})

function act(state: PcOnlineState, userId: string, input: PcRoomActionInput, now: number): PcOnlineState {
  const result = applyPcRoomAction(state, userId, input, now, { seed: () => 1226, fuseMs: (range) => range.max })
  if (!result.ok) throw new Error(result.error)
  return result.state
}

const advance = (state: PcOnlineState, at: number) => act(state, '__service__', { type: 'advance', phaseKey: phaseKey(state) }, at)

function table(count: number, now: number) {
  const members = previewMembers(count, NAMES)
  const state = buildPcState(
    members.map((m) => ({ userId: m.userId, user: { displayName: m.displayName } })),
    { rounds: 10, fuse: 'long' },
    'fr',
    'apercu-patate',
    now
  )
  return { members, state }
}

/** Mèche allumée sur ce défi. */
function lit(state: PcOnlineState, challenge: PcChallenge, at: number): PcOnlineState {
  const burning = advance(state, at)
  return { ...burning, game: { ...burning.game, challenge } }
}

const withGame = (state: PcOnlineState, game: Partial<PcOnlineState['game']>): PcOnlineState => ({
  ...state,
  game: { ...state.game, ...game },
})

const tallies = (state: PcOnlineState, base: number) =>
  Object.fromEntries(state.players.map((p, i) => [p.id, base + ((i * 3) % 5)]))

export function build(): TvPreviewFixture[] {
  const now = Date.now()
  // L'écran d'attente et celui du BOUM gardent leur compte à rebours pendant la revue.
  const later = now + 10 * 60_000
  const readyAt = (state: PcOnlineState, seconds: number): PcOnlineState => ({ ...state, phaseEndsAt: now + seconds * 1000 })

  const t12 = table(12, now)
  const lit12 = withGame(lit(t12.state, LONG_THEME, t12.state.phaseEndsAt ?? now), { roundIndex: 3 })
  let words12 = withGame(lit12, { explosions: tallies(lit12, 0), penalties: { u4: 1 } })
  WORDS.forEach((word, i) => {
    words12 = act(words12, words12.game.holder, { type: 'pass', word }, (words12.game.roundStartedAt ?? now) + 500 * (i + 1))
  })
  const at12 = (words12.game.roundStartedAt ?? now) + 6_000
  const voters = words12.players.map((p) => p.id).filter((id) => id !== words12.game.holder && id !== words12.game.words.at(-1)?.player)
  const contested12 = act(words12, voters[0], { type: 'contest', index: words12.game.openWord ?? 0 }, at12)
  let struck12 = contested12
  for (const id of voters.slice(1)) {
    if (struck12.game.words.at(-1)?.struck) break
    struck12 = act(struck12, id, { type: 'contest', index: words12.game.openWord ?? 0 }, at12)
  }
  const aside12 = markPcPlayerLeft(withGame(words12, { absent: ['u6'] }), 'u7', at12) ?? words12
  const boom12 = advance(withGame(words12, { holder: 'u1', openWord: null }), later)
  const end12 = act(withGame(words12, { explosions: { ...tallies(lit12, 0), u1: 6 } }), 'u1', { type: 'end' }, at12)
  const endLeft12: PcOnlineState = {
    ...end12,
    players: end12.players.map((p) => (p.id === 'u1' || p.id === 'u7' ? { ...p, leftAt: now } : p)),
    rematchVotes: ['u2', 'u3', 'u5'],
  }

  const t5 = table(5, now)
  const lit5 = withGame(lit(t5.state, SHORT_THEME, t5.state.phaseEndsAt ?? now), { roundIndex: 1, explosions: tallies(t5.state, 0) })
  const letter5 = act(withGame(lit5, { challenge: LETTER }), lit5.game.holder, { type: 'pass', word: 'mangue' }, (lit5.game.roundStartedAt ?? now) + 900)
  const boom5 = advance(letter5, later)

  const t2 = table(2, now)
  const lit2 = lit(t2.state, SYLLABLE, t2.state.phaseEndsAt ?? now)
  const boom2 = advance(lit2, later)
  const next2 = advance(boom2, boom2.phaseEndsAt ?? later)
  const closing2 = markPcPlayerLeft(lit2, 'u2', (lit2.game.roundStartedAt ?? now) + 500) ?? lit2
  const end2 = act(lit2, 'u1', { type: 'end' }, (lit2.game.roundStartedAt ?? now) + 500)

  return [
    {
      id: 'depart',
      label: 'Avant la mèche',
      steps: [
        step('1re manche, 12 joueurs', readyAt(t12.state, 60 * 9), t12.members),
        step('1re manche, 2 joueurs', readyAt(t2.state, 5), t2.members),
        step('2e manche, 2 joueurs', readyAt(next2, 60 * 9), t2.members),
        step('plus assez de joueurs', closing2, t2.members),
      ],
    },
    {
      id: 'meche-12',
      label: 'Mèche, 12 joueurs, thème long et noms longs',
      steps: [
        step('aucun mot', lit12, t12.members),
        step('9 mots, le dernier contestable', words12, t12.members),
        step('une contestation', contested12, t12.members),
        step('mot rayé', struck12, t12.members),
        step('un mis de côté, un parti', aside12, t12.members),
        step('lettre', withGame(words12, { challenge: LETTER }), t12.members),
      ],
    },
    {
      id: 'meche-5',
      label: 'Mèche, 5 joueurs',
      steps: [step('thème court', lit5, t5.members), step('lettre, 1 mot', letter5, t5.members)],
    },
    { id: 'meche-2', label: 'Mèche, 2 joueurs (syllabe)', steps: [step('aucun mot', lit2, t2.members)] },
    {
      id: 'boum',
      label: 'BOUM',
      steps: [
        step('12 joueurs, nom long', boom12, t12.members),
        step('5 joueurs', boom5, t5.members),
        step('2 joueurs', boom2, t2.members),
      ],
    },
    {
      id: 'fin',
      label: 'Fin de partie',
      steps: [
        step('12 joueurs dont 2 partis, 3 votes de revanche', endLeft12, t12.members),
        step('5 joueurs, 2 votes', { ...act(boom5, 'u1', { type: 'end' }, later), rematchVotes: ['u1', 'u2'] }, t5.members),
        step('2 joueurs', end2, t2.members),
      ],
    },
  ]
}
