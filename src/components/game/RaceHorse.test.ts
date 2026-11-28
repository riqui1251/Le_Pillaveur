import { describe, expect, it } from 'vitest'
import { gallopAdvance, horseTrailWidth, STRIDE_WIDTHS } from './RaceHorse'

describe('gallopAdvance — le galop suit l’avancée du cheval', () => {
  it('une foulée par distance fixe : deux fois plus vite, deux fois plus de galop', () => {
    expect(gallopAdvance(2, 72, 620)).toBeCloseTo(2 * gallopAdvance(1, 72, 620))
    expect(gallopAdvance(72 * STRIDE_WIDTHS, 72, 620)).toBeCloseTo(620)
  })

  it('la foulée se compte en largeurs de cheval : même rythme au téléphone et à la TV', () => {
    expect(gallopAdvance(10, 100, 600)).toBeCloseTo(gallopAdvance(1.12, 11.2, 600))
  })

  it('immobile, à reculons ou après un saut : pas de galop', () => {
    expect(gallopAdvance(0, 72, 620)).toBe(0)
    expect(gallopAdvance(-30, 72, 620)).toBe(0)
    expect(gallopAdvance(72, 72, 620)).toBe(0)
    expect(gallopAdvance(5, 0, 620)).toBe(0)
    expect(gallopAdvance(Number.NaN, 72, 620)).toBe(0)
  })
})

describe('horseTrailWidth — la file de pions derrière le cheval', () => {
  it('grandit avec les pions affichés, jusqu’à trois', () => {
    expect(horseTrailWidth(0, 72)).toBe(0)
    expect(horseTrailWidth(1, 72)).toBeGreaterThan(0)
    expect(horseTrailWidth(2, 72)).toBeGreaterThan(horseTrailWidth(1, 72))
    expect(horseTrailWidth(3, 72)).toBeGreaterThan(horseTrailWidth(2, 72))
    expect(horseTrailWidth(9, 72)).toBe(horseTrailWidth(3, 72))
  })

  it('suit la taille du cheval, quelle que soit l’unité', () => {
    expect(horseTrailWidth(3, 7)).toBeCloseTo(horseTrailWidth(3, 72) * (7 / 72))
  })
})
