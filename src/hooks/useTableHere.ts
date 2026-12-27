'use client'

import { useEffect, useState } from 'react'
import { readTableHere } from '@/lib/table-here'

/** La table réunie autour de cet appareil l'est-elle encore ? Relu au montage et au retour sur la page. */
export function useTableHere(): boolean {
  const [here, setHere] = useState(false)
  useEffect(() => {
    const read = () => setHere(readTableHere())
    read()
    window.addEventListener('focus', read)
    window.addEventListener('pageshow', read)
    return () => {
      window.removeEventListener('focus', read)
      window.removeEventListener('pageshow', read)
    }
  }, [])
  return here
}
