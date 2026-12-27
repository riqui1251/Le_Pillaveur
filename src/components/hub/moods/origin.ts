import type { CSSProperties } from 'react'

export type Box = { left: number; top: number; width: number; height: number }

/** D'où part un écran qui s'ouvre : l'élément touché, et le personnage qu'il montre. */
export type Origin = {
  box: Box
  head: Box
  element: HTMLElement
  /** Couleur de l'affiche recouverte, quand on en ouvre une par-dessus une autre. */
  over?: string
}

/** Un écran et l'endroit d'où il s'est ouvert. */
export type Opened<Id> = { id: Id; origin: Origin }

/** L'origine de l'écran montré ; aucune s'il vient de l'adresse (lien direct, bouton retour). */
export function originFor<Id>(opened: Opened<Id> | null, id: Id | null): Origin | null {
  return opened && opened.id === id ? opened.origin : null
}

export const boxOf = (element: Element): Box => {
  const { left, top, width, height } = element.getBoundingClientRect()
  return { left, top, width, height }
}

export function originOf(element: HTMLElement): Origin {
  return { box: boxOf(element), head: boxOf(element.querySelector('.mood-mascot, .mood-dice') ?? element), element }
}

/** Les marges de l'élément touché, que src/styles/moods.css ouvre jusqu'aux bords de l'écran. */
export function originStyle(origin: Origin | null): CSSProperties {
  if (!origin) return {}
  const { left, top, width, height } = origin.box
  return {
    ...(origin.over && { background: origin.over }),
    '--from-top': `${top}px`,
    '--from-left': `${left}px`,
    '--from-right': `${window.innerWidth - left - width}px`,
    '--from-bottom': `${window.innerHeight - top - height}px`,
  } as CSSProperties
}

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
