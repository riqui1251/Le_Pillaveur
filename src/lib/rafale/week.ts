/**
 * Semaine de « La Rafale du jeudi » : du jeudi 18 h au jeudi suivant 18 h, heure de Paris.
 *
 * Partagé par le téléphone et le serveur, sans dépendance serveur : l'ordre des manches se déduit
 * de la clé de la semaine, et la page doit pouvoir l'annoncer hors ligne. Une fois en ligne, la
 * semaine du serveur l'emporte (l'horloge de l'appareil peut être fausse).
 */

const TIME_ZONE = 'Europe/Paris'
const SWITCH_HOUR = 18
const THURSDAY = 4

export type RafaleWeek = {
  /** Date du jeudi qui ouvre la semaine, à Paris : `AAAA-MM-JJ`. */
  key: string
  startsAt: number
  endsAt: number
}

const PARIS_CLOCK = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
})

/** Décalage de Paris (ms) à l'instant donné : +1 h l'hiver, +2 h l'été. */
function parisOffsetMs(at: number): number {
  const parts = PARIS_CLOCK.formatToParts(at)
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value)
  const wall = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'))
  return wall - Math.floor(at / 1000) * 1000
}

/**
 * Instant où une horloge parisienne affiche 18 h ce jour-là. Deux passes : le décalage lu sur un
 * premier candidat peut être celui d'avant un changement d'heure.
 */
function switchInstant(year: number, month: number, day: number): number {
  const wall = Date.UTC(year, month, day, SWITCH_HOUR)
  let at = wall
  for (let i = 0; i < 2; i += 1) at = wall - parisOffsetMs(at)
  return at
}

const pad = (n: number) => String(n).padStart(2, '0')

export function rafaleWeekAt(now: number): RafaleWeek {
  const paris = new Date(now + parisOffsetMs(now))
  let back = (paris.getUTCDay() - THURSDAY + 7) % 7
  if (back === 0 && paris.getUTCHours() < SWITCH_HOUR) back = 7
  const start = new Date(Date.UTC(paris.getUTCFullYear(), paris.getUTCMonth(), paris.getUTCDate() - back))
  const [y, m, d] = [start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()]
  return {
    key: `${y}-${pad(m + 1)}-${pad(d)}`,
    startsAt: switchInstant(y, m, d),
    endsAt: switchInstant(y, m, d + 7),
  }
}

/** Le jeudi d'une clé de semaine, à midi UTC (affichable dans tout fuseau) ; null si la clé n'en est pas une. */
export function rafaleWeekDate(key: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null
  const date = new Date(`${key}T12:00:00Z`)
  if (Number.isNaN(date.getTime()) || !date.toISOString().startsWith(key)) return null
  return date.getUTCDay() === THURSDAY ? date : null
}
