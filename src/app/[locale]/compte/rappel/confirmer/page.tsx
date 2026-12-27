import type { Metadata } from 'next'
import { getTranslations, setRequestLocale } from 'next-intl/server'
import { BellRing, CircleAlert } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { PageTitle } from '@/components/layout/PageTitle'
import { Button, buttonVariants } from '@/components/ui/button'
import { isWellFormedReminderToken } from '@/lib/reminder-token'

/**
 * CONFIRMATION de l'accord au rappel du vendredi (double opt-in,
 * src/lib/reminder-server.ts) — l'arrivée du lien de l'e-mail de
 * confirmation. Trois états, sans aucune donnée lue en base :
 *
 * - `?token=…` : ce qu'on accepte (un e-mail le vendredi vers 17 h, heure de
 *   Paris, au plus un par semaine), puis un bouton qui envoie un POST à
 *   /api/reminder/confirm. Le lien seul ne confirme rien : un antivirus de
 *   messagerie qui l'ouvre ne doit pas donner l'accord à la place du joueur ;
 * - `?etat=actif` (retour du POST) : rappel activé ;
 * - autre (`?etat=invalide`, rien) : lien expiré ou déjà utilisé — on le
 *   redemande depuis la page Compte.
 *
 * Formulaire HTML pur, sans JavaScript, sans connexion : l'e-mail s'ouvre
 * souvent sur un autre appareil que celui où l'on joue. Non indexée (layout
 * de /compte), sans référent (l'URL porte le jeton), sans portail 18+
 * (AgeGate).
 */

type PageProps = {
  params: Promise<{ locale: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

type View = { kind: 'ask'; token: string } | { kind: 'active' } | { kind: 'invalid' }

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

async function viewFrom(searchParams: PageProps['searchParams']): Promise<View> {
  const query = await searchParams
  const token = first(query.token)
  if (isWellFormedReminderToken(token)) return { kind: 'ask', token }
  return first(query.etat) === 'actif' ? { kind: 'active' } : { kind: 'invalid' }
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params
  const t = await getTranslations({ locale, namespace: 'reminder.confirm' })
  return { title: t('metaTitle'), referrer: 'no-referrer' }
}

const SECOND = buttonVariants({ variant: 'quiet', size: 'gameLg', className: 'w-full' })

export default async function ReminderConfirmPage({ params, searchParams }: PageProps) {
  const { locale } = await params
  setRequestLocale(locale)
  const view = await viewFrom(searchParams)
  const t = await getTranslations({ locale, namespace: 'reminder.confirm' })
  // « Voir les jeux », « Mon compte » : les mêmes mots que la page de désinscription.
  const tLinks = await getTranslations({ locale, namespace: 'reminder.unsubscribed' })

  const Icon = view.kind === 'invalid' ? CircleAlert : BellRing
  const title = view.kind === 'ask' ? t('title') : view.kind === 'active' ? t('activeTitle') : t('invalidTitle')
  const body = view.kind === 'ask' ? t('body') : view.kind === 'active' ? t('activeBody') : t('invalidBody')

  return (
    <main className="mx-auto flex min-h-[70vh] w-full max-w-lg flex-1 flex-col justify-center px-4 py-12 text-ink">
      <Icon aria-hidden className="mb-3 h-14 w-14" strokeWidth={2.2} />
      <PageTitle size="long" title={title} lead={body} />

      {view.kind === 'ask' ? (
        <form method="post" action="/api/reminder/confirm" className="mt-7 space-y-2.5">
          <input type="hidden" name="token" value={view.token} />
          <input type="hidden" name="lang" value={locale} />
          <Button type="submit" variant="primary" size="page" className="h-auto min-h-[4rem] w-full whitespace-normal py-3">
            {t('button')}
          </Button>
          <Link href="/jeux" className={SECOND}>
            {tLinks('games')}
          </Link>
        </form>
      ) : (
        <div className="mt-7 space-y-2.5">
          <Link
            href={view.kind === 'active' ? '/jeux' : '/compte?focus=rappel'}
            className={buttonVariants({ variant: 'primary', size: 'page', className: 'w-full' })}
          >
            {view.kind === 'active' ? tLinks('games') : tLinks('account')}
          </Link>
          <Link href={view.kind === 'active' ? '/compte?focus=rappel' : '/jeux'} className={SECOND}>
            {view.kind === 'active' ? tLinks('account') : tLinks('games')}
          </Link>
        </div>
      )}
    </main>
  )
}
