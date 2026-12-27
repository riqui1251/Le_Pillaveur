"use client"

import { useTranslations } from 'next-intl'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { SOIREE_LENGTHS, SOIREE_LENGTH_ROUNDS, SOIREE_VIBES, type SoireeLength, type SoireeVibe } from '@/lib/soiree/program'
import { SoireeCta, SoireeHeading, StepHeader } from './soiree-ui'

export type AmbianceChoice = { vibe: SoireeVibe; soft: boolean; length: SoireeLength | 'carte' }

/** Chaque ambiance a sa couleur d'affiche et ses verres, du plus calme au plus arrosé. */
const VIBES: Record<SoireeVibe, { surface: string; glasses: number }> = {
  apero: { surface: 'bg-felt text-cream', glasses: 1 },
  monte: { surface: 'bg-gold text-coal', glasses: 2 },
  grosse: { surface: 'bg-suit-red text-cream', glasses: 3 },
}

const LENGTH_OPTIONS = [...SOIREE_LENGTHS, 'carte'] as const

/** Trois chopes : autant de pleines que l'ambiance fait trinquer. Cachées en Sans alcool. */
function Glasses({ count }: { count: number }) {
  return (
    <svg viewBox="0 0 84 34" aria-hidden className="drink-level h-9 w-[5.5rem] shrink-0">
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${i * 28} 0)`} stroke="#1a100b" strokeWidth={2.4} strokeLinejoin="round">
          <path d="M17.5 13.5h4.2a3.3 3.3 0 0 1 3.3 3.3v5.4a3.3 3.3 0 0 1-3.3 3.3h-4.9" fill="none" />
          <path d="M3 9h15.5l-1.4 22.5H4.4z" fill={i < count ? '#fcbb28' : '#fffaf0'} fillOpacity={i < count ? 1 : 0.45} />
          {i < count && <path d="M2 11.5a4 4 0 0 1 3.2-6.4 6 6 0 0 1 10.8.2 3.7 3.7 0 0 1 3.3 6.2z" fill="#fffaf0" />}
        </g>
      ))}
    </svg>
  )
}

/** L'ambiance choisit les jeux et leur ordre ; Sans alcool bascule aussi le site (useAmbianceMode). */
export function AmbianceStep({
  value,
  onChange,
  onDone,
}: {
  value: AmbianceChoice
  onChange: (next: AmbianceChoice) => void
  onDone: () => void
}) {
  const t = useTranslations('soiree.ambiance')

  return (
    <>
      <StepHeader eyebrow={t('eyebrow')} title={t('title')} lead={t('lead')} />

      <div className="space-y-2.5" role="group" aria-label={t('vibeLabel')}>
        {SOIREE_VIBES.map((vibe) => {
          const active = value.vibe === vibe
          return (
            <button
              key={vibe}
              type="button"
              aria-pressed={active}
              onClick={() => onChange({ ...value, vibe })}
              className={cn(
                'relative flex min-h-[5.5rem] w-full items-center gap-3 rounded-[18px] border-[2.5px] border-line px-4 py-3 text-left transition-colors',
                'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus',
                active ? VIBES[vibe].surface : 'bg-sheet text-ink hover:bg-gold/40'
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block font-poster text-[32px] leading-[0.95]">{t(`vibes.${vibe}.name`)}</span>
                <span className="mt-1 block text-pretty text-[15px] font-semibold leading-snug">{t(`vibes.${vibe}.pitch`)}</span>
              </span>
              <Glasses count={VIBES[vibe].glasses} />
              <span
                aria-hidden
                className={cn(
                  'absolute -right-2 -top-2.5 grid h-8 w-8 place-items-center rounded-full bg-coal text-cream transition-transform duration-200',
                  active ? 'scale-100' : 'scale-0'
                )}
              >
                <Check className="h-5 w-5" strokeWidth={4} />
              </span>
            </button>
          )
        })}
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={value.soft}
        onClick={() => onChange({ ...value, soft: !value.soft })}
        className="flex w-full items-center gap-4 rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-3 text-left focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-poster text-[27px] leading-none">{t('soft.title')}</span>
          <span className="mt-1 block text-[15px] font-medium leading-snug">{t('soft.text')}</span>
        </span>
        <span
          aria-hidden
          className={cn('relative h-8 w-14 shrink-0 rounded-full border-[2.5px] border-line transition-colors', value.soft ? 'bg-chip-blue' : 'bg-paper')}
        >
          <span
            className={cn(
              'absolute left-0.5 top-0.5 h-[23px] w-[23px] rounded-full border-2 border-coal bg-carton transition-transform duration-200',
              value.soft && 'translate-x-6'
            )}
          />
        </span>
      </button>

      <div className="space-y-3">
        <SoireeHeading>{t('lengthTitle')}</SoireeHeading>
        <div className="grid grid-cols-2 overflow-hidden rounded-[18px] border-[2.5px] border-line bg-line gap-[2.5px]" role="group" aria-label={t('lengthTitle')}>
          {LENGTH_OPTIONS.map((length) => {
            const active = value.length === length
            return (
              <button
                key={length}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ ...value, length })}
                className={cn(
                  'px-2 py-3 text-center transition-colors focus-visible:relative focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus',
                  active ? 'bg-gold text-coal' : 'bg-sheet text-ink hover:bg-[#ffeec2]'
                )}
              >
                <span className="block font-poster text-[25px] leading-none">{t(`lengths.${length}`)}</span>
                <span className="mt-1 block text-sm font-semibold">
                  {length === 'carte' ? t('carteHint') : t('rounds', { count: SOIREE_LENGTH_ROUNDS[length] })}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <SoireeCta>
        <Button variant="primary" size="page" className="w-full" onClick={onDone}>
          {value.length === 'carte' ? t('pick') : t('compose')}
        </Button>
      </SoireeCta>
    </>
  )
}
