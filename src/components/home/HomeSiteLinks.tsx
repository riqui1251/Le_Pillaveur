import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { isGameInCatalog } from '@/lib/game-catalog'
import { GAMES } from '@/lib/games'
import { COLLECTION_SLUGS } from '@/lib/collections'

const COLLECTION_LABELS: Record<
  (typeof COLLECTION_SLUGS)[number],
  'drinking' | 'noAlcohol' | 'duo' | 'bigGroup' | 'solo'
> = {
  'jeux-a-boire': 'drinking',
  'sans-alcool': 'noAlcohol',
  'a-2-joueurs': 'duo',
  'en-grand-groupe': 'bigGroup',
  'seul-avec-des-bots': 'solo',
}

export async function HomeSiteLinks({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'homeLinks' })
  const tHome = await getTranslations({ locale, namespace: 'soiree.home' })
  const count = GAMES.filter((g) => isGameInCatalog(g, [])).length
  const links = [
    { href: '/jeux', label: t('links.all') },
    ...COLLECTION_SLUGS.map((slug) => ({ href: `/jeux/${slug}`, label: t(`links.${COLLECTION_LABELS[slug]}`) })),
    { href: '/decouvrir', label: t('links.remote') },
    { href: '/regles', label: t('links.rules') },
    { href: '/idees', label: t('links.ideas') },
  ] as const

  return (
    <section className="relative z-[9] bg-sheet px-4 pb-10 pt-1 text-center lg:border-t-[2.5px] lg:border-line lg:pt-10">
      <div className="dots-top mx-auto flex max-w-2xl flex-col gap-3 pt-6 lg:bg-none lg:pt-0">
        <p className="text-balance text-sm font-semibold text-ink/80">{tHome('free')}</p>
        <h2 className="text-balance font-poster text-[30px] leading-none text-ink sm:text-[38px]">{t('title')}</h2>
        <p className="text-pretty text-[15px] leading-relaxed text-ink/80">{t('p1', { count })}</p>
        <p className="text-pretty text-[15px] leading-relaxed text-ink/80">{t('p2')}</p>
        <nav aria-label={t('navLabel')}>
          <ul className="flex flex-wrap justify-center gap-x-5 gap-y-1 text-[15px] font-bold">
            {links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="inline-block py-1 text-pop hover:underline">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </section>
  )
}
