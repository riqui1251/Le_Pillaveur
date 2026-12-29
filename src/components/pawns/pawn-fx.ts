/**
 * Effets des pions : particules sur un canvas (traînées, victoires) et
 * animations de victoire appliquées à l'image d'un pion.
 *
 * Module client sans React : l'écran « Mon pion » s'en sert, les plateaux
 * pourront s'en servir de la même façon (un canvas posé sur la zone de jeu,
 * l'image du pion à animer).
 *
 * Unités : `unit` = px pour une unité de pion (hauteur de l'image / 1,82) ;
 * (x, y) = pieds du pion dans le repère du canvas.
 */

type Particle = {
  k: 'bubble' | 'foam' | 'conf' | 'spark' | 'card' | 'glit' | 'chip' | 'cork' | 'ring' | 'puff'
  x: number
  y: number
  vx?: number
  vy?: number
  vr?: number
  g?: number
  drag?: number
  life: number
  delay?: number
  age?: number
  rot?: number
  a?: number
  r?: number
  w?: number
  h?: number
  c?: string
  c2?: string
  lw?: number
  s?: number
  ph?: number
  sym?: string
  red?: boolean
}

type LiveParticle = Particle & { age: number; rot: number; vx: number; vy: number }

const MAX_PARTICLES = 700

const R = (a: number, b: number) => a + Math.random() * (b - a)
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]
const CONF = ['#EBC665', '#F28B7E', '#8DB2F2', '#7FD6A0', '#fdeccb', '#F28DB3'] as const
const SUITS: readonly (readonly [string, boolean])[] = [['♠', false], ['♥', true], ['♦', true], ['♣', false]]

/** Surface de particules posée sur un canvas ; suit sa taille à l'écran. */
export class PawnFx {
  readonly reducedMotion: boolean
  w = 0
  h = 0
  private readonly cv: HTMLCanvasElement
  private readonly g: CanvasRenderingContext2D | null
  private readonly dpr: number
  private ps: LiveParticle[] = []
  private running = false
  private last = 0
  private frame = 0
  private timers = new Set<ReturnType<typeof setTimeout>>()
  private readonly observer: ResizeObserver | null
  /** Reliquat d'émission des traînées (particules fractionnaires d'une image à l'autre). */
  acc = 0

  constructor(canvas: HTMLCanvasElement, options: { reducedMotion?: boolean } = {}) {
    this.cv = canvas
    this.g = canvas.getContext('2d')
    this.reducedMotion = options.reducedMotion === true
    this.dpr = Math.min(window.devicePixelRatio || 1, 2)
    this.fit()
    this.observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.fit())
    this.observer?.observe(canvas)
  }

  private fit() {
    const r = this.cv.getBoundingClientRect()
    this.w = r.width
    this.h = r.height
    this.cv.width = Math.max(1, Math.round(r.width * this.dpr))
    this.cv.height = Math.max(1, Math.round(r.height * this.dpr))
  }

  add(p: Particle) {
    this.ps.push({ ...p, age: 0, rot: p.rot ?? 0, vx: p.vx ?? 0, vy: p.vy ?? 0 })
    if (this.ps.length > MAX_PARTICLES) this.ps.splice(0, this.ps.length - MAX_PARTICLES)
    if (!this.running) {
      this.running = true
      this.last = performance.now()
      this.frame = requestAnimationFrame(this.step)
    }
  }

  /** Différé annulé par destroy() ; immédiat en mouvement réduit. */
  later(ms: number, fn: () => void) {
    const id = setTimeout(() => {
      this.timers.delete(id)
      fn()
    }, this.reducedMotion ? 0 : ms)
    this.timers.add(id)
  }

  /** Efface tout ce qui vole encore. */
  clear() {
    this.ps = []
    this.acc = 0
    for (const id of this.timers) clearTimeout(id)
    this.timers.clear()
    if (this.g) this.g.clearRect(0, 0, this.cv.width, this.cv.height)
  }

  destroy() {
    this.clear()
    cancelAnimationFrame(this.frame)
    this.running = false
    this.observer?.disconnect()
  }

  private step = (t: number) => {
    const dt = Math.min(0.05, (t - this.last) / 1000)
    this.last = t
    const g = this.g
    if (!g) {
      this.running = false
      return
    }
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    g.clearRect(0, 0, this.w, this.h)
    this.ps = this.ps.filter((p) => (p.age += dt) < p.life)
    for (const p of this.ps) {
      if (p.delay && p.age < p.delay) continue
      p.vy += (p.g ?? 0) * dt
      const dr = 1 - (p.drag ?? 0) * dt
      p.vx *= dr
      p.vy *= dr
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += (p.vr ?? 0) * dt
      drawParticle(g, p)
    }
    if (this.ps.length) this.frame = requestAnimationFrame(this.step)
    else {
      g.clearRect(0, 0, this.w, this.h)
      this.running = false
    }
  }
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

const TAU = Math.PI * 2

function drawParticle(g: CanvasRenderingContext2D, p: LiveParticle) {
  const k = 1 - p.age / p.life
  const r = p.r ?? 0
  g.globalAlpha = Math.max(0, Math.min(1, k * 1.6)) * (p.a ?? 1)
  switch (p.k) {
    case 'bubble': {
      const rr = r * (1 + (1 - k) * 0.4)
      g.strokeStyle = 'rgba(232,247,255,.95)'
      g.lineWidth = 1.2
      g.beginPath()
      g.arc(p.x, p.y, rr, 0, TAU)
      g.stroke()
      g.fillStyle = 'rgba(255,255,255,.6)'
      g.beginPath()
      g.arc(p.x - rr * 0.35, p.y - rr * 0.35, rr * 0.25, 0, TAU)
      g.fill()
      break
    }
    case 'foam':
      g.fillStyle = '#FBF3E2'
      g.beginPath()
      g.arc(p.x, p.y, r * (0.6 + 0.6 * (1 - k)), 0, TAU)
      g.fill()
      break
    case 'conf': {
      const w = p.w ?? 3
      const h = p.h ?? 6
      g.save()
      g.translate(p.x, p.y)
      g.rotate(p.rot)
      g.scale(1, Math.cos(p.rot * 2.3))
      g.fillStyle = p.c ?? CONF[0]
      g.fillRect(-w / 2, -h / 2, w, h)
      g.restore()
      break
    }
    case 'spark':
      g.globalCompositeOperation = 'lighter'
      g.strokeStyle = p.c ?? '#FFE08A'
      g.lineWidth = p.lw ?? 1.6
      g.lineCap = 'round'
      g.beginPath()
      g.moveTo(p.x, p.y)
      g.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04)
      g.stroke()
      g.globalCompositeOperation = 'source-over'
      break
    case 'card': {
      const s = p.s ?? 1
      g.save()
      g.translate(p.x, p.y)
      g.rotate(p.rot * 0.25)
      g.scale(Math.cos(p.rot) * s, s)
      g.fillStyle = '#F8F1DF'
      roundRect(g, -5, -7, 10, 14, 1.6)
      g.fill()
      g.strokeStyle = 'rgba(36,32,26,.6)'
      g.lineWidth = 0.8
      g.stroke()
      g.fillStyle = p.red ? '#bd2c37' : '#1a100b'
      g.font = 'bold 8px Georgia, serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(p.sym ?? '♠', 0, 0.5)
      g.restore()
      break
    }
    case 'glit': {
      const rr = r * (0.45 + 0.55 * Math.abs(Math.sin(p.age * 13 + (p.ph ?? 0))))
      g.fillStyle = p.c ?? '#F7C948'
      g.beginPath()
      g.moveTo(p.x, p.y - rr)
      g.lineTo(p.x + rr * 0.28, p.y - rr * 0.28)
      g.lineTo(p.x + rr, p.y)
      g.lineTo(p.x + rr * 0.28, p.y + rr * 0.28)
      g.lineTo(p.x, p.y + rr)
      g.lineTo(p.x - rr * 0.28, p.y + rr * 0.28)
      g.lineTo(p.x - rr, p.y)
      g.lineTo(p.x - rr * 0.28, p.y - rr * 0.28)
      g.closePath()
      g.fill()
      break
    }
    case 'chip':
      g.save()
      g.translate(p.x, p.y)
      g.rotate(p.rot * 0.2)
      g.scale(1, Math.max(0.18, Math.abs(Math.cos(p.rot))))
      g.fillStyle = p.c ?? '#fcbb28'
      g.beginPath()
      g.arc(0, 0, r, 0, TAU)
      g.fill()
      g.strokeStyle = p.c2 ?? '#fdeccb'
      g.lineWidth = r * 0.34
      g.setLineDash([r * 0.55, r * 0.45])
      g.beginPath()
      g.arc(0, 0, r * 0.74, 0, TAU)
      g.stroke()
      g.setLineDash([])
      g.restore()
      break
    case 'cork':
      g.save()
      g.translate(p.x, p.y)
      g.rotate(p.rot)
      g.fillStyle = '#c49a6c'
      roundRect(g, -4, -5, 8, 10, 2.5)
      g.fill()
      g.strokeStyle = '#1a100b'
      g.lineWidth = 1
      g.stroke()
      g.restore()
      break
    case 'ring':
      g.strokeStyle = p.c ?? '#EBC665'
      g.lineWidth = 3 * k + 0.5
      g.beginPath()
      g.ellipse(p.x, p.y, 6 + r * (1 - k), (6 + r * (1 - k)) * 0.32, 0, 0, TAU)
      g.stroke()
      break
    case 'puff':
      g.fillStyle = p.c ?? 'rgba(253,236,203,.6)'
      g.beginPath()
      g.arc(p.x, p.y, r * (1 + (1 - k)), 0, TAU)
      g.fill()
      break
  }
  g.globalAlpha = 1
}

type TrailDef = { rate: number; emit: (fx: PawnFx, x: number, y: number, s: number) => void }

/** Traînées : particules émises sous le pion qui avance. */
const TRAILS: Readonly<Record<string, TrailDef>> = {
  bulles: { rate: 16, emit: (fx, x, y, s) => fx.add({ k: 'bubble', x: x + R(-0.12, 0.12) * s, y: y - R(0.05, 0.2) * s, vx: R(-10, 10), vy: R(-45, -20), r: R(0.02, 0.05) * s + 1, life: R(0.7, 1.2), drag: 0.6 }) },
  mousse: { rate: 22, emit: (fx, x, y, s) => fx.add({ k: 'foam', x: x + R(-0.14, 0.14) * s, y: y - R(0, 0.08) * s, vx: R(-14, 14), vy: R(-18, -4), r: R(0.03, 0.07) * s + 1.5, life: R(0.5, 0.9), drag: 1.5 }) },
  confettis: { rate: 26, emit: (fx, x, y, s) => fx.add({ k: 'conf', x: x + R(-0.1, 0.1) * s, y: y - R(0.1, 0.3) * s, vx: R(-45, 45), vy: R(-100, -30), g: 260, w: R(2.5, 4), h: R(5, 8), c: pick(CONF), vr: R(-9, 9), life: R(0.9, 1.4), drag: 0.8 }) },
  etincelles: { rate: 34, emit: (fx, x, y, s) => fx.add({ k: 'spark', x: x + R(-0.08, 0.08) * s, y: y - R(0.02, 0.12) * s, vx: R(-75, 75), vy: R(-120, -30), g: 200, c: pick(['#FFE08A', '#FFC23A', '#FFF4C9']), life: R(0.25, 0.5) }) },
  cartes: {
    rate: 9,
    emit: (fx, x, y, s) => {
      const [sym, red] = pick(SUITS)
      fx.add({ k: 'card', x: x + R(-0.1, 0.1) * s, y: y - R(0.15, 0.3) * s, vx: R(-35, 35), vy: R(-85, -40), g: 180, vr: R(-6, 6), sym, red, life: R(1, 1.4), drag: 0.6 })
    },
  },
  paillettes: { rate: 24, emit: (fx, x, y, s) => fx.add({ k: 'glit', x: x + R(-0.16, 0.16) * s, y: y - R(0, 0.3) * s, vx: R(-12, 12), vy: R(-32, -8), r: R(2, 4.2), c: pick(['#FFE7A0', '#F7C948', '#FFFFFF']), ph: R(0, 6), life: R(0.7, 1.2) }) },
  jetons: { rate: 10, emit: (fx, x, y, s) => fx.add({ k: 'chip', x: x + R(-0.1, 0.1) * s, y: y - R(0.15, 0.3) * s, vx: R(-45, 45), vy: R(-130, -60), g: 420, r: R(3.5, 5.5), c: pick(['#fcbb28', '#bd2c37', '#EFE4C8']), c2: '#fdeccb', vr: R(-12, 12), life: R(0.9, 1.3) }) },
}

/** La traînée `id` émet-elle quelque chose ? (« none » et les ids inconnus : non) */
export function hasPawnTrail(id: string): boolean {
  return Object.prototype.hasOwnProperty.call(TRAILS, id)
}

/**
 * Émet la traînée `id` aux pieds (x, y) d'un pion qui avance, pour `dt`
 * secondes écoulées depuis l'appel précédent. À appeler à chaque image.
 */
export function emitPawnTrail(fx: PawnFx, id: string, x: number, y: number, unit: number, dt: number) {
  if (!hasPawnTrail(id)) return
  const trail = TRAILS[id]
  fx.acc += dt * trail.rate * (fx.reducedMotion ? 0.4 : 1)
  while (fx.acc >= 1) {
    fx.acc -= 1
    trail.emit(fx, x, y, unit)
  }
}

type Burst = (fx: PawnFx, x: number, y: number, s: number) => void

/** Particules de victoire, aux pieds (x, y) du pion ; les pluies couvrent toute la largeur du canvas. */
const BURSTS: Readonly<Record<string, Burst>> = {
  saut: (fx, x, y, s) => {
    fx.later(320, () => {
      for (let i = 0; i < 12; i++) fx.add({ k: 'puff', x: x + R(-0.3, 0.3) * s, y: y - R(0, 0.05) * s, vx: R(-60, 60), vy: R(-20, 0), r: R(2, 4), drag: 3, life: R(0.4, 0.7), c: 'rgba(253,236,203,.55)' })
    })
  },
  toupie: (fx, x, y, s) => {
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU
      fx.add({ k: 'glit', x: x + Math.cos(a) * 0.45 * s, y: y - 0.5 * s + Math.sin(a) * 0.2 * s, vx: Math.cos(a) * 40, vy: Math.sin(a) * 14 - 20, r: R(2, 3.6), c: pick(['#FFE7A0', '#F7C948', '#fff']), ph: R(0, 6), life: R(0.8, 1.2), delay: R(0, 0.5) })
    }
  },
  culsec: (fx, x, y, s) => {
    for (let i = 0; i < 18; i++) fx.add({ k: 'bubble', x: x + R(-0.05, 0.25) * s, y: y - R(0.6, 1) * s, vx: R(-10, 20), vy: R(-50, -25), r: R(1.5, 3.5), life: R(0.8, 1.2), delay: R(0.3, 1.1), drag: 0.4 })
  },
  feu: (fx, x, y, s) => {
    ;[0, 280, 560].forEach((ms, j) =>
      fx.later(ms + 200, () => {
        const cx = x + (j - 1) * 0.7 * s + R(-10, 10)
        const cy = Math.max(20, y - R(1.4, 1.9) * s)
        const c = pick(['#F28DB3', '#8DB2F2', '#EBC665', '#7FD6A0'])
        for (let i = 0; i < 34; i++) {
          const a = (i / 34) * TAU
          const v = R(60, 120)
          fx.add({ k: 'spark', x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 90, drag: 1.2, c: i % 3 ? c : '#fff', lw: 2, life: R(0.6, 0.9) })
        }
      })
    )
  },
  pluie: (fx) => {
    for (let i = 0; i < 34; i++) {
      const [sym, red] = pick(SUITS)
      fx.add({ k: 'card', x: R(0, fx.w), y: R(-40, -10), vx: R(-20, 20), vy: R(40, 120), g: 120, vr: R(-5, 5), sym, red, s: 1.5, life: R(1.6, 2.4), delay: R(0, 0.7) })
    }
  },
  champagne: (fx, x, y, s) => {
    fx.later(650, () => {
      const top = y - 1.05 * s
      fx.add({ k: 'cork', x, y: top, vx: R(40, 80), vy: -260, g: 420, vr: 9, life: 1.3 })
      for (let i = 0; i < 46; i++) fx.add({ k: 'foam', x: x + R(-0.05, 0.05) * s, y: top, vx: R(-60, 90), vy: R(-230, -90), g: 300, r: R(1.8, 4.2), life: R(0.7, 1.2), drag: 0.5 })
    })
  },
  maison: (fx, x, y, s) => {
    for (let i = 0; i < 3; i++) fx.later(i * 240, () => fx.add({ k: 'ring', x, y, r: 1.2 * s, c: '#EBC665', life: 0.9 }))
    for (let i = 0; i < 46; i++) fx.add({ k: 'chip', x: R(0, fx.w), y: R(-50, -10), vx: R(-20, 20), vy: R(60, 160), g: 260, r: R(4, 7), c: pick(['#fcbb28', '#EBC665', '#d99a12']), c2: '#1a100b', vr: R(-12, 12), life: R(1.6, 2.4), delay: R(0.2, 0.9) })
  },
}

/** Pose d'un pion à l'instant k : y = saut, mx = décalage latéral (unités de pion), rx/rz = bascules, ry = tour sur soi, sx/sy = écrasement. */
export type PawnPose = { y?: number; mx?: number; rx?: number; rz?: number; ry?: number; sx?: number; sy?: number }
export type PawnAnim = { dur: number; f: (k: number) => PawnPose }

const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2)
const bump = (k: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, k)))

/** Animations de victoire, par id de la pièce « win ». */
export const PAWN_WIN_ANIM: Readonly<Record<string, PawnAnim>> = {
  saut: {
    dur: 900,
    f: (k) => {
      const sq = k < 0.12 ? 1 - 0.18 * bump(k / 0.12) : k > 0.86 ? 1 - 0.14 * bump((k - 0.86) / 0.14) : 1
      return { y: 0.38 * bump((k - 0.12) / 0.74), sy: sq, sx: 2 - sq }
    },
  },
  toupie: { dur: 1300, f: (k) => ({ y: 0.14 * bump(k), ry: ease(k) * Math.PI * 4 }) },
  culsec: {
    dur: 1700,
    f: (k) => {
      const a = k < 0.22 ? ease(k / 0.22) : k < 0.74 ? 1 : 1 - ease((k - 0.74) / 0.26)
      return { rx: a * 0.95, y: a * 0.05 }
    },
  },
  feu: { dur: 1000, f: (k) => ({ y: 0.3 * bump(k), sy: 1 + 0.05 * bump(k) }) },
  pluie: { dur: 1300, f: (k) => ({ y: 0.26 * bump((k % 0.5) * 2) }) },
  champagne: {
    dur: 1500,
    f: (k) =>
      k < 0.45
        ? { rz: Math.sin(k * 80) * 0.13 * (k / 0.45) }
        : { y: 0.22 * bump((k - 0.45) / 0.4), sy: 1 + 0.06 * bump((k - 0.45) / 0.4) },
  },
  maison: {
    dur: 2500,
    f: (k) => ({
      y: 0.16 * (k < 0.25 ? ease(k / 0.25) : k > 0.8 ? 1 - ease((k - 0.8) / 0.2) : 1),
      ry: ease(Math.min(1, k / 0.8)) * Math.PI * 2,
    }),
  },
}

/** Ce qu'un pion fait en parlant, quand il n'a rien gagné : un petit saut, ou l'air penaud. */
export const PAWN_MOODS = {
  saut: PAWN_WIN_ANIM.saut,
  penaud: {
    dur: 900,
    f: (k) => {
      const down = k < 0.3 ? ease(k / 0.3) : k < 0.7 ? 1 : 1 - ease((k - 0.7) / 0.3)
      return { sx: 1 + 0.05 * down, sy: 1 - 0.1 * down, rz: -0.07 * down }
    },
  },
} satisfies Record<string, PawnAnim>
export type PawnMood = keyof typeof PAWN_MOODS

/** Victoires qui affichent une bannière en plus des particules (le texte est à traduire par l'appelant). */
export const PAWN_WIN_BANNERS: readonly string[] = ['champagne', 'maison']

/** Transformation CSS d'une pose (l'image doit avoir son transform-origin aux pieds : 50% 88%). */
export function pawnTransform(v: PawnPose, unit: number): string {
  const ry = v.ry ?? 0
  const sx = (v.sx ?? 1) * Math.cos(ry)
  const sy = v.sy ?? 1
  const deg = ((v.rz ?? 0) * 57.3 + (v.rx ?? 0) * 38).toFixed(2)
  // Un scaleX à zéro (pion vu de profil pendant la toupie) ferait disparaître l'image d'un coup.
  const scaleX = Math.abs(sx) < 0.04 ? '0.04' : sx.toFixed(3)
  return `translate(${((v.mx ?? 0) * unit).toFixed(1)}px, ${(-(v.y ?? 0) * unit).toFixed(1)}px) rotate(${deg}deg) scale(${scaleX}, ${sy.toFixed(3)})`
}

/**
 * Joue `anim` image par image : `apply(pose, k)` à chaque frame, puis une pose
 * vide et `end()`. Rend une fonction d'arrêt (sans appel à `end`).
 * En mouvement réduit, l'animation dure 400 ms au plus.
 */
export function runPawnAnim(
  anim: PawnAnim,
  apply: (pose: PawnPose, k: number) => void,
  end?: () => void,
  reducedMotion = false
): () => void {
  const t0 = performance.now()
  const dur = reducedMotion ? Math.min(anim.dur, 400) : anim.dur
  let frame = 0
  let stopped = false
  const step = (t: number) => {
    if (stopped) return
    const k = Math.min(1, (t - t0) / dur)
    apply(anim.f(k), k)
    if (k < 1) frame = requestAnimationFrame(step)
    else {
      apply({}, 1)
      end?.()
    }
  }
  frame = requestAnimationFrame(step)
  return () => {
    stopped = true
    cancelAnimationFrame(frame)
  }
}

/** Joue `anim` sur une image de pion, sans particules. Rend une fonction d'arrêt qui la remet en place. */
export function playPawnAnim(img: HTMLElement, anim: PawnAnim, unit: number, reducedMotion: boolean, onEnd?: () => void): () => void {
  const settle = () => {
    img.style.transform = ''
  }
  const stop = runPawnAnim(
    anim,
    (pose) => {
      img.style.transform = pawnTransform(pose, unit)
    },
    () => {
      settle()
      onEnd?.()
    },
    reducedMotion
  )
  return () => {
    stop()
    settle()
  }
}

/**
 * Victoire complète d'un pion : particules de la pièce `win` sur `fx` aux
 * pieds (x, y), et animation de `img`. Rend une fonction d'arrêt qui remet
 * l'image en place.
 */
export function playPawnWin(opts: {
  fx: PawnFx
  img: HTMLElement
  win: string
  x: number
  y: number
  unit: number
  /** Unité de l'image, si elle vit dans un bloc agrandi (`transform: scale`) que le canvas, lui, mesure à l'écran. */
  imgUnit?: number
  onEnd?: () => void
}): () => void {
  const { fx, img, win, x, y, unit, imgUnit = unit, onEnd } = opts
  const burst = Object.prototype.hasOwnProperty.call(BURSTS, win) ? BURSTS[win] : null
  const anim = Object.prototype.hasOwnProperty.call(PAWN_WIN_ANIM, win) ? PAWN_WIN_ANIM[win] : PAWN_WIN_ANIM.saut
  burst?.(fx, x, y, unit)
  return playPawnAnim(img, anim, imgUnit, fx.reducedMotion, onEnd)
}

/** Le pion fait un aller-retour en sautillant ; la traînée suit ses pieds. */
export const PAWN_TRAIL_WALK: PawnAnim = {
  dur: 2600,
  f: (k) => ({ mx: Math.sin(k * TAU) * 0.55, y: Math.abs(Math.sin(k * Math.PI * 8)) * 0.09 }),
}

/**
 * Démonstration de traînée : `img` fait PAWN_TRAIL_WALK et la traînée `trail`
 * s'émet à ses pieds. `feet(pose)` donne la position des pieds dans le repère
 * du canvas pour une pose. Rend une fonction d'arrêt.
 */
export function playPawnTrail(opts: {
  fx: PawnFx
  img: HTMLElement
  trail: string
  unit: number
  /** Voir playPawnWin. */
  imgUnit?: number
  feet: (pose: PawnPose) => { x: number; y: number }
  onEnd?: () => void
}): () => void {
  const { fx, img, trail, unit, imgUnit = unit, feet, onEnd } = opts
  let last = performance.now()
  const walk: PawnAnim = { dur: fx.reducedMotion ? 900 : PAWN_TRAIL_WALK.dur, f: PAWN_TRAIL_WALK.f }
  const stop = runPawnAnim(
    walk,
    (pose, k) => {
      const t = performance.now()
      img.style.transform = pawnTransform(pose, imgUnit)
      if (k < 1) {
        const p = feet(pose)
        emitPawnTrail(fx, trail, p.x, p.y, unit, (t - last) / 1000)
      }
      last = t
    },
    () => {
      img.style.transform = ''
      onEnd?.()
    }
  )
  return () => {
    stop()
    img.style.transform = ''
  }
}

/**
 * Bandeau jaune au-dessus d'une scène (« La Maison gagne toujours »).
 * `host` doit être positionné (relative/absolute). Animée par l'API Web
 * Animations : aucune feuille de style à charger. Rend l'élément créé.
 */
export function showPawnBanner(host: HTMLElement, text: string, reducedMotion = false): HTMLElement {
  const b = document.createElement('div')
  b.textContent = text
  b.setAttribute('aria-hidden', 'true')
  Object.assign(b.style, {
    position: 'absolute',
    left: '50%',
    top: '14%',
    transform: 'translateX(-50%)',
    zIndex: '6',
    whiteSpace: 'nowrap',
    font: '900 28px/1 var(--font-poster), sans-serif',
    padding: '7px 16px 9px',
    border: '2.5px solid var(--coal)',
    borderRadius: '14px',
    background: 'var(--gold)',
    color: 'var(--coal)',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>)
  host.appendChild(b)
  if (!reducedMotion && typeof b.animate === 'function') {
    b.animate(
      [
        { opacity: 0, transform: 'translate(-50%, 10px) scale(.9)', offset: 0 },
        { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.15 },
        { opacity: 1, transform: 'translate(-50%, 0) scale(1)', offset: 0.8 },
        { opacity: 0, transform: 'translate(-50%, -6px) scale(1)', offset: 1 },
      ],
      { duration: 2600, easing: 'ease', fill: 'both' }
    )
  }
  setTimeout(() => b.remove(), 2700)
  return b
}
