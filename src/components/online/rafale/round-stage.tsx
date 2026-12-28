"use client"

import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react'
import { useTranslations } from 'next-intl'
import { PlayerSeat } from '@/app/[locale]/games/rafale/components/bench'
import { extrasFor } from '@/app/[locale]/games/rafale/components/mini/cast'
import { MiniStage } from '@/app/[locale]/games/rafale/components/mini/mini-stage'
import { Plan, Scene } from '@/app/[locale]/games/rafale/components/scene'
import { useArenaInput } from '@/app/[locale]/games/rafale/components/use-arena-input'
import { useRafaleEngine } from '@/app/[locale]/games/rafale/components/use-rafale-engine'
import { PAWN_STYLES } from '@/lib/pawns/catalog'
import { rafaleSeatView } from '@/lib/rafale/display'
import { openRafaleRound, type RafaleState } from '@/lib/rafale/engine'
import { isMiniPlan } from '@/lib/rafale/mini'
import { rafaleStartDelay } from '@/lib/rafale/online-clock'
import { RAFALE_ROUND_POINTS, type RafaleTablePlan } from '@/lib/rafale/rounds'
import type { RafaleMeasure } from '@/lib/rafale/solo'
import type { RafaleTableSeat } from '@/lib/rafale/table-seats'
import { rafaleSettleMs } from '@/lib/rafale/timing'
import { Crowd, finished } from './crowd'
import type { StageProps } from './stage'

/** Les résultats tombent le plus souvent aussitôt : l'écran d'attente ne s'affiche que s'ils tardent. */
const WAITING_AFTER_MS = 450

/** Les mini-jeux où les figurants sont les amis de la table : ailleurs, leurs yeux doivent se lire. */
const WITH_FRIENDS: ReadonlySet<RafaleTablePlan['id']> = new Set(['taupes', 'couloir', 'karaoke', 'chenille', 'chaises', 'pailles', 'tartes', 'traverse'])

type RoundProps = StageProps & {
  /** Dernière manche jouée sur ce téléphone : si la salle se recharge, elle ne se rejoue pas. */
  played: MutableRefObject<number>
  /** `afterMs` : le temps que le joueur voie son résultat. */
  onMeasure: (index: number, measure: RafaleMeasure, afterMs: number) => void
}

/** Une manche où toute la table joue en même temps, chacun sur son téléphone. */
export function RoundStage(props: RoundProps) {
  const { view, me, serverNow, played } = props
  const { plan, index } = view
  const [delay] = useState(() =>
    me && !me.done && plan && played.current < index ? rafaleStartDelay(view, plan, serverNow()) : null
  )
  return me && plan && delay !== null ? <LiveRound {...props} me={me} plan={plan} delay={delay} /> : <Bystander {...props} />
}

function LiveRound({
  view: { index },
  me,
  others,
  body,
  text,
  say,
  plan,
  delay,
  played,
  onMeasure,
}: RoundProps & { me: RafaleTableSeat; plan: RafaleTablePlan; delay: number }) {
  const t = useTranslations('games.rafale')
  const { root, register, hop } = body
  const [waiting, setWaiting] = useState(false)
  const [companions] = useState(() => {
    const present = others.filter(({ away }) => !away).map(({ look }) => look)
    const friends = WITH_FRIENDS.has(plan.id) ? present.filter(({ shape }) => shape !== me.look.shape) : []
    const extras = extrasFor([me.look, ...friends], PAWN_STYLES.length).map((extra, i) => ({ ...extra, style: PAWN_STYLES[i] }))
    return [...friends, ...extras].slice(0, PAWN_STYLES.length)
  })
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const onOver = useCallback(
    ({ result }: RafaleState) => {
      if (!result) return
      const seenMs = rafaleSettleMs(result.id)
      onMeasure(index, result.measure, seenMs)
      timer.current = window.setTimeout(() => setWaiting(true), seenMs + WAITING_AFTER_MS)
    },
    [index, onMeasure]
  )
  const { state, press, onPoke, onFinish } = useRafaleEngine({
    open: () => openRafaleRound({ plan, index, playAt: performance.now() + delay }),
    until: 'settle',
    body,
    onOver,
  })
  const { onPress, onAssistedPress } = useArenaInput(root, press)

  const { phase, result } = state
  useEffect(() => {
    if (phase === 'play') played.current = index
    if (phase === 'settle' && result?.seats[0].tone === 'top') hop(0, 1.3)
  }, [phase, result, played, index, hop])

  const { title, sub } = text.brief(plan)
  const points = result && t('solo.points', { points: result.points })
  useEffect(() => say(points ?? `${title}. ${sub}`), [say, points, title, sub])

  if (isMiniPlan(plan) && !waiting) {
    return <MiniStage state={state} plan={plan} seat={me} companions={companions} text={text} body={body} atTable onFinish={onFinish} />
  }
  const { label, ...mine } = rafaleSeatView(state, 0)
  return (
    <>
      {waiting && <Crowd seats={others} mark={finished} register={register} />}
      {waiting && result ? (
        <div className="rf-scene">
          <Plan instant>
            <div className="rf-score">
              <b>{result.points}</b>
              <span>{t('solo.outOf', { max: RAFALE_ROUND_POINTS })}</span>
            </div>
            <p className="rf-why">{t('online.waiting')}</p>
          </Plan>
        </div>
      ) : (
        <Scene state={state} seats={[me]} text={text} onPoke={onPoke} />
      )}
      <div className="rf-bench" data-row="player">
        <PlayerSeat
          seat={me}
          index={0}
          bubble={label ? text.label(label) : null}
          {...mine}
          register={register}
          label={t('arena.mySeat')}
          onPress={onPress}
          onAssistedPress={onAssistedPress}
        />
      </div>
    </>
  )
}

/** Un spectateur, un téléphone arrivé trop tard pour cette manche, ou qui a déjà envoyé la sienne. */
function Bystander({ view: { roundId, seconds }, me, others, body, text, say }: StageProps) {
  const t = useTranslations('games.rafale')
  const line = t(!me ? 'online.watching' : me.done ? 'online.waiting' : 'online.late')
  const { title } = text.brief({ id: roundId ?? 'coups', seconds })
  useEffect(() => say(line), [say, line])
  return (
    <>
      <Crowd seats={others} mark={finished} register={body.register} />
      <div className="rf-scene">
        <Plan>
          <p className="rf-cue">{title}</p>
          <p className="rf-why">{line}</p>
        </Plan>
      </div>
      {me && (
        <div className="rf-bench" data-row="player">
          <PlayerSeat
            seat={me}
            index={0}
            bubble={null}
            tone="neutral"
            down={false}
            glow={false}
            ok={me.done}
            register={body.register}
            label={t('arena.mySeat')}
            onPress={() => body.sink(0)}
            onAssistedPress={() => {}}
          />
        </div>
      )}
    </>
  )
}
