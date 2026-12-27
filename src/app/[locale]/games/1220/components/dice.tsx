"use client"

import { useTranslations } from "next-intl"
import { motion, useReducedMotion } from "framer-motion"

/**
 * Les deux dés du 1220 et leur somme, partagés par le jeu local et la version
 * en ligne : la table qui passe d'un mode à l'autre retrouve les mêmes dés.
 */

const DIE_BOX = "relative h-[5.75rem] w-[5.75rem] sm:h-28 sm:w-28"
const DIE_LETTERS = { fontFamily: "var(--font-poster)" }

function polygon(sides: number, radius: number): string {
  return Array.from({ length: sides }, (_, i) => {
    const a = (Math.PI * 2 * i) / sides - Math.PI / 2
    return `${50 + radius * Math.cos(a)},${50 + radius * Math.sin(a)}`
  }).join(" ")
}

/** D12 : pentagone (face de dodécaèdre), aplat or. */
function DieD12({ value, rolling, still }: { value: number | null; rolling: boolean; still: boolean }) {
  return (
    <motion.div
      animate={rolling && !still
        ? { rotate: [0, 72, 144, 216, 288, 360], scale: [1, 1.1, 0.95, 1.08, 0.97, 1] }
        : {}}
      transition={{ duration: 0.7, ease: "easeInOut" }}
      className={DIE_BOX}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
        <polygon points={polygon(5, 47)} fill="var(--gold)" stroke="var(--coal)" strokeWidth="3.5" strokeLinejoin="round" />
        <polygon points={polygon(5, 34)} fill="none" stroke="var(--coal)" strokeOpacity="0.25" strokeWidth="2" />
        <text x="50" y="53" dominantBaseline="central" textAnchor="middle" fontSize="44" style={DIE_LETTERS} fill="var(--coal)">
          {value ?? "?"}
        </text>
      </svg>
    </motion.div>
  )
}

/** D20 : triangle (face d'icosaèdre), aplat de la couleur d'action. */
function DieD20({ value, rolling, still }: { value: number | null; rolling: boolean; still: boolean }) {
  return (
    <motion.div
      animate={rolling && !still
        ? { rotate: [0, -120, -240, -360], scale: [1, 1.12, 0.94, 1.06, 0.98, 1] }
        : {}}
      transition={{ duration: 0.7, ease: "easeInOut" }}
      className={DIE_BOX}
    >
      <svg viewBox="0 0 100 88" className="h-full w-full" aria-hidden>
        <polygon points="50,4 96,83 4,83" fill="var(--action)" stroke="var(--coal)" strokeWidth="3.5" strokeLinejoin="round" />
        <text x="50" y="59" dominantBaseline="central" textAnchor="middle" fontSize="38" style={DIE_LETTERS} fill="var(--cream)">
          {value ?? "?"}
        </text>
      </svg>
    </motion.div>
  )
}

export interface DiceBoardProps {
  /** null avant le premier lancer : faces « ? », somme « – ». */
  d12: number | null
  d20: number | null
  rolling: boolean
  /** Phrase lue par le lecteur d'écran après chaque lancer (absente avant le premier). */
  announce?: string
  className?: string
}

/** D12 + somme + D20 : la somme reste masquée tant que les dés roulent. */
export function DiceBoard({ d12, d20, rolling, announce, className }: DiceBoardProps) {
  const t = useTranslations("games.1220")
  const still = Boolean(useReducedMotion())
  const total = d12 !== null && d20 !== null ? d12 + d20 : null
  return (
    <div className={className}>
      <div className="flex items-center justify-center gap-2 sm:gap-6">
        <div className="flex flex-col items-center gap-1">
          <DieD12 value={d12} rolling={rolling} still={still} />
          <span className="text-[15px] font-bold">D12</span>
        </div>

        <div className="min-w-[8rem] text-center">
          <p className="text-[15px] font-bold text-pop">{t("sum")}</p>
          <motion.p
            key={rolling ? "rolling" : total ?? "none"}
            initial={still ? false : { scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="font-poster text-[132px] leading-[0.9] tabular-nums text-pop"
          >
            {rolling ? "?" : total ?? "–"}
          </motion.p>
        </div>

        <div className="flex flex-col items-center gap-1">
          <DieD20 value={d20} rolling={rolling} still={still} />
          <span className="text-[15px] font-bold">D20</span>
        </div>
      </div>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {rolling ? "" : announce ?? ""}
      </p>
    </div>
  )
}
