import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { HorseRosette } from './HorseRosette'

const render = (props: Parameters<typeof HorseRosette>[0]) => renderToStaticMarkup(createElement(HorseRosette, props))
const ribbonsOf = (html: string) => html.match(/<path d="M(25|39) 38/g)?.length ?? 0

describe('HorseRosette — cocarde numérotée d’un cheval', () => {
  it('porte le numéro et la couleur du cheval, plis alternés', () => {
    const html = render({ number: 3, color: '#10b981', size: 60 })
    expect(html).toMatch(/<text [^>]*>3<\/text>/)
    expect(html).toContain('fill="#10b981"')
    expect(html.match(/r="7.4"/g)).toHaveLength(12)
    expect(html).toContain('aria-hidden="true"')
  })

  it('rubans en grand, rosette seule en petit (le numéro garde la place)', () => {
    expect(ribbonsOf(render({ number: 1, color: '#ef4444', size: 84 }))).toBe(2)
    expect(ribbonsOf(render({ number: 1, color: '#ef4444', size: 30 }))).toBe(0)
    expect(ribbonsOf(render({ number: 1, color: '#ef4444', size: 7, unit: 'rem' }))).toBe(2)
    expect(ribbonsOf(render({ number: 1, color: '#ef4444', size: 2.5, unit: 'rem' }))).toBe(0)
    expect(ribbonsOf(render({ number: 1, color: '#ef4444', size: 30, ribbons: true }))).toBe(2)
  })

  it('à la TV, tailles en rem et aucun px', () => {
    const html = render({ number: 4, color: '#f59e0b', size: 2.75, unit: 'rem' })
    expect(html).toContain('width:2.75rem')
    expect(html).not.toMatch(/\d+px/)
  })
})
