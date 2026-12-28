import type { SeededRng } from '@/lib/petit-buveur/rng'
import type { RafalePace } from '../bots'
import { ane, type AneMeasure, type AnePlan } from './ane'
import { artifice, type ArtificeMeasure, type ArtificePlan } from './artifice'
import { bulles, type BullesMeasure, type BullesPlan } from './bulles'
import { cacahuetes, type CacahuetesMeasure, type CacahuetesPlan } from './cacahuetes'
import { chaises, type ChaisesMeasure, type ChaisesPlan } from './chaises'
import { chenille, type ChenilleMeasure, type ChenillePlan } from './chenille'
import { cible, type CibleMeasure, type CiblePlan } from './cible'
import { cles, type ClesMeasure, type ClesPlan } from './cles'
import { club, type ClubMeasure, type ClubPlan } from './club'
import { couloir, type CouloirMeasure, type CouloirPlan } from './couloir'
import { crepe, type CrepeMeasure, type CrepePlan } from './crepe'
import { danse, type DanseMeasure, type DansePlan } from './danse'
import { debout, type DeboutMeasure, type DeboutPlan } from './debout'
import { foule, type FouleMeasure, type FoulePlan } from './foule'
import { fusee, type FuseeMeasure, type FuseePlan } from './fusee'
import { glisse, type GlisseMeasure, type GlissePlan } from './glisse'
import { gobelets, type GobeletsMeasure, type GobeletsPlan } from './gobelets'
import { houla, type HoulaMeasure, type HoulaPlan } from './houla'
import { isMiniId, type RafaleMiniId } from './ids'
import { jackpot, type JackpotMeasure, type JackpotPlan } from './jackpot'
import { karaoke, type KaraokeMeasure, type KaraokePlan } from './karaoke'
import type { MiniGame, MiniLabel, MiniWord } from './kit'
import { lave, type LaveMeasure, type LavePlan } from './lave'
import { limbo, type LimboMeasure, type LimboPlan } from './limbo'
import { mur, type MurMeasure, type MurPlan } from './mur'
import { pailles, type PaillesMeasure, type PaillesPlan } from './pailles'
import { photo, type PhotoMeasure, type PhotoPlan } from './photo'
import { pont, type PontMeasure, type PontPlan } from './pont'
import { poupees, type PoupeesMeasure, type PoupeesPlan } from './poupees'
import { pression, type PressionMeasure, type PressionPlan } from './pression'
import { rasbord, type RasbordMeasure, type RasbordPlan } from './rasbord'
import { rond, type RondMeasure, type RondPlan } from './rond'
import { sabre, type SabreMeasure, type SabrePlan } from './sabre'
import { salto, type SaltoMeasure, type SaltoPlan } from './salto'
import { saute, type SauteMeasure, type SautePlan } from './saute'
import { slalom, type SlalomMeasure, type SlalomPlan } from './slalom'
import { tartes, type TartesMeasure, type TartesPlan } from './tartes'
import { taupes, type TaupesMeasure, type TaupesPlan } from './taupes'
import { toc, type TocMeasure, type TocPlan } from './toc'
import { torchon, type TorchonMeasure, type TorchonPlan } from './torchon'
import { traverse, type TraverseMeasure, type TraversePlan } from './traverse'
import { verres, type VerresMeasure, type VerresPlan } from './verres'
import { videur, type VideurMeasure, type VideurPlan } from './videur'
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
  | TaupesPlan
  | VerresPlan
  | PoupeesPlan
  | CiblePlan
  | TorchonPlan
  | CouloirPlan
  | FuseePlan
  | PontPlan
  | KaraokePlan
  | VideurPlan
  | ChenillePlan
  | LavePlan
  | MurPlan
  | SabrePlan
  | CrepePlan
  | ChaisesPlan
  | AnePlan
  | JackpotPlan
  | ArtificePlan
  | SaltoPlan
  | SlalomPlan
  | RasbordPlan
  | LimboPlan
  | ClesPlan
  | PaillesPlan
  | BullesPlan
  | TartesPlan
  | HoulaPlan
  | DansePlan
  | TraversePlan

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
  | TaupesMeasure
  | VerresMeasure
  | PoupeesMeasure
  | CibleMeasure
  | TorchonMeasure
  | CouloirMeasure
  | FuseeMeasure
  | PontMeasure
  | KaraokeMeasure
  | VideurMeasure
  | ChenilleMeasure
  | LaveMeasure
  | MurMeasure
  | SabreMeasure
  | CrepeMeasure
  | ChaisesMeasure
  | AneMeasure
  | JackpotMeasure
  | ArtificeMeasure
  | SaltoMeasure
  | SlalomMeasure
  | RasbordMeasure
  | LimboMeasure
  | ClesMeasure
  | PaillesMeasure
  | BullesMeasure
  | TartesMeasure
  | HoulaMeasure
  | DanseMeasure
  | TraverseMeasure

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
  taupes: 700,
  verres: 620,
  poupees: 760,
  cible: 760,
  torchon: 760,
  couloir: 820,
  fusee: 620,
  pont: 520,
  karaoke: 760,
  videur: 620,
  chenille: 760,
  lave: 620,
  mur: 560,
  sabre: 560,
  crepe: 700,
  chaises: 760,
  ane: 700,
  jackpot: 820,
  artifice: 900,
  salto: 640,
  slalom: 600,
  rasbord: 680,
  limbo: 620,
  cles: 900,
  pailles: 560,
  bulles: 700,
  tartes: 560,
  houla: 620,
  danse: 700,
  traverse: 640,
}
