import { phaseKey } from '@/lib/online/phase-clock'
import { createRng } from '@/lib/petit-buveur/rng'
import { applyRafaleRoomAction, buildRafaleOnlineState, toRafaleClientView, type RafaleOnlineState, type RafaleRoomActionInput } from '@/lib/rafale/server-adapter'
import type { RafaleRoundId } from '@/lib/rafale/rounds'
import { rafaleBotMeasure } from '@/lib/rafale/table-rounds'
import { onlineRoom, previewMembers, type PreviewMember, type TvPreviewFixture, type TvPreviewStep } from '../fixture-kit'

const PACES = ['fast', 'medium', 'slow'] as const

/** Un ordre fixe : l'aperçu montre toujours une manche dessinée, une manche au pion, et la patate. */
const ORDER: RafaleRoundId[] = ['pression', 'toc', 'coups', 'rond', 'patate', 'club', 'compte', 'cacahuetes']

/** Une partie entière jouée par le vrai moteur, état après état. */
function playThrough(members: readonly PreviewMember[], seed: string): RafaleOnlineState[] {
  let now = Date.now()
  const opened = buildRafaleOnlineState(
    members.map((m) => ({ userId: m.userId, user: { displayName: m.displayName } })),
    { seed, now }
  )
  let state: RafaleOnlineState = { ...opened, order: ORDER }
  const frames = [state]
  const rng = createRng(`${seed}:joueurs`)
  const send = (userId: string, input: RafaleRoomActionInput) => {
    const result = applyRafaleRoomAction(state, userId, input, now)
    if (!result.ok) throw new Error(`${input.type} : ${result.error}`)
    state = result.state
    frames.push(state)
  }
  while (state.phase !== 'finished') {
    const { index, relay } = state
    if (state.phase === 'round' && relay?.holder) {
      const { hand } = toRafaleClientView(state, relay.holder).potato ?? {}
      const ms = Math.min(hand?.leftMs ?? 0, rng.int(280, 580))
      send(relay.holder, { type: 'pass', index, seq: relay.seq, ms, boom: ms === hand?.leftMs })
    } else if (state.phase === 'round' && !relay) {
      for (const [i, { userId }] of members.entries()) {
        const { plan } = toRafaleClientView(state, userId)
        if (plan) send(userId, { type: 'measure', index, measure: rafaleBotMeasure(plan, PACES[i % PACES.length], rng) })
      }
    } else {
      now = state.phaseEndsAt ?? now
      send('__service__', { type: 'advance', phaseKey: phaseKey(state) })
    }
  }
  return frames
}

/** À l'heure de l'aperçu : la course et la patate se rejouent à chaque étape affichée. */
function live(state: RafaleOnlineState): RafaleOnlineState {
  const now = Date.now()
  const inMs = state.phase === 'ready' ? 9_000 : 600_000
  return { ...state, at: now, playAt: state.playAt === null ? null : now, phaseEndsAt: state.phaseEndsAt === null ? null : now + inMs }
}

function table(count: number, seed: string): TvPreviewFixture {
  const members = previewMembers(count)
  const frames = playThrough(members, seed)
  const step = (label: string, find: (s: RafaleOnlineState) => boolean, patch: Partial<RafaleOnlineState> = {}): TvPreviewStep => {
    const state = frames.find(find)
    if (!state) throw new Error(`Aucun état « ${label} »`)
    return { label, room: onlineRoom('rafale', live({ ...state, ...patch }), { members }) }
  }
  const done = (s: RafaleOnlineState) => Object.keys(s.measures).length
  const inRelay = (s: RafaleOnlineState) => s.phase === 'round' && s.relay !== null
  const potatoAt = frames.findIndex(inRelay)
  const potatoIndex = frames[potatoAt]?.index
  const late = frames.filter((s) => s.phase === 'reveal' && s.index !== potatoIndex).at(-1)
  return {
    id: `table-${count}`,
    label: `La Rafale — ${count} joueurs`,
    steps: [
      step('prêts', (s) => s.phase === 'ready'),
      step('manche', (s) => s.phase === 'round' && !s.relay),
      step('la moitié a fini', (s) => done(s) === Math.ceil(count / 2)),
      step('révélation', (s) => s.phase === 'reveal'),
      step('un départ', (s) => s.phase === 'round' && !s.relay && s.index === 2, {
        players: frames[0].players.map((p, i) => (i === 1 ? { ...p, leftAt: Date.now() } : p)),
      }),
      step('patate, départ', inRelay),
      step('patate, en route', (s) => inRelay(s) && (s.relay?.seq ?? 0) >= 3),
      step('patate, explosion', (s) => inRelay(s) && s.relay?.boomed != null),
      step('patate, révélation', (s) => s.phase === 'reveal' && s.index === potatoIndex),
      step('dernière révélation', (s) => s === late),
      step('fin', (s) => s.phase === 'finished', { rematchVotes: members.slice(0, Math.ceil(count / 2)).map((m) => m.userId) }),
    ],
  }
}

export function build(): TvPreviewFixture[] {
  return [table(4, 'apercu-4'), table(12, 'apercu-12'), table(2, 'apercu-2'), table(7, 'apercu-7'), table(9, 'apercu-9')]
}
