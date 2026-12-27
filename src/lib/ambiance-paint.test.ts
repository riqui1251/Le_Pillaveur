import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AMBIANCE_STORAGE_KEY, readLocalAmbianceMode } from './ambiance-mode'
import { AMBIANCE_BOOT, STORE_BLUE, STORE_RED, paintAmbiance } from './ambiance-paint'
import { APP_USER_AGENT_MARKER } from './native-app'

type Meta = { id: string; name: string; content: string; remove: () => void }

/** Une page avec la balise theme-color de Next, son stockage et, dans l'app, son pont. */
function stubPage({
  stored = null,
  refused = false,
  bridge = false,
  marker = false,
  teinter = vi.fn(() => Promise.resolve()),
  plugin = true,
}: {
  stored?: string | null
  refused?: boolean
  bridge?: boolean
  marker?: boolean
  teinter?: (options: { bleu: boolean }) => Promise<unknown>
  plugin?: boolean
} = {}) {
  const head: Meta[] = []
  const make = (id = '', name = '', content = ''): Meta => {
    const meta = { id, name, content, remove: () => void head.splice(head.indexOf(meta), 1) }
    return meta
  }
  head.push(make('', 'theme-color', STORE_RED))
  const attributes = new Map<string, string>()
  const localStorage = {
    getItem: (key: string) => {
      if (refused) throw new Error('SecurityError')
      return key === AMBIANCE_STORAGE_KEY ? stored : null
    },
  }
  vi.stubGlobal('localStorage', localStorage)
  vi.stubGlobal('navigator', { userAgent: marker ? `Mozilla/5.0 ${APP_USER_AGENT_MARKER}/1` : 'Mozilla/5.0' })
  vi.stubGlobal('window', {
    localStorage,
    ...(bridge
      ? { Capacitor: { isNativePlatform: () => true, Plugins: plugin ? { Bandes: { teinter } } : {} } }
      : {}),
  })
  vi.stubGlobal('document', {
    documentElement: {
      setAttribute: (name: string, value: string) => attributes.set(name, value),
      removeAttribute: (name: string) => attributes.delete(name),
    },
    head: {
      get firstChild() {
        return head[0] ?? null
      },
      insertBefore: (node: Meta, before: Meta | null) => head.splice(before ? head.indexOf(before) : head.length, 0, node),
      prepend: (node: Meta) => head.unshift(node),
    },
    createElement: () => make(),
    getElementById: (id: string) => head.find((meta) => meta.id === id) ?? null,
  })
  return {
    boot: () => new Function(AMBIANCE_BOOT)(),
    ambiance: () => attributes.get('data-ambiance'),
    // Le navigateur retient la première balise theme-color du document.
    barColor: () => head.find((meta) => meta.name === 'theme-color')?.content,
    metas: head,
    teinter,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('AMBIANCE_BOOT', () => {
  it('décide comme readLocalAmbianceMode, sur le site comme dans l’app', () => {
    for (const stored of [null, 'soft', 'alcool', 'autre'])
      for (const refused of [false, true])
        for (const bridge of [false, true])
          for (const marker of [false, true]) {
            const page = stubPage({ stored, refused, bridge, marker })
            page.boot()
            const soft = readLocalAmbianceMode() === 'soft'
            const cas = JSON.stringify({ stored, refused, bridge, marker })
            expect(page.ambiance(), cas).toBe(soft ? 'soft' : undefined)
            expect(page.barColor(), cas).toBe(soft ? STORE_BLUE : STORE_RED)
            expect(page.teinter, cas).toHaveBeenCalledTimes(soft && bridge ? 1 : 0)
          }
  })

  it('app d’avant les bandes : le store est bleu, sans erreur', () => {
    const page = stubPage({ stored: 'soft', bridge: true, plugin: false })
    expect(page.boot).not.toThrow()
    expect(page.ambiance()).toBe('soft')
  })
})

describe('paintAmbiance', () => {
  it('après AMBIANCE_BOOT, ne pose pas une seconde balise', () => {
    const page = stubPage({ stored: 'soft' })
    page.boot()
    paintAmbiance(true)
    expect(page.metas).toHaveLength(2)
    expect(page.barColor()).toBe(STORE_BLUE)
  })

  it('suit la bascule dans les deux sens, et rend sa balise à Next', () => {
    const page = stubPage({ bridge: true })
    paintAmbiance(true)
    expect(page.ambiance()).toBe('soft')
    expect(page.barColor()).toBe(STORE_BLUE)
    paintAmbiance(false)
    expect(page.ambiance()).toBeUndefined()
    expect(page.metas).toHaveLength(1)
    expect(page.barColor()).toBe(STORE_RED)
    expect(vi.mocked(page.teinter).mock.calls).toEqual([[{ bleu: true }], [{ bleu: false }]])
  })

  it('site, app sans les bandes ou pont en panne : jamais d’erreur', async () => {
    stubPage()
    expect(() => paintAmbiance(true)).not.toThrow()
    stubPage({ bridge: true, plugin: false })
    expect(() => paintAmbiance(true)).not.toThrow()
    stubPage({ bridge: true, teinter: () => Promise.reject(new Error('UNIMPLEMENTED')) })
    expect(() => paintAmbiance(true)).not.toThrow()
    await Promise.resolve()
  })
})

describe('teintes du store', () => {
  it('les mêmes dans globals.css et dans l’application Android', () => {
    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8')
    expect([...css.matchAll(/--action: (#[0-9a-f]{6});/g)].map((m) => m[1])).toEqual([STORE_RED, STORE_BLUE])
    const xml = readFileSync(join(process.cwd(), 'mobile/android/app/src/main/res/values/colors.xml'), 'utf8')
    const couleur = (name: string) => new RegExp(`<color name="${name}">(#[0-9A-Fa-f]{6})</color>`).exec(xml)?.[1].toLowerCase()
    expect([couleur('store_red'), couleur('store_blue')]).toEqual([STORE_RED, STORE_BLUE])
  })
})
