import type { RafaleMiniId } from '@/lib/rafale/mini'
import type { MiniScene } from '../mini-arena'
import { ane } from './ane'
import { artifice } from './artifice'
import { bulles } from './bulles'
import { cacahuetes } from './cacahuetes'
import { chaises } from './chaises'
import { chenille } from './chenille'
import { cible } from './cible'
import { cles } from './cles'
import { club } from './club'
import { couloir } from './couloir'
import { crepe } from './crepe'
import { danse } from './danse'
import { debout } from './debout'
import { foule } from './foule'
import { fusee } from './fusee'
import { glisse } from './glisse'
import { gobelets } from './gobelets'
import { houla } from './houla'
import { jackpot } from './jackpot'
import { karaoke } from './karaoke'
import { lave } from './lave'
import { limbo } from './limbo'
import { mur } from './mur'
import { pailles } from './pailles'
import { photo } from './photo'
import { pont } from './pont'
import { poupees } from './poupees'
import { pression } from './pression'
import { rasbord } from './rasbord'
import { rond } from './rond'
import { sabre } from './sabre'
import { salto } from './salto'
import { saute } from './saute'
import { slalom } from './slalom'
import { tartes } from './tartes'
import { taupes } from './taupes'
import { toc } from './toc'
import { torchon } from './torchon'
import { traverse } from './traverse'
import { verres } from './verres'
import { videur } from './videur'
import { zinc } from './zinc'

export const MINI_SCENES: { readonly [K in RafaleMiniId]: MiniScene<K> } = {
  rond,
  zinc,
  photo,
  toc,
  glisse,
  club,
  gobelets,
  foule,
  cacahuetes,
  saute,
  debout,
  pression,
  taupes,
  verres,
  poupees,
  cible,
  torchon,
  couloir,
  fusee,
  pont,
  karaoke,
  videur,
  chenille,
  lave,
  mur,
  sabre,
  crepe,
  chaises,
  ane,
  jackpot,
  artifice,
  salto,
  slalom,
  rasbord,
  limbo,
  cles,
  pailles,
  bulles,
  tartes,
  houla,
  danse,
  traverse,
}
