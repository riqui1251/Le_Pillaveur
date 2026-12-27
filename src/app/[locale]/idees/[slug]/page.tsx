import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { BookOpen } from 'lucide-react'
import { GameBadge } from '@/components/game/GameBadge'
import { BackLink } from '@/components/layout/BackLink'
import { buttonVariants } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { renderMarkdown } from '@/lib/legal/render-markdown'
import { IDEAS_META, IDEAS_SLUGS, isIdeasSlug, loadIdeasDoc } from '@/lib/ideas/ideas-content'
import { rulesPlayerBounds } from '@/lib/rules/rules-content'
import { GAMES } from '@/lib/games'
import { isGameListed } from '@/lib/game-catalog'
import { getStaffHiddenGameIds } from '@/lib/game-catalog-server'
import { OG_LOCALES, SITE_NAME } from '@/lib/seo/alternates'
import { SITE_URL } from '@/lib/site'

/**
 * Listes de questions SEO (/idees/<slug>) : un article français par liste
 * (docs/ideas/fr/), cartes recopiées du jeu qui les contient. Même gabarit
 * que les pages règles (src/app/[locale]/regles/[gameId]/page.tsx) : contenu
 * français sous les quatre locales, canonical /fr, `lang="fr"`, rendu au build.
 */

const CONTENT_LOCALE = 'fr'

/** Comme les règles : un jeu caché depuis la Supervision retire le bouton sans redéploiement. */
export const revalidate = 300

/** Carte de partage du jeu dont viennent les cartes (même route que les règles). */
function ideasOgImage(gameId: string): string {
  return `/api/og?type=game&game=${encodeURIComponent(gameId)}&locale=${CONTENT_LOCALE}`
}

export function generateStaticParams() {
  return IDEAS_SLUGS.map((slug) => ({ slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  if (!isIdeasSlug(slug)) return {}
  const meta = IDEAS_META[slug]
  const canonical = `/${CONTENT_LOCALE}/idees/${slug}`
  const ogImage = ideasOgImage(meta.gameId)
  const images = [{ url: ogImage, width: 1200, height: 630, alt: meta.title }]
  return {
    title: { absolute: meta.title },
    description: meta.description,
    alternates: { canonical },
    openGraph: {
      type: 'article',
      siteName: SITE_NAME,
      locale: OG_LOCALES[CONTENT_LOCALE],
      title: meta.title,
      description: meta.description,
      url: canonical,
      images,
    },
    twitter: { card: 'summary_large_image', title: meta.title, description: meta.description, images: [ogImage] },
  }
}

export default async function IdeasPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>
}) {
  const { locale, slug } = await params
  setRequestLocale(locale)
  if (!isIdeasSlug(slug)) notFound()
  const content = loadIdeasDoc(slug)
  if (!content) notFound()
  const meta = IDEAS_META[slug]
  const game = GAMES.find((g) => g.id === meta.gameId)
  const hiddenIds = await getStaffHiddenGameIds()
  const playable = game ? isGameListed(game, hiddenIds) : false
  const bounds = game ? rulesPlayerBounds(game) : null
  const t = await getTranslations({ locale: CONTENT_LOCALE, namespace: 'ideas' })
  const tCommon = await getTranslations({ locale, namespace: 'common' })
  const indexUrl = `${SITE_URL}/${CONTENT_LOCALE}/idees`
  const canonicalUrl = `${indexUrl}/${slug}`
  const listName = t(`lists.${slug}.name`)

  const article = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: meta.title,
    description: meta.description,
    inLanguage: CONTENT_LOCALE,
    url: canonicalUrl,
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
    image: [`${SITE_URL}${ideasOgImage(meta.gameId)}`],
    publisher: {
      '@type': 'Organization',
      name: 'Le Pillaveur',
      url: SITE_URL,
      logo: `${SITE_URL}/icons/icon-512x512.png`,
    },
    about: game
      ? { '@type': 'Game', name: game.title, url: `${SITE_URL}/${CONTENT_LOCALE}${game.path}` }
      : undefined,
  }
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: t('breadcrumb.home'), item: `${SITE_URL}/${CONTENT_LOCALE}` },
      { '@type': 'ListItem', position: 2, name: t('breadcrumb.ideas'), item: indexUrl },
      { '@type': 'ListItem', position: 3, name: listName, item: canonicalUrl },
    ],
  }

  return (
    // Contenu 100 % français servi aussi sous /en, /es et /it : la langue
    // déclarée est celle du texte, pas celle de l'URL.
    <div lang={CONTENT_LOCALE} className="mx-auto min-h-screen w-full max-w-3xl px-4 pb-24 pt-3 text-ink sm:px-6 sm:pt-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([article, breadcrumbs]) }}
      />
      <BackLink href="/idees">{t('backToIdeas')}</BackLink>

      {/* Le jeu d'où viennent les cartes, avant la liste : un seul bouton
          vers la page du jeu. L'essai avec des bots des règles (TryBotsGate)
          repoussait la liste sous le pli sur téléphone, or c'est elle qu'on
          vient lire. */}
      {game && (
        <div className="mb-10 mt-2 rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
          <div className="flex items-center gap-3">
            <GameBadge gameId={game.id} />
            <div className="min-w-0">
              <p className="text-balance font-poster text-[26px] leading-[0.95]">{t('cardsFrom', { game: game.title })}</p>
              <p className="mt-1 flex flex-wrap gap-x-3 text-sm font-semibold text-ink/75">
                {bounds && (
                  <span>
                    {bounds.max ? t('players', { min: bounds.min, max: bounds.max }) : t('playersFrom', { min: bounds.min })}
                  </span>
                )}
                <span>{game.onlineReady ? t('online') : t('oneDevice')}</span>
                <span>{t('showcaseFacts')}</span>
              </p>
            </div>
          </div>
          {playable ? (
            <Link href={game.path} className={buttonVariants({ variant: 'primary', size: 'gameLg', className: 'mt-4 w-full' })}>
              {t('playWithCards')}
            </Link>
          ) : (
            <p lang={locale} className="mt-3 text-base font-bold">
              {tCommon('gameUnavailable.title')}
            </p>
          )}
          <Link href={`/regles/${game.id}`} className="mt-3 inline-flex items-center gap-2 text-[15px] font-bold underline-offset-4 hover:underline">
            <BookOpen aria-hidden className="h-5 w-5" strokeWidth={2.4} />
            {t('readRules', { game: game.title })}
          </Link>
        </div>
      )}

      <article>{renderMarkdown(content)}</article>

      {game && playable && (
        <Link href={game.path} className={buttonVariants({ variant: 'primary', size: 'page', className: 'mt-8 w-full' })}>
          {t('playWithCards')}
        </Link>
      )}

      <nav aria-label={t('otherLists')} className="mt-10 border-t-2 border-dashed border-line/40 pt-5">
        <p className="mb-3 font-poster text-[26px] leading-none">{t('otherLists')}</p>
        <ul className="flex flex-wrap gap-2">
          {IDEAS_SLUGS.filter((other) => other !== slug).map((other) => (
            <li key={other}>
              <Link href={`/idees/${other}`} className={chipClass()}>
                {t(`lists.${other}.name`)}
              </Link>
            </li>
          ))}
          <li>
            <Link href="/idees" className={chipClass()}>
              {t('backToIdeas')}
            </Link>
          </li>
        </ul>
      </nav>
    </div>
  )
}
