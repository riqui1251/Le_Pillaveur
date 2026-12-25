import type { SeededRng } from '@/lib/petit-buveur/rng'
import type { RafalePace } from '../bots'
import { cacahuetes, type CacahuetesMeasure, type CacahuetesPlan } from './cacahuetes'
import { club, type ClubMeasure, type ClubPlan } from './club'
import { debout, type DeboutMeasure, type DeboutPlan } from './debout'
import { foule, type FouleMeasure, type FoulePlan } from './foule'
import { glisse, type GlisseMeasure, type GlissePlan } from './glisse'
import { gobelets, type GobeletsMeasure, type GobeletsPlan } from './gobelets'
import { isMiniId, type RafaleMiniId } from './ids'
import type { MiniGame, MiniLabel, MiniWord } from './kit'
import { photo, type PhotoMeasure, type PhotoPlan } from './photo'
import { pression, type PressionMeasure, type PressionPlan } from './pression'
import { rond, type RondMeasure, type RondPlan } from './rond'
import { saute, type SauteMeasure, type SautePlan } from './saute'
import { toc, type TocMeasure, type TocPlan } from './toc'
import { zinc, type ZincMeasure, type ZincPlan } from './zinc'

export { RAFALE_MINI_IDS, isMiniId, type RafaleMiniId } from './ids'
export { MINI_LEAD_IN_MS, type MiniLabel, type MiniWord } from './kit'

export type MiniPlan =
  | RondPlan
  | ZincPlan
  | PhotoPlan
  | TocPlan
  | GlissePlan
  | ClubPlan
  | GobeletsPlan
  | FoulePlan
  | CacahuetesPlan
  | SautePlan
  | DeboutPlan
  | PressionPlan

export type MiniMeasure =
  | RondMeasure
  | ZincMeasure
  | PhotoMeasure
  | TocMeasure
  | GlisseMeasure
  | ClubMeasure
  | GobeletsMeasure
  | FouleMeasure
  | CacahuetesMeasure
  | SauteMeasure
  | DeboutMeasure
  | PressionMeasure

export type MiniPlanOf<K extends RafaleMiniId> = Extract<MiniPlan, { id: K }>
export type MiniMeasureOf<K extends RafaleMiniId> = Extract<MiniMeasure, { id: K }>

const MINI_GAMES: { readonly [K in RafaleMiniId]: MiniGame<MiniPlanOf<K>, MiniMeasureOf<K>> } = {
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

/** TypeScript ne voit pas que l'id d'un plan désigne toujours ses propres règles. */
const rulesOf = (id: RafaleMiniId) => MINI_GAMES[id] as unknown as MiniGame<MiniPlan, MiniMeasure>

export const isMiniPlan = (plan: { id: string }): plan is MiniPlan => isMiniId(plan.id)
export const isMiniMeasure = (measure: { id: string }): measure is MiniMeasure => isMiniId(measure.id)

export const drawMini = (id: RafaleMiniId, rng: SeededRng, speed: number): MiniPlan => rulesOf(id).draw(rng, speed)
export const miniPoints = (plan: MiniPlan, measure: MiniMeasure): number => rulesOf(plan.id).points(plan, measure)
export const miniWord = (plan: MiniPlan, measure: MiniMeasure): MiniWord => rulesOf(plan.id).word(plan, measure)
export const miniLabel = (plan: MiniPlan, measure: MiniMeasure): MiniLabel => rulesOf(plan.id).label(plan, measure)
export const parseMini = (plan: MiniPlan, raw: Record<string, unknown>): MiniMeasure | null => rulesOf(plan.id).parse(plan, raw)
export const miniIdle = (plan: MiniPlan): MiniMeasure => rulesOf(plan.id).idle(plan)
export const miniPlayMs = (plan: MiniPlan): number => rulesOf(plan.id).playMs(plan)
export const miniMinMs = (plan: MiniPlan, measure: MiniMeasure): number => rulesOf(plan.id).minMs(plan, measure)

const SKILL: Readonly<Record<RafalePace, number>> = { fast: 0.8, medium: 0.6, slow: 0.4 }

export const miniBot = (plan: MiniPlan, pace: RafalePace, rng: SeededRng): MiniMeasure => rulesOf(plan.id).bot(plan, rng, SKILL[pace])

/** Le temps de lire le résultat dans la scène, avant les points. */
export const MINI_REVEAL_MS: Readonly<Record<RafaleMiniId, number>> = {
  rond: 900,
  zinc: 720,
  photo: 1_260,
  toc: 1_340,
  glisse: 260,
  club: 960,
  gobelets: 1_200,
  foule: 840,
  cacahuetes: 540,
  saute: 560,
  debout: 860,
  pression: 820,
}
