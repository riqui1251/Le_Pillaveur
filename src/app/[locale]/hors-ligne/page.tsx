import type { Metadata } from 'next'
import { Suspense } from 'react'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { WifiOff } from 'lucide-react'
import { BackLink } from '@/components/layout/BackLink'
import { PageTitle, SectionTitle } from '@/components/layout/PageTitle'
import { OfflineRetryButton } from '@/components/pwa/OfflineRetryButton'
import { OfflineGameList } from '@/components/offline/OfflineGameList'
import { offlinePlayableGames } from '@/lib/offline/offline-routes'

/**
 * Page de repli du service worker : servie depuis son cache quand une page
 * demandée SANS réseau n'y est pas (compte, tables en ligne, règles…). Elle
 * dit ce qui reste jouable — les jeux « un seul téléphone », avec les joueurs
 * de l'appareil — et propose de réessayer la page voulue (`?from=`, posé par
 * le worker : src/lib/offline/sw-script.ts).
 *
 * Composant SERVEUR rendu au build par langue, publique (middleware) : le
 * worker la précharge à son installation, avec le hub et les pages de jeu.
 * Hors sitemap et non indexée — elle n'a de sens que sans réseau.
 */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'offline' })
  return {
    title: t('title'),
    robots: { index: false, follow: false },
  }
}

export default async function OfflinePage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'offline' })
  const tCatalog = await getTranslations({ locale, namespace: 'games.catalog' })
  const games = offlinePlayableGames().filter((game) => !game.ownMode)

  return (
    <main className="mx-auto min-h-[70vh] w-full max-w-lg px-4 pb-16 pt-8 text-ink sm:pt-14">
      <WifiOff aria-hidden className="mb-3 h-14 w-14" strokeWidth={2.2} />
      <PageTitle title={t('title')} lead={t('lead')} />
      <p className="mt-3 text-pretty text-base font-medium leading-[1.4]">{t('body')}</p>

      {/* useSearchParams (page voulue) réclame sa frontière Suspense : sans
          elle, le rendu statique de la page échouerait au build. */}
      <div className="mt-6">
        <Suspense fallback={null}>
          <OfflineRetryButton label={t('retry')} />
        </Suspense>
      </div>

      <section aria-labelledby="offline-games" className="mt-9">
        <SectionTitle id="offline-games" className="mb-4">
          {t('gamesTitle')}
        </SectionTitle>
        <OfflineGameList
          games={games.map((game) => ({
            id: game.id,
            path: game.path,
            title: tCatalog(`${game.id}.title`),
          }))}
        />
      </section>

      <BackLink href="/jeux" prefetch={false} className="mt-6">
        {t('backToGames')}
      </BackLink>
    </main>
  )
}
