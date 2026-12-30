"use client"

import { createContext, type ReactNode } from 'react'

/** On écrit le nom d'une ligne de classement, pas une mention ailleurs dans la ligne. */
export const RowName = createContext(false)

/** Ce qui entoure ce nom, quand il mène quelque part ; null partout où il n'est qu'un nom. */
export const RowNameDoor = createContext<((name: string, pseudo: ReactNode) => ReactNode) | null>(null)
