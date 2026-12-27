import { getTranslations } from 'next-intl/server'
import { Bot, CalendarClock, ChevronDown, Dice5, Droplets, Globe2, Mic, Tv, Zap } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { AnalyticsConsentButton } from '@/components/legal/AgeGate'
import { COLLECTION_SLUGS } from '@/lib/collections'
import { FRIDAY_TABLE, formatClockTime, fridayTableStatus } from '@/lib/friday-table'
import { GAMES } from '@/lib/games'
import { gamePoster, groupByMood, posterBackground } from '@/lib/moods'
import { lineupPawns } from '@/lib/pawns/look'
import { DifficultyBadge } from '@/components/game/DifficultyBadge'
import { DrinkLevelBadge } from '@/components/game/DrinkLevelBadge'
import { GameBadge } from '@/components/game/GameBadge'
import { GameBanner } from '@/components/game/GameBanner'
import { GameRow } from '@/components/game/GameRow'
import { AwningFringe } from '@/components/layout/AwningFringe'
import { PageTitle, SectionTitle } from '@/components/layout/PageTitle'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { buttonVariants } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { getGameCatalogState } from '@/lib/game-catalog-server'
import { featuredGameIds, gameDifficulty, gameDrinkLevel, isGameListed } from '@/lib/game-catalog'
import { orderLandingGames } from '@/components/hub/popular-row'
import { readLandingLaunchesStat } from '@/lib/landing-stats-server'
import { RULES_GAME_IDS } from '@/lib/rules/rules-ids'
import { SITE_URL } from '@/lib/site'
import { GET as getPresenceCount } from '@/app/api/presence/count/route'
import { cn } from '@/lib/utils'

/**
 * Landing publique — la vitrine que voit un visiteur SANS session ni mode
 * local (les habitués sont redirigés vers /jeux, voir app/[locale]/page.tsx).
 * 100 % rendue serveur : c'est la page que Google et les réseaux indexent.
 */

/**
 * Code de table de la maquette d'aperçu. Ni traduit ni tiré d'une vraie
 * partie : c'est un décor.
 */
const PREVIEW_CODE = 'PLXK29'

/** Le domaine tel qu'il s'affiche sur l'écran TV du produit, sans le protocole. */
const SITE_HOST = SITE_URL.replace(/^https?:\/\//, '')

/** Jeu servant de décor à l'aperçu : celui que le héros promet en premier. */
const PREVIEW_GAME_ID = 'loup-garou'

/** Trois affiches en éventail à côté du héros, sur grand écran. */
const HERO_GAME_IDS = ['quiz', PREVIEW_GAME_ID, 'crobard'] as const
const HERO_FAN = ['-mr-5 translate-y-[6%] -rotate-[8deg]', 'z-10', '-ml-5 translate-y-[6%] rotate-[8deg]'] as const

const PANEL = 'rounded-[18px] border-[2.5px] border-line bg-sheet p-4 sm:p-5'
const LEAD = 'mt-2 max-w-2xl text-pretty text-[16.5px] font-semibold leading-[1.3]'

/**
 * Joueurs en ligne en ce moment. On appelle le handler public déjà utilisé par
 * la navbar plutôt que de refaire la requête : même définition (RGPD compris,
 * joueurs des tables simulées compris quand l'équipe les a allumées) et même
 * cache de 15 s, sans aller-retour HTTP. Base indisponible ou table vide → 0,
 * et la vitrine se tait : elle n'affiche jamais « 0 joueur ».
 */
async function readPlayersOnline(): Promise<number> {
  try {
    const res = await getPresenceCount()
    const json = (await res.json()) as { count?: number }
    return typeof json.count === 'number' ? json.count : 0
  } catch {
    return 0
  }
}

export async function LandingPage({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'landing' })
  const tCatalog = await getTranslations({ locale, namespace: 'games.catalog' })
  const tNavLegal = await getTranslations({ locale, namespace: 'nav.legal' })
  const tCollections = await getTranslations({ locale, namespace: 'hub.collections' })
  const tRules = await getTranslations({ locale, namespace: 'rules' })
  const tFriday = await getTranslations({ locale, namespace: 'fridayTable' })
  const tMoods = await getTranslations({ locale, namespace: 'hub.moods' })

  // Jeux cachés par l'équipe écartés (en plus des `hidden` du code), puis les
  // jeux mis en avant — les plus joués, local puis en ligne — ouvrent la grille
  // : le héros promet « Loup-Garou, quiz, dessin, bluff » alors que l'ordre brut
  // du tableau démarre sur des jeux de dés locaux. Le reste garde l'ordre du
  // catalogue. Les jeux que l'équipe met à la une passent avant tous les autres
  // (pastille « À la une »). Aucun jeu classé (base indisponible, ou pas encore de parties) :
  // les jeux phares du code ouvrent la grille, marqués « Incontournable » et
  // non « Populaire » (`ranked` false).
  const catalog = await getGameCatalogState()
  const { games, highlightedIds, teamFeaturedIds, ranked } = orderLandingGames({
    games: GAMES,
    hiddenIds: catalog.hiddenIds,
    popular: catalog.popular,
    featuredIds: catalog.featured,
    fallback: {
      local: featuredGameIds(catalog.hiddenIds, 'local'),
      online: featuredGameIds(catalog.hiddenIds, 'online'),
    },
  })
  // La Table du vendredi n'a plus de sens si son jeu est caché.
  const fridayListed = GAMES.some((g) => g.id === FRIDAY_TABLE.gameId && isGameListed(g, catalog.hiddenIds))

  const playersOnline = await readPlayersOnline()
  // Parties lancées (journal anonyme, cache 15 min, seuils d'affichage —
  // voir landing-stats-server.ts) : null, et la vitrine n'en dit rien.
  const launches = await readLandingLaunchesStat()
  const previewGameTitle = tCatalog(`${PREVIEW_GAME_ID}.title`)
  const previewPoster = gamePoster(PREVIEW_GAME_ID)
  // Table ouverte du vendredi (src/lib/friday-table.ts) : calculée au rendu,
  // sans réseau. La page est prérendue puis régénérée toutes les 5 minutes
  // (`revalidate` de decouvrir/page.tsx) : « en cours ou non » a donc au plus
  // cet âge. L'heure se dit À PARIS : le serveur ignore le fuseau du visiteur
  // (le bandeau du hub, lui, la convertit dans le navigateur), et le texte le
  // précise.
  const friday = fridayTableStatus()
  const fridayTime = formatClockTime(new Date(friday.startsAt), locale, FRIDAY_TABLE.tz)

  // FAQ courte : cinq questions qu'un visiteur pose avant de cliquer, avec
  // leurs réponses telles que le produit les tient aujourd'hui — et le même
  // texte en données structurées FAQPage.
  const faq = [1, 2, 3, 4, 5].map((n) => ({ question: t(`faq.q${n}`), answer: t(`faq.a${n}`) }))
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(({ question, answer }) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: { '@type': 'Answer', text: answer },
    })),
  }
  const previewSeats = [t('preview.seat1'), t('preview.seat2'), t('preview.seat3'), t('preview.seat4'), t('preview.seatBot')]
  const pawns = lineupPawns(previewSeats.length)

  const features = [
    { Icon: Mic, title: t('features.voice'), desc: t('features.voiceDesc') },
    { Icon: Tv, title: t('features.tv'), desc: t('features.tvDesc') },
    { Icon: Bot, title: t('features.bots'), desc: t('features.botsDesc') },
    { Icon: Droplets, title: t('features.soft'), desc: t('features.softDesc') },
    { Icon: Globe2, title: t('features.languages'), desc: t('features.languagesDesc') },
    { Icon: Zap, title: t('features.free'), desc: t('features.freeDesc') },
  ]

  const steps = [
    { n: '1', title: t('how.step1Title'), body: t('how.step1Body', { count: games.length }) },
    { n: '2', title: t('how.step2Title'), body: t('how.step2Body') },
    { n: '3', title: t('how.step3Title'), body: t('how.step3Body') },
  ]

  return (
    <main className="mx-auto w-full max-w-5xl space-y-14 px-4 pb-16 pt-6 text-ink sm:space-y-20 sm:px-6 sm:pt-12">
      {/* ── Héros ── */}
      <section className="lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:gap-10">
        <div>
          <PageTitle size="long" title={t('hero.title')} lead={t('hero.subtitle')} />
          <div className="mt-6 flex flex-col gap-2.5">
            <Link href="/jeux" className={buttonVariants({ variant: 'primary', size: 'page' })}>
              {t('hero.ctaPlay')}
            </Link>
            <Link
              href={{ pathname: '/jeux', query: { solo: '1' } }}
              className={buttonVariants({ variant: 'quiet', size: 'gameLg' })}
            >
              {t('hero.ctaSolo')}
            </Link>
          </div>
          {/* Preuve sociale : le compteur de joueurs en ligne (le même que la
              barre, tables simulées comprises si l'équipe les a allumées) et
              les parties lancées, elles toujours comptées dans le journal
              réel. Personne en ligne → rien du tout, plutôt que « 0 joueur » ;
              trop peu de parties → rien non plus. */}
          {(playersOnline > 0 || launches) && (
            <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-1.5 text-[15px] font-bold">
              {playersOnline > 0 && (
                <li className="flex items-center gap-2">
                  <span aria-hidden className="h-3 w-3 rounded-full border-2 border-line bg-felt" />
                  {t('hero.live', { count: playersOnline })}
                </li>
              )}
              {launches && (
                <li className="flex items-center gap-2">
                  <Dice5 aria-hidden className="h-5 w-5" />
                  {launches.period === 'week'
                    ? t('hero.launchesWeek', { count: launches.count })
                    : t('hero.launchesTotal', { count: launches.count })}
                </li>
              )}
            </ul>
          )}
          {/* Rendez-vous du vendredi : une ligne, pas un bandeau — le héros
              reste à « Jouer ». Elle mène au hub, où le bandeau du vendredi
              propose de rejoindre ou d'ouvrir la table. */}
          {fridayListed && (
            <Link
              href="/jeux"
              className="mt-5 flex items-center gap-3 rounded-2xl border-[2.5px] border-line bg-gold px-4 py-3 text-[15px] font-bold leading-snug text-coal transition-colors hover:bg-gold-strong"
            >
              {friday.live ? (
                <span className="relative flex h-3 w-3 shrink-0" aria-hidden>
                  <span className="absolute inline-flex h-full w-full rounded-full bg-suit-red/60 motion-safe:animate-ping" />
                  <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-coal bg-suit-red" />
                </span>
              ) : (
                <CalendarClock aria-hidden className="h-6 w-6 shrink-0" />
              )}
              <span>{friday.live ? tFriday('landing.live') : tFriday('landing.next', { time: fridayTime })}</span>
            </Link>
          )}
          <p className="mt-4 text-pretty text-[15px] font-medium leading-snug text-ink/80">{t('hero.trust')}</p>
        </div>
        <div aria-hidden className="hidden items-center justify-center lg:flex">
          {HERO_GAME_IDS.map((id, i) => (
            <GameBanner key={id} tall gameId={id} as="p" title={tCatalog(`${id}.title`)} className={HERO_FAN[i]} />
          ))}
        </div>
      </section>

      {/* ── Aperçu ──
          Un dessin, pas une capture d'écran : le dépôt n'en héberge aucune.
          Il reprend l'écran d'attente de la TV (store, affiche du jeu, code
          sur son écriteau) et le papier du téléphone ; la légende dit que
          c'est une illustration. Purement décoratif → aria-hidden, la légende
          porte le sens. */}
      <section>
        <SectionTitle>{t('preview.title')}</SectionTitle>
        <p className={LEAD}>{t('preview.subtitle')}</p>
        <div aria-hidden className="mt-6 flex items-end justify-center gap-0 sm:gap-6">
          <div className="min-w-0 max-w-lg flex-1">
            <div className="rounded-[20px] border-[2.5px] border-coal bg-coal p-2 sm:p-3">
              <div
                className="overflow-hidden rounded-xl pb-4 text-center sm:pb-6"
                style={{ background: posterBackground(previewPoster), color: previewPoster.ink }}
              >
                <p className="bg-action px-3 pb-1.5 pt-2 text-left font-poster text-[22px] leading-none text-cream sm:px-4 sm:text-[30px]">
                  {previewGameTitle}
                </p>
                <AwningFringe compact />
                <div className="mx-auto mt-3 w-fit rounded-xl border-[2.5px] border-coal bg-carton px-4 pb-2 pt-1.5 text-coal sm:px-6">
                  <p className="text-[15px] font-semibold leading-tight">{t('preview.tvJoin')}</p>
                  <p className="font-poster text-[46px] leading-none sm:text-[72px]">{PREVIEW_CODE}</p>
                  <p className="text-sm font-medium leading-tight">{SITE_HOST}</p>
                </div>
                <div className="mt-3 flex justify-center sm:gap-3">
                  {pawns.map((look, i) => (
                    <span key={i} className={cn('flex w-[58px] flex-col items-center sm:w-[72px]', i > 2 && 'max-sm:hidden')}>
                      <PlayerPawn look={look} height={58} />
                      <span className="mt-1 font-poster text-xl leading-none">{previewSeats[i]}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="mx-auto h-3 w-24 rounded-b-xl bg-coal" />
          </div>
          <div className="relative z-10 -mb-2 -ml-7 w-[124px] shrink-0 rounded-[22px] border-[2.5px] border-coal bg-coal p-1.5 sm:ml-0 sm:w-[156px]">
            <div className="rounded-2xl bg-paper px-2 pb-3 pt-2 text-center">
              <p className="font-poster text-xl leading-none text-pop">{t('preview.phoneLabel')}</p>
              <div className="mx-auto mt-2 grid w-full place-items-center rounded-xl border-2 border-coal bg-carton px-1 pb-2 pt-1.5 text-coal">
                <GameBadge gameId={PREVIEW_GAME_ID} size="lg" className="h-16 w-16 border-0 !bg-transparent sm:h-24 sm:w-24" />
                <p className="font-poster text-[19px] leading-none sm:text-2xl">{previewGameTitle}</p>
              </div>
              <p className="mt-2 text-sm font-semibold leading-tight">{t('preview.phoneHint')}</p>
            </div>
          </div>
        </div>
        <p className="mx-auto mt-6 max-w-xl text-balance text-center text-sm font-medium leading-snug text-ink/75">
          {t('preview.caption', { game: previewGameTitle })}
        </p>
      </section>

      {/* ── Comment ça marche ── */}
      <section>
        <SectionTitle>{t('how.title')}</SectionTitle>
        <ol className="mt-5 grid gap-5 md:grid-cols-3 md:gap-8">
          {steps.map((step) => (
            <li key={step.n} className="flex gap-3">
              <span aria-hidden className="w-8 shrink-0 text-center font-poster text-[56px] leading-[0.8] text-pop">
                {step.n}
              </span>
              <div className="min-w-0">
                <h3 className="font-poster text-[27px] leading-none">{step.title}</h3>
                <p className="mt-1.5 text-pretty text-base font-medium leading-[1.35]">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Atouts ── */}
      <section>
        <SectionTitle>{t('features.title')}</SectionTitle>
        <ul className="mt-5 grid gap-x-10 sm:grid-cols-2">
          {features.map(({ Icon, title, desc }) => (
            <li key={title} className="flex items-start gap-3.5 border-t-2 border-dashed border-line/40 py-3.5">
              <Icon aria-hidden className="mt-0.5 h-7 w-7 shrink-0" strokeWidth={2.3} />
              <div className="min-w-0">
                <h3 className="font-poster text-[25px] leading-none">{title}</h3>
                <p className="mt-1 text-pretty text-base font-medium leading-[1.35]">{desc}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* ── Joue même seul — persona « je m'ennuie maintenant » ── */}
      <section className="rounded-[22px] border-[2.5px] border-line bg-gold p-5 text-coal sm:p-8 md:flex md:items-center md:gap-10">
        <div className="min-w-0 flex-1">
          <h2 className="text-balance font-poster text-[38px] leading-[0.92] sm:text-[52px]">{t('solo.title')}</h2>
          <p className="mt-3 text-pretty text-base font-semibold leading-[1.35]">{t('solo.body')}</p>
        </div>
        <div className="mt-5 shrink-0 md:mt-0 md:w-72">
          <div aria-hidden className="mb-4 flex justify-center gap-2">
            {pawns.slice(0, 4).map((look, i) => (
              <PlayerPawn key={i} look={look} height={62} />
            ))}
          </div>
          <Link
            href={{ pathname: '/jeux', query: { solo: '1' } }}
            className={buttonVariants({ variant: 'primary', size: 'gameLg', className: 'w-full' })}
          >
            {t('solo.cta')}
          </Link>
          {/* Le bouton mène à la grille filtrée : on annonce le filtre AVANT le
              clic, mot pour mot comme le bandeau du hub (hub.jeux.soloBanner). */}
          <p className="mt-2 text-center text-sm font-semibold leading-snug">{t('solo.hint')}</p>
        </div>
      </section>

      {/* ── Catalogue complet (en ligne inclus — la vitrine ne cache rien) ──
          Rangé par envie et replié, comme sur /jeux : trente jeux d'un coup font
          fuir. Tout reste dans le HTML, pour les moteurs de recherche. */}
      <section id="catalogue" className="scroll-mt-24">
        <SectionTitle>{t('catalog.title')}</SectionTitle>
        <p className={LEAD}>{t('catalog.subtitle')}</p>
        <div className="mt-5 grid items-start gap-3 md:grid-cols-2">
          {groupByMood(games).map(({ mood, games: moodGames }) => (
            <details key={mood.id} className="group overflow-hidden rounded-[18px] border-[2.5px] border-line bg-sheet">
              <summary
                className="flex cursor-pointer select-none list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden"
                style={{ background: mood.color, color: mood.ink }}
              >
                <h3 className="min-w-0 flex-1 truncate font-poster text-[44px] leading-none">{tMoods(`names.${mood.id}`)}</h3>
                <span className="shrink-0 text-[15px] font-bold">{t('catalog.count', { count: moodGames.length })}</span>
                <ChevronDown aria-hidden className="h-7 w-7 shrink-0 transition-transform group-open:rotate-180" strokeWidth={3} />
              </summary>
              <ul className="border-t-[2.5px] border-line px-4 pb-1.5">
                {moodGames.map((game) => {
                  const teamFeatured = teamFeaturedIds.has(game.id)
                  const highlighted = teamFeatured || highlightedIds.has(game.id)
                  const facts = [
                    game.minPlayers && game.maxPlayers && t('catalog.players', { min: game.minPlayers, max: game.maxPlayers }),
                    game.onlineReady && t('catalog.online'),
                    !game.onlineOnly && t('catalog.local'),
                  ].filter((fact): fact is string => Boolean(fact))
                  return (
                    <li key={game.id} className="border-b-2 border-dashed border-line/30 py-3 last:border-b-0">
                      <GameRow
                        gameId={game.id}
                        href={game.path}
                        title={tCatalog(`${game.id}.title`)}
                        titleAs="h3"
                        mark={highlighted && (teamFeatured ? t('catalog.teamFeatured') : ranked ? t('catalog.popular') : t('catalog.featured'))}
                        text={tCatalog(`${game.id}.description`)}
                      >
                        <DifficultyBadge level={gameDifficulty(game.id, catalog.difficulty)} />
                        <DrinkLevelBadge level={gameDrinkLevel(game.id, catalog.drinkLevel)} />
                        {facts.map((fact) => (
                          <span key={fact}>{fact}</span>
                        ))}
                      </GameRow>
                    </li>
                  )
                })}
              </ul>
            </details>
          ))}
        </div>
      </section>

      {/* ── Règles (maillage interne SEO) ──
          Les articles de /regles n'existent QU'EN FRANÇAIS (docs/rules/fr/, et
          leur canonique pointe déjà sur /fr). Les proposer à un anglophone était
          une promesse non tenue : la section ne sort donc qu'en français. */}
      {locale === 'fr' && (
        <section>
          <SectionTitle>{t('rules.title')}</SectionTitle>
          <p className={LEAD}>{t('rules.subtitle')}</p>
          <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-base font-semibold">
            {RULES_GAME_IDS.map((id) => (
              <li key={id}>
                <Link
                  href={`/regles/${id}`}
                  prefetch={false}
                  className="inline-block py-1 underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line"
                >
                  <span className="sr-only">{t('rules.linkPrefix')} </span>
                  {tCatalog(`${id}.title`)}
                </Link>
              </li>
            ))}
          </ul>
          {/* L'index /regles : sans ce lien, la page mère des articles ne
              recevait aucun lien interne depuis la vitrine. */}
          <Link href="/regles" className={chipClass(false, 'mt-4')}>
            {tRules('backToRules')}
          </Link>
        </section>
      )}

      {/* ── FAQ (SSR) ──
          Cinq réponses courtes, vraies, dans le HTML : c'est ce qu'un visiteur
          cherche avant de cliquer, et ce que Google peut citer. Les
          collections en dessous : la suite naturelle de « combien de joueurs ». */}
      <section aria-labelledby="landing-faq">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />
        <SectionTitle id="landing-faq">{t('faq.title')}</SectionTitle>
        <dl className={cn(PANEL, 'mt-5')}>
          {faq.map(({ question, answer }) => (
            <div key={question} className="border-t-2 border-dashed border-line/40 py-4 first:border-t-0 first:pt-0 last:pb-0">
              <dt className="font-poster text-[27px] leading-none">{question}</dt>
              <dd className="mt-1.5 max-w-3xl text-pretty text-base font-medium leading-[1.4]">{answer}</dd>
            </div>
          ))}
        </dl>
        <ul className="mt-4 flex flex-wrap gap-2">
          {COLLECTION_SLUGS.map((slug) => (
            <li key={slug}>
              <Link href={`/jeux/${slug}`} prefetch={false} className={chipClass()}>
                {tCollections(`${slug}.chip`)}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ── CTA final ── */}
      <section className="text-center">
        <p className="text-balance font-poster text-[clamp(2.75rem,13vw,5.25rem)] leading-[0.88]">{t('finalCta.title')}</p>
        <Link href="/jeux" className={buttonVariants({ variant: 'primary', size: 'page', className: 'mt-5 w-full max-w-md' })}>
          {t('finalCta.cta')}
        </Link>
      </section>

      {/* ── Pied légal ── */}
      <footer className="border-t-2 border-dashed border-line/40 pt-5 text-center text-sm font-semibold text-ink/80">
        <nav className="flex flex-wrap justify-center gap-x-5 gap-y-1">
          <Link href="/legal/cgu" className="py-1 hover:underline">
            {tNavLegal('cgu')}
          </Link>
          <Link href="/legal/confidentialite" className="py-1 hover:underline">
            {tNavLegal('confidentialite')}
          </Link>
          <Link href="/legal/mentions-legales" className="py-1 hover:underline">
            {tNavLegal('mentionsLegales')}
          </Link>
          {/* Rouvre le bandeau statistiques (retrait du consentement). */}
          <AnalyticsConsentButton className="py-1 hover:underline">{tNavLegal('analytics')}</AnalyticsConsentButton>
        </nav>
      </footer>
    </main>
  )
}
