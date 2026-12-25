type Loop = (now: number, dt: number) => void
type Timer = { at: number; run: () => void }

/**
 * L'horloge d'une scène : l'heure vraie du téléphone, celle du moteur et des touchers. Une image en
 * retard fait sauter le dessin, jamais le temps : en ligne, toute la table finit au même moment.
 */
export class SceneClock {
  private readonly loops = new Set<Loop>()
  private readonly timers = new Set<Timer>()
  private last = performance.now()
  private frame = requestAnimationFrame(() => this.tick())

  private tick() {
    this.frame = requestAnimationFrame(() => this.tick())
    const now = performance.now()
    const dt = Math.max(0, now - this.last)
    this.last = now
    for (const loop of [...this.loops]) if (this.loops.has(loop)) loop(now, dt)
    const due = [...this.timers].filter((timer) => timer.at <= now).sort((a, b) => a.at - b.at)
    for (const timer of due) if (this.timers.delete(timer)) timer.run()
  }

  /** `run` à chaque image ; rend de quoi l'arrêter. */
  each(run: Loop): () => void {
    this.loops.add(run)
    return () => void this.loops.delete(run)
  }

  /** `run` à la première image après cette heure ; rend de quoi l'annuler. */
  at(time: number, run: () => void): () => void {
    const timer = { at: time, run }
    this.timers.add(timer)
    return () => void this.timers.delete(timer)
  }

  until(time: number): Promise<void> {
    return new Promise((resolve) => this.at(time, resolve))
  }

  wait(ms: number): Promise<void> {
    return this.until(performance.now() + ms)
  }

  /** Arrêtée pour de bon : ce qui l'attendait ne reprend jamais. */
  stop() {
    cancelAnimationFrame(this.frame)
    this.loops.clear()
    this.timers.clear()
  }
}
