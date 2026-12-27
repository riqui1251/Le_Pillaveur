"use client"

import { Beer, Leaf } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'

/** Avec ou sans alcool, là où l'on choisit de jouer : un toucher change les textes et les couleurs. */
export function AlcoholPill() {
  const t = useTranslations('hub.ambianceMode')
  const { mode, setMode } = useAmbianceMode()
  const drinks = mode === 'alcool'
  const Icon = drinks ? Beer : Leaf
  return (
    <button
      type="button"
      aria-label={`${t('label')} : ${t(mode)}`}
      className="mood-pill mood-alcohol"
      onClick={() => setMode(drinks ? 'soft' : 'alcool')}
    >
      <Icon aria-hidden />
      {t(mode)}
    </button>
  )
}
