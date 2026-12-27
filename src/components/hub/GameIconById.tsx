import type { ComponentType, CSSProperties } from 'react'
import {
  AbcSheetIcon,
  BalloonIcon,
  BeerIcon,
  BlackjackIcon,
  BluffCardsIcon,
  CodeKeyIcon,
  CrayonIcon,
  CrosshairIcon,
  CrownCardIcon,
  DestinyFingerIcon,
  Dice1220Icon,
  DieThreeIcon,
  DilemmaScaleIcon,
  EstimateRulerIcon,
  ForeheadPhoneIcon,
  FuseBombIcon,
  GenericGameIcon,
  HangmanIcon,
  HiLoIcon,
  HorseIcon,
  KingsCupIcon,
  LiarDiceIcon,
  MaskIcon,
  PhoneSketchIcon,
  PilePoilIcon,
  PlinkoIcon,
  PurpleIcon,
  PyramidIcon,
  QuickDrawIcon,
  QuizBoltIcon,
  RafaleIcon,
  ShipIcon,
  SpyGlassIcon,
  TabooIcon,
  TrapNumberIcon,
  TrialMotoIcon,
  TruthDareIcon,
  UncensoredIcon,
  WheelIcon,
  WolfIcon,
  type IconProps,
} from '@/components/icons/GameIcons'
import { getGameById } from '@/lib/games'
import { suitIsRed } from '@/components/ui/PlayingCard'
import { cn } from '@/lib/utils'

/** Icône de chaque jeu du catalogue ; un id inconnu retombe sur le jeton générique. */
export const GAME_ICONS: Record<string, ComponentType<IconProps>> = {
  rafale: RafaleIcon,
  'monsieur-3': DieThreeIcon,
  pmu: HorseIcon,
  'petit-buveur': BeerIcon,
  'hi-lo': HiLoIcon,
  purple: PurpleIcon,
  blackjack: BlackjackIcon,
  pyramide: PyramidIcon,
  plinko: PlinkoIcon,
  '1220': Dice1220Icon,
  'toucher-coule': ShipIcon,
  menteur: LiarDiceIcon,
  imposteur: MaskIcon,
  quiz: QuizBoltIcon,
  'loup-garou': WolfIcon,
  bluff: BluffCardsIcon,
  espion: SpyGlassIcon,
  tabou: TabooIcon,
  crobard: CrayonIcon,
  'sans-filtre': UncensoredIcon,
  'mots-codes': CodeKeyIcon,
  dilemmes: DilemmaScaleIcon,
  'petit-bac': AbcSheetIcon,
  president: CrownCardIcon,
  'telephone-dessine': PhoneSketchIcon,
  'roue-des-gorgees': WheelIcon,
  'ballon-surprise': BalloonIcon,
  'petits-points': CrosshairIcon,
  pendu: HangmanIcon,
  'trial-poursuite': TrialMotoIcon,
  'chiffre-piege': TrapNumberIcon,
  'cap-ou-pas-cap': TruthDareIcon,
  'vue-de-nez': EstimateRulerIcon,
  'front-colle': ForeheadPhoneIcon,
  'coupe-du-roi': KingsCupIcon,
  'patate-chaude': FuseBombIcon,
  'pile-poil': PilePoilIcon,
  degaine: QuickDrawIcon,
  'doigt-du-destin': DestinyFingerIcon,
}

/**
 * Surface sur laquelle l'icône est posée — décide la couleur du corps ET de
 * l'accent, pour ne jamais retomber sur un accord illisible :
 * - `auto` : le support courant. Encre et accent rouge sur le papier, crème et
 *   accent or sur le feutre.
 * - `card` : une carte à jouer. Encre, accent rouge pour ♥♦, monochrome pour ♠♣.
 * - `gold` : pastille ou bouton or. Encre, monochrome (le rouge y tombe à
 *   2,65:1, la crème à 1,9:1).
 */
export type GameIconSurface = 'auto' | 'card' | 'gold'

/** Teinte de l'accent quand on la force (`none` = monochrome). */
export type GameIconAccent = 'pop' | 'red' | 'none'

const ACCENT_VALUE: Record<GameIconAccent, string> = {
  pop: 'rgb(var(--pop-rgb))',
  red: 'rgb(var(--suit-red-rgb))',
  none: 'currentColor',
}

const SURFACE_BODY: Record<GameIconSurface, string> = {
  auto: 'text-ink',
  card: 'text-coal',
  gold: 'text-coal',
}

function surfaceAccent(surface: GameIconSurface, id: string): GameIconAccent {
  if (surface === 'card') {
    const suit = getGameById(id)?.suit
    return suit && suitIsRed(suit) ? 'red' : 'none'
  }
  return surface === 'auto' ? 'pop' : 'none'
}

/**
 * Icône SVG d'un jeu. Sans `surface` ni `accent`, la couleur du corps vient du
 * `className` (ou du parent) et l'accent hérite de `--icon-accent`, sinon il
 * suit le corps : monochrome, lisible partout. Taille minimale : h-5 w-5.
 */
export function GameIconById({
  id,
  className,
  surface,
  accent,
}: {
  id: string
  className?: string
  surface?: GameIconSurface
  accent?: GameIconAccent
}) {
  const Icon = GAME_ICONS[id] ?? GenericGameIcon
  const tone = accent ?? (surface ? surfaceAccent(surface, id) : undefined)
  const style = tone ? ({ '--icon-accent': ACCENT_VALUE[tone] } as CSSProperties) : undefined
  return <Icon className={cn('h-6 w-6', surface && SURFACE_BODY[surface], className)} style={style} />
}
