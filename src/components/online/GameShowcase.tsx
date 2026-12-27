"use client"

import type { ReactNode } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { GameHeading } from '@/components/game/GameHeading'
import { BackLink } from '@/components/layout/BackLink'
import { SectionTitle } from '@/components/layout/PageTitle'
import { Button } from '@/components/ui/button'
import { Link } from '@/i18n/navigation'
import { useLocalizedGame } from '@/lib/games-i18n'
import { hasContentIn } from '@/lib/games'
import { isRulesGameId } from '@/lib/rules/rules-ids'

/**
 * Vitrine d'un jeu EN LIGNE — ce que voit le visiteur hors salle, et ce que
 * lit Googlebot.
 *
 * Les pages /games/<id> des jeux en ligne sont les SEULES pages indexables
 * en en/es/it (les règles sont françaises, canonique /fr). Elles rendaient,
 * tant que /api/auth/me n'avait pas répondu, le squelette du lot 1 (h1 +
 * accroche), puis, hors salle, une carte minimale : titre, une phrase,
 * « Essayer avec des bots ». Sous un titre traduit avec soin dans games.meta,
 * Google n'y lisait qu'un h1.
 *
 * Ici, un bloc RÉEL dès le premier rendu — donc dans le HTML rendu au build :
 * affiche, <h1> et accroche du catalogue, les faits tirés de src/lib/games.ts
 * (effectif, bots, vocal, gratuit), puis « Comment ça se joue » en trois
 * courts paragraphes (`games.<id>.about` : la tranche de la page, jamais un
 * namespace de premier niveau — voir src/i18n/messages-slices.ts) et, en
 * français seulement, le lien vers les règles complètes quand le document
 * existe (docs/rules/fr/, canonique /fr : un lecteur italien tomberait sur
 * un article en français).
 *
 * Les actions restent celles de la page (`children` : TryBotsGate pour un
 * visiteur, « passer en ligne » pour un compte local…). En `pending`, tant
 * que la session charge, le bouton principal est là mais DÉSACTIVÉ : même
 * contenu côté serveur et côté client, rien ne saute à l'arrivée de la
 * session hormis le bouton. Léger : ni framer-motion ni état.
 */
export function GameShowcase({
  gameId,
  note,
  pending = false,
  children,
}: {
  gameId: string
  /** Phrase sous les faits — pourquoi le jeu se joue en ligne (`games.<id>.page.onlineOnly`). */
  note?: string
  /** Session pas encore connue : le bouton principal, désactivé, à la place des actions. */
  pending?: boolean
  /** Les actions réelles de la page — ignorées tant que `pending`. */
  children?: ReactNode
}) {
  const t = useTranslations('onlineLobby.showcase')
  // Badges « Bêta », « FR » et « Mieux à plusieurs » : les mêmes mots que sur
  // la carte du hub.
  const tHub = useTranslations('hub.jeux')
  const tAbout = useTranslations(`games.${gameId}.about`)
  const tCommon = useTranslations('common')
  const locale = useLocale()
  const game = useLocalizedGame(gameId)
  if (!game) return null

  // Les faits, dans l'ordre où on les cherche : combien, seul ?, vocal, prix.
  // Rien n'est promis que games.ts ne dise : les bots suivent botsFillable,
  // le vocal vient du dock monté pour toute salle en ligne (games/layout.tsx).
  // Jeu fait pour les potes (soloFit 'group') : « Mieux à plusieurs », le mot
  // du hub, plutôt que « Jouable seul avec des bots » — l'encart de
  // TryBotsGate, juste dessous, dit que seul il perd tout son sel.
  const facts: string[] = []
  if (game.minPlayers && game.maxPlayers) {
    facts.push(t('players', { min: game.minPlayers, max: game.maxPlayers }))
  }
  if (game.botsFillable) facts.push(game.soloFit === 'group' ? tHub('soloFit.groupBadge') : t('bots'))
  if (game.onlineReady) facts.push(t('voice'))
  facts.push(t('free'))

  const rulesHref = locale === 'fr' && isRulesGameId(gameId) ? `/regles/${gameId}` : null
  // Ce qu'il vaut mieux savoir avant : le badge du hub, et sa phrase VISIBLE
  // (un `title` ne s'atteint ni au doigt ni au lecteur d'écran). Cartes
  // absentes de la langue de la page : la table ne s'y ouvrirait pas
  // (content_lang_unavailable).
  const warnings = [
    game.beta && { badge: tHub('betaBadge'), hint: tHub('betaHint') },
    !hasContentIn(game, locale) && { badge: tHub('frOnlyBadge'), hint: tHub('frOnlyHint') },
  ].filter((w) => w !== false && w !== undefined)

  return (
    <div className="mx-auto w-full max-w-lg pb-12 lg:max-w-5xl">
      <BackLink href="/jeux">{tCommon('backToGames')}</BackLink>
      <div className="mt-1 lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:gap-12">
        <div>
          <GameHeading gameId={gameId} />
          {warnings.map(({ badge, hint }) => (
            <p key={badge} className="mt-3 flex items-baseline gap-2.5 text-[15px] font-medium leading-snug">
              <span className="shrink-0 rounded-full border-2 border-coal bg-gold px-2.5 py-0.5 font-bold text-coal">{badge}</span>
              {hint}
            </p>
          ))}
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {facts.map((fact) => (
              <li key={fact} className="rounded-full border-2 border-line bg-sheet px-3 py-1 text-[15px] font-semibold">
                {fact}
              </li>
            ))}
          </ul>
          {note && <p className="mt-4 text-pretty text-base font-medium leading-[1.38]">{note}</p>}

          <div className="mt-5">
            {pending ? (
              // Le doigt sait déjà où viser : le bouton est à sa place, pâle, le
              // temps que la session réponde. `role="status"` pour le lecteur
              // d'écran, comme le squelette.
              <div role="status" aria-busy="true" className="space-y-2.5">
                <Button disabled variant="primary" size="page" className="w-full">
                  {t('pending')}
                </Button>
                <p className="text-center text-[15px] font-semibold">{tCommon('loading')}</p>
              </div>
            ) : (
              children
            )}
          </div>
        </div>

        <section aria-labelledby="game-showcase-how" className="mt-9 border-t-2 border-dashed border-line/40 pt-6 lg:mt-0 lg:border-t-0 lg:pt-1">
          <SectionTitle id="game-showcase-how">{t('howTitle')}</SectionTitle>
          <div className="mt-3 space-y-3 text-pretty text-[17px] font-medium leading-[1.42]">
            <p>{tAbout('p1')}</p>
            <p>{tAbout('p2')}</p>
            <p>{tAbout('p3')}</p>
          </div>
          {rulesHref && (
            <Link
              href={rulesHref}
              className="mt-4 inline-flex min-h-[44px] items-center text-base font-bold underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line"
            >
              {t('rulesLink')}
            </Link>
          )}
        </section>
      </div>
    </div>
  )
}
