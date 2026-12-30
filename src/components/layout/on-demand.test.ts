import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { nextPanelStage, onDemandPanel, onDemandPiece, type PanelStage } from './on-demand'

vi.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }))
vi.mock('@/components/ui/toast', () => ({ useToast: () => ({ showToast: () => undefined }) }))

describe('nextPanelStage', () => {
  it('monte le panneau à sa première ouverture, puis le laisse en place', () => {
    expect(nextPanelStage('idle', false)).toBe('idle')
    expect(nextPanelStage('idle', true)).toBe('on')
    expect(nextPanelStage('on', false)).toBe('on')
    expect(nextPanelStage('on', true)).toBe('on')
  })

  it('après un échec, ne redemande rien tant que le joueur n’a pas refermé puis rouvert', () => {
    const seen: PanelStage[] = []
    let stage: PanelStage = 'failed'
    for (const open of [true, true, false, false, true]) seen.push((stage = nextPanelStage(stage, open)))
    expect(seen).toEqual(['failed', 'failed', 'idle', 'idle', 'on'])
  })
})

describe('onDemandPanel et onDemandPiece', () => {
  const Inside = ({ text }: { text: string; open?: boolean }): ReactNode => text

  it('ne rend rien avant la première ouverture, et tout ensuite', () => {
    const rendered = vi.fn(Inside)
    const Panel = onDemandPanel(() => rendered, () => undefined)
    expect(renderToStaticMarkup(createElement(Panel, { text: 'le coin', open: false }))).toBe('')
    expect(rendered).not.toHaveBeenCalled()
    expect(renderToStaticMarkup(createElement(Panel, { text: 'le coin', open: true }))).toBe('le coin')
  })

  it('sans propriété `open`, un panneau monté est ouvert (le tuto)', () => {
    const Panel = onDemandPanel(() => Inside, () => undefined)
    expect(renderToStaticMarkup(createElement(Panel, { text: 'le tuto' }))).toBe('le tuto')
  })

  it('un morceau montré d’office se rend tel quel', () => {
    const Piece = onDemandPiece(() => Inside, 'à la place')
    expect(renderToStaticMarkup(createElement(Piece, { text: 'le vocal' }))).toBe('le vocal')
  })
})

/** Le contenu même de la page : sans lui, l'écran d'erreur est la bonne réponse. */
const PAGE_CONTENT = [/^app\/\[locale\]\/games\/[^/]+\/page\.tsx$/, /^app\/\[locale\]\/classement\/RankingTabs\.tsx$/]

describe('tout ce qui se charge à côté d’une page est protégé', () => {
  const src = path.join(process.cwd(), 'src')
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .map((file) => file.split(path.sep).join('/'))
    .filter((file) => /(?<!\.test)\.tsx?$/.test(file))
    .map((file) => ({ file, code: readFileSync(path.join(src, file), 'utf8') }))
    .filter(({ code }) => /from ['"]next\/dynamic['"]/.test(code))
    .map(({ file, code }) => ({ file, code: code.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '') }))
  const beside = files.filter(({ file }) => !PAGE_CONTENT.some((page) => page.test(file)))

  it('les panneaux de la barre, du compte et du tuto sont bien relevés', () => {
    const names = beside.map(({ file }) => file)
    for (const file of ['components/layout/Navbar.tsx', 'components/account/AccountSheets.tsx', 'components/tour/TourProvider.tsx']) {
      expect(names).toContain(file)
    }
  })

  it.each(beside.map(({ file, code }) => [file, code]))('%s', (_file, code) => {
    const calls = code.match(/\bdynamic\s*(?:<[^()]*>)?\(/g) ?? []
    const shielded = code.match(/\bonDemand(?:Panel|Piece)\(\s*\(\)\s*=>\s*dynamic\s*(?:<[^()]*>)?\(/g) ?? []
    expect(calls.length).toBeGreaterThan(0)
    expect(shielded.length, 'un `dynamic()` hors de onDemandPanel ou onDemandPiece : son échec ferait tomber la page').toBe(calls.length)
  })
})
