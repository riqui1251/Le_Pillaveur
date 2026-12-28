import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { renderMarkdown } from '@/lib/legal/render-markdown'
import {
  RULES_GAME_IDS,
  RULES_META,
  isRulesGameId,
  loadRulesDoc,
  rulesPlayerBounds,
} from '@/lib/rules/rules-content'
import { homePickHref } from '@/components/home/home-choice'
import { GAMES } from '@/lib/games'
import { DifficultyBadge } from '@/components/game/DifficultyBadge'
import { DrinkLevelBadge } from '@/components/game/DrinkLevelBadge'
import { GameBanner } from '@/components/game/GameBanner'
import { BackLink } from '@/components/layout/BackLink'
import { buttonVariants } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { gameDifficulty, gameDrinkLevel, isGameListed } from '@/lib/game-catalog'
import { getStaffGameDifficulty, getStaffGameDrinkLevel, getStaffHiddenGameIds } from '@/lib/game-catalog-server'
import { TryBotsGate } from '@/components/online/TryBotsGate'
import { OG_LOCALES, SITE_NAME } from '@/lib/seo/alternates'
import { SITE_URL } from '@/lib/site'

/**
 * Pages « règles » SEO — un article par jeu en ligne ou à boire sur un seul
 * téléphone (contenu français, voir docs/rules/fr/). Rendues UNE fois au
 * build (un HTML par jeu et par langue, croisement avec les langues du
 * layout), liées depuis la landing, l'index /regles et le sitemap : c'est le
 * maillage long-tail (« règles loup garou en ligne », « jeu du roi »…).
 */

/** Langue de TOUT le contenu de la page : celle des articles (docs/rules/fr/). */
const CONTENT_LOCALE = 'fr'

/**
 * Rendue au build puis rafraîchie toutes les 5 minutes (ISR, comme /classement) :
 * un jeu caché ou remis depuis la Supervision change le haut de l'article
 * (bouton « Jouer », essai avec des bots) sans redéploiement.
 */
export const revalidate = 300

/**
 * Carte de partage peinte pour CE jeu (même route que les pages de jeu,
 * src/lib/seo/game-seo.tsx) : un lien de règles partagé sur WhatsApp ou
 * Discord montrait la carte générique du site — ou rien. Chemin relatif
 * (metadata, résolue contre metadataBase) ; le JSON-LD la veut absolue.
 */
function rulesOgImage(gameId: string): string {
  return `/api/og?type=game&game=${encodeURIComponent(gameId)}&locale=${CONTENT_LOCALE}`
}

export function generateStaticParams() {
  return RULES_GAME_IDS.map((gameId) => ({ gameId }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ gameId: string }>
}): Promise<Metadata> {
  const { gameId } = await params
  if (!isRulesGameId(gameId)) return {}
  const meta = RULES_META[gameId]
  const canonical = `/${CONTENT_LOCALE}/regles/${gameId}`
  const ogImage = rulesOgImage(gameId)
  const images = [{ url: ogImage, width: 1200, height: 630, alt: meta.title }]
  return {
    // Titre SANS le suffixe « — Le Pillaveur » du layout : les titres RULES_META
    // dépassaient 60 caractères et étaient tronqués dans Google.
    title: { absolute: meta.title },
    description: meta.description,
    // Contenu 100 % français servi sous les 4 locales : une seule version
    // canonique (/fr) pour consolider le signal (ex. /it/regles/purple :
    // 106 impressions avec un extrait français, 0 clic).
    alternates: { canonical },
    // L'openGraph de la page remplace celui du layout en entier : type, nom
    // du site et locale (française seule, sans alternates) reposés ici.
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

export default async function RulesPage({
  params,
}: {
  params: Promise<{ locale: string; gameId: string }>
}) {
  const { locale, gameId } = await params
  // AVANT toute sortie : les <Link> serveur ci-dessous (et la 404 localisée,
  // si notFound() part d'ici) lisent la langue posée là, pas les en-têtes de
  // la requête — condition du rendu au build.
  setRequestLocale(locale)
  if (!isRulesGameId(gameId)) notFound()
  const content = loadRulesDoc(gameId)
  if (!content) notFound()
  const game = GAMES.find((g) => g.id === gameId)
  // Caché par l'équipe : l'article reste en ligne (référencement), sans accès au jeu.
  const hiddenIds = await getStaffHiddenGameIds()
  const difficultyOverrides = await getStaffGameDifficulty()
  const drinkLevelOverrides = await getStaffGameDrinkLevel()
  const playable = game ? isGameListed(game, hiddenIds) : false
  const meta = RULES_META[gameId]
  const bounds = game ? rulesPlayerBounds(game) : null
  // Textes de l'enveloppe en FRANÇAIS quelle que soit l'URL, comme l'article
  // qu'ils encadrent (voir le `lang="fr"` plus bas).
  const t = await getTranslations({ locale: CONTENT_LOCALE, namespace: 'rules' })
  const tCommon = await getTranslations({ locale, namespace: 'common' })
  const rulesIndexUrl = `${SITE_URL}/${CONTENT_LOCALE}/regles`
  const canonicalUrl = `${rulesIndexUrl}/${gameId}`

  // Données structurées de l'article de règles : le canonical est /fr, la
  // langue déclarée doit l'être aussi (voir le `lang="fr"` plus bas). `about`
  // rattache l'article au jeu décrit, ce qui manquait complètement ; `image`
  // (la carte du jeu) et le logo de l'éditeur sont ce que Google recommande
  // pour un Article — même logo que l'Organization du layout de langue.
  const article = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: meta.title,
    description: meta.description,
    inLanguage: CONTENT_LOCALE,
    url: canonicalUrl,
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
    image: [`${SITE_URL}${rulesOgImage(gameId)}`],
    publisher: {
      '@type': 'Organization',
      name: 'Le Pillaveur',
      url: SITE_URL,
      logo: `${SITE_URL}/icons/icon-512x512.png`,
    },
    about: game
      ? {
          '@type': 'Game',
          name: game.title,
          url: `${SITE_URL}/${CONTENT_LOCALE}${game.path}`,
          ...(bounds
            ? {
                numberOfPlayers: {
                  '@type': 'QuantitativeValue',
                  minValue: bounds.min,
                  ...(bounds.max ? { maxValue: bounds.max } : {}),
                },
              }
            : {}),
        }
      : undefined,
  }
  // Fil d'Ariane Accueil › Règles › <jeu> : le même chemin que l'index
  // /regles déclare, pour que Google relie chaque article à sa mère.
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: t('breadcrumb.home'), item: `${SITE_URL}/${CONTENT_LOCALE}` },
      { '@type': 'ListItem', position: 2, name: t('breadcrumb.rules'), item: rulesIndexUrl },
      { '@type': 'ListItem', position: 3, name: game?.title ?? meta.title, item: canonicalUrl },
    ],
  }

  return (
    // Contenu 100 % FRANÇAIS servi aussi sous /en, /es et /it : sans ce
    // `lang`, le document annonçait de l'anglais (ou de l'espagnol…) sur du
    // texte français — faute pour un moteur comme pour un lecteur d'écran.
    // Le middleware et le préfixe d'URL, eux, ne bougent pas.
    <div lang={CONTENT_LOCALE} className="mx-auto min-h-screen w-full max-w-3xl px-4 pb-24 pt-3 text-ink sm:px-6 sm:pt-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([article, breadcrumbs]) }}
      />
      {/* Retour vers l'index des règles, pas vers la racine : c'est de là
          qu'un lecteur passe d'un jeu à l'autre. */}
      <BackLink href="/regles">{t('backToRules')}</BackLink>

      {/* Le jeu se vend AVANT l'article : son affiche, ses repères et « Essayer
          avec des bots », ou « Jouer maintenant » pour un jeu sur un seul
          téléphone, sans table à remplir de bots. L'effectif vient du registre
          (src/lib/games.ts), jamais de l'article : c'est la borne que le jeu
          applique, et un test tient l'article aligné. */}
      {game && (
        <>
          <GameBanner wide gameId={game.id} title={game.title} as="p" className="mt-2" />
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[15px] font-semibold">
            {bounds && (
              <span>{bounds.max ? t('players', { min: bounds.min, max: bounds.max }) : t('playersFrom', { min: bounds.min })}</span>
            )}
            {/* Le libellé du niveau suit la langue de l'URL (socle commun),
                l'article reste français : `lang` posé sur la pastille. */}
            <span lang={locale} className="contents">
              <DifficultyBadge level={gameDifficulty(game.id, difficultyOverrides)} />
              <DrinkLevelBadge level={gameDrinkLevel(game.id, drinkLevelOverrides)} />
            </span>
            <span>{game.onlineReady ? t('voiceChat') : t('oneDevice')}</span>
            <span>{t('showcaseFacts')}</span>
          </div>
          <div className="mb-10 mt-5">
            {playable && game.ownMode ? (
              <PlayLink href={homePickHref('rafale')} label={t('playNow')} />
            ) : playable && game.onlineReady ? (
              <TryBotsGate gameId={game.id} />
            ) : playable ? (
              <PlayLink href={game.path} label={t('playNow')} />
            ) : (
              <p lang={locale} className="text-base font-bold">
                {tCommon('gameUnavailable.title')}
              </p>
            )}
          </div>
        </>
      )}

      <article>{renderMarkdown(content)}</article>

      {game && playable && (
        <div className="mt-8">
          <PlayLink href={game.ownMode ? homePickHref('rafale') : game.path} label={t('playNow')} />
        </div>
      )}

      <nav aria-label={t('otherRules')} className="mt-10 border-t-2 border-dashed border-line/40 pt-5">
        <p className="mb-2 font-poster text-[26px] leading-none">{t('otherRules')}</p>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[15px] font-semibold">
          {RULES_GAME_IDS.filter((id) => id !== gameId).map((id) => (
            <li key={id}>
              <Link href={`/regles/${id}`} prefetch={false} className="inline-block py-1 underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line">
                {GAMES.find((g) => g.id === id)?.title ?? id}
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/regles" className={chipClass(false, 'mt-4')}>
          {t('backToRules')}
        </Link>
      </nav>
    </div>
  )
}

function PlayLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className={buttonVariants({ variant: 'primary', size: 'page', className: 'w-full' })}>
      {label}
    </Link>
  )
}
