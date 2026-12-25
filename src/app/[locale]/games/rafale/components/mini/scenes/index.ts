import type { RafaleMiniId } from '@/lib/rafale/mini'
import type { MiniScene } from '../mini-arena'
import { cacahuetes } from './cacahuetes'
import { club } from './club'
import { debout } from './debout'
import { foule } from './foule'
import { glisse } from './glisse'
import { gobelets } from './gobelets'
import { photo } from './photo'
import { pression } from './pression'
import { rond } from './rond'
import { saute } from './saute'
import { toc } from './toc'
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
}
