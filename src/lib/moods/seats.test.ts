import { describe, expect, it } from 'vitest'
import { seatSpots } from './seats'
import { TABLE_WAYS } from './ways'

describe('les places autour de la table', () => {
  it.each([...TABLE_WAYS])('chacun la sienne, dans le dessin (%s)', (way) => {
    for (let count = 1; count <= 30; count++) {
      const spots = seatSpots(count, way)
      expect(spots).toHaveLength(count)
      expect(new Set(spots.map((spot) => spot.left)).size, `${count} joueurs`).toBe(count)
      for (const { left, foot, width } of spots) {
        expect(left - width / 2, `${count} joueurs`).toBeGreaterThanOrEqual(-1)
        expect(left + width / 2, `${count} joueurs`).toBeLessThanOrEqual(101)
        expect(foot).toBeGreaterThan(40)
        expect(foot).toBeLessThan(90)
      }
    }
  })

  it('seul, on est au milieu ; à deux, face à face', () => {
    expect(seatSpots(1, 'ici')[0].left).toBe(50)
    const [a, b] = seatSpots(2, 'ici')
    expect(a.left + b.left).toBe(100)
    expect(a.foot).toBe(b.foot)
  })

  it('les pions rapetissent quand la table se remplit, jamais avant', () => {
    expect(seatSpots(5, 'ici')[0].width).toBe(seatSpots(2, 'ici')[0].width)
    expect(seatSpots(12, 'ici')[0].width).toBeLessThan(seatSpots(5, 'ici')[0].width)
  })

  it('ceux de devant passent devant ceux du fond', () => {
    const [front, back] = seatSpots(3, 'ici')
    expect(front.foot).toBeGreaterThan(back.foot)
    expect(front.depth).toBeGreaterThan(back.depth)
  })
})
