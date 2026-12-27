"use client"

import { useTranslations } from 'next-intl'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { EspionLocationEntry } from '@/lib/espion/data'

/**
 * Grille de devinette de l'espion. Par défaut, un tap RAYE un lieu écarté
 * (et le dé-raye). En mode devinette (`guessing`), un tap SÉLECTIONNE le lieu
 * et l'essai — un seul par manche — part du bouton « Valider » de la barre du
 * bas, jamais de la grille : un doigt qui glisse sur le voisin ne coûte plus
 * la manche. Mode, sélection et ratures sont tenus par le parent (les ratures
 * sont remises à zéro à chaque manche et survivent à la fermeture du volet).
 */
export function LocationGuessGrid({
  locations,
  struck,
  onToggle,
  guessing,
  selectedId,
  onSelect,
  disabled,
}: {
  locations: readonly EspionLocationEntry[]
  struck: readonly string[]
  onToggle: (id: string) => void
  guessing: boolean
  selectedId: string | null
  onSelect: (id: string | null) => void
  disabled: boolean
}) {
  const t = useTranslations('games.espion.game')

  return (
    <div className="space-y-2.5 border-t-2 border-dashed border-line/40 pt-3">
      <p className="text-balance text-center font-poster text-[34px] leading-[0.95]">{t('guessWhich')}</p>
      <p className={cn('text-pretty text-center text-base leading-snug', guessing ? 'font-bold text-pop' : 'font-medium')}>
        {guessing ? t('guess.pickHint') : t('guess.strikeHint')}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {locations.map((loc) => {
          const out = struck.includes(loc.id)
          const chosen = guessing && selectedId === loc.id
          // Rayé en mode devinette : on ne devine pas un lieu qu'on a écarté.
          const locked = guessing && out
          return (
            <button
              key={loc.id}
              type="button"
              onClick={() => (guessing ? onSelect(chosen ? null : loc.id) : onToggle(loc.id))}
              disabled={disabled || locked}
              aria-pressed={guessing ? chosen : out}
              className={cn(
                'flex min-h-[3rem] items-center justify-center gap-1.5 rounded-xl border-2 border-line px-2 py-1.5 text-center text-base font-semibold leading-snug transition-colors',
                chosen ? 'bg-gold text-coal' : out ? 'border-dashed bg-transparent text-ink/75 line-through' : 'bg-sheet hover:bg-gold/40',
                locked && 'opacity-40',
                !locked && 'active:scale-95'
              )}
            >
              {chosen && (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-coal text-cream" aria-hidden>
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                </span>
              )}
              <span className="min-w-0 break-words">{loc.name}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
