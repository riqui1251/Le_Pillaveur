"use client"

import type { ReactNode } from "react"
import { useTranslations } from "next-intl"
import { Beer, ChevronDown, Gift, Zap } from "lucide-react"
import { bandOf } from "@/lib/game-1220"
import { cn } from "@/lib/utils"

/**
 * Verdict d'un lancer, partagé par le jeu local et la version en ligne.
 *
 * Chaque joueur avait une liste de deux à quatre phrases en 12 px, toutes de
 * la même couleur, sous la ligne de flottaison dès quatre joueurs : on ne
 * voyait ni qui boit ni combien. Ici, une ligne par joueur, avec « Boit 1 »
 * sur rouge et « Donne 2 » en vert ; les raisons se
 * déplient au toucher.
 */

/** Résultat d'un joueur pour un lancer (forme du moteur en ligne, reprise en local). */
export interface Verdict1220 {
  drinkSips: number
  giveEffective: number
  /** 'band' | 'parity' | 'giveNum' */
  giveReasons: readonly string[]
  partialHit: boolean
  partialNumbers: readonly number[]
}

const DRINK_CHIP =
  "whitespace-nowrap rounded-lg border-2 border-coal bg-suit-red px-2 py-1 font-poster text-[26px] leading-none text-cream"
const GIVE_CHIP =
  "inline-flex items-center gap-1 whitespace-nowrap rounded-lg border-2 border-coal bg-emerald-600 px-2 py-1 font-poster text-[26px] leading-none text-cream"

/** Les raisons se déduisent de la somme : le chiffre tiré, sa plage, sa parité. */
function useReasonLines(verdict: Verdict1220, total: number) {
  const t = useTranslations("games.1220")
  const lines: { key: string; tone: "drink" | "give" | "partial"; text: string }[] = []
  if (verdict.drinkSips > 0) {
    lines.push({ key: "drink", tone: "drink", text: t("reasons.drink", { number: total }) })
  }
  for (const id of verdict.giveReasons) {
    if (id === "band") {
      const band = bandOf(total)
      if (band) lines.push({ key: id, tone: "give", text: t("reasons.band", { band: t(`bands.${band}`) }) })
    } else if (id === "parity") {
      lines.push({ key: id, tone: "give", text: t("reasons.parity", { parity: total % 2 === 0 ? t("pair") : t("impair") }) })
    } else if (id === "giveNum") {
      lines.push({ key: id, tone: "give", text: t("reasons.giveNum", { number: total }) })
    }
  }
  if (verdict.partialHit) {
    const numbers = verdict.partialNumbers.join(", ")
    lines.push({
      key: "partial",
      tone: "partial",
      text: verdict.giveReasons.length > 0
        ? t("reasons.partialHalf", { numbers })
        : t("reasons.partialNothing", { numbers }),
    })
  }
  return lines
}

const LINE_TONE = {
  drink: { icon: Beer, className: "text-red-300" },
  give: { icon: Gift, className: "text-emerald-300" },
  partial: { icon: Zap, className: "text-ink" },
} as const

export interface VerdictRowProps {
  avatar: ReactNode
  name: ReactNode
  verdict: Verdict1220
  total: number
}

export function VerdictRow({ avatar, name, verdict, total }: VerdictRowProps) {
  const t = useTranslations("games.1220")
  const lines = useReasonLines(verdict, total)
  const drinks = verdict.drinkSips > 0
  const gives = verdict.giveEffective > 0
  const halved = verdict.partialHit && gives
  // Rien à expliquer (aucun pari touché) : une ligne simple, sans dépliant.
  const expandable = lines.length > 0

  // Jetons et chevron restent groupés : sous un nom long, ils passent
  // ensemble à la ligne, calés à droite.
  const summary = (
    <>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center text-2xl leading-none sm:h-10 sm:w-10" aria-hidden>
        {avatar}
      </span>
      <span className="min-w-[4rem] flex-1 truncate font-poster text-[28px] leading-[1.15]">{name}</span>
      <span className="ml-auto flex shrink-0 items-center gap-1.5">
        {drinks && <span className={DRINK_CHIP}>{t("verdict.drink", { count: verdict.drinkSips })}</span>}
        {gives && (
          <span className={GIVE_CHIP}>
            {halved && <Zap className="h-4 w-4" aria-hidden />}
            {t("verdict.give", { count: verdict.giveEffective })}
          </span>
        )}
        {!drinks && !gives && (
          <span className="px-2 font-poster text-[26px] leading-none">
            <span aria-hidden>–</span>
            <span className="sr-only">{t("verdict.nothing")}</span>
          </span>
        )}
        {expandable ? (
          <ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" strokeWidth={3} aria-hidden />
        ) : (
          <span className="w-5" aria-hidden />
        )}
      </span>
    </>
  )

  const rowClass = "border-t-2 border-dashed border-line/40 first:border-t-0"
  const headClass = "flex min-h-[3.5rem] flex-wrap items-center gap-x-2 gap-y-1.5 py-2"

  if (!expandable) {
    return <li className={cn(rowClass, headClass)}>{summary}</li>
  }

  return (
    <li className={rowClass}>
      <details className="group">
        <summary className={cn(headClass, "cursor-pointer list-none rounded-xl [&::-webkit-details-marker]:hidden")}>
          {summary}
        </summary>
        <ul className="space-y-1.5 pb-3 pl-11">
          {lines.map(({ key, tone, text }) => {
            const { icon: Icon, className } = LINE_TONE[tone]
            return (
              <li key={key} className={cn("flex items-start gap-2 text-[15px] font-semibold leading-snug", className)}>
                <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span>{text}</span>
              </li>
            )
          })}
        </ul>
      </details>
    </li>
  )
}

/** Panneau « Résultats » : la ligne du lancer, puis un VerdictRow par joueur. */
export function VerdictPanel({ d12, d20, children }: { d12: number; d20: number; children: ReactNode }) {
  const t = useTranslations("games.1220")
  return (
    <section className="rounded-[18px] border-[2.5px] border-line bg-sheet px-3 pb-1 pt-4 sm:px-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-poster text-[28px] leading-none text-pop">{t("results")}</h2>
        <span className="font-poster text-[24px] leading-none tabular-nums">
          {d12} + {d20} = {d12 + d20}
        </span>
      </div>
      <ul className="mt-1">{children}</ul>
    </section>
  )
}

/** Lancers précédents (le dernier est déjà affiché par les dés). */
export function RollHistory({ rolls }: { rolls: readonly { d12: number; d20: number }[] }) {
  const t = useTranslations("games.1220")
  if (rolls.length === 0) return null
  return (
    <details className="group rounded-[18px] border-[2.5px] border-line bg-sheet">
      <summary className="flex min-h-[3.25rem] cursor-pointer list-none items-center justify-between gap-3 rounded-[16px] px-4 py-2 [&::-webkit-details-marker]:hidden">
        <span className="font-poster text-[28px] leading-none text-pop">{t("history", { count: rolls.length })}</span>
        <ChevronDown className="h-6 w-6 shrink-0 transition-transform group-open:rotate-180" strokeWidth={3} aria-hidden />
      </summary>
      <ol className="max-h-[14rem] overflow-y-auto border-t-2 border-dashed border-line/40 px-4">
        {rolls.map((h, idx) => (
          <li key={idx} className="flex items-baseline gap-2 border-t-2 border-dashed border-line/40 py-2 first:border-t-0">
            <span className="w-7 shrink-0 text-[15px] font-semibold text-ink/75">{rolls.length - idx}.</span>
            <span className="text-base font-semibold tabular-nums">
              {h.d12} + {h.d20}
            </span>
            <span className="dots-leader" aria-hidden />
            <span className="font-poster text-[29px] leading-none tabular-nums">{h.d12 + h.d20}</span>
          </li>
        ))}
      </ol>
    </details>
  )
}
