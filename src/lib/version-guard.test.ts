import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BUILD_HEADER, installVersionGuard, withVersionGuard } from './version-guard'

const URL_RSC = 'https://lepillaveur.fr/fr/classement?_rsc=abc'
const RSC = { headers: { rsc: '1', 'next-router-prefetch': '1' } }

function answer(build: string | null) {
  const response = new Response('contenu', {
    headers: { 'content-type': 'text/x-component', ...(build ? { [BUILD_HEADER]: build } : {}) },
  })
  Object.defineProperty(response, 'url', { value: URL_RSC })
  return response
}

const guarded = (response: Response) => withVersionGuard(vi.fn(async () => response), '5839139')

describe('withVersionGuard', () => {
  it('contenu d’une autre version (31/12, Loup-Garou) : refusé sans être lu, adresse gardée', async () => {
    const response = answer('55e1c61')
    const cancel = vi.spyOn(response.body!, 'cancel')
    const result = await guarded(response)(URL_RSC, RSC)
    expect(result.ok).toBe(false)
    expect(result.body).toBeNull()
    expect(result.url).toBe(URL_RSC)
    expect(cancel).toHaveBeenCalled()
  })

  it('même version, ou version inconnue : la réponse passe telle quelle', async () => {
    for (const build of ['5839139', null]) {
      const response = answer(build)
      expect(await guarded(response)(new URL(URL_RSC), RSC)).toBe(response)
    }
  })

  it('les appels du jeu (API) ne sont jamais touchés, même vers une autre version', async () => {
    const response = answer('55e1c61')
    expect(await guarded(response)('/api/online/rooms')).toBe(response)
    expect(await guarded(response)('/api/online/rooms', { headers: { 'content-type': 'application/json' } })).toBe(response)
  })

  it('une panne réseau reste une panne réseau', async () => {
    const failing = withVersionGuard(vi.fn(async () => { throw new TypeError('Failed to fetch') }), '5839139')
    await expect(failing(URL_RSC, RSC)).rejects.toThrow('Failed to fetch')
  })
})

describe('installVersionGuard', () => {
  it('sans numéro de version (développement) : fetch reste celui du navigateur', () => {
    const original = vi.fn()
    const scope = { fetch: original as unknown as typeof fetch }
    installVersionGuard(scope, undefined)
    expect(scope.fetch).toBe(original)
    installVersionGuard(scope, '5839139')
    expect(scope.fetch).not.toBe(original)
  })
})

describe('ce dont la garde dépend', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('le site annonce sa version sur toutes ses réponses', async () => {
    vi.stubEnv('NEXT_PUBLIC_BUILD_SHA', '55e1c61')
    vi.resetModules()
    const config = (await import('../../next.config.js')).default
    const rules = await config.headers!()
    const all = rules.find((rule) => rule.source === '/:path*')
    expect(all?.headers).toContainEqual({ key: BUILD_HEADER, value: '55e1c61' })
  })

  it('Next charge toujours la page entière sur un refus, avant de lire la réponse : à revoir s’il change', () => {
    const source = readFileSync(
      createRequire(import.meta.url).resolve('next/dist/client/components/router-reducer/fetch-server-response.js'),
      'utf8'
    )
    expect(source).toMatch(/!res\.ok \|\| !res\.body\)[\s\S]+?doMpaNavigation\(responseUrl[\s\S]+?createFromNextReadableStream\(flightStream\)/)
    expect(source).toMatch(/new URL\(browserResponse\.url, fetchUrl\)/)
  })
})
