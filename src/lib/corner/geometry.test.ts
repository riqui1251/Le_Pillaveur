import { describe, expect, it } from 'vitest'
import { cornerLayout, roomGeometry, type RoomGeometry } from './geometry'

const OWN_PANEL = 206

/** Les écrans réels, barres du navigateur déduites. */
const PHONES = [
  [320, 568], [360, 560], [360, 616], [360, 668], [360, 740], [375, 553], [375, 629], [375, 667], [390, 664], [390, 844], [412, 780], [430, 752], [430, 932],
] as const

const roomOf = (width: number, height: number, panel = OWN_PANEL): RoomGeometry & { side: boolean } => {
  const layout = cornerLayout(width, height, panel)
  return { ...roomGeometry(layout.room.width / layout.zoom, layout.room.height / layout.zoom), side: layout.side }
}

const box = (x: number, y: number, w: number, h: number) => ({ x, y, r: x + w, b: y + h })
const overlap = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) =>
  Math.min(a.r, b.r) - Math.max(a.x, b.x) > 0.5 && Math.min(a.b, b.b) - Math.max(a.y, b.y) > 0.5

function checkRoom(g: RoomGeometry) {
  const slate = box(g.slate[0], g.slate[1], 126 * g.scale, 140 * g.scale)
  const frames = g.frames.map(([x, y]) => box(x, y, 56 * g.frameScale, 66 * g.frameScale))
  const bell = box(g.bell[0] + 12, g.bell[1] + 1, 54, 50)
  const plates = g.plates.x.map((x) => box(x, g.plates.top, g.plates.width, g.plates.height))
  const crest = box(g.crest.x, g.crest.top, g.crest.size, g.crest.size)

  for (const thing of [slate, ...frames, ...plates, crest]) {
    expect(thing.x).toBeGreaterThanOrEqual(0)
    expect(thing.r).toBeLessThanOrEqual(g.w + 0.5)
  }
  // Sous le store, au-dessus du comptoir.
  for (const thing of [slate, ...frames]) {
    expect(thing.y).toBeGreaterThanOrEqual(80)
    expect(thing.b).toBeLessThanOrEqual(g.counter + 1)
  }
  // Rien ne se marche dessus.
  frames.forEach((f, i) => {
    expect(overlap(f, slate)).toBe(false)
    expect(overlap(f, bell)).toBe(false)
    frames.slice(i + 1).forEach((other) => expect(overlap(f, other)).toBe(false))
  })
  for (const plate of plates) {
    expect(overlap(plate, crest)).toBe(false)
    expect(plate.y).toBeGreaterThanOrEqual(g.counter + 24)
    expect(plate.b).toBeLessThanOrEqual(g.h)
  }
  // Le pion tient sous l'ampoule, les pieds sur le comptoir.
  expect(g.pawn.feet).toBeGreaterThan(g.counter)
  expect(g.pawn.feet - g.pawn.width * 1.42).toBeGreaterThanOrEqual(g.lamp[1] + 77)
  expect(g.pawn.width).toBeGreaterThanOrEqual(90)
  if (g.shelf) {
    const people = g.shelf.places.map((x) => box(x, g.shelf!.people, 56, 78))
    for (const p of people) {
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.r).toBeLessThanOrEqual(g.w + 0.5)
      expect(overlap(p, slate)).toBe(false)
      frames.forEach((f) => expect(overlap(p, f)).toBe(false))
    }
    people.forEach((p, i) => people.slice(i + 1).forEach((other) => expect(overlap(p, other)).toBe(false)))
    expect(g.shelf.top).toBeLessThan(g.counter - 60)
  }
}

describe('la pièce', () => {
  it.each(PHONES)('téléphone %i × %i : rien ne déborde ni ne se chevauche', (width, height) => {
    const g = roomOf(width, height)
    expect(g.side).toBe(false)
    checkRoom(g)
  })

  it.each(PHONES)('chez quelqu’un, réglages plus hauts, %i × %i', (width, height) => {
    checkRoom(roomOf(width, height, 236))
  })

  it.each([[1280, 800], [1366, 657], [1536, 730], [1920, 969], [2560, 1300], [1024, 768], [844, 390], [740, 360], [667, 331]] as const)(
    'écran large %i × %i : les réglages passent à droite',
    (width, height) => {
      const g = roomOf(width, height)
      expect(g.side).toBe(true)
      checkRoom(g)
    }
  )

  it.each([[768, 1024], [820, 1100]] as const)('tablette debout %i × %i : la pièce s’agrandit', (width, height) => {
    expect(cornerLayout(width, height, OWN_PANEL).zoom).toBeGreaterThan(1.2)
    checkRoom(roomOf(width, height))
  })

  it('garde l’étagère sur les téléphones courants, l’abandonne sur les plus bas', () => {
    expect(roomOf(390, 664).shelf?.places).toHaveLength(4)
    expect(roomOf(375, 629).shelf).not.toBeNull()
    expect(roomOf(375, 553).shelf).toBeNull()
  })

  it('range six voisins quand la pièce est large', () => {
    expect(roomOf(1280, 800).shelf?.places).toHaveLength(6)
  })
})
