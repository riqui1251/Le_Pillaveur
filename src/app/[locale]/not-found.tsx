import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { PageTitle } from '@/components/layout/PageTitle'
import { buttonVariants } from '@/components/ui/button'

/**
 * 404 rendue SOUS le layout de langue : elle a donc next-intl, la barre et
 * le papier du site. Sans elle, un lien mort ou une table
 * expirée tombait sur l'écran par défaut de Next (blanc, en anglais, sans
 * aucun moyen de repartir).
 * Pas d'export `metadata` ici : Next ne l'appelle pas sur une page not-found,
 * et le statut 404 suffit à écarter la page des moteurs.
 * Pas de setRequestLocale non plus : une page not-found ne reçoit pas de
 * params. Sa langue vient soit de la page qui a levé notFound() et l'avait
 * posée (règles, mentions légales), soit — sous l'attrape-tout [...rest],
 * rendu à la demande — de l'en-tête que le middleware next-intl ajoute à la
 * requête. Elle n'est jamais rendue au build, rien à figer ici.
 */
export default async function LocaleNotFound() {
  const t = await getTranslations('errors.notFound')

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-lg flex-1 flex-col justify-center px-4 py-12 text-ink">
      {/* Le code HTTP reste en chiffres : rien à traduire. */}
      <p className="font-poster text-[clamp(7.5rem,46vw,12rem)] leading-[0.78] tracking-[-0.03em] text-pop">404</p>
      <PageTitle size="long" title={t('title')} lead={t('description')} className="mt-4" />
      <div className="mt-7 space-y-2.5">
        <Link href="/jeux" className={buttonVariants({ variant: 'primary', size: 'page', className: 'w-full' })}>
          {t('games')}
        </Link>
        <Link href="/" className={buttonVariants({ variant: 'quiet', size: 'gameLg', className: 'w-full' })}>
          {t('home')}
        </Link>
      </div>
    </main>
  )
}
