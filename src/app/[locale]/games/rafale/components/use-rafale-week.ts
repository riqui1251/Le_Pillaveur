"use client"

import { useMemo } from 'react'
import { useLocale } from 'next-intl'
import { useDeadline } from '@/hooks/useDeadline'
import { rafaleWeekAt, rafaleWeekDate, type RafaleWeek } from '@/lib/rafale/week'
import { rafaleWeekOrder, type RafaleRoundId } from '@/lib/rafale/rounds'

/** La série en cours, relue au moment où elle change (jeudi, 18 h à Paris). */
export function useRafaleWeek(): { week: RafaleWeek; order: RafaleRoundId[] } {
  const week = rafaleWeekAt(Date.now())
  useDeadline(week.endsAt)
  const order = useMemo(() => rafaleWeekOrder(week.key), [week.key])
  return { week, order }
}

/** Dates de la série dans la langue du joueur ; l'heure du changement est donnée à SON horloge. */
export function useRafaleDates() {
  const locale = useLocale()
  return useMemo(() => {
    const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone: 'UTC' })
    const change = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' })
    const hour = new Intl.DateTimeFormat(locale, { timeStyle: 'short' })
    return {
      /** Jour où la série a commencé : « 17 décembre ». */
      series: (key: string) => day.format(rafaleWeekDate(key) ?? new Date()),
      changeDay: (at: number) => change.format(at),
      changeHour: (at: number) => hour.format(at),
    }
  }, [locale])
}
