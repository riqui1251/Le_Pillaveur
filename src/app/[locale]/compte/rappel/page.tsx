import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { BellOff } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { PageTitle } from '@/components/layout/PageTitle'
import { Button, buttonVariants } from '@/components/ui/button'
import { isWellFormedReminderToken } from '@/lib/reminder-token'

/**
 * DÉSINSCRIPTION du rappel du vendredi — l'arrivée du lien « Ne plus recevoir
 * ce rappel » de l'e-mail. Deux états, sans aucune donnée lue en base :
 *
 * - `?token=…` : la page DEMANDE de confirmer, d'un bouton qui envoie un
 *   POST à /api/reminder/unsubscribe. Le lien seul ne coupe rien : les
 *   passerelles de messagerie (Safe Links, Mimecast, Proofpoint) ouvrent
 *   chaque lien à la réception, et désinscrivaient le joueur à son insu.
 *   Formulaire HTML pur, sans JavaScript : il marche dans la vue web d'une
 *   messagerie comme dans un vieux navigateur ;
 * - sans jeton (retour du POST) : « c'est noté, plus de rappel ».
 *
 * La page ne dit RIEN du jeton (connu, inconnu, déjà désinscrit) : elle ne
 * le lit pas, et la route répond la même chose dans tous les cas. Ce qu'elle
 * affirme est vrai pour tous : cette adresse ne recevra plus le rappel.
 *
 * Composant SERVEUR rendu par langue. Non indexée (le layout de /compte pose
 * robots noindex), sans référent (l'URL porte le jeton), sans portail 18+
 * (AgeGate : on y arrive souvent sans le cookie d'âge).
 */

type PageProps = {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** Jeton de l'URL, s'il a la forme d'un jeton — jamais vérifié en base ici. */
async function tokenFrom(searchParams: PageProps['searchParams']): Promise<string | null> {
  const raw = (await searchParams).token
  const token = Array.isArray(raw) ? raw[0] : raw
  return isWellFormedReminderToken(token) ? token : null
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { locale } = await params
  const token = await tokenFrom(searchParams)
  const t = await getTranslations({ locale, namespace: token ? 'reminder.unsubscribe' : 'reminder.unsubscribed' })
  return { title: t('metaTitle'), referrer: 'no-referrer' }
}

export default async function ReminderUnsubscribePage({ params, searchParams }: PageProps) {
  const { locale } = await params
  setRequestLocale(locale)
  const token = await tokenFrom(searchParams)
  const tDone = await getTranslations({ locale, namespace: 'reminder.unsubscribed' })
  const tAsk = await getTranslations({ locale, namespace: 'reminder.unsubscribe' })

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-lg flex-1 flex-col justify-center px-4 py-12 text-ink">
      <BellOff aria-hidden className="mb-3 h-14 w-14" strokeWidth={2.2} />

      {token ? (
        <>
          <PageTitle size="long" title={tAsk('title')} lead={tAsk('body')} />
          <form method="post" action="/api/reminder/unsubscribe" className="mt-7 space-y-2.5">
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="lang" value={locale} />
            <Button type="submit" variant="primary" size="page" className="h-auto min-h-[4rem] w-full whitespace-normal py-3">
              {tAsk('button')}
            </Button>
            <Link href="/jeux" className={buttonVariants({ variant: 'quiet', size: 'gameLg', className: 'w-full' })}>
              {tDone('games')}
            </Link>
          </form>
        </>
      ) : (
        <>
          <PageTitle size="long" title={tDone('title')} lead={tDone('body')} />
          <p className="mt-3 text-base font-medium leading-[1.4]">{tDone('reactivate')}</p>
          <div className="mt-7 space-y-2.5">
            <Link href="/jeux" className={buttonVariants({ variant: 'primary', size: 'page', className: 'w-full' })}>
              {tDone('games')}
            </Link>
            <Link href="/compte" className={buttonVariants({ variant: 'quiet', size: 'gameLg', className: 'w-full' })}>
              {tDone('account')}
            </Link>
          </div>
        </>
      )}
    </main>
  )
}
