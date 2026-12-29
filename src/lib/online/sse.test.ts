import { describe, expect, it, vi } from 'vitest'
import { sseEvent, sseResponse, type SseStream } from './sse'

/**
 * Un flux garde un ping et des abonnements au bus : ce qui compte est qu'ils
 * soient relâchés, une fois, quelle que soit la façon dont la connexion meurt.
 */

function open(connect: (stream: SseStream) => void = () => {}) {
  const abort = new AbortController()
  const response = sseResponse(new Request('http://localhost/flux', { signal: abort.signal }), connect)
  return { abort, response, reader: response.body!.getReader() }
}

describe('sseResponse', () => {
  it('pousse des trames d’événements nommés, sans tampon intermédiaire', async () => {
    const { response, reader } = open(({ write }) => {
      write(sseEvent('ready'))
      write(sseEvent('changed', { stateVersion: 4 }))
    })
    const read = async () => new TextDecoder().decode((await reader.read()).value)

    expect(response.headers.get('content-type')).toContain('text/event-stream')
    expect(response.headers.get('x-accel-buffering')).toBe('no')
    expect(await read()).toBe('event: ready\ndata: {}\n\n')
    expect(await read()).toBe('event: changed\ndata: {"stateVersion":4}\n\n')
  })

  it.each(['abandon de la requête', 'lecteur parti'])('%s : tout est relâché une seule fois', async (how) => {
    const releases = [vi.fn(), vi.fn()]
    const { abort, reader } = open(({ onClose }) => releases.forEach((release) => onClose(release)))

    if (how === 'lecteur parti') await reader.cancel()
    else abort.abort()
    abort.abort()

    for (const release of releases) expect(release).toHaveBeenCalledTimes(1)
  })

  it('une écriture après la fermeture ne lève pas et n’envoie rien', async () => {
    let write: SseStream['write'] = () => {}
    const { abort, reader } = open((stream) => {
      write = stream.write
    })
    abort.abort()

    expect(() => write(sseEvent('ping'))).not.toThrow()
    expect((await reader.read()).done).toBe(true)
  })

  it('requête déjà abandonnée au branchement : rien ne survit', () => {
    const abort = new AbortController()
    abort.abort()
    const release = vi.fn()

    sseResponse(new Request('http://localhost/flux', { signal: abort.signal }), ({ onClose }) => onClose(release))

    expect(release).toHaveBeenCalledTimes(1)
  })

  it('ce qui s’accroche à un flux déjà fermé est relâché aussitôt', () => {
    let late: SseStream | null = null
    const { abort } = open((stream) => {
      late = stream
    })
    abort.abort()
    const release = vi.fn()

    late!.onClose(release)

    expect(release).toHaveBeenCalledTimes(1)
  })

  it('un relâchement qui échoue n’empêche pas les suivants', () => {
    const release = vi.fn()
    const { abort } = open(({ onClose }) => {
      onClose(() => {
        throw new Error('désabonnement raté')
      })
      onClose(release)
    })

    abort.abort()

    expect(release).toHaveBeenCalledTimes(1)
  })
})
