import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSaver } from './saver'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const setup = () => {
  const answers: ((value: string | null) => void)[] = []
  const send = vi.fn((_draft: string) => new Promise<string | null>((resolve) => answers.push(resolve)))
  const onSaved = vi.fn()
  const onFailed = vi.fn()
  const saver = createSaver<string>({ send, onSaved, onFailed, wait: 400 })
  const answer = async (value: string | null) => {
    answers.shift()!(value)
    await vi.advanceTimersByTimeAsync(0)
  }
  return { saver, send, onSaved, onFailed, answer }
}

describe('la file d’enregistrement', () => {
  it('n’envoie que le dernier état d’une rafale', async () => {
    const { saver, send, onSaved, answer } = setup()
    saver.push('a')
    await vi.advanceTimersByTimeAsync(300)
    saver.push('b')
    await vi.advanceTimersByTimeAsync(399)
    expect(send).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(send.mock.calls).toEqual([['b']])
    await answer('b')
    expect(onSaved).toHaveBeenCalledWith('b')
  })

  it('jamais deux envois à la fois : la suite part après, et elle seule est annoncée', async () => {
    const { saver, send, onSaved, answer } = setup()
    saver.push('a')
    await vi.advanceTimersByTimeAsync(400)
    saver.push('b')
    await vi.advanceTimersByTimeAsync(400)
    expect(send).toHaveBeenCalledTimes(1)
    await answer('a')
    expect(onSaved).not.toHaveBeenCalled()
    expect(send.mock.calls).toEqual([['a'], ['b']])
    await answer('b')
    expect(onSaved.mock.calls).toEqual([['b']])
  })

  it('la fermeture envoie tout de suite ce qui attendait, une seule fois', async () => {
    const { saver, send, answer } = setup()
    saver.push('a')
    void saver.flush()
    expect(send).toHaveBeenCalledTimes(1)
    await answer('a')
    await vi.advanceTimersByTimeAsync(1000)
    void saver.flush()
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('un envoi raté se dit, reste en attente et repart', async () => {
    const { saver, send, onSaved, onFailed, answer } = setup()
    saver.push('a')
    await vi.advanceTimersByTimeAsync(400)
    await answer(null)
    expect(onFailed).toHaveBeenCalledTimes(1)
    void saver.flush()
    expect(send.mock.calls).toEqual([['a'], ['a']])
    await answer('a')
    expect(onSaved).toHaveBeenCalledWith('a')
  })

  it('un réseau coupé compte comme un raté, et le plus récent l’emporte', async () => {
    const onFailed = vi.fn()
    const send = vi.fn().mockRejectedValueOnce(new Error('réseau')).mockResolvedValue('b')
    const saver = createSaver<string>({ send, onSaved: vi.fn(), onFailed, wait: 400 })
    saver.push('a')
    await vi.advanceTimersByTimeAsync(400)
    expect(onFailed).toHaveBeenCalled()
    saver.push('b')
    await vi.advanceTimersByTimeAsync(400)
    expect(send.mock.calls).toEqual([['a'], ['b']])
  })
})
