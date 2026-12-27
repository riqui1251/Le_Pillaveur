"use client"

import { useState, type FormEvent } from 'react'
import { useRouter } from '@/i18n/navigation'
import { useTranslations } from 'next-intl'
import { BrandMark } from '@/components/brand/BrandLogo'

const CODE_RE = /^[A-Z0-9]{6}$/

/** Accueil TV : saisie du code de salle (télécommande-friendly) → écran de la salle. */
export default function TvHomePage() {
  const t = useTranslations('tv')
  const router = useRouter()
  const [code, setCode] = useState('')
  const valid = CODE_RE.test(code)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (valid) router.push(`/tv/${code}`)
  }

  return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-10 overflow-y-auto bg-paper px-6 text-ink">
      <div className="flex flex-col items-center text-center">
        <BrandMark className="h-28 w-auto" />
        <h1 className="mt-4 font-poster text-[5rem] leading-[0.85] sm:text-[7rem]">{t('brand')}</h1>
      </div>
      <form onSubmit={submit} className="flex w-full max-w-[34rem] flex-col items-center gap-5">
        <label htmlFor="tv-code" className="text-center text-3xl font-bold">{t('enterCode')}</label>
        <input
          id="tv-code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
          placeholder={t('enterCodePlaceholder')}
          aria-describedby="tv-code-hint"
          className="h-28 w-full rounded-3xl border-[3px] border-line bg-sheet px-6 text-center font-poster leading-none tracking-[0.1em] text-ink placeholder:text-ink/25 [&:not(#x)]:!text-[5rem]"
          autoFocus
          autoCapitalize="characters"
          autoComplete="off"
        />
        <p id="tv-code-hint" className="text-xl font-medium">{t('invalidCode')}</p>
        <button
          type="submit"
          disabled={!valid}
          className="h-20 w-full rounded-3xl border-[3px] border-coal bg-action font-poster text-[2.75rem] leading-none text-cream transition-colors hover:bg-action-strong disabled:opacity-40"
        >
          {t('show')}
        </button>
      </form>
    </div>
  )
}
