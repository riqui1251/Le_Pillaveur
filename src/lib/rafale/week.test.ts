import { describe, expect, it } from 'vitest'
import { rafaleWeekAt, rafaleWeekDate } from './week'

const at = (iso: string) => Date.parse(iso)
const iso = (ms: number) => new Date(ms).toISOString()

describe('rafaleWeekAt', () => {
  it('range un mercredi dans la semaine du jeudi précédent', () => {
    const week = rafaleWeekAt(at('2026-12-23T12:00:00Z'))
    expect(week.key).toBe('2026-12-17')
    expect(iso(week.startsAt)).toBe('2026-12-17T17:00:00.000Z')
    expect(iso(week.endsAt)).toBe('2026-12-24T17:00:00.000Z')
  })

  it("bascule le jeudi à 18 h précises, heure de Paris, l'hiver", () => {
    expect(rafaleWeekAt(at('2026-12-24T16:59:59.999Z')).key).toBe('2026-12-17')
    expect(rafaleWeekAt(at('2026-12-24T17:00:00Z')).key).toBe('2026-12-24')
  })

  it("bascule le jeudi à 18 h précises, heure de Paris, l'été", () => {
    expect(rafaleWeekAt(at('2026-07-02T15:59:59Z')).key).toBe('2026-06-25')
    expect(rafaleWeekAt(at('2026-07-02T16:00:00Z')).key).toBe('2026-07-02')
  })

  it("allonge ou raccourcit d'une heure la semaine d'un changement d'heure", () => {
    const autumn = rafaleWeekAt(at('2026-10-26T12:00:00Z'))
    expect([iso(autumn.startsAt), iso(autumn.endsAt)]).toEqual(['2026-10-22T16:00:00.000Z', '2026-10-29T17:00:00.000Z'])
    const spring = rafaleWeekAt(at('2027-03-29T12:00:00Z'))
    expect([iso(spring.startsAt), iso(spring.endsAt)]).toEqual(['2027-03-25T17:00:00.000Z', '2027-04-01T16:00:00.000Z'])
  })

  it("traverse le changement d'année et de mois", () => {
    expect(rafaleWeekAt(at('2027-01-03T10:00:00Z')).key).toBe('2026-12-31')
    expect(rafaleWeekAt(at('2027-03-01T10:00:00Z')).key).toBe('2027-02-25')
  })

  it('enchaîne les semaines sans trou ni recouvrement pendant deux ans', () => {
    let now = at('2026-01-01T17:00:00Z')
    for (let i = 0; i < 104; i += 1) {
      const week = rafaleWeekAt(now)
      expect(week.startsAt).toBe(now)
      expect(rafaleWeekAt(week.endsAt - 1).key).toBe(week.key)
      expect(rafaleWeekDate(week.key)?.getUTCDay()).toBe(4)
      now = week.endsAt
    }
  })
})

describe('rafaleWeekDate', () => {
  it("n'accepte que la date d'un jeudi", () => {
    expect(rafaleWeekDate('2026-12-17')?.toISOString()).toBe('2026-12-17T12:00:00.000Z')
    for (const key of ['2026-12-18', '2026-13-01', '2026-02-30', '17/12/2026', '', '2026-12-17 ']) {
      expect(rafaleWeekDate(key)).toBeNull()
    }
  })
})
