import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const focusRing =
  "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-paper"

const variants = cva(
  cn(
    "inline-flex items-center justify-center whitespace-nowrap rounded-xl text-sm font-bold transition-colors disabled:pointer-events-none disabled:opacity-50",
    focusRing
  ),
  {
    variants: {
      variant: {
        default: "border-2 border-line bg-action text-cream hover:bg-action-strong",
        destructive: "border-2 border-line bg-coal text-cream hover:bg-suit-red",
        outline: "border-2 border-line bg-sheet text-ink hover:bg-gold/40",
        secondary: "border-2 border-line bg-paper text-ink hover:bg-gold/40",
        ghost: "text-ink hover:bg-ink/10",
        link: "text-pop underline-offset-4 hover:underline",
        // Action principale d'un écran, en local comme en ligne : crème sur
        // rouge (5,0:1), cerné d'encre comme tout ce qui se touche.
        primary:
          "border-2 border-line bg-action font-poster text-cream hover:bg-action-strong active:scale-[0.98] disabled:opacity-40",
        // Geste lourd (lyncher, tirer, terminer) : à l'encre. Le rouge est la
        // couleur de l'action ordinaire, il n'avertit plus de rien.
        danger:
          "border-2 border-line bg-coal font-poster text-cream hover:bg-suit-red active:scale-[0.98] disabled:opacity-40",
        quiet:
          "border-2 border-line bg-sheet font-poster text-ink hover:bg-gold/40 active:scale-[0.98] disabled:opacity-40",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-lg px-3",
        lg: "h-10 px-8",
        icon: "h-9 w-9",
        // Tailles des écrans de jeu : le h-9 par défaut écrasait les py-3/py-4
        // à 36 px, sous les 44 px d'une cible au doigt. Le corps d'affiche est
        // étroit : à 22 et 26 px il tient la largeur d'un texte de 14 et 16 px.
        game: "h-12 rounded-2xl px-4 text-[22px] leading-none",
        gameLg: "h-14 rounded-2xl px-5 text-[26px] leading-none",
        // La suite d'une page, seule sous le pouce : le plus gros bouton du site.
        page: "h-16 rounded-2xl px-4 text-[clamp(1.625rem,8.2vw,2.1875rem)] leading-none",
        gameIcon: "h-11 w-11 rounded-xl",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/** Les classes d'un bouton, pour un lien qui en a l'allure. Fusionnées : la taille d'un écran de jeu remplace celle de base. */
function buttonVariants(props: Parameters<typeof variants>[0] = {}): string {
  return cn(variants(props))
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof variants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={buttonVariants({ variant, size, className })}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants } 