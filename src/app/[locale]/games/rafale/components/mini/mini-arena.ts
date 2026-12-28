import type { PawnLook } from '@/lib/pawns/look'
import type { MiniMeasure, MiniMeasureOf, MiniPlanOf, RafaleMiniId } from '@/lib/rafale/mini'
import { MINI_LEAD_IN_MS, clamp } from '@/lib/rafale/mini/kit'
import { playGameSound, playSeatNote, playSungNote, startPourSound, type GameSound, type PourSound } from '@/lib/sound/game-sounds'
import { burst, puff, type Point } from '../fx'
import { vibrate } from '../use-arena-body'
import { eventTime } from '../use-arena-input'
import { SceneClock } from './clock'
import type { MiniDemo } from './gesture-demo'
import { PawnPrints, StageHole, StagePawn, type StagePawnOptions } from './stage-pawn'
import { PAPER, easeOut, group, linear, pick, place, plain } from './svg'

export type MiniPlayed<K extends RafaleMiniId> = {
  measure: MiniMeasureOf<K>
  /** Montre le résultat dans la scène, avant les points. */
  reveal?: (points: number) => unknown
}

/** Un mini-jeu à l'écran : ce qu'il montre (`mount`), puis ce qu'il écoute, jusqu'à sa mesure. */
export type MiniScene<K extends RafaleMiniId> = {
  demo: MiniDemo
  /** Ce qui attend le doigt sous la scène : rien, le bouton du pion, ou un côté pour chaque main. */
  pad: 'none' | 'one' | 'two'
  /** La scène se cale au milieu de l'écran, ou contre le bouton. */
  align: 'middle' | 'bottom'
  /** La hauteur à garder visible au-dessus du verdict. */
  view: readonly [top: number, bottom: number]
  mount: (arena: MiniArena, plan: MiniPlanOf<K>) => () => Promise<MiniPlayed<K>>
}

/** Un point de la scène ; `right` : dans la moitié droite de l'écran. */
export type MiniTouch = { x: number; y: number; right: boolean }
export type MiniKey = ' ' | 'ArrowLeft' | 'ArrowRight' | 'ArrowUp' | 'ArrowDown' | '1' | '2' | '3' | '4'
export type MiniEars = {
  down?: (touch: MiniTouch, t: number) => void
  move?: (touch: MiniTouch, t: number) => void
  up?: (touch: MiniTouch, t: number) => void
  /** La souris qui passe sans appuyer. */
  hover?: (touch: MiniTouch, t: number) => void
  key?: (key: MiniKey, down: boolean, t: number) => void
}

/** La touche physique : sur un clavier français, le 1 du haut écrit « & ». */
const KEYS: Readonly<Record<string, MiniKey>> = {
  Space: ' ',
  Enter: ' ',
  NumpadEnter: ' ',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  Digit1: '1',
  Digit2: '2',
  Digit3: '3',
  Digit4: '4',
  Numpad1: '1',
  Numpad2: '2',
  Numpad3: '3',
  Numpad4: '4',
}
/** Où mène chaque flèche. */
export const ARROW_STEPS: Partial<Record<MiniKey, readonly [dx: number, dy: number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

export type MiniArenaSetup = {
  /** L'arène entière : ses touches de clavier, et le repère des éclats. */
  root: HTMLElement
  stage: HTMLElement
  fx: HTMLElement | null
  look: PawnLook
  color: string
  /** Trois pions pour lui tenir compagnie. */
  companions: readonly PawnLook[]
  text: (key: string, values?: Record<string, number>) => string
  calm: boolean
  /** À une table en ligne, les téléphones se touchent : seul le doigt du joueur y fait du bruit. */
  atTable: boolean
}

/** Une manche dessinée : la scène, son horloge, le doigt, le clavier, les effets. */
export class MiniArena {
  /** Le décor, derrière tout. */
  readonly back: SVGGElement
  readonly scene: SVGGElement
  readonly look: PawnLook
  readonly color: string
  readonly companions: readonly PawnLook[]
  readonly calm: boolean
  view: readonly [top: number, bottom: number] = [0, 480]
  private readonly clock = new SceneClock()
  private readonly prints = new PawnPrints()
  private readonly svg: SVGSVGElement
  private readonly world: SVGGElement
  private readonly bar: HTMLElement
  private readonly said: HTMLElement
  private readonly bench: HTMLElement
  private origin = 0
  private start: (() => Promise<MiniPlayed<RafaleMiniId>>) | null = null
  private running = false
  private done = false
  private ears: MiniEars | null = null
  private loops: (() => void)[] = []
  /** Un seul doigt dessine ; tous comptent pour taper. */
  private finger: number | null = null
  private holding = false
  /** Un clic suit chaque doigt ou souris : seul celui d'un lecteur d'écran arrive sans pointeur. */
  private pointed = false
  private tap: PourSound | null = null

  constructor(private readonly setup: MiniArenaSetup) {
    const { stage, look, color, companions, calm } = setup
    this.look = look
    this.color = color
    this.companions = companions
    this.calm = calm
    this.svg = pick(stage, '.rfm-scene') as SVGSVGElement
    this.bar = stage.querySelector<HTMLElement>('.rfm-time') as HTMLElement
    this.said = stage.querySelector<HTMLElement>('.rfm-said') as HTMLElement
    this.bench = stage.querySelector<HTMLElement>('.rfm-bench') as HTMLElement
    this.svg.innerHTML = ''
    this.svg.style.transform = ''
    this.world = group(this.svg)
    this.back = group(this.world)
    this.scene = group(this.world)
    stage.addEventListener('pointerdown', this.onDown)
    stage.addEventListener('pointermove', this.onMove)
    stage.addEventListener('pointerup', this.onUp)
    stage.addEventListener('pointercancel', this.onUp)
    stage.addEventListener('click', this.onClick)
    window.addEventListener('keydown', this.onKey)
    window.addEventListener('keyup', this.onKey)
    window.addEventListener('blur', this.onBlur)
  }

  /* ── Déroulé ── */

  open<K extends RafaleMiniId>(scene: MiniScene<K>, plan: MiniPlanOf<K>) {
    this.view = scene.view
    // La mesure sort de la scène de ce plan : les deux ne se quittent plus.
    this.start = scene.mount(this, plan) as unknown as () => Promise<MiniPlayed<RafaleMiniId>>
  }

  /** Lance l'épreuve quand le pion s'est posé dans la scène. `finish` prend la mesure et rend ses points. */
  async run(startedAt: number, finish: (measure: MiniMeasure) => number) {
    if (this.running) return
    this.running = true
    this.origin = startedAt + MINI_LEAD_IN_MS
    await this.clock.until(this.origin)
    if (!this.start) return
    const { measure, reveal } = await this.start()
    this.done = true
    this.close()
    // À part : dans les parenthèses de `reveal?.()`, une scène sans rien à montrer ne rendrait jamais sa mesure.
    const points = finish(measure)
    reveal?.(points)
  }

  /** Le moteur a clos la manche sans attendre la scène : elle se fige. */
  settle() {
    if (this.done) return
    this.close()
    this.clock.stop()
  }

  destroy() {
    const { stage } = this.setup
    this.close()
    this.clock.stop()
    this.prints.close()
    stage.removeEventListener('pointerdown', this.onDown)
    stage.removeEventListener('pointermove', this.onMove)
    stage.removeEventListener('pointerup', this.onUp)
    stage.removeEventListener('pointercancel', this.onUp)
    stage.removeEventListener('click', this.onClick)
    window.removeEventListener('keydown', this.onKey)
    window.removeEventListener('keyup', this.onKey)
    window.removeEventListener('blur', this.onBlur)
  }

  /** Plus rien n'écoute ni ne bouge. */
  private close() {
    this.ears = null
    this.loops.splice(0).forEach((stop) => stop())
    this.bar.hidden = true
    delete this.bench.dataset.pressed
    this.hush()
    this.pour(null)
  }

  /* ── Doigts et clavier ── */

  private touch(event: PointerEvent): MiniTouch {
    const { left, width } = this.setup.stage.getBoundingClientRect()
    const matrix = this.svg.getScreenCTM()
    const { x, y } = matrix ? new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()) : { x: 180, y: 240 }
    return { x, y, right: event.clientX > left + width / 2 }
  }

  private since(event: Event) {
    return Math.max(0, eventTime(event.timeStamp) - this.origin)
  }

  private readonly onDown = (event: PointerEvent) => {
    if (event.button > 0) return
    event.preventDefault()
    this.pointed = true
    this.finger = event.pointerId
    try {
      this.setup.stage.setPointerCapture(event.pointerId)
    } catch {
      // pointeur déjà reparti
    }
    this.ears?.down?.(this.touch(event), this.since(event))
  }

  private readonly onMove = (event: PointerEvent) => {
    if (this.finger === null) {
      if (event.pointerType === 'mouse') this.ears?.hover?.(this.touch(event), this.since(event))
      return
    }
    if (event.pointerId !== this.finger || !this.ears?.move) return
    // Un doigt rapide bouge plusieurs fois par image.
    const steps = event.getCoalescedEvents?.() ?? []
    for (const step of steps.length > 0 ? steps : [event]) this.ears?.move?.(this.touch(step), this.since(event))
  }

  private readonly onUp = (event: PointerEvent) => {
    if (event.pointerId !== this.finger) return
    this.finger = null
    this.ears?.up?.(this.touch(event), this.since(event))
  }

  private readonly onClick = (event: MouseEvent) => {
    const assisted = !this.pointed
    this.pointed = false
    if (!assisted) return
    this.ears?.key?.(' ', true, this.since(event))
    this.ears?.key?.(' ', false, this.since(event))
  }

  private readonly onKey = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const { target } = event
    if (!(target instanceof Element) || (target !== document.body && !this.setup.root.contains(target)) || target.closest('.rf-bar')) return
    const key = KEYS[event.code]
    if (!key) return
    const down = event.type === 'keydown'
    if (key === ' ') this.holding = down
    if (!this.ears) return
    event.preventDefault()
    if (!event.repeat) this.ears.key?.(key, down, this.since(event))
  }

  private readonly onBlur = () => {
    if (!this.holding) return
    this.holding = false
    this.ears?.key?.(' ', false, this.time())
  }

  listen(ears: MiniEars) {
    this.ears = ears
  }

  /** Toucher ou tenir, n'importe où ; Espace ou Entrée au clavier. `carry` : un doigt déjà posé compte. */
  press({ down, up, carry = false }: { down?: (t: number) => void; up?: (t: number) => void; carry?: boolean }) {
    const press = (t: number) => {
      this.bench.dataset.pressed = ''
      down?.(t)
    }
    const release = (t: number) => {
      delete this.bench.dataset.pressed
      up?.(t)
    }
    this.listen({
      down: (_, t) => press(t),
      up: (_, t) => release(t),
      key: (key, isDown, t) => {
        if (key === ' ') (isDown ? press : release)(t)
      },
    })
    if (carry && (this.finger !== null || this.holding)) press(this.time())
  }

  /** Deux boutons, un par main : celui-ci s'enfonce un instant. */
  pressSide(side: 'left' | 'right') {
    this.bench.dataset.pressed = side
    this.clock.at(performance.now() + 120, () => delete this.bench.dataset.pressed)
  }

  /* ── Temps ── */

  /** Millisecondes depuis le départ de l'épreuve. */
  time() {
    return performance.now() - this.origin
  }

  /** Le compte repart de cet instant-là, dit en millisecondes depuis le départ. */
  restart(from: number) {
    this.origin += from
  }

  /** Jusqu'à cet instant de l'épreuve. */
  until(t: number): Promise<void> {
    return this.clock.until(this.origin + t)
  }

  wait(ms: number): Promise<void> {
    return this.clock.wait(ms)
  }

  /** `run` à cet instant de l'épreuve ; rend de quoi l'annuler. */
  at(t: number, run: () => void): () => void {
    return this.clock.at(this.origin + t, run)
  }

  /** La durée de l'épreuve ; `finish` l'écourte. */
  countdown(ms: number, visible = true): { over: Promise<void>; finish: () => void } {
    let end = () => {}
    const over = new Promise<void>((resolve) => {
      end = resolve
    })
    const cancel = this.at(ms, end)
    const fill = this.bar.firstElementChild as HTMLElement
    this.bar.hidden = !visible
    delete this.bar.dataset.last
    this.loop((t) => {
      const left = clamp(1 - t / ms, 0, 1)
      fill.style.transform = `scaleX(${left})`
      if (left < 0.25) this.bar.dataset.last = ''
    })
    return {
      over,
      finish: () => {
        cancel()
        end()
      },
    }
  }

  /** `draw(t, dt)` à chaque image, jusqu'à la fin de l'épreuve. */
  loop(draw: (t: number, dt: number) => void) {
    this.loops.push(this.clock.each((now, dt) => draw(now - this.origin, dt)))
  }

  tween(ms: number, draw: (eased: number, k: number) => void, ease: (k: number) => number = easeOut): Promise<void> {
    // Tout de suite : un dessin neuf passerait sinon une image dans le coin de la scène.
    draw(ease(0), 0)
    const from = performance.now()
    return new Promise((resolve) => {
      const stop = this.clock.each((now) => {
        const k = clamp((now - from) / ms, 0, 1)
        draw(ease(k), k)
        if (k < 1) return
        stop()
        resolve()
      })
    })
  }

  /* ── Pions et textes ── */

  pawn(look: PawnLook, options?: StagePawnOptions, parent: Element = this.scene) {
    return new StagePawn(parent, this.prints, look, options)
  }

  mine(options?: StagePawnOptions, parent?: Element) {
    return this.pawn(this.look, { ...options, mine: true }, parent)
  }

  /** Le trou qu'il laisserait dans un mur, du même cadre qu'un pion de cette hauteur. (0, 0) : le milieu de son socle. */
  hole(height: number, parent: Element) {
    return new StageHole(parent, this.prints, this.look, height)
  }

  /** Un texte de la scène, prêt à entrer dans un SVG. */
  text(key: string, values?: Record<string, number>) {
    return plain(this.setup.text(key, values))
  }

  /** Une consigne au-dessus de la scène, le temps qu'il faut. */
  say(key: string, bright = false) {
    this.said.textContent = this.setup.text(key)
    this.said.toggleAttribute('data-bright', bright)
    this.said.hidden = false
  }

  hush() {
    this.said.hidden = true
  }

  /** Un mot qui monte et s'efface dans la scène. `words` : déjà passé par `text`. */
  float(x: number, y: number, words: string, color = PAPER) {
    const node = group(this.scene, `<text text-anchor="middle" class="rfm-float" fill="${color}">${words}</text>`)
    const half = (node.firstElementChild as SVGTextElement).getComputedTextLength() / 2 + 6
    const inside = clamp(x, half, 360 - half)
    void this.tween(750, (eased, k) => {
      place(node, inside, y - 34 * eased)
      node.setAttribute('opacity', String(clamp((1 - k) * 2.5, 0, 1)))
    }).then(() => node.remove())
  }

  /* ── Sons et effets ── */

  sound(name: GameSound) {
    playGameSound(name)
  }

  /** Un bruit de la scène, pas du doigt : il se tait quand toute une table joue en même temps. */
  ambient(name: GameSound) {
    if (!this.setup.atTable) playGameSound(name)
  }

  /** Une des quatre notes des places d'une table, de la plus grave à la plus aiguë. */
  note(seat = 0) {
    playSeatNote(seat)
  }

  /** `tone` : en demi-tons au-dessus du premier do. */
  sing(tone: number) {
    playSungNote(tone)
  }

  /** Une note de la musique de la scène, pas du doigt : muette quand toute une table joue en même temps. */
  hum(tone: number) {
    if (!this.setup.atTable) playSungNote(tone)
  }

  buzz(pattern: number | number[]) {
    vibrate(pattern)
  }

  /** Le robinet coule, à ce niveau du verre ; null : on le ferme. */
  pour(level: number | null) {
    if (level === null) {
      this.tap?.stop()
      this.tap = null
    } else if (this.tap) this.tap.rise(level)
    else this.tap = startPourSound()
  }

  private inRoot(x: number, y: number): Point | null {
    const matrix = this.svg.getScreenCTM()
    if (!matrix) return null
    const { left, top } = this.setup.root.getBoundingClientRect()
    const p = new DOMPoint(x, y).matrixTransform(matrix)
    return { x: p.x - left, y: p.y - top }
  }

  /** La hauteur à l'écran d'un point de la scène, depuis le haut de l'arène. */
  heightOf(y: number): number {
    return this.inRoot(0, y)?.y ?? 0
  }

  sparks(x: number, y: number, colors: readonly string[], count: number, force = 1) {
    const at = this.inRoot(x, y)
    if (at && this.setup.fx && !this.calm) burst(this.setup.fx, at, colors, count, force)
  }

  puff(x: number, y: number, count: number, color = '#e9d9b8', force = 1) {
    const at = this.inRoot(x, y)
    if (at && this.setup.fx && !this.calm) puff(this.setup.fx, at, color, count, force)
  }

  shake(force = 6) {
    if (this.calm) return
    void this.tween(
      240,
      (_, k) => place(this.world, Math.sin(k * 26) * force * (1 - k), Math.cos(k * 21) * force * 0.6 * (1 - k)),
      linear
    )
  }

  flash() {
    const { fx } = this.setup
    if (!fx || this.calm) return
    const node = document.createElement('div')
    node.className = 'rf-flash'
    node.addEventListener('animationend', () => node.remove())
    fx.append(node)
  }
}
