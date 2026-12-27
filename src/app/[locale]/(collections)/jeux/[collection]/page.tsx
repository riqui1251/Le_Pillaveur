import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { GameRow } from '@/components/game/GameRow'
import { BackLink } from '@/components/layout/BackLink'
import { PageTitle } from '@/components/layout/PageTitle'
import { chipClass } from '@/components/ui/chip'
import {
  COLLECTION_SLUGS,
  gamesInCollection,
  isCollectionSlug,
  type CollectionSlug,
} from '@/lib/collections'
import type { GameMeta } from '@/lib/games'
import { DifficultyBadge } from '@/components/game/DifficultyBadge'
import { DrinkLevelBadge } from '@/components/game/DrinkLevelBadge'
import { gameDifficulty, gameDrinkLevel } from '@/lib/game-catalog'
import { getStaffGameDifficulty, getStaffGameDrinkLevel, getStaffHiddenGameIds } from '@/lib/game-catalog-server'
import { buildAlternates, pageOpenGraph, pageTwitter } from '@/lib/seo/alternates'
import { SITE_URL } from '@/lib/site'

/**
 * Pages « collections » — /jeux/jeux-a-boire, /jeux/a-2-joueurs, /jeux/sans-alcool,
 * /jeux/seul-avec-des-bots, /jeux/en-grand-groupe. Une porte d'entrée SEO
 * par intention de recherche (« jeu à boire à 2 », « jeu de soirée sans
 * alcool »…), là où le hub ne répond qu'à « jeux de soirée ».
 *
 * Rendues UNE fois au build, par collection et par langue (les slugs sont
 * les mêmes dans les quatre langues, voir src/lib/collections.ts). Tout part
 * dans le HTML : titre, intro éditoriale, grille de cartes — sans le contexte
 * client du hub (joueurs sélectionnés, mode de jeu), qui n'a rien à faire
 * ici : ces pages présentent, elles ne lancent pas.
 *
 * Pourquoi le groupe de routes `(collections)` : l'URL reste /jeux/<slug>,
 * mais le fichier ne vit PAS sous src/app/[locale]/jeux/, dont le layout
 * rend le <h1> et l'accroche du hub (« Jeux de soirée gratuits… ») au-dessus
 * de TOUT ce qu'il enveloppe. Sous lui, chaque collection aurait eu deux
 * titres de niveau 1 et l'intro du hub avant la sienne. Le groupe sort ces
 * pages de ce layout sans le toucher — c'est l'usage prévu par Next.
 */

/**
 * Rendue au build puis rafraîchie toutes les 5 minutes (ISR, comme /classement) :
 * un jeu caché ou remis depuis la Supervision sort de la grille sans redéploiement.
 */
export const revalidate = 300

/** Au-delà de ce plafond, on affiche « dès N joueurs » — même seuil que la tuile du hub. */
const OPEN_MAX_PLAYERS = 20

export function generateStaticParams() {
  return COLLECTION_SLUGS.map((collection) => ({ collection }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; collection: string }>
}): Promise<Metadata> {
  const { locale, collection } = await params
  if (!isCollectionSlug(collection)) return {}
  const t = await getTranslations({ locale, namespace: `collections.${collection}` })
  const title = t('title')
  const description = t('description')
  const path = `/jeux/${collection}`
  return {
    // Le gabarit du layout de langue ajoute « — Le Pillaveur » : les titres
    // de collection sont courts, le suffixe tient dans les 60 caractères.
    title,
    description,
    alternates: buildAlternates(path, locale),
    openGraph: pageOpenGraph(locale, { title, description, url: `/${locale}${path}` }),
    twitter: pageTwitter(locale, { title, description }),
  }
}

/**
 * Effectif d'un jeu, en une ligne : la borne EN LIGNE quand le jeu s'y joue
 * (la plus parlante), sinon la borne locale de sa page. Jamais de plafond
 * inventé : « dès N » quand le moteur n'en a pas.
 */
function playersLine(
  game: GameMeta,
  t: Awaited<ReturnType<typeof getTranslations<'collections'>>>
): string | null {
  if (game.onlineReady && game.minPlayers) {
    if (game.maxPlayers && game.maxPlayers < OPEN_MAX_PLAYERS) {
      return t('playersOnline', { min: game.minPlayers, max: game.maxPlayers })
    }
    return t('playersOnlineOpen', { min: game.minPlayers })
  }
  if (game.localMinPlayers) return t('playersLocal', { min: game.localMinPlayers })
  return null
}

export default async function CollectionPage({
  params,
}: {
  params: Promise<{ locale: string; collection: string }>
}) {
  const { locale, collection } = await params
  // AVANT toute sortie : les <Link> serveur et la 404 localisée lisent la
  // langue posée là, pas les en-têtes — condition du rendu au build.
  setRequestLocale(locale)
  if (!isCollectionSlug(collection)) notFound()

  // Textes de la page (namespace `collections`, lu ici seulement : hors du
  // socle client, voir SERVER_ONLY dans src/i18n/messages-slices.ts) ; les
  // puces vers les autres collections, elles, sont celles du hub.
  const t = await getTranslations({ locale, namespace: 'collections' })
  const tChips = await getTranslations({ locale, namespace: 'hub.collections' })
  const tHub = await getTranslations({ locale, namespace: 'hub.jeux' })
  const tCatalog = await getTranslations({ locale, namespace: 'games.catalog' })
  const tCatalogTags = await getTranslations({ locale, namespace: 'landing.catalog' })
  const tCommon = await getTranslations({ locale, namespace: 'common' })
  const tNav = await getTranslations({ locale, namespace: 'nav.links' })
  const tHealth = await getTranslations({ locale, namespace: 'legal.ageGate' })

  const hiddenIds = await getStaffHiddenGameIds()
  const difficultyOverrides = await getStaffGameDifficulty()
  const drinkLevelOverrides = await getStaffGameDrinkLevel()
  const games = gamesInCollection(collection, undefined, locale, hiddenIds)
  const url = `${SITE_URL}/${locale}/jeux/${collection}`
  const others = COLLECTION_SLUGS.filter((slug) => slug !== collection)

  // Données structurées : une page de collection (CollectionPage — c'est elle
  // qui porte la langue, `inLanguage` n'existe pas sur un ItemList) dont
  // l'entité principale est la liste ordonnée des jeux (chaque entrée pointe
  // sur la page du jeu, qui porte son propre VideoGame), + le fil d'Ariane,
  // comme sur les pages de jeu. Même forme que l'index /regles.
  const collectionPage = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: t(`${collection}.title`),
    description: t(`${collection}.description`),
    url,
    inLanguage: locale,
    isPartOf: { '@type': 'WebSite', name: 'Le Pillaveur', url: SITE_URL },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: games.length,
      itemListElement: games.map((game, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: tCatalog(`${game.id}.title`),
        url: `${SITE_URL}/${locale}${game.path}`,
      })),
    },
  }
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Le Pillaveur', item: `${SITE_URL}/${locale}` },
      { '@type': 'ListItem', position: 2, name: tNav('jeux.label'), item: `${SITE_URL}/${locale}/jeux` },
      { '@type': 'ListItem', position: 3, name: t(`${collection}.title`), item: url },
    ],
  }

  return (
    <main className="container mx-auto min-h-screen max-w-6xl px-4 pb-16 pt-3 text-ink sm:px-6 sm:pt-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([collectionPage, breadcrumbs]) }}
      />
      <BackLink href="/jeux">{tHub('soloBanner.showAll')}</BackLink>
      <PageTitle size="long" title={t(`${collection}.title`)} className="mt-2" />
      {/* L'intro éditoriale : ce que Google lit, et ce que le joueur qui
          arrive d'une recherche attend avant la liste. */}
      <div className="mt-4 max-w-2xl space-y-3 text-pretty text-[17px] font-medium leading-[1.42]">
        <p>{t(`${collection}.intro`)}</p>
        {collection === 'sans-alcool' && <p>{t('sans-alcool.dryJanuary')}</p>}
        {collection === 'jeux-a-boire' && (
          <p>
            <strong className="font-bold">{tHealth('healthWarning')}</strong>{' '}
            <Link href="/jeux/sans-alcool" prefetch={false} className="font-semibold text-pop underline decoration-2 underline-offset-4">
              {t('jeux-a-boire.noAlcoholLink')}
            </Link>
          </p>
        )}
      </div>
      <p className="mt-3 text-[15px] font-bold">{tCommon('gameCount', { count: games.length })}</p>

      <ul aria-label={t(`${collection}.title`)} className="mt-7 grid gap-x-10 gap-y-6 md:grid-cols-2 lg:grid-cols-3">
        {games.map((game) => {
          const players = playersLine(game, t)
          return (
            <li key={game.id}>
              <GameRow
                gameId={game.id}
                href={game.path}
                title={tCatalog(`${game.id}.title`)}
                titleAs="h2"
                text={tCatalog(`${game.id}.description`)}
              >
                {players && <span>{players}</span>}
                <DifficultyBadge level={gameDifficulty(game.id, difficultyOverrides)} />
                <DrinkLevelBadge level={gameDrinkLevel(game.id, drinkLevelOverrides)} />
                {/* L'effectif dit déjà une façon de jouer : reste l'autre, quand il y en a deux. */}
                {game.onlineReady && !game.onlineOnly && <span>{tCatalogTags('local')}</span>}
              </GameRow>
            </li>
          )
        })}
      </ul>

      {/* Les autres collections : le maillage entre les pages. */}
      <nav aria-label={tChips('chipsLabel')} className="mt-10 border-t-2 border-dashed border-line/40 pt-5">
        <p className="mb-3 font-poster text-[26px] leading-none">{tChips('chipsLabel')}</p>
        <ul className="flex flex-wrap gap-2">
          {others.map((slug: CollectionSlug) => (
            <li key={slug}>
              <Link href={`/jeux/${slug}`} prefetch={false} className={chipClass()}>
                {tChips(`${slug}.chip`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  )
}
