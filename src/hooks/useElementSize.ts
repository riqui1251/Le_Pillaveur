"use client"

import { useEffect, useRef, useState, type RefObject } from 'react'

type Size = { width: number; height: number }

/** La taille d'un bloc, sans ses bords, suivie quand elle change ; null avant la première mesure. */
export function useElementSize(ref: RefObject<HTMLElement>): Size | null {
  const [size, setSize] = useState<Size | null>(null)
  useEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = element
      setSize((last) => (last?.width === width && last.height === height ? last : { width, height }))
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return size
}

/** Sa largeur seulement ; 0 avant la première mesure. */
export function useElementWidth<T extends HTMLElement = HTMLDivElement>(): [RefObject<T>, number] {
  const ref = useRef<T>(null)
  return [ref, useElementSize(ref)?.width ?? 0]
}
