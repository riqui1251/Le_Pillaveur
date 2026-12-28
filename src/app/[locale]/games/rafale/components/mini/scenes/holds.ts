import type { Hold, LiveHold } from '@/lib/rafale/mini/kit'
import type { MiniArena } from '../mini-arena'

/** Les appuis du joueur, du départ au gong. Au-delà de `max`, les suivants ne comptent plus. */
export function trackHolds(arena: MiniArena, durationMs: number, max = 80) {
  const holds: [from: number, to: number | null][] = []
  const release = (t: number) => {
    const last = holds[holds.length - 1]
    if (last && last[1] === null) last[1] = Math.max(last[0] + 1, Math.round(t))
  }
  arena.press({
    carry: true,
    down: (t) => {
      release(t)
      if (holds.length >= max) return
      const last = holds[holds.length - 1]
      holds.push([Math.max(last?.[1] ?? 0, Math.round(t)), null])
    },
    up: release,
  })
  return {
    holds: holds as readonly LiveHold[],
    /** Ce que la règle accepte de lire, le doigt encore posé ou non. */
    kept(): Hold[] {
      release(Math.min(durationMs, arena.time()))
      return holds.map(([from, to]): Hold => [from, Math.min(to ?? durationMs, durationMs)]).filter(([from, to]) => from < to)
    },
  }
}
