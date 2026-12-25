import type { ArenaBody } from '@/app/[locale]/games/rafale/components/use-arena-body'
import type { RafaleText } from '@/app/[locale]/games/rafale/components/use-rafale-text'
import type { RafaleClientView } from '@/lib/rafale/online-view'
import type { RafaleTableSeat } from '@/lib/rafale/table-seats'

/** Ce que chaque écran de la table reçoit. */
export type StageProps = {
  view: RafaleClientView
  /** Le joueur de ce téléphone ; null s'il regarde. */
  me: RafaleTableSeat | null
  others: readonly RafaleTableSeat[]
  body: ArenaBody
  text: RafaleText
  /** L'heure du serveur, lue maintenant. */
  serverNow: () => number
  /** Ce que le lecteur d'écran doit dire. */
  say: (voice: string) => void
}
