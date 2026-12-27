"use client"

import { useCallback, useMemo, useState, type MutableRefObject, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { SoundButton, Thread } from '@/app/[locale]/games/rafale/components/bar'
import { useArenaBody } from '@/app/[locale]/games/rafale/components/use-arena-body'
import { useStillPage } from '@/app/[locale]/games/rafale/components/use-arena-input'
import { useRafaleText } from '@/app/[locale]/games/rafale/components/use-rafale-text'
import { VoiceDockButton } from '@/components/voice/VoiceDockButton'
import { useVoiceDockStatus } from '@/components/voice/voice-dock-store'
import { rafaleScoreBefore, type RafaleClientView } from '@/lib/rafale/online-view'
import type { PotatoPass } from '@/lib/rafale/potato-trip'
import type { RafaleMeasure } from '@/lib/rafale/solo'
import type { RafaleTableSeat } from '@/lib/rafale/table-seats'
import { TutorialReopenButton } from '../GameTutorialModal'
import { PotatoStage } from './potato-stage'
import { ReadyStage } from './ready-stage'
import { RevealStage } from './reveal-stage'
import { RoundStage } from './round-stage'
import type { StageProps } from './stage'
import '@/styles/rafale.css'

/** Une partie en ligne en cours : la même arène qu'en solo, posée sous la barre du site. */
export function RafaleTable({
  view,
  seats,
  userId,
  soft,
  played,
  serverNow,
  error,
  onMeasure,
  onPass,
  onRules,
}: {
  view: RafaleClientView
  /** Dans l'ordre de la table. */
  seats: readonly RafaleTableSeat[]
  userId: string
  soft: boolean
  played: MutableRefObject<number>
  serverNow: () => number
  /** Le dernier envoi a échoué : ce qu'il faut en dire. */
  error: string | null
  onMeasure: (index: number, measure: RafaleMeasure, afterMs: number) => void
  onPass: (index: number, pass: PotatoPass) => void
  onRules: () => void
}) {
  const t = useTranslations('games.rafale')
  const text = useRafaleText({ atTable: true })
  const body = useArenaBody({ atTable: true })
  const { available: hasVoice } = useVoiceDockStatus()
  const [voice, setVoice] = useState('')
  useStillPage(body.root)

  // Un bot a pris sa place, ou il est arrivé en cours de partie : il regarde.
  const seated = view.players.some((p) => p.id === userId && !p.isBot && p.leftAt === null)
  const me = useMemo(() => (seated ? (seats.find((seat) => seat.id === userId) ?? null) : null), [seats, seated, userId])
  const others = useMemo(() => seats.filter((seat) => seat.id !== me?.id), [seats, me?.id])

  const { phase, index, potato, reveal } = view
  /** Manche dont les pions ont fini leur course : son total peut s'afficher. */
  const [arrived, setArrived] = useState(-1)
  const onArrived = useCallback(() => setArrived(index), [index])
  const score = !me ? 0 : reveal && arrived !== index ? rafaleScoreBefore(view, me.id) : (view.ranking.find((row) => row.playerId === me.id)?.score ?? 0)

  const stage: StageProps = { view, me, others, body, text, serverNow, say: setVoice }
  // Clé en toutes lettres : le numéro seul tomberait un jour sur celui de l'éclair, posé à côté.
  const key = `round-${index}`
  let content: ReactNode = null
  if (phase === 'ready') content = <ReadyStage {...stage} />
  else if (phase === 'reveal' && reveal) {
    content = <RevealStage key={key} {...stage} reveal={reveal} soft={soft} arrived={arrived === index} onArrived={onArrived} />
  } else if (potato) content = <PotatoStage key={key} {...stage} potato={potato} onPass={onPass} />
  else if (phase === 'round') content = <RoundStage key={key} {...stage} played={played} onMeasure={onMeasure} />

  return (
    <section
      ref={body.root}
      aria-label={t('title')}
      className="rf-arena"
      data-table=""
      data-phase={phase === 'ready' ? 'gather' : phase === 'reveal' ? 'reveal' : undefined}
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="rf-bar">
        <SoundButton />
        <Thread points={score} index={phase === 'ready' ? null : index} total={view.total} />
        <div className="rf-tools">
          {hasVoice && <VoiceDockButton onPoster />}
          <TutorialReopenButton onClick={onRules} className="h-11 w-11 rounded-full border-coal bg-coal text-cream hover:bg-[#33221a]" />
        </div>
      </header>
      {content}
      <div ref={body.fx} className="rf-fx" aria-hidden />
      {body.flash > 0 && !body.calm && <div key={`flash-${body.flash}`} className="rf-flash" aria-hidden />}
      <p className="rf-error" role="alert">
        {error}
      </p>
      <p className="sr-only" role="status" aria-live="polite">
        {voice}
      </p>
    </section>
  )
}
