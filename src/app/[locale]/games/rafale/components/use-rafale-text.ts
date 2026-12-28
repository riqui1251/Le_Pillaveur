"use client"

import { useMemo } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import type { RafaleLabel, RafaleNote } from '@/lib/rafale/engine'
import type { RafaleMiniId } from '@/lib/rafale/mini'
import { RAFALE_ROUND_POINTS, type RafaleRoundId } from '@/lib/rafale/rounds'
import { RAFALE_PENALTY, rafaleHundredths } from '@/lib/rafale/solo'

/** Manches dont la consigne change à plusieurs téléphones : d'autres adversaires, ou chacun son ballon. */
const TABLE_SUBS: ReadonlySet<RafaleRoundId> = new Set(['ballon', 'coups'])

/** Une croix par faute ; au-delà de trois, on a compris. */
const crosses = (misses = 0) => (misses > 0 ? `\u00a0${'✗'.repeat(Math.min(misses, 3))}` : '')

const lost = (times: number) => Math.min(RAFALE_ROUND_POINTS, times * RAFALE_PENALTY)

/** Des données du moteur aux phrases du joueur, dans sa langue. */
export function useRafaleText({ atTable = false }: { atTable?: boolean } = {}) {
  const t = useTranslations('games.rafale')
  const locale = useLocale()

  return useMemo(() => {
    const seconds = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    const tenths = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
    // Absent de Safari avant 14.1 et des vieilles télés : des virgules suffisent.
    const list = 'ListFormat' in Intl ? new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }) : null
    const names = (all: readonly string[]) => list?.format(all) ?? all.join(', ')
    // Espace insécable : « 0,31 » et son « s » ne se quittent pas en fin de ligne.
    const time = (ms: number) => `${seconds.format(rafaleHundredths(ms) / 100)}\u00a0s`

    return {
      time,
      clock: (ms: number) => tenths.format(ms / 1000),
      names,

      label(label: RafaleLabel): string {
        switch (label.t) {
          case 'seconds':
            return time(label.ms) + crosses(label.misses)
          case 'count':
            return String(label.n)
          case 'of': {
            // « 10 sur 15 ✗✗✗ » déborderait de sa case, au téléphone comme à la télé.
            const short = label.misses !== undefined && label.goal > 9
            return (short ? `${label.n}/${label.goal}` : t('labels.of', { count: label.n, goal: label.goal })) + crosses(label.misses)
          }
          case 'cm':
            return t('labels.cm', { n: label.n })
          case 'percent':
            return t('labels.percent', { n: label.n })
          case 'offset':
            return t('labels.percent', { n: `${label.n > 0 ? '+' : '−'}${Math.abs(label.n)}` })
          default:
            return t(`labels.${label.t}`)
        }
      },

      /** Carte de consigne d'une manche : un titre qui se lit d'un coup, une ligne qui dit quoi faire. */
      brief({ id, seconds }: { id: RafaleRoundId; seconds?: number | null }): { title: string; sub: string } {
        return {
          title: id === 'pile' ? t('rounds.pile.title', { seconds: seconds ?? 0 }) : t(`rounds.${id}.title`),
          sub: t(atTable && TABLE_SUBS.has(id) ? `rounds.${id}.subTable` : `rounds.${id}.sub`),
        }
      },

      /** Un mot écrit ou dit dans la scène d'une manche dessinée. */
      scene: (id: RafaleMiniId, key: string, values?: Record<string, number>): string => t(`rounds.${id}.scene.${key}`, values),

      /** La ligne sous les points : pourquoi ce score. `bots` : leurs noms, dans l'ordre des places 1 à 3. */
      note(note: RafaleNote, bots: readonly string[]): string {
        switch (note.t) {
          case 'counted':
            return t('verdict.counted', { count: note.n })
          case 'beaten':
            return t('verdict.beaten', {
              names: names(note.seats.map((seat) => bots[seat - 1])),
              count: note.seats.length,
              lost: lost(note.seats.length),
            })
          case 'early':
            return t('verdict.early', { count: note.n, lost: lost(note.n) })
          case 'hold':
            return t('verdict.hold', { time: time(note.ms) })
          case 'share':
            return t('verdict.share', { count: note.n, limit: note.limit })
          case 'word':
            return t(`rounds.${note.id}.words.${note.word}`, {
              n: note.n ?? 0,
              total: note.total ?? 0,
              more: note.more ?? 0,
              time: time(note.ms ?? 0),
            })
          default:
            return t(`verdict.${note.t}`)
        }
      },
    }
  }, [t, locale, atTable])
}

export type RafaleText = ReturnType<typeof useRafaleText>
