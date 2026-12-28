import type { PawnLook } from '@/lib/pawns/look'
import { loadPawnArt, pawnArtKey, pawnDataUri, pawnEyes, pawnSvg } from '@/lib/pawns/render'
import { CREAM, INK, group, line, pick, place, show } from './svg'

const VIEW_WIDTH = 100
const VIEW_HEIGHT = 142
/** Net jusqu'à une scène de 700 px de haut sur un écran à deux points par pixel. */
const PRINT_HEIGHT = 380

async function print(look: PawnLook): Promise<{ url: string; made: boolean }> {
  await loadPawnArt(pawnArtKey(look))
  try {
    const width = Math.round((PRINT_HEIGHT * VIEW_WIDTH) / VIEW_HEIGHT)
    const image = new Image()
    // Firefox ne pose pas sur un canevas un SVG qui ne dit pas sa taille.
    const svg = pawnSvg(look, { reducedMotion: true }).replace('<svg ', `<svg width="${width}" height="${PRINT_HEIGHT}" `)
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = PRINT_HEIGHT
    canvas.getContext('2d')?.drawImage(image, 0, 0, width, PRINT_HEIGHT)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve))
    if (blob) return { url: URL.createObjectURL(blob), made: true }
  } catch {
    // canevas refusé : le SVG d'origine fait l'affaire, en plus lent
  }
  return { url: pawnDataUri(look, { reducedMotion: true }), made: false }
}

/** Le trou qu'il laisserait dans un mur : sa silhouette sombre au bord crème, et ses yeux pour savoir où est le haut. */
async function cutOut(look: PawnLook, printed: Promise<string>): Promise<{ url: string; made: boolean }> {
  const url = await printed
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const { width, height } = image
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const pen = canvas.getContext('2d')
    const tinted = (color: string) => {
      const shade = document.createElement('canvas')
      shade.width = width
      shade.height = height
      const brush = shade.getContext('2d')
      if (brush) {
        brush.drawImage(image, 0, 0)
        brush.globalCompositeOperation = 'source-in'
        brush.fillStyle = color
        brush.fillRect(0, 0, width, height)
      }
      return shade
    }
    const [rim, hole] = [tinted(CREAM), tinted('#26120a')]
    const thick = width * 0.022
    for (let i = 0; i < 16; i += 1) pen?.drawImage(rim, thick * Math.cos((i * Math.PI) / 8), thick * Math.sin((i * Math.PI) / 8))
    pen?.drawImage(hole, 0, 0)
    const eyes = pawnEyes(look)
    if (pen && eyes) {
      const k = height / VIEW_HEIGHT
      pen.translate(eyes.x * k, (eyes.y + VIEW_HEIGHT - 130) * k)
      pen.rotate((eyes.tilt * Math.PI) / 180)
      pen.fillStyle = CREAM
      for (const side of [-1, 1]) {
        pen.beginPath()
        pen.ellipse((side * eyes.gap * k) / 2, 0, eyes.gap * k * 0.24, eyes.gap * k * 0.36, 0, 0, 2 * Math.PI)
        pen.fill()
      }
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve))
    if (blob) return { url: URL.createObjectURL(blob), made: true }
  } catch {
    // canevas refusé : le pion lui-même montre la pose à prendre
  }
  return { url, made: false }
}

/**
 * Les pions d'une scène, passés en image une fois pour toutes : un SVG se redessinerait à chaque pas,
 * et une foule de trente pions figerait un petit téléphone.
 */
export class PawnPrints {
  private readonly prints = new Map<string, Promise<string>>()
  private readonly made: string[] = []
  private closed = false

  of(look: PawnLook): Promise<string> {
    return this.keep(look, 'pion', () => print(look))
  }

  /** Le trou à sa forme, du même cadre que le pion. */
  holeOf(look: PawnLook): Promise<string> {
    return this.keep(look, 'trou', () => cutOut(look, this.of(look)))
  }

  private keep(look: PawnLook, what: string, make: () => Promise<{ url: string; made: boolean }>): Promise<string> {
    const key = [what, look.style, look.shape, look.finish, look.hat, look.acc, look.base].join('|')
    const known = this.prints.get(key)
    if (known) return known
    const printed = make().then(({ url, made }) => {
      if (made && this.closed) URL.revokeObjectURL(url)
      else if (made) this.made.push(url)
      return url
    })
    this.prints.set(key, printed)
    return printed
  }

  close() {
    this.closed = true
    this.made.splice(0).forEach((url) => URL.revokeObjectURL(url))
  }
}

export type StagePawnOptions = {
  height?: number
  x?: number
  y?: number
  mirrored?: boolean
  shadow?: boolean
  /** Le pion du joueur : il n'apparaît qu'une fois sauté de son bouton. */
  mine?: boolean
}

/** Un pion debout dans la scène ; (x, y) : le milieu de son socle. */
export class StagePawn {
  readonly node: SVGGElement
  readonly height: number
  x: number
  y: number
  /** Hauteur au-dessus du sol. */
  lift = 0
  /** Penché, en degrés. */
  tilt = 0
  /** Écrasé ou étiré : 1 = sa taille. */
  tall = 1
  size = 1
  private readonly body: SVGElement
  private readonly ground: SVGElement | null
  private readonly mirrored: boolean
  private lids: SVGGElement | null = null

  constructor(
    parent: Element,
    prints: PawnPrints,
    private readonly look: PawnLook,
    { height = 92, x = 0, y = 0, mirrored = false, shadow = true, mine = false }: StagePawnOptions = {}
  ) {
    const k = height / VIEW_HEIGHT
    this.height = height
    this.x = x
    this.y = y
    this.mirrored = mirrored
    this.node = group(
      parent,
      (shadow
        ? `<ellipse class="ground" cx="${height * 0.02}" cy="${-height * 0.012}" rx="${height * 0.31}" ry="${height * 0.062}" fill="#120804"/>`
        : '') +
        `<g class="body"><image x="${-50 * k}" y="${-138 * k}" width="${VIEW_WIDTH * k}" height="${VIEW_HEIGHT * k}"/></g>`
    )
    if (mine) this.node.setAttribute('class', 'mine')
    this.body = pick(this.node, '.body')
    this.ground = shadow ? pick(this.node, '.ground') : null
    const image = pick(this.node, 'image')
    void prints.of(look).then((url) => image.setAttribute('href', url))
    this.draw()
  }

  moveTo(x: number, y: number) {
    this.x = x
    this.y = y
    this.draw()
  }

  draw() {
    place(this.node, this.x, this.y, this.size === 1 ? '' : `scale(${this.size.toFixed(3)})`)
    this.body.setAttribute(
      'transform',
      `translate(0 ${(-this.lift).toFixed(2)}) rotate(${this.tilt.toFixed(2)}) scale(${this.mirrored ? -1 : 1} ${this.tall.toFixed(3)})`
    )
    this.ground?.setAttribute('opacity', (0.34 / (1 + this.lift / 40)).toFixed(2))
  }

  /** Ferme les yeux : deux paupières posées là où le dessin a les siens. */
  sleep(asleep: boolean) {
    if (!this.lids && asleep) {
      const eyes = pawnEyes(this.look)
      if (!eyes) return
      const k = this.height / VIEW_HEIGHT
      const gap = eyes.gap * k
      const lid = (side: number) =>
        `<g transform="translate(${(side * gap) / 2} 0)"><ellipse rx="${0.38 * gap}" ry="${0.62 * gap}" fill="${eyes.lid}"/>` +
        `${line(`M${-0.3 * gap} ${0.04 * gap}Q0 ${0.42 * gap} ${0.3 * gap} ${0.04 * gap}`, INK, 3.4 * k)}</g>`
      this.lids = group(this.body, lid(-1) + lid(1))
      this.lids.setAttribute('transform', `translate(${(eyes.x - 50) * k} ${(eyes.y - 126) * k}) rotate(${eyes.tilt})`)
    }
    if (this.lids) show(this.lids, asleep)
  }
}

export class StageHole {
  readonly node: SVGGElement

  constructor(parent: Element, prints: PawnPrints, look: PawnLook, height: number) {
    const k = height / VIEW_HEIGHT
    this.node = group(parent, `<image x="${-50 * k}" y="${-138 * k}" width="${VIEW_WIDTH * k}" height="${VIEW_HEIGHT * k}"/>`)
    const image = pick(this.node, 'image')
    void prints.holeOf(look).then((url) => image.setAttribute('href', url))
  }
}
