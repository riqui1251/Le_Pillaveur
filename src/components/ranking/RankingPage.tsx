import type { ReactNode } from 'react'
import { BistroCard } from '@/components/ui/BistroCard'
import cupBack from './art/cup-back.svg'
import cupFront from './art/cup-front.svg'

/** La page Classement : une carte de bistrot, la coupe en tête. */
export function RankingPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-3.5 pb-16 pt-3.5 sm:px-6 sm:pt-6">
      <BistroCard className="px-[18px] pb-9 pt-3 sm:px-10 sm:pb-12 sm:pt-6">
        <span aria-hidden className="relative mx-auto block h-[120px] w-[120px] sm:h-[150px] sm:w-[150px]">
          {/* eslint-disable-next-line @next/next/no-img-element -- dessin SVG du dépôt, rien à optimiser */}
          <img src={(cupBack as { src: string }).src} alt="" className="absolute inset-0 h-full w-full" />
          {/* eslint-disable-next-line @next/next/no-img-element -- idem */}
          <img src={(cupFront as { src: string }).src} alt="" className="absolute inset-0 h-full w-full" />
        </span>
        <h1 className="mt-1 text-balance text-center font-poster text-[clamp(3rem,17vw,4.125rem)] leading-[0.86] tracking-[-0.02em] sm:text-[84px]">
          {title}
        </h1>
        {children}
      </BistroCard>
    </main>
  )
}
