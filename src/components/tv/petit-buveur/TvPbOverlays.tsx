"use client"

import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { Shield } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { LastInteraction } from '@/lib/petit-buveur/engine'
import { interactionDrinks, outcomeText, type SpectacleLabels } from '@/components/petit-buveur/InteractionSpectacle'
import { drinkIcon } from '@/components/petit-buveur/drink-feedback'
import type { TvPbPlayer } from './model'
import type { PbTexts } from './online-view'
import { TvPbBlankDie, TvPbDie, TvPbPawn } from './TvPbScreen'

/**
 * Superpositions plein écran de l'écran TV : le dé du joueur qui lance et le
 * spectacle des tirages. Mêmes étapes que sur les téléphones, en grand, sans
 * son ni flou d'arrière-plan (processeurs de télé). Sous
 * prefers-reduced-motion, la durée ne change pas (les téléphones gardent la
 * leur) : seules les animations tombent, et le tirage reste caché jusqu'au
 * résultat.
 */

export function TvPbDiceOverlay({
  phase,
  value,
  player,
  texts,
}: {
  phase: 'rolling' | 'result' | null
  value: number
  player: TvPbPlayer | null
  texts: PbTexts
}) {
  const reduced = useReducedMotion()
  const [spinFace, setSpinFace] = useState(1)
  const rolling = phase === 'rolling'
  useEffect(() => {
    if (!rolling || reduced) return
    const timer = setInterval(() => setSpinFace((f) => 1 + ((f + 1 + Math.floor(Math.random() * 4)) % 6)), 85)
    return () => clearInterval(timer)
  }, [rolling, reduced])

  return (
    <AnimatePresence>
      {phase && (
        <motion.div
          key="tv-pb-dice"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduced ? 0 : 0.15 }}
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-coal/80 text-cream"
        >
          <div className="flex flex-col items-center gap-8">
            {player && <OverlayPlayer player={player} active />}
            {phase === 'rolling' ? (
              reduced ? (
                <TvPbBlankDie sizeRem={13} />
              ) : (
                <motion.div
                  animate={{ rotate: [0, -14, 10, -8, 12, 0], y: ['0rem', '-0.75rem', '0rem', '-0.4rem', '0rem'] }}
                  transition={{ duration: 0.55, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <TvPbDie value={spinFace} sizeRem={13} />
                </motion.div>
              )
            ) : (
              <motion.div
                key="result"
                initial={reduced ? { scale: 1 } : { scale: 1.35, rotate: -8 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 16 }}
              >
                <TvPbDie value={value} accent sizeRem={13} />
              </motion.div>
            )}
            <p className="font-poster text-[4rem] leading-none text-gold">
              {phase !== 'result' ? '\u00a0' : player ? texts.t('diceOverlay.result', { name: player.name, value }) : value}
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Celui qui joue, en tête d'une superposition : son pion et son nom. */
function OverlayPlayer({ player, active = false }: { player: TvPbPlayer; active?: boolean }) {
  return (
    <div className="flex max-w-[60rem] items-center gap-5">
      <TvPbPawn player={player} size={5} active={active} />
      <span className="min-w-0 truncate py-[0.08em] font-poster text-[4rem] leading-none">{player.name}</span>
    </div>
  )
}

const WHEEL_SEGMENTS = 15
const isSafeSegment = (i: number) => (i + 1) % 3 === 0

function TvWheel({
  segment,
  reduced,
  showOutcome,
  soft,
  labels,
}: {
  segment: number
  reduced: boolean
  showOutcome: boolean
  soft: boolean
  labels: SpectacleLabels
}) {
  const drinkGlyph = drinkIcon(soft ? 'soft' : 'alcool')
  const segAngle = 360 / WHEEL_SEGMENTS
  const finalRotation = 360 * 5 - (segment * segAngle + segAngle / 2)
  // Sans animation, la roue ne doit pas se poser sur son segment avant la fin du suspense : flèche entre deux segments.
  const stillRotation = showOutcome ? finalRotation % 360 : 0
  const gradient = useMemo(() => {
    const stops = Array.from({ length: WHEEL_SEGMENTS }, (_, i) => {
      const color = isSafeSegment(i) ? '#047857' : i % 2 === 0 ? 'rgb(var(--suit-red-rgb))' : '#961f2b'
      return `${color} ${i * segAngle}deg ${(i + 1) * segAngle}deg`
    })
    return `conic-gradient(${stops.join(', ')})`
  }, [segAngle])
  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative">
        <svg aria-hidden viewBox="0 0 28 28" className="absolute -top-6 left-1/2 z-10 h-14 w-14 -translate-x-1/2">
          <polygon points="4,4 24,4 14,22" strokeWidth={2.4} strokeLinejoin="round" style={{ fill: 'var(--gold)', stroke: 'var(--coal)' }} />
        </svg>
        <motion.div
          initial={{ rotate: 0 }}
          animate={{ rotate: reduced ? stillRotation : finalRotation }}
          transition={reduced ? { duration: 0 } : { duration: 4.5, ease: [0.12, 0.68, 0.16, 1] }}
          className="relative h-[22rem] w-[22rem] rounded-full border-[0.25rem] border-coal"
          style={{ backgroundImage: gradient, backgroundColor: 'rgb(var(--cream-rgb))' }}
        >
          {Array.from({ length: WHEEL_SEGMENTS }).map((_, i) => (
            <span
              key={i}
              aria-hidden
              className="absolute left-1/2 top-1/2 flex text-3xl leading-none text-cream"
              style={{ transform: `translate(-50%, -50%) rotate(${(i + 0.5) * segAngle}deg) translateY(-8.5rem)` }}
            >
              {isSafeSegment(i) ? <Shield className="h-8 w-8" strokeWidth={2.6} /> : drinkGlyph}
            </span>
          ))}
          <span className="absolute left-1/2 top-1/2 h-16 w-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-[0.25rem] border-coal bg-gold" />
        </motion.div>
      </div>
      <div className="flex items-center gap-8 rounded-full border-[0.1875rem] border-coal bg-carton px-6 py-1.5 text-2xl font-bold text-coal">
        <span className="flex items-center gap-2">
          <Shield aria-hidden className="h-6 w-6 text-emerald-700" strokeWidth={2.6} /> {labels.wheelLegendSafe}
        </span>
        <span className="flex items-center gap-2">
          <span aria-hidden className="h-5 w-5 rounded-full bg-suit-red" /> <span aria-hidden>{drinkGlyph}</span> {labels.wheelLegendDrink}
        </span>
      </div>
    </div>
  )
}

function TvCoin({
  flip,
  labels,
  reduced,
  showOutcome,
}: {
  flip: 'pile' | 'face'
  labels: SpectacleLabels
  reduced: boolean
  showOutcome: boolean
}) {
  // Nombre PAIR de demi-tours : à sept, elle montrait le côté opposé au résultat annoncé.
  const finalRotation = 8 * 180 + (flip === 'face' ? 180 : 0)
  const side = 'flex items-center justify-center rounded-full border-[0.25rem] border-coal font-poster text-coal'
  const rim = <span aria-hidden className="absolute inset-[7%] rounded-full border-[0.1875rem] border-dashed border-coal/60" />
  if (reduced && !showOutcome) return <div className={cn(side, 'relative h-64 w-64 bg-gold text-[7rem]')}>{rim}?</div>
  return (
    <div style={{ perspective: '40rem' }}>
      <motion.div
        initial={{ rotateX: 0 }}
        animate={{ rotateX: reduced ? finalRotation % 360 : finalRotation }}
        transition={reduced ? { duration: 0 } : { duration: 1.8, ease: [0.2, 0.7, 0.3, 1] }}
        className="relative h-64 w-64 text-[4rem]"
        style={{ transformStyle: 'preserve-3d' }}
      >
        <div className={cn(side, 'absolute inset-0 bg-gold')} style={{ backfaceVisibility: 'hidden' }}>
          {rim}
          {labels.pile}
        </div>
        <div className={cn(side, 'absolute inset-0 bg-gold-strong')} style={{ backfaceVisibility: 'hidden', transform: 'rotateX(180deg)' }}>
          {rim}
          {labels.face}
        </div>
      </motion.div>
    </div>
  )
}

function TvShameDie({ value, settled, reduced }: { value: number; settled: boolean; reduced: boolean }) {
  const [face, setFace] = useState(1)
  useEffect(() => {
    if (settled || reduced) return
    const spin = setInterval(() => setFace((f) => 1 + ((f + 2) % 6)), 90)
    return () => clearInterval(spin)
  }, [settled, reduced])
  if (reduced) return settled ? <TvPbDie value={value} accent sizeRem={13} /> : <TvPbBlankDie sizeRem={13} />
  return (
    <motion.div
      animate={settled ? { scale: 1 } : { rotate: [0, -10, 8, 0] }}
      transition={settled ? { type: 'spring', stiffness: 300, damping: 15 } : { duration: 0.5, repeat: Infinity }}
    >
      <TvPbDie value={settled ? value : face} accent={settled} sizeRem={13} />
    </motion.div>
  )
}

export function TvPbSpectacle({
  interaction,
  showOutcome,
  actorFrom,
  players,
  texts,
}: {
  interaction: LastInteraction | null
  showOutcome: boolean
  actorFrom: number | undefined
  players: TvPbPlayer[]
  texts: PbTexts
}) {
  const reduced = useReducedMotion() ?? false
  const labels: SpectacleLabels = {
    wheelSafe: texts.t('online.spectacle.wheelSafe'),
    wheelDrinks: texts.t.raw('online.spectacle.wheelDrinks') as string,
    wheelLegendSafe: texts.t('online.spectacle.wheelLegendSafe'),
    wheelLegendDrink: texts.t('online.spectacle.wheelLegendDrink'),
    pfWin: texts.t('online.spectacle.pfWin'),
    pfLose: texts.t.raw('online.spectacle.pfLose') as string,
    pile: texts.t('online.spectacle.pile'),
    face: texts.t('online.spectacle.face'),
    deHonteSafe: texts.t('online.spectacle.deHonteSafe'),
    deHonteDrink: texts.t('online.spectacle.deHonteDrink'),
    deHonteForward: texts.t('online.spectacle.deHonteForward'),
    deHonteBack: texts.t('online.spectacle.deHonteBack'),
    deHonteCannotBack: texts.t('online.spectacle.deHonteCannotBack'),
  }
  const actor = interaction ? players.find((p) => p.id === interaction.actorId) ?? null : null
  const targetName =
    interaction?.kind === 'pile-face' ? players.find((p) => p.id === interaction.targetId)?.name ?? '' : ''

  return (
    <AnimatePresence>
      {interaction && (
        <motion.div
          key="tv-pb-spectacle"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-coal/80 text-cream"
        >
          <div className="flex flex-col items-center gap-6 px-8">
            <div className="flex flex-col items-center gap-2">
              <p className="font-poster text-[4.5rem] leading-none text-gold">{texts.t(`caseTypes.${interaction.kind}`)}</p>
              {actor && <OverlayPlayer player={actor} />}
            </div>
            {(interaction.kind === 'roue' || interaction.kind === 'roue-defis') && (
              <TvWheel
                segment={interaction.kind === 'roue' ? interaction.segment : interaction.drinks > 0 ? 1 : 2}
                reduced={reduced}
                showOutcome={showOutcome}
                soft={texts.soft}
                labels={labels}
              />
            )}
            {interaction.kind === 'pile-face' && (
              <TvCoin flip={interaction.flip} labels={labels} reduced={reduced} showOutcome={showOutcome} />
            )}
            {interaction.kind === 'de-honte' && (
              <TvShameDie value={interaction.value} settled={showOutcome} reduced={reduced} />
            )}
            <p
              className={cn(
                'rounded-[1.25rem] border-[0.1875rem] border-coal px-8 py-3 text-center font-poster text-[3.5rem] leading-none text-cream',
                interactionDrinks(interaction) > 0 ? 'bg-suit-red' : 'bg-emerald-600',
                !showOutcome && 'invisible'
              )}
            >
              {showOutcome ? outcomeText(interaction, labels, targetName, actorFrom) : '\u00a0'}
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
