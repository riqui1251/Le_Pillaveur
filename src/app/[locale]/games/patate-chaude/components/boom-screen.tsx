"use client"

import { useId, type RefObject } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import type { Player } from '@/lib/players'
import type { PcBoom } from '@/lib/patate-chaude/engine'
import { Button } from '@/components/ui/button'
import { PlayerCoaster } from '@/components/ui/PlayerCoaster'
import { BoomBurst } from './bomb'

const CHIP = 'rounded-full border-2 border-coal bg-carton px-3 py-1 text-coal'

type PcBoomScreenProps = {
  boom: PcBoom
  loser: Player | undefined
  /** Ce que prend le perdant, selon l'ambiance figée au lancement. */
  verdict: string
  /** « Manche 3/10 » : l'en-tête du jeu est caché sous le BOUM. */
  roundLabel: string
  lastRound: boolean
  /** Le temps que le BOUM se lise : un toucher lancé juste avant l'explosion ne l'enjambe pas. */
  locked: boolean
  onNext: () => void
  /** Partie illimitée seulement : « Terminer la partie ». */
  onFinish?: () => void
  /** Barre des gestes : la partie y rend le focus quand l'écran change. */
  actionsRef: RefObject<HTMLDivElement>
}

/**
 * BOUM plein écran, rouge carreau, comme celui du Chiffre Piégé : qui tenait la bombe, ce qu'il
 * prend, la mèche et les passes, puis « Manche suivante ». Le tableau des explosions suit, sur
 * l'écran d'avant l'allumage, et au classement. z-[45] : au-dessus de la Navbar, sous les
 * dialogues. `!mt-0` : rendu dans le conteneur `space-y-*` de games/layout.tsx, dont la marge le
 * décalerait et laisserait la Navbar visible et cliquable au-dessus.
 */
export function PcBoomScreen({
  boom,
  loser,
  verdict,
  roundLabel,
  lastRound,
  locked,
  onNext,
  onFinish,
  actionsRef,
}: PcBoomScreenProps) {
  const t = useTranslations('games.patate-chaude')
  const format = useFormatter()
  const reduceMotion = useReducedMotion()
  const titleId = useId()

  // Décor coupé à l'écran : les rayons débordent de tout téléphone, et overflow-y-auto
  // rendrait aussi l'axe x défilant. overflow-x-hidden en filet.
  return (
    <section
      aria-labelledby={titleId}
      className="fixed inset-0 z-[45] !mt-0 flex flex-col overflow-y-auto overflow-x-hidden bg-suit-red text-cream"
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <BoomBurst />
      </div>

      <motion.div
        initial={reduceMotion ? false : { opacity: 0 }}
        animate={reduceMotion ? undefined : { opacity: 1, x: [0, -10, 9, -6, 4, 0] }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        className="relative mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-5 px-5 py-8 text-center"
      >
        <motion.h2
          id={titleId}
          initial={reduceMotion ? false : { scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 360, damping: 14 }}
          className="whitespace-nowrap font-poster text-[clamp(6.5rem,38vw,13rem)] leading-[0.85] text-cream"
        >
          {t('boom.title')}
        </motion.h2>
        {loser && (
          <div className="flex max-w-full flex-col items-center gap-2">
            <PlayerCoaster player={loser} className="h-24 w-24 text-5xl" />
            <p className="max-w-full text-balance break-words font-poster text-[38px] leading-none">
              {t('boom.holder', { name: loser.name })}
            </p>
          </div>
        )}
        <p className="w-full text-balance rounded-[22px] border-[3px] border-coal bg-carton px-4 py-4 font-poster text-[46px] leading-[0.95] text-coal">
          {verdict}
        </p>
        <ul className="flex flex-wrap justify-center gap-2 text-[15px] font-semibold">
          <li className={CHIP}>
            {t('boom.fuse')}{' '}
            <b className="tabular-nums">{t('boom.fuseValue', { seconds: Math.round(boom.fuseMs / 1000) })}</b>
          </li>
          <li className={CHIP}>
            {t('boom.passes')} <b className="tabular-nums">{format.number(boom.passes)}</b>
          </li>
          <li className={CHIP}>{roundLabel}</li>
        </ul>
      </motion.div>

      <div className="relative border-t-[2.5px] border-coal bg-sheet px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pt-3 text-ink">
        <div ref={actionsRef} className="mx-auto flex w-full max-w-lg flex-col gap-2">
          <Button
            data-autofocus
            variant="primary"
            size="page"
            className="w-full whitespace-normal"
            disabled={locked}
            onClick={onNext}
          >
            {lastRound ? t('boom.seeRanking') : t('boom.next')}
          </Button>
          {onFinish && (
            <Button variant="quiet" size="game" className="w-full" disabled={locked} onClick={onFinish}>
              {t('boom.finish')}
            </Button>
          )}
        </div>
      </div>
    </section>
  )
}
