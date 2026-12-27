import { describe, expect, it } from 'vitest'
import { HUB_CLOSED, gameTableHref, hubViewSearch, parentHubView, readHubView, sameHubView, type HubView } from './view'

const read = (search: string) => readHubView(new URLSearchParams(search))
const view = (open: Partial<HubView>): HubView => ({ ...HUB_CLOSED, ...open })

describe('la vue du hub dans l’adresse', () => {
  it('se relit telle qu’elle s’est écrite', () => {
    const views = [
      HUB_CLOSED,
      view({ mood: 'oser' }),
      view({ mood: 'oser', game: 'dilemmes' }),
      view({ game: 'quiz' }),
      view({ mood: 'parier', game: 'purple', way: 'ici' }),
      view({ game: 'purple', way: 'chacun' }),
      view({ code: true }),
    ]
    for (const open of views) expect(sameHubView(read(hubViewSearch('', open)), open)).toBe(true)
    expect(hubViewSearch('?envie=oser&jeu=dilemmes&table=ici&code=1', HUB_CLOSED)).toBe('')
  })

  it('laisse les autres paramètres en place', () => {
    expect(hubViewSearch('?solo=1', view({ mood: 'cogiter' }))).toBe('?solo=1&envie=cogiter')
    expect(hubViewSearch('?solo=1&envie=cogiter&jeu=quiz', HUB_CLOSED)).toBe('?solo=1')
  })

  it('ignore une envie inconnue, un jeu vide, une table sans jeu ou inconnue', () => {
    expect(read('?envie=dormir&jeu=')).toEqual(HUB_CLOSED)
    expect(read('?table=ici')).toEqual(HUB_CLOSED)
    expect(read('?jeu=quiz&table=dehors')).toEqual(view({ game: 'quiz' }))
  })

  it('chaque écran se referme sur celui qu’il couvre', () => {
    expect(parentHubView(view({ mood: 'oser', game: 'dilemmes', way: 'ici' }))).toEqual(view({ mood: 'oser', game: 'dilemmes' }))
    expect(parentHubView(view({ mood: 'oser', game: 'dilemmes' }))).toEqual(view({ mood: 'oser' }))
    expect(parentHubView(view({ game: 'quiz' }))).toEqual(HUB_CLOSED)
    expect(parentHubView(view({ mood: 'oser' }))).toEqual(HUB_CLOSED)
    expect(parentHubView(view({ code: true }))).toEqual(HUB_CLOSED)
  })

  it('une page de jeu sans joueurs mène à « Qui joue ? »', () => {
    expect(gameTableHref('petit-buveur')).toBe('/jeux?jeu=petit-buveur&table=ici')
  })
})
