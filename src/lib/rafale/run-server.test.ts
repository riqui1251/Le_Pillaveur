import { describe, expect, it } from 'vitest'
import { RUN_LIFE_MS, claimRun, issueRun, openRun } from './run-server'

const NOW = Date.parse('2026-12-23T20:00:00Z')

describe('jeton de série', () => {
  it('se rouvre avec sa graine, sa semaine et son heure de départ', () => {
    const { seed, token } = issueRun('2026-12-17', NOW)
    expect(openRun(token, NOW + 80_000)).toMatchObject({ week: '2026-12-17', seed, startedAt: NOW })
  })

  it('donne une graine différente à chaque départ', () => {
    const seeds = new Set(Array.from({ length: 50 }, () => issueRun('2026-12-17', NOW).seed))
    expect(seeds.size).toBe(50)
  })

  it('refuse un jeton modifié, périmé, venu du futur ou qui n’en est pas un', () => {
    const { token } = issueRun('2026-12-17', NOW)
    const [payload, signature] = token.split('.')
    const forged = Buffer.from(
      JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url').toString()), startedAt: NOW - 600_000 })
    ).toString('base64url')
    expect(openRun(`${forged}.${signature}`, NOW)).toBeNull()
    expect(openRun(token, NOW + RUN_LIFE_MS)).not.toBeNull()
    expect(openRun(token, NOW + RUN_LIFE_MS + 1)).toBeNull()
    expect(openRun(token, NOW - 1)).toBeNull()
    for (const junk of [undefined, null, 12, '', 'abc', '.', 'a.b.c', `${payload}.`, 'x'.repeat(5_000)]) {
      expect(openRun(junk, NOW)).toBeNull()
    }
  })

  it('ne compte qu’une fois : le même compte peut la renvoyer, un autre non', () => {
    const ticket = openRun(issueRun('2026-12-17', NOW).token, NOW)!
    expect(claimRun(ticket, 'alice', NOW)).toBe('new')
    expect(claimRun(ticket, 'alice', NOW + 1_000)).toBe('again')
    expect(claimRun(ticket, 'bob', NOW + 1_000)).toBe('taken')
  })

  it('oublie les séries périmées', () => {
    const ticket = openRun(issueRun('2026-12-17', NOW).token, NOW)!
    claimRun(ticket, 'alice', NOW)
    const later = NOW + RUN_LIFE_MS + 1
    claimRun(openRun(issueRun('2026-12-24', later).token, later)!, 'bob', later)
    // Le jeton d'Alice est refusé avant d'arriver là (openRun) : seul compte que la mémoire se vide.
    expect(claimRun(ticket, 'bob', later)).toBe('new')
  })
})
