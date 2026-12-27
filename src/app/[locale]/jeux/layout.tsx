import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { buildAlternates, pageOpenGraph, siteOgImage } from '@/lib/seo/alternates'

/**
 * SEO du hub /jeux (page client) : metadata dédiée — la page partageait
 * title/description avec la home (duplicate parfait, priorité 1.0 du
 * sitemap) — + canonical/hreflang, et la carte de partage de marque (la page
 * en priorité 1.0 n'avait aucune image : lien nu sur WhatsApp et Discord).
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'games.meta.hub' })
  const title = t('title')
  const description = t('description')
  const ogImage = siteOgImage(locale)
  return {
    title: { absolute: title },
    description,
    alternates: buildAlternates('/jeux', locale),
    openGraph: pageOpenGraph(locale, { title, description, url: `/${locale}/jeux` }),
    twitter: { card: 'summary_large_image', title, description, images: [ogImage] },
  }
}

/**
 * Le <h1> et l'accroche du hub, rendus par le SERVEUR : ils partent dans le
 * HTML dès le premier octet (page en priorité 1.0 au sitemap). Le titre se fait
 * petit — à l'écran, « On a envie de… » prend la place — et
 * l'accroche passe sous les jeux. Ce sont les seuls : la page n'a pas d'autre <h1>.
 */
export default async function JeuxLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'hub.jeux' })

  return (
    <>
      <h1 className="px-[18px] pt-3 text-[13px] font-semibold leading-tight text-ink/90 sm:px-[26px] sm:pt-4 sm:text-[15px] lg:px-8">
        {t('h1')}
      </h1>
      {children}
      <div className="container relative mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <p className="max-w-2xl text-sm leading-relaxed text-ink/90">{t('intro')}</p>
      </div>
    </>
  )
}
