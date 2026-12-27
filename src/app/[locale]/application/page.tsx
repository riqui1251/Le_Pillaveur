import type { Metadata } from 'next'
import { statSync } from 'node:fs'
import path from 'node:path'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { Apple, Download, Maximize2, Play, Smartphone, WifiOff, Zap } from 'lucide-react'
import { HiddenInApp } from '@/components/pwa/HiddenInApp'
import { InstallButton } from '@/components/pwa/InstallButton'
import { PageTitle, SectionTitle } from '@/components/layout/PageTitle'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { buildAlternates, pageOpenGraph, pageTwitter } from '@/lib/seo/alternates'

/**
 * Page « Application » — visible depuis le NAVIGATEUR (l'entrée de menu est
 * masquée dans la coquille Capacitor ; ouverte quand même, la page n'y montre
 * que le mot de la carte d'installation — voir HiddenInApp).
 *
 * Composant SERVEUR, rendu au build par langue : la page était un composant
 * client sans metadata — elle héritait du titre et de la description de
 * l'accueil alors qu'elle est au sitemap. Ce qu'elle promet est vrai
 * aujourd'hui : le site s'ajoute à l'écran d'accueil depuis le navigateur
 * (manifeste PWA) — c'est l'installation qu'on propose en premier. Les
 * boutons stores restent des emplacements « bientôt », en second : les liens
 * Google Play / App Store seront branchés à la publication.
 */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>
}): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'metadata.mobileApp' })
  const title = t('title')
  const description = t('description')
  return {
    title,
    description,
    alternates: buildAlternates('/application', locale),
    // Un openGraph de page remplace celui du layout de langue en entier :
    // pageOpenGraph reporte type, nom du site, locale et carte de partage.
    openGraph: pageOpenGraph(locale, { title, description, url: `/${locale}/application` }),
    twitter: pageTwitter(locale, { title, description }),
  }
}

/**
 * L'APK servi par le site (public/app/, hors middleware i18n : voir le
 * matcher de src/middleware.ts) — l'app Android en attendant Google Play.
 * Sa taille est lue au BUILD (page statique) : absent du dépôt, la carte ne
 * s'affiche pas plutôt que de promettre un lien mort. Pour publier une
 * nouvelle version : copier l'APK à cet emplacement, commiter, déployer
 * (mobile/README.md, « Diffusion directe »).
 */
const APK_PUBLIC_PATH = '/app/le-pillaveur.apk'

function apkSizeMb(locale: string): string | null {
  try {
    const bytes = statSync(path.join(process.cwd(), 'public', ...APK_PUBLIC_PATH.split('/').filter(Boolean))).size
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(bytes / 1_000_000)
  } catch {
    return null
  }
}

const PANEL = 'rounded-[18px] border-[2.5px] border-line bg-sheet p-4 sm:p-5'

function StoreRow({ icon, store, soonLabel }: { icon: React.ReactNode; store: string; soonLabel: string }) {
  return (
    <li className="flex items-center gap-3 border-t-2 border-dashed border-line/40 py-3 first:border-t-0 last:pb-0">
      {icon}
      <span className="min-w-0 flex-1 font-poster text-[25px] leading-none">{store}</span>
      <span className="shrink-0 text-[15px] font-bold text-pop">{soonLabel}</span>
    </li>
  )
}

export default async function ApplicationPage({
  params,
}: {
  params: Promise<{ locale: string }>
}) {
  const { locale } = await params
  // Rendue au build : la langue vient des params, jamais des en-têtes.
  setRequestLocale(locale)
  const t = await getTranslations({ locale, namespace: 'mobileApp' })
  const apkSize = apkSizeMb(locale)

  const benefits = [
    { Icon: Maximize2, title: t('benefits.fullscreen'), desc: t('benefits.fullscreenDesc') },
    { Icon: Smartphone, title: t('benefits.icon'), desc: t('benefits.iconDesc') },
    { Icon: Zap, title: t('benefits.quick'), desc: t('benefits.quickDesc') },
    // Jeux « un seul téléphone » sans réseau : service worker, src/lib/offline/.
    { Icon: WifiOff, title: t('benefits.offline'), desc: t('benefits.offlineDesc') },
  ]

  return (
    <main className="mx-auto min-h-screen w-full max-w-xl space-y-8 px-4 pb-16 pt-6 text-ink sm:px-6 sm:pt-10">
      <PageTitle size="long" title={t('title')} lead={t('subtitle')} />

      {/* La proposition qui marche AUJOURD'HUI : bouton natif, guide Safari,
          ou rien — selon le navigateur (composant client). */}
      <InstallButton />

      {/* Ce que l'installation apporte — dans le HTML, pour tout le monde ;
          masqué dans la coquille, où il n'y a rien à installer. */}
      <HiddenInApp>
        <section aria-labelledby="app-benefits">
          <SectionTitle id="app-benefits">{t('benefits.title')}</SectionTitle>
          <ul className="mt-4">
            {benefits.map(({ Icon, title, desc }) => (
              <li key={title} className="flex items-start gap-3.5 border-t-2 border-dashed border-line/40 py-3.5">
                <Icon aria-hidden className="mt-0.5 h-7 w-7 shrink-0" strokeWidth={2.3} />
                <div className="min-w-0">
                  <h3 className="text-balance font-poster text-[25px] leading-none">{title}</h3>
                  <p className="mt-1 text-pretty text-base font-medium leading-[1.35]">{desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </HiddenInApp>

      {/* Les stores, en second : des emplacements tant que rien n'est
          publié. Dans la coquille, ni stores ni note : le mot
          d'InstallButton suffit (comme avant). */}
      <HiddenInApp>
        {/* L'app Android, directement : le fichier APK servi par le site,
            avec le passage obligé des « sources inconnues » expliqué en
            trois gestes. Avant les stores, qui n'ont encore rien. */}
        {apkSize && (
          <section aria-labelledby="app-apk" className={cn(PANEL, 'mb-8')}>
            <SectionTitle id="app-apk">{t('apk.title')}</SectionTitle>
            <p className="mt-2 text-pretty text-base font-medium leading-[1.35]">{t('apk.hint')}</p>
            <a
              href={APK_PUBLIC_PATH}
              download
              className={buttonVariants({ variant: 'primary', size: 'gameLg', className: 'mt-4 w-full gap-2.5' })}
            >
              <Download aria-hidden className="h-6 w-6" strokeWidth={2.6} />
              {t('apk.button', { size: apkSize })}
            </a>
            <ol className="mt-5 space-y-3">
              {(['step1', 'step2', 'step3'] as const).map((step, index) => (
                <li key={step} className="flex gap-3 text-base font-medium leading-[1.35]">
                  <span aria-hidden className="w-5 shrink-0 text-center font-poster text-[34px] leading-[0.85] text-pop">
                    {index + 1}
                  </span>
                  <span className="min-w-0">{t(`apk.${step}`)}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
        <section className={PANEL}>
          <SectionTitle>{t('stores.title')}</SectionTitle>
          <p className="mt-2 text-pretty text-base font-medium leading-[1.35]">{t('pitch')}</p>
          <ul className="mt-3">
            <StoreRow icon={<Play aria-hidden className="h-7 w-7 shrink-0" strokeWidth={2.3} />} store={t('googlePlay')} soonLabel={t('soon')} />
            <StoreRow icon={<Apple aria-hidden className="h-7 w-7 shrink-0" strokeWidth={2.3} />} store={t('appStore')} soonLabel={t('soon')} />
          </ul>
        </section>
        <p className="mt-4 text-pretty text-[15px] font-medium leading-snug text-ink/80">{t('note')}</p>
      </HiddenInApp>
    </main>
  )
}
