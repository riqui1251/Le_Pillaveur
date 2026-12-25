/** Les mini-jeux dessinés pour La Rafale : une scène entière, un geste chacun. */
export const RAFALE_MINI_IDS = [
  'rond',
  'zinc',
  'photo',
  'toc',
  'glisse',
  'club',
  'gobelets',
  'foule',
  'cacahuetes',
  'saute',
  'debout',
  'pression',
] as const
export type RafaleMiniId = (typeof RAFALE_MINI_IDS)[number]

export function isMiniId(id: string): id is RafaleMiniId {
  return (RAFALE_MINI_IDS as readonly string[]).includes(id)
}

/** Le geste de chaque mini-jeu : deux manches qui se suivent n'ont jamais le même. */
export type MiniGesture = 'drag' | 'hold' | 'tap' | 'rhythm' | 'choose'
export const MINI_GESTURES: Readonly<Record<RafaleMiniId, MiniGesture>> = {
  rond: 'drag',
  cacahuetes: 'drag',
  glisse: 'drag',
  zinc: 'hold',
  pression: 'hold',
  photo: 'tap',
  club: 'tap',
  saute: 'tap',
  toc: 'rhythm',
  debout: 'rhythm',
  gobelets: 'choose',
  foule: 'choose',
}

/** Se comprennent sans lire : l'un d'eux ouvre toujours la série. */
export const MINI_OPENERS: readonly RafaleMiniId[] = ['saute', 'cacahuetes', 'foule', 'pression', 'club']
