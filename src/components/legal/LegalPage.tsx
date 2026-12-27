import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { BackLink } from '@/components/layout/BackLink'
import { chipClass } from '@/components/ui/chip'
import { loadLegalDoc, type LegalDocId } from '@/lib/legal/load-legal-doc'
import { renderMarkdown } from '@/lib/legal/render-markdown'

const DOC_TITLE_KEYS: Record<LegalDocId, 'cgu' | 'confidentialite' | 'mentionsLegales'> = {
  cgu: 'cgu',
  confidentialite: 'confidentialite',
  'mentions-legales': 'mentionsLegales',
}

interface LegalPageProps {
  docId: LegalDocId
  /**
   * Langue du segment, reçue de la page (ses `params`). Elle était devinée
   * avec getLocale(), qui lit les en-têtes de la requête quand aucune page
   * n'a posé setRequestLocale : ça suffisait à rendre les trois pages légales
   * dynamiques — markdown relu à chaque visite. Explicite, elle permet le
   * rendu au build.
   */
  locale: string
}

export async function LegalPage({ docId, locale }: LegalPageProps) {
  const t = await getTranslations({ locale, namespace: 'legal.pages' })
  const tNav = await getTranslations({ locale, namespace: 'nav.legal' })
  const content = loadLegalDoc(docId, locale)
  const titleKey = DOC_TITLE_KEYS[docId]

  return (
    <div className="mx-auto min-h-screen w-full max-w-3xl px-4 pb-24 pt-3 text-ink sm:px-6 sm:pt-6">
      {/* Retour vers la vitrine, pas vers /compte : un visiteur arrivé d'un
          moteur n'a pas de compte, et la page est noindex — lien mort pour
          lui, et un maillage interne qui pointait sur une page interdite. */}
      <BackLink href="/">{t('back')}</BackLink>
      <article className="mt-3">{renderMarkdown(content)}</article>
      <nav className="mt-10 flex flex-wrap gap-2 border-t-2 border-dashed border-line/40 pt-5">
        {(Object.keys(DOC_TITLE_KEYS) as LegalDocId[])
          .filter((id) => id !== docId)
          .map((id) => (
            <Link key={id} href={`/legal/${id}`} className={chipClass()}>
              {tNav(DOC_TITLE_KEYS[id])}
            </Link>
          ))}
      </nav>
      <p className="sr-only">{t(titleKey)}</p>
    </div>
  )
}
