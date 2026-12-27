import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge, validators } from "tailwind-merge"

/**
 * tailwind-merge suit Tailwind 4, où `outline` est une épaisseur. Ici (3.3),
 * c'est le trait plein : sans cette correction, `outline outline-2` perdait son
 * trait et le cerne du clavier avec lui.
 */
const twMerge = extendTailwindMerge({
  override: {
    classGroups: {
      "outline-style": [{ outline: ["", "dashed", "dotted", "double", "none"] }],
      "outline-w": [{ outline: [validators.isNumber, validators.isArbitraryLength] }],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
