import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { ArrowRight } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { GameBadge } from '@/components/game/GameBadge'
import { BackLink } from '@/components/layout/BackLink'
import { PageTitle } from '@/components/layout/PageTitle'
import { buttonVariants } from '@/components/ui/button'
import { IDEAS_META, IDEAS_SLUGS } from '@/lib/ideas/ideas-content'
import { OG_LOCALES, SITE_NAME, siteOgImage } from '@/lib/seo/alternates'
import { SITE_URL } from '@/lib/site'

/**
 * Index des listes de questions — /idees. Une carte par liste (docs/ideas/fr/),
 * même gabarit que l'index des règles : contenu français sous les quatre
 * locales, canonical /fr/idees, textes lus dans le catalogue français.
 */

const CONTENT_LOCALE = 'fr'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: CONTENT_LOCALE, namespace: 'ideas' })
  const title = t('meta.title')
  const description = t('meta.description')
  const canonical = `/${CONTENT_LOCALE}/idees`
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      locale: OG_LOCALES[CONTENT_LOCALE],
      title,
      description,
      url: canonical,
      images: [{ url: siteOgImage(CONTENT_LOCALE), width: 1200, height: 630, alt: title }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [siteOgImage(CONTENT_LOCALE)] },
  }
}

export default async function IdeasIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)

  const t = await getTranslations({ locale: CONTENT_LOCALE, namespace: 'ideas' })
  const url = `${SITE_URL}/${CONTENT_LOCALE}/idees`

  const collection = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: t('title'),
    description: t('meta.description'),
    url,
    inLanguage: CONTENT_LOCALE,
    isPartOf: { '@type': 'WebSite', name: 'Le Pillaveur', url: SITE_URL },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: IDEAS_SLUGS.length,
      itemListElement: IDEAS_SLUGS.map((slug, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: IDEAS_META[slug].title,
        url: `${url}/${slug}`,
      })),
    },
  }
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: t('breadcrumb.home'), item: `${SITE_URL}/${CONTENT_LOCALE}` },
      { '@type': 'ListItem', position: 2, name: t('breadcrumb.ideas'), item: url },
    ],
  }

  return (
    <main lang={CONTENT_LOCALE} className="container mx-auto min-h-screen max-w-5xl px-4 pb-16 pt-3 text-ink sm:px-6 sm:pt-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([collection, breadcrumbs]) }}
      />
      <BackLink href="/">{t('breadcrumb.home')}</BackLink>
      <PageTitle title={t('title')} className="mt-2" />
      <p className="mt-4 max-w-2xl text-pretty text-[17px] font-medium leading-[1.42]">{t('intro')}</p>

      <ul className="mt-7 grid gap-3 md:grid-cols-3">
        {IDEAS_SLUGS.map((slug) => (
          <li key={slug}>
            <Link
              href={`/idees/${slug}`}
              prefetch={false}
              className="group flex h-full flex-col rounded-[18px] border-[2.5px] border-line bg-sheet p-4 transition-colors hover:bg-gold/40 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <span className="flex items-center gap-3">
                <GameBadge gameId={IDEAS_META[slug].gameId} />
                <h2 className="text-balance font-poster text-[32px] leading-[0.92]">{t(`lists.${slug}.name`)}</h2>
              </span>
              <p className="mt-3 text-pretty text-base font-medium leading-snug">{t(`lists.${slug}.blurb`)}</p>
              <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-[15px] font-bold text-pop">
                {t('readList')}
                <ArrowRight aria-hidden className="h-5 w-5 transition-transform group-hover:translate-x-1" strokeWidth={2.6} />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <Link href="/jeux" className={buttonVariants({ variant: 'primary', size: 'page', className: 'mx-auto mt-10 flex w-full max-w-md' })}>
        {t('allGames')}
      </Link>
    </main>
  )
}
