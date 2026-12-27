"use client"

import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Eye, EyeOff, Ghost } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { PlayingCard, PlayingCardBack } from '@/components/ui/PlayingCard'
import { cn } from '@/lib/utils'

/**
 * MON MOT SECRET pendant la partie — une carte basse au lieu de la carte
 * pleine : la carte entière, figée en haut de chaque phase, repoussait le fil
 * d'indices et le vote sous la ligne de flottaison. La pleine carte reste à
 * l'échauffement (compte à rebours), où l'on mémorise.
 *
 * Retournable : face crème quand visible, dos rayé quand masquée (le mot
 * quitte alors le DOM — le voisin de canapé voit l'écran).
 */
export function ImposteurWordChip({
  word,
  eliminated,
  hidden,
  onHiddenChange,
}: {
  word: string
  eliminated: boolean
  hidden: boolean
  onHiddenChange: (hidden: boolean) => void
}) {
  const t = useTranslations('games.imposteur.game')
  const reducedMotion = useReducedMotion()
  const flip = {
    initial: { rotateY: reducedMotion ? 0 : 90, opacity: 0 },
    animate: { rotateY: 0, opacity: 1 },
    exit: { rotateY: reducedMotion ? 0 : 90, opacity: 0 },
    transition: { duration: reducedMotion ? 0 : 0.16 },
  }

  return (
    <div className="relative">
      <AnimatePresence mode="wait" initial={false}>
        {hidden ? (
          <motion.div key="word-back" {...flip}>
            <PlayingCardBack className="h-[5.25rem]" />
          </motion.div>
        ) : (
          <motion.div key="word-face" {...flip}>
            <PlayingCard corners={false} className="flex min-h-[5.25rem] items-center gap-3 py-2 pl-3 pr-16">
              {/* Le coin « K ♠ » de la carte, en grand : ceux de PlayingCard se perdent sur une carte basse. */}
              <span
                aria-hidden
                className="flex h-14 w-10 shrink-0 flex-col items-center justify-center rounded-lg border-2 border-coal font-poster text-[24px] leading-[0.95] text-coal"
              >
                <span>K</span>
                <span className="font-sans text-base leading-none">♠</span>
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-[15px] font-bold text-coal">
                  {eliminated && <Ghost aria-hidden className="h-4 w-4 shrink-0" />}
                  <span className="truncate">{eliminated ? t('eliminatedYou') : t('yourWord')}</span>
                </p>
                {/* Jamais tronqué : « contratto a tempo determinato » contre
                    « … indeterminato », la nuance est souvent en fin de mot.
                    Éliminé : le mot seul s'estompe, l'intitulé reste lisible. */}
                <p
                  className={cn(
                    'break-words py-0.5 font-poster text-coal',
                    word.length > 16 ? 'text-[28px] leading-[0.95]' : 'text-[38px] leading-[0.95]',
                    eliminated && 'opacity-70'
                  )}
                >
                  « {word} »
                </p>
              </div>
            </PlayingCard>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Un seul bouton, hors de la carte qui se retourne : au clavier, le
          focus reste dessus d'une bascule à l'autre. */}
      <button
        type="button"
        onClick={() => onHiddenChange(!hidden)}
        aria-label={hidden ? undefined : t('hideWord')}
        className={cn(
          'absolute inset-y-0 right-3 z-10 my-auto flex h-11 items-center rounded-xl border-2 border-coal bg-carton text-coal transition-colors hover:bg-gold',
          hidden ? 'gap-1.5 px-4 text-base font-bold' : 'w-11 justify-center'
        )}
      >
        {hidden ? (
          <>
            <Eye aria-hidden className="h-5 w-5" />
            {t('showWord')}
          </>
        ) : (
          <EyeOff aria-hidden className="h-5 w-5" />
        )}
      </button>
    </div>
  )
}
