"use client"

import { useId, useMemo, type ReactNode } from "react"
import { useTranslations } from "next-intl"
import { AlertTriangle, Beer, ChevronDown, Gift } from "lucide-react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  BANDS_1220,
  TOTAL_MAX,
  TOTAL_MIN,
  type Choices1220,
  type Parity1220,
} from "@/lib/game-1220"
import { cn } from "@/lib/utils"

/**
 * Réglage et rappel des paris, partagés par le jeu local et la version en
 * ligne : mêmes boutons, mêmes couleurs « fait boire » (rouge carreau) et
 * « donne à boire » (vert) dans les deux modes. En ligne, « boire » était
 * turquoise et « donner » or : l'habitué du local lisait mal ses paris.
 */

const PARITIES: readonly Parity1220[] = ["pair", "impair"]

const LABEL = "text-[15px] font-bold"

function choiceClass(selected: boolean) {
  return cn(
    "flex min-h-[3.25rem] items-center justify-center rounded-xl border-2 border-line px-2 font-poster text-[28px] leading-none transition-colors [touch-action:manipulation] disabled:cursor-not-allowed disabled:opacity-60",
    selected ? "bg-gold text-coal" : "bg-sheet text-ink hover:bg-gold/40"
  )
}

const NUMBER_TRIGGER = "h-[5.25rem] justify-center gap-2 bg-sheet font-poster text-[58px] font-normal leading-none"
const NUMBER_ITEM = "min-h-[44px] font-poster text-[26px] leading-none"

export interface BetsEditorProps {
  value: Choices1220
  onChange: (patch: Partial<Choices1220>) => void
  disabled?: boolean
}

export function BetsEditor({ value, onChange, disabled = false }: BetsEditorProps) {
  const t = useTranslations("games.1220")
  const id = useId()
  const numberOptions = useMemo(
    () => Array.from({ length: TOTAL_MAX - TOTAL_MIN + 1 }, (_, i) => TOTAL_MIN + i),
    []
  )
  const clash = value.drinkNumber === value.giveNumber

  return (
    <div className="space-y-4">
      <div className="space-y-2" role="group" aria-labelledby={`${id}-parity`}>
        <p id={`${id}-parity`} className={cn(LABEL, "text-pop")}>{t("parityLabel")}</p>
        <div className="grid grid-cols-2 gap-2">
          {PARITIES.map((v) => (
            <button
              key={v}
              type="button"
              disabled={disabled}
              aria-pressed={value.parity === v}
              onClick={() => onChange({ parity: v })}
              className={choiceClass(value.parity === v)}
            >
              {t(v)}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2" role="group" aria-labelledby={`${id}-band`}>
        <p id={`${id}-band`} className={cn(LABEL, "text-pop")}>{t("bandLabel")}</p>
        <div className="grid grid-cols-3 gap-2">
          {BANDS_1220.map((b) => (
            <button
              key={b}
              type="button"
              disabled={disabled}
              aria-pressed={value.band === b}
              onClick={() => onChange({ band: b })}
              className={choiceClass(value.band === b)}
            >
              {t(`bands.${b}`)}
            </button>
          ))}
        </div>
      </div>

      {/* items-end : quand un intitulé passe sur deux lignes (« DONNE À
          BOIRE » à 375 px), les deux listes restent alignées. */}
      <div className="grid grid-cols-2 items-end gap-3">
        <div className="space-y-2">
          <p id={`${id}-drink`} className={cn(LABEL, "flex items-center gap-1.5 text-red-300")}>
            <Beer className="h-4 w-4 shrink-0" aria-hidden />
            {t("drinkNumber")}
          </p>
          <Select
            value={String(value.drinkNumber)}
            onValueChange={(v) => onChange({ drinkNumber: Number(v) })}
            disabled={disabled}
          >
            <SelectTrigger
              aria-labelledby={`${id}-drink`}
              className={cn(NUMBER_TRIGGER, "text-red-300")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {numberOptions.map((n) => (
                <SelectItem key={n} value={String(n)} className={NUMBER_ITEM}>{n}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <p id={`${id}-give`} className={cn(LABEL, "flex items-center gap-1.5 text-emerald-300")}>
            <Gift className="h-4 w-4 shrink-0" aria-hidden />
            {t("giveNumber")}
          </p>
          <Select
            value={String(value.giveNumber)}
            onValueChange={(v) => onChange({ giveNumber: Number(v) })}
            disabled={disabled}
          >
            <SelectTrigger
              aria-labelledby={`${id}-give`}
              className={cn(NUMBER_TRIGGER, "text-emerald-300")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {numberOptions.map((n) => (
                <SelectItem key={n} value={String(n)} className={NUMBER_ITEM}>{n}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {clash && (
        <p className="flex items-center gap-2 text-[15px] font-semibold text-red-300" role="alert">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
          {t("clashWarning")}
        </p>
      )}
    </div>
  )
}

export interface TableBetsRow {
  key: string
  avatar: ReactNode
  name: ReactNode
  choices: Choices1220
}

/**
 * « Paris de la table », repliable : il passait AVANT les résultats et les
 * repoussait sous la barre du bas à chaque lancer.
 */
export function TableBets({
  rows,
  open,
  onOpenChange,
}: {
  rows: readonly TableBetsRow[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const t = useTranslations("games.1220")
  return (
    <details
      open={open}
      onToggle={(e) => onOpenChange(e.currentTarget.open)}
      className="group rounded-[18px] border-[2.5px] border-line bg-sheet"
    >
      <summary className="flex min-h-[3.25rem] cursor-pointer list-none items-center justify-between gap-3 rounded-[16px] px-4 py-2 [&::-webkit-details-marker]:hidden">
        <span className="font-poster text-[28px] leading-none text-pop">{t("tableBets")}</span>
        <ChevronDown className="h-6 w-6 shrink-0 transition-transform group-open:rotate-180" strokeWidth={3} aria-hidden />
      </summary>
      <ul className="border-t-2 border-dashed border-line/40 px-4">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center gap-3 border-t-2 border-dashed border-line/40 py-2.5 first:border-t-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center text-[26px] leading-none" aria-hidden>
              {row.avatar}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-poster text-[26px] leading-[1.15]">{row.name}</p>
              <p className="text-[15px] font-semibold leading-snug">
                {t(row.choices.parity)}, {t(`bands.${row.choices.band}`)}
              </p>
            </div>
            <p className="flex shrink-0 items-center gap-1 text-red-300">
              <Beer className="h-4 w-4" aria-hidden />
              <span className="sr-only">{`${t("drinkNumber")} `}</span>
              <span className="min-w-[1.75rem] font-poster text-[34px] leading-none">{row.choices.drinkNumber}</span>
            </p>
            <p className="flex shrink-0 items-center gap-1 text-emerald-300">
              <Gift className="h-4 w-4" aria-hidden />
              <span className="sr-only">{`${t("giveNumber")} `}</span>
              <span className="min-w-[1.75rem] font-poster text-[34px] leading-none">{row.choices.giveNumber}</span>
            </p>
          </li>
        ))}
      </ul>
    </details>
  )
}
