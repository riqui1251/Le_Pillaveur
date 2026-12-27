import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { GameRow } from '@/components/game/GameRow'
import { BackLink } from '@/components/layout/BackLink'
import { PageTitle } from '@/components/layout/PageTitle'
import { buttonVariants } from '@/components/ui/button'
import { getGameById, type GameMeta } from '@/lib/games'
import { DifficultyBadge } from '@/components/game/DifficultyBadge'
import { DrinkLevelBadge } from '@/components/game/DrinkLevelBadge'
import { gameDifficulty, gameDrinkLevel, isGameListed } from '@/lib/game-catalog'
import { getStaffGameDifficulty, getStaffGameDrinkLevel, getStaffHiddenGameIds } from '@/lib/game-catalog-server'
import { RULES_GAME_IDS, RULES_META, rulesPlayerBounds, type RulesGameId } from '@/lib/rules/rules-content'
import { OG_LOCALES, SITE_NAME, siteOgImage } from '@/lib/seo/alternates'
import { groupByMood } from '@/lib/moods'
import { SITE_URL } from '@/lib/site'

/**
 * Index des règles — /regles. Les articles de docs/rules/fr/ n'avaient
 * aucune page mère : chacun n'était atteignable que depuis la landing ou
 * depuis un autre article. Ici, une ligne par jeu, rangée par envie (nom,
 * effectif lu dans src/lib/games.ts — jamais recopié : celui de la table en
 * ligne, ou du téléphone qui tourne pour un jeu sans version en ligne —, et
 * « jouable avec des bots » quand c'est vrai), qui mène à /regles/<id>.
 *
 * Rendue UNE fois au build, par langue. Le contenu est FRANÇAIS sous les
 * quatre locales, comme les articles eux-mêmes (leur canonique pointe déjà
 * sur /fr) : d'où `lang="fr"`, un canonical /fr/regles et des textes lus
 * dans le catalogue français quelle que soit l'URL. Les clés existent dans les
 * quatre langues pour le jour où les articles seront traduits.
 */

/** Langue de TOUT le contenu de la page : celle des articles (docs/rules/fr/). */
const CONTENT_LOCALE = 'fr'

/**
 * Rendue au build puis rafraîchie toutes les 5 minutes (ISR, comme /classement) :
 * un jeu caché depuis la Supervision quitte l'index sans redéploiement.
 */
export const revalidate = 300

type RulesEntry = { id: RulesGameId; game: GameMeta }

/**
 * Les jeux qui ont un article, dans l'ordre de RULES_GAME_IDS — un id sans jeu
 * au registre est ignoré, un jeu caché par l'équipe aussi (son article reste
 * en ligne pour le référencement, mais l'index ne le met plus en avant).
 */
function rulesEntries(hiddenIds: readonly string[]): RulesEntry[] {
  return RULES_GAME_IDS.flatMap((id) => {
    const game = getGameById(id)
    return game && isGameListed(game, hiddenIds) ? [{ id, game }] : []
  })
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations({ locale: CONTENT_LOCALE, namespace: 'rules' })
  const title = t('meta.title')
  const description = t('meta.description')
  const canonical = `/${CONTENT_LOCALE}/regles`
  return {
    // Le gabarit du layout ajoute « — Le Pillaveur » : le titre est court,
    // le suffixe tient dans les 60 caractères.
    title,
    description,
    // Une seule version canonique (/fr) pour les quatre URL : même règle que
    // les articles, dont l'index partage la langue.
    alternates: { canonical },
    // Pas de pageOpenGraph : ses alternateLocale annonceraient des versions
    // traduites qui n'existent pas. Type et nom du site reposés à la main
    // (l'openGraph de la page remplace celui du layout en entier).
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

export default async function RulesIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  // AVANT toute sortie : les <Link> serveur ci-dessous lisent la langue posée
  // là, pas les en-têtes de la requête — condition du rendu au build.
  setRequestLocale(locale)

  const t = await getTranslations({ locale: CONTENT_LOCALE, namespace: 'rules' })
  const tCatalog = await getTranslations({ locale: CONTENT_LOCALE, namespace: 'games.catalog' })
  const tMoods = await getTranslations({ locale: CONTENT_LOCALE, namespace: 'hub.moods' })
  const entries = rulesEntries(await getStaffHiddenGameIds())
  const difficultyOverrides = await getStaffGameDifficulty()
  const drinkLevelOverrides = await getStaffGameDrinkLevel()
  const url = `${SITE_URL}/${CONTENT_LOCALE}/regles`

  // Données structurées : la page de collection porte la liste ordonnée des
  // articles (chaque entrée pointe sur un article qui porte son propre
  // Article), plus le fil d'Ariane — les articles répètent le même chemin.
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
      numberOfItems: entries.length,
      itemListElement: entries.map(({ id }, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: RULES_META[id].title,
        url: `${SITE_URL}/${CONTENT_LOCALE}/regles/${id}`,
      })),
    },
  }
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: t('breadcrumb.home'), item: `${SITE_URL}/${CONTENT_LOCALE}` },
      { '@type': 'ListItem', position: 2, name: t('breadcrumb.rules'), item: url },
    ],
  }

  return (
    // Contenu 100 % FRANÇAIS servi aussi sous /en, /es et /it : sans ce
    // `lang`, le document annoncerait la langue de l'URL sur du texte
    // français — faute pour un moteur comme pour un lecteur d'écran.
    <main lang={CONTENT_LOCALE} className="container mx-auto min-h-screen max-w-5xl px-4 pb-16 pt-3 text-ink sm:px-6 sm:pt-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([collection, breadcrumbs]) }}
      />
      <BackLink href="/">{t('breadcrumb.home')}</BackLink>
      {/* L'intro éditoriale : ce que Google lit, et ce que le visiteur
          arrivé d'une recherche « règles … » attend avant la liste. */}
      <PageTitle title={t('title')} className="mt-2" />
      <p className="mt-4 max-w-2xl text-pretty text-[17px] font-medium leading-[1.42]">{t('intro')}</p>
      <p className="mt-2 text-[15px] font-bold">{t('count', { count: entries.length })}</p>

      {/* Rangés par envie, comme sur /jeux : on retrouve un jeu sans relire toute la liste. */}
      <div className="mt-8 space-y-9">
        {groupByMood(entries).map(({ mood, games }) => (
          <section key={mood.id} aria-labelledby={`regles-${mood.id}`}>
            <h2
              id={`regles-${mood.id}`}
              className="rounded-2xl border-[2.5px] border-line px-4 pb-1.5 pt-2 font-poster text-[38px] leading-none"
              style={{ background: mood.color, color: mood.ink }}
            >
              {tMoods(`names.${mood.id}`)}
            </h2>
            <ul className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
              {games.map(({ id, game }) => {
                const bounds = rulesPlayerBounds(game)
                return (
                  <li key={id}>
                    <GameRow gameId={id} href={`/regles/${id}`} title={tCatalog(`${id}.title`)}>
                      {/* Effectif et bots : lus dans le registre, la seule
                          source que le lobby applique vraiment. */}
                      {bounds && (
                        <span>
                          {bounds.max ? t('players', { min: bounds.min, max: bounds.max }) : t('playersFrom', { min: bounds.min })}
                        </span>
                      )}
                      {game.botsFillable && <span>{t('botsBadge')}</span>}
                      {/* Le contenu de la page est français : le niveau se lit
                          pourtant dans la langue de l'URL (le libellé vient du
                          socle commun), d'où le `lang` posé sur la pastille. */}
                      <span lang={locale}>
                        <DifficultyBadge level={gameDifficulty(id, difficultyOverrides)} />
                      </span>
                      <span lang={locale}>
                        <DrinkLevelBadge level={gameDrinkLevel(id, drinkLevelOverrides)} />
                      </span>
                    </GameRow>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>

      {/* La suite naturelle des règles : le hub, où l'on lance la table. */}
      <Link href="/jeux" className={buttonVariants({ variant: 'primary', size: 'page', className: 'mx-auto mt-10 flex w-full max-w-md' })}>
        {t('allGames')}
      </Link>
    </main>
  )
}
