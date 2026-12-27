import {
  applyVdnRoomAction,
  buildVdnOnlineState,
  markVdnPlayerLeft,
  vdnOnlineBank,
  type VdnOnlineState,
  type VdnRoomActionInput,
} from '@/lib/vue-de-nez/server-adapter'
import { PREVIEW_NAMES, onlineRoom, previewMembers, type PreviewMember, type TvPreviewFixture, type TvPreviewStep } from '../fixture-kit'

const GAME = 'vue-de-nez'
/** 16 = maximum de la table : les noms d'aperçu n'en ont que 12, des longs complètent. */
const NAMES = ['Marie-Charlotte', 'Jean-Baptiste', ...PREVIEW_NAMES.filter((n) => !n.includes('-')), 'Pierre-Alexandre', 'Anne-Sophie', 'Gwendoline']

const step = (label: string, state: VdnOnlineState, members: PreviewMember[]): TvPreviewStep => ({
  label,
  room: onlineRoom(GAME, state, { members, stateVersion: state.version }),
})

function act(state: VdnOnlineState, userId: string, input: VdnRoomActionInput, now: number): VdnOnlineState {
  const result = applyVdnRoomAction(state, userId, input, now)
  if (!result.ok) throw new Error(result.error)
  return result.state
}

const BANK = vdnOnlineBank('fr')
const longest = BANK.reduce((a, b) => (b.text.length + b.source.length > a.text.length + a.source.length ? b : a))
const shortest = BANK.reduce((a, b) => (b.text.length < a.text.length ? b : a))
const biggest = BANK.reduce((a, b) => (b.answer > a.answer ? b : a))

function table(humans: number, bots: number, now: number, firstId?: string) {
  const members = previewMembers(humans, NAMES)
  const state = buildVdnOnlineState(
    members.map((m) => ({ userId: m.userId, user: { displayName: m.displayName } })),
    { botsCount: bots, questionCount: 5, seed: 'apercu-nez', now }
  )
  return { members, state: firstId ? withQuestion(state, firstId) : state }
}

/** La question en cours remplacée par celle de la banque qui porte cet id. */
function withQuestion(state: VdnOnlineState, id: string): VdnOnlineState {
  const question = BANK.find((q) => q.id === id)
  if (!question) return state
  const at = state.game.index
  const swap = <T,>(list: readonly T[], value: T): T[] => list.map((item, i) => (i === at ? value : item))
  return {
    ...state,
    questions: swap(state.questions, question),
    game: { ...state.game, questionIds: swap(state.game.questionIds, question.id), questionMins: swap(state.game.questionMins, question.min) },
  }
}

/** Estimations écartées de la réponse, dans un ordre qui mélange la règle. */
function guess(state: VdnOnlineState, i: number): number {
  const { answer, min } = state.questions[state.game.index]
  const factor = i === 0 ? 1.01 : 0.35 + ((i * 7) % 16) * 0.12
  const digits = answer < 50 ? 100 : 1
  return Math.max(min, Math.round(answer * factor * digits) / digits)
}

/** Les `count` premiers présents répondent (les bots au tick, comme le serveur). */
function answer(state: VdnOnlineState, count: number, now: number): VdnOnlineState {
  let s = state
  s.players.slice(0, count).forEach((p, i) => {
    if (s.phase !== 'answering' || p.leftAt) return
    s = p.isBot ? act(s, '__service__', { type: 'bot' }, now) : act(s, p.id, { type: 'estimate', value: guess(s, i) }, now)
  })
  return s
}

const all = (state: VdnOnlineState, now: number) => {
  let s = answer(state, state.players.length, now)
  for (let i = 0; i < 16 && s.phase === 'answering'; i += 1) s = act(s, '__service__', { type: 'bot' }, now)
  return s
}

const next = (state: VdnOnlineState, now: number) =>
  act(state, state.players.find((p) => !p.isBot && !p.leftAt)?.id ?? 'u1', { type: 'continue' }, now + 7_000)

function finish(state: VdnOnlineState, now: number): VdnOnlineState {
  let s = state
  let clock = now
  for (let i = 0; i < 20 && s.phase !== 'finished'; i += 1) {
    s = s.phase === 'answering' ? all(s, clock) : next(s, clock)
    clock += 8_000
  }
  return s
}

export function build(): TvPreviewFixture[] {
  // Horloge en avance : la barre de temps reste pleine pendant la revue.
  const now = Date.now() + 60_000

  const t16 = table(14, 2, now, longest.id)
  const half16 = answer(t16.state, 7, now)
  const left16 = markVdnPlayerLeft(half16, 'u9', Date.now()) ?? half16
  const reveal16 = all(t16.state, now)
  const second16 = answer(withQuestion(next(reveal16, now), biggest.id), 4, now + 8_000)
  const revealLeft16 = all(left16, now)
  const end16 = finish(t16.state, now)

  const t10 = table(10, 0, now)
  const reveal10 = all(t10.state, now)

  const t5 = table(4, 1, now, biggest.id)
  const reveal5 = all(t5.state, now)

  const t2 = table(2, 0, now, shortest.id)
  const single2 = act(
    answer(t2.state, 1, now),
    '__service__',
    { type: 'advance', phaseKey: `answering#${t2.state.phaseSeq}` },
    t2.state.phaseEndsAt ?? now
  )
  const nobody2 = act(t2.state, '__service__', { type: 'advance', phaseKey: `answering#${t2.state.phaseSeq}` }, t2.state.phaseEndsAt ?? now)

  return [
    {
      id: 'question-16',
      label: 'Question, 16 joueurs (dont 2 bots), énoncé le plus long',
      steps: [
        step('personne n’a répondu', t16.state, t16.members),
        step('7 réponses', half16, t16.members),
        step('un joueur parti', left16, t16.members),
        step('2e question, scores posés', second16, t16.members),
      ],
    },
    { id: 'question-10', label: 'Question, 10 joueurs', steps: [step('4 réponses', answer(t10.state, 4, now), t10.members)] },
    {
      id: 'question-2',
      label: 'Question, 2 joueurs, énoncé le plus court',
      steps: [step('1 réponse', answer(t2.state, 1, now), t2.members)],
    },
    {
      id: 'reveal-16',
      label: 'Révélation, 16 joueurs',
      steps: [
        step('avant (→ : la règle se pose en direct)', half16, t16.members),
        step('énoncé et source les plus longs', reveal16, t16.members),
        step('un joueur parti', revealLeft16, t16.members),
      ],
    },
    {
      id: 'reveal-peu',
      label: 'Révélation, 10, 5 et 2 joueurs',
      steps: [
        step('10 joueurs', reveal10, t10.members),
        step('5 joueurs, réponse la plus grande', reveal5, t5.members),
        step('2 joueurs', all(t2.state, now), t2.members),
        step('une seule réponse', single2, t2.members),
        step('personne', nobody2, t2.members),
      ],
    },
    {
      id: 'fin',
      label: 'Fin de partie',
      steps: [
        step('16 joueurs, 4 votes de revanche', { ...end16, rematchVotes: ['u1', 'u2', 'u3', 'u7'] }, t16.members),
        step('5 joueurs, 2 votes', { ...finish(t5.state, now), rematchVotes: ['u1', 'u2'] }, t5.members),
        step('2 joueurs', finish(t2.state, now), t2.members),
      ],
    },
  ]
}
