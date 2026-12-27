import * as React from "react"
import { cn } from "@/lib/utils"

/** Le champ d'un formulaire de page : aussi haut que le bouton qui le suit. */
export const pageField =
  "h-[58px] rounded-2xl border-[2.5px] px-4 text-lg font-semibold placeholder:font-medium sm:text-lg"

/** Le nom d'un champ, au-dessus de lui. */
export const fieldLabel = "mb-1.5 block text-[15px] font-bold leading-tight text-ink"

// Aucune propriété propre : un alias suffit (une interface vide ne dit rien de plus).
export type InputProps = React.InputHTMLAttributes<HTMLInputElement>

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          // text-base sous `sm` : en dessous de 16px, iOS zoome tout seul au
          // focus et laisse la page décalée. À partir de `sm` (tablette,
          // desktop) le zoom ne s'applique plus, on revient au 14px d'origine.
          "flex h-10 w-full rounded-xl border-2 border-line bg-sheet px-3 py-2 text-base text-ink sm:text-sm ring-offset-paper file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-ink/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input } 