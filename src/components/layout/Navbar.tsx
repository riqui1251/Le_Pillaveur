"use client"

import { Link, usePathname } from '@/i18n/navigation'
import { Menu, X, User, Users, MessageCircle, Smartphone, Maximize2, Minimize2, Loader2, GraduationCap } from 'lucide-react'
import { useState, useEffect, useMemo, useRef } from 'react'
import dynamic from 'next/dynamic'
import { useLocale, useTranslations } from 'next-intl'
import { useAuth } from '@/hooks/useAuth'
import { isCapacitorApp } from '@/lib/native-app'
import { useFriends, type Friend } from '@/hooks/useFriends'
import { useNavBadges } from '@/hooks/useNavBadges'
import type { ChatUnread } from '@/hooks/useChatUnread'
import { canAccessSupervision } from '@/lib/roles'
import { usePageMeta } from '@/lib/nav-meta'
import { useFullscreen } from '@/hooks/useFullscreen'
import { FeedbackMenuButton } from '@/components/feedback/FeedbackMenuButton'
import { LanguageSwitcher } from '@/components/layout/LanguageSwitcher'
import { AwningFringe } from '@/components/layout/AwningFringe'
import { MenuCount, MenuTitle, menuCourse, menuExtra } from '@/components/layout/MenuCard'
import { BrandMark } from '@/components/brand/BrandLogo'
import { BistroCard } from '@/components/ui/BistroCard'
import { openAnalyticsConsent } from '@/components/legal/AgeGate'
import { useTour } from '@/components/tour/TourProvider'
import { useAccountSheets } from '@/components/account/AccountSheets'
import { scrollPageTop } from '@/lib/scroll-page-top'
import { cn } from '@/lib/utils'

/**
 * Panneaux amis / chat et dialogue de retour — chargés À LA DEMANDE.
 *
 * La barre est dans le layout, donc sur TOUTES les pages (vitrine, règles,
 * compte) : importés en dur, les deux panneaux embarquaient framer-motion,
 * le gestionnaire d'amis et le dialogue de signalement dans le premier
 * chargement de chaque visiteur, pour des surcouches qu'il n'ouvrira peut-être
 * jamais. En morceaux séparés, ils ne sont réclamés qu'à la première
 * ouverture (voir SocialPanels, même style que VoiceDock dans games/layout).
 *
 * `ssr: false` : surcouches flottantes fermées au premier rendu — aucun
 * contenu serveur à préserver, rien ne peut sauter.
 */

/**
 * Voile affiché le temps de télécharger un panneau, à sa PREMIÈRE ouverture :
 * sur mobile, le tiroir se referme avant que le morceau n'arrive et, sans ce
 * voile, rien ne répondait au tap tant que le réseau n'avait pas livré (sur
 * desktop, le bouton de la barre passe en style actif ; pas dans le tiroir).
 * Sans framer-motion, sur le même plan que les surcouches des panneaux.
 */
function PanelLoading() {
  const t = useTranslations('nav')
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={t('loading')}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-coal/60"
    >
      <Loader2 className="h-8 w-8 animate-spin text-cream" aria-hidden />
    </div>
  )
}

const FriendsPanel = dynamic(
  () => import('@/components/layout/FriendsPanel').then((m) => m.FriendsPanel),
  { ssr: false, loading: PanelLoading }
)
const FeedbackDialog = dynamic(
  () => import('@/components/feedback/FeedbackDialog').then((m) => m.FeedbackDialog),
  { ssr: false, loading: PanelLoading }
)

/**
 * Contrat avec ChatPanel (chantier « chat en delta ») : il ne charge plus sa
 * liste d'amis lui-même — la barre lui passe la sienne, celle du panneau
 * amis, et de quoi la relire. Le type est déclaré ici pour que la barre
 * compile des deux côtés du chantier ; tsc signale toute divergence.
 */
type ChatPanelProps = {
  open: boolean
  onClose: () => void
  unread: ChatUnread
  onRead: () => void
  friends: Friend[]
  refreshFriends: () => Promise<void> | void
}
const ChatPanel = dynamic<ChatPanelProps>(
  () => import('@/components/chat/ChatPanel').then((m) => m.ChatPanel),
  { ssr: false, loading: PanelLoading }
)

function NeutralAccountIcon() {
  return <User className="h-5 w-5" aria-hidden />
}

// Le catalogue des icônes de compte (≈ 140 Ko de tracés) ne voyage qu'avec
// un compte qui en a choisi une, pas avec chaque page de chaque visiteur.
const AccountIcon = dynamic(
  () => import('@/components/icons/PlayerIcons').then((m) => m.PlayerIconById),
  { ssr: false, loading: NeutralAccountIcon }
)

/** Un bouton de la barre : crème sur le store, sans boîte tant qu'on ne le touche pas. */
const barButton =
  'touch-target relative flex h-11 shrink-0 items-center justify-center rounded-xl text-cream transition-colors duration-200 hover:bg-coal/20 active:scale-95 focus-visible:outline focus-visible:outline-[3px] focus-visible:-outline-offset-2 focus-visible:outline-gold'
const barBadge =
  'absolute -right-0.5 top-0.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full border-[1.5px] border-coal px-1 text-xs font-bold leading-none'

/**
 * Accès au compte, à droite de la barre : « Se connecter » pour un visiteur,
 * sinon une pastille (icône, pseudo, niveau — ou « Invité », en jaune : c'est
 * le chemin vers la sauvegarde du compte). Les deux ouvrent une feuille. Rien
 * tant que la session n'est pas lue, ni quand elle n'a pas pu l'être (hors
 * ligne) : on ne propose pas de se connecter à qui l'est peut-être déjà.
 */
function AccountControl({ level, compact }: { level: number | null; compact: boolean }) {
  const t = useTranslations('nav')
  const tAuth = useTranslations('auth')
  const { user, loading, unavailable } = useAuth()
  const { openAuth, openAccount } = useAccountSheets()

  if (loading || (!user && unavailable)) return null

  if (!user) {
    return (
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => openAuth()}
        className={cn(
          barButton,
          'gap-[7px] whitespace-nowrap px-2 text-[15px] font-bold sm:gap-[9px] sm:px-3.5 sm:text-[17px]',
          compact && 'w-11 sm:w-auto'
        )}
      >
        <User className="h-[18px] w-[18px] shrink-0 sm:h-5 sm:w-5" strokeWidth={2.4} aria-hidden />
        <span className={cn(compact && 'sr-only sm:not-sr-only')}>{tAuth('login.submit')}</span>
      </button>
    )
  }

  const name = user.displayName
  const icon = user.onlinePreferences?.icon
  const label = user.isGuest
    ? t('account.openGuest', { name })
    : level !== null
      ? t('account.openLevel', { name, level })
      : t('account.open', { name })

  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={label}
      title={name}
      onClick={openAccount}
      className={cn(
        barButton,
        'max-w-[13rem] gap-1.5 pl-1.5 pr-2.5 text-[15px] font-bold sm:gap-2',
        compact && 'px-1.5 xs:pr-2.5'
      )}
    >
      <span
        aria-hidden
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-coal bg-carton text-coal"
      >
        {icon ? <AccountIcon id={icon} className="h-5 w-5" /> : <NeutralAccountIcon />}
      </span>
      {/* Le pseudo ne s'affiche que là où il tient sans écraser le titre de
          la page : de `xs` à `sm` (amis et chat sont alors dans le menu) et
          dès `lg`. Sous 480 px, il réduisait le titre à « L… » ; entre `sm` et
          `lg`, amis, chat et langue remplissent déjà la barre. Il reste
          toujours dans aria-label et title. */}
      <span className="hidden min-w-0 truncate xs:block sm:hidden lg:block">{name}</span>
      {/* En jeu, sous `xs`, la place va au nom du jeu. */}
      {user.isGuest ? (
        <span className={cn('shrink-0 whitespace-nowrap text-sm font-extrabold', compact && 'hidden xs:inline')}>
          {t('account.guest')}
        </span>
      ) : level !== null ? (
        <span className={cn('shrink-0 whitespace-nowrap text-sm font-extrabold tabular-nums', compact && 'hidden xs:inline')}>
          {t('levelBadge', { level })}
        </span>
      ) : null}
    </button>
  )
}

const NAV_LINK_KEYS = [
  // Ni Mode Soirée, ni Joueurs, ni Jeux, ni l'ancienne vitrine /decouvrir
  // (choix du 25/11) : on change de jeu ou de joueurs en repassant par les
  // deux cartes de l'accueil.
  { href: '/', key: 'accueil' },
  // Français seulement : les articles de /regles n'existent qu'en français
  // (docs/rules/fr/) — le proposer à un anglophone serait une promesse non
  // tenue, même règle que la section règles de la landing.
  { href: '/regles', key: 'regles' },
  { href: '/classement', key: 'classement' },
  { href: '/compte', key: 'compte' },
] as const

type NavLinkItem = {
  href: string
  key: (typeof NAV_LINK_KEYS)[number]['key'] | 'supervision'
  label: string
}

export default function Navbar() {
  const t = useTranslations('nav')
  const locale = useLocale()
  const [mounted, setMounted] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [feedbackOpen, setFeedbackOpen] = useState(false)
  const [friendsOpen, setFriendsOpen] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const { user } = useAuth()
  // Tout ce que la barre affiche (non-lus, amis en ligne, niveau, joueurs
  // actifs) arrive en UNE requête, sondée à 60 s onglet visible seulement ;
  // silencieux en erreur — la pastille ne s'affiche alors pas.
  const {
    unread,
    friendsOnline: onlineFriendsCount,
    progression,
    presenceCount: activeCount,
    refresh: refreshBadges,
  } = useNavBadges()
  const pathname = usePathname()
  const pageMeta = usePageMeta(pathname)
  const { isFullscreen, isSupported: fsSupported, toggleFullscreen } = useFullscreen()
  const { startTour } = useTour()

  const [inApp, setInApp] = useState(false)
  useEffect(() => {
    setInApp(isCapacitorApp())
  }, [])

  // Chaque panneau (et le dialogue) est monté à SA première ouverture
  // seulement — son code n'est pas même téléchargé avant, et ouvrir le chat
  // ne doit pas télécharger le panneau amis —, puis laissé en place : il
  // garde son état (conversation ouverte, brouillon) d'une fois à l'autre.
  const [friendsMounted, setFriendsMounted] = useState(false)
  useEffect(() => {
    if (friendsOpen) setFriendsMounted(true)
  }, [friendsOpen])
  const [chatMounted, setChatMounted] = useState(false)
  useEffect(() => {
    if (chatOpen) setChatMounted(true)
  }, [chatOpen])
  const [feedbackMounted, setFeedbackMounted] = useState(false)
  useEffect(() => {
    if (feedbackOpen) setFeedbackMounted(true)
  }, [feedbackOpen])

  const links = useMemo((): NavLinkItem[] => {
    const base: NavLinkItem[] = NAV_LINK_KEYS.filter(({ key }) => !(key === 'regles' && locale !== 'fr')).map(
      ({ href, key }) => ({ href, key, label: t(`links.${key}.label`) })
    )
    if (user && canAccessSupervision(user.role)) {
      base.push({ href: '/supervision', key: 'supervision', label: t('links.supervision.label') })
    }
    return base
  }, [user, t, locale])

  const home = pathname === '/'
  const inGame = pathname.startsWith('/games/')

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!drawerOpen) return
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawerOpen(false)
    }
    document.addEventListener('keydown', onEsc)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onEsc)
      document.body.style.overflow = ''
    }
  }, [drawerOpen])

  useEffect(() => {
    setDrawerOpen(false)
    setFriendsOpen(false)
    setChatOpen(false)
  }, [pathname])

  const toggleDrawer = () => setDrawerOpen((open) => !open)

  // Écran TV : plein écran sans chrome (la barre de nav n'a pas de sens sur une télé).
  if (pathname === '/tv' || pathname.startsWith('/tv/')) {
    return null
  }

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`)

  return (
    <>
      {/* safe-x + inset haut : avec `viewportFit: 'cover'` (layout.tsx) la page
          passe SOUS l'encoche — la barre doit se pousser elle-même, sinon le
          titre disparaît derrière la barre d'état / la caméra.
          La marge du bas réserve la place de la frange : la page commence
          sous le store, et défile derrière lui. */}
      <header className="sticky top-0 z-40 mb-[var(--fringe-h)] safe-x bg-action text-cream">
        <div className="mx-auto flex h-[var(--bar-h)] max-w-7xl items-center gap-1.5 pl-1.5 pr-2 sm:gap-2 sm:px-4">
          <button
            type="button"
            data-tour="nav-burger"
            aria-label={drawerOpen ? t('closeMenu') : t('openMenu')}
            aria-expanded={drawerOpen}
            onClick={toggleDrawer}
            className={cn(barButton, 'w-11')}
          >
            {drawerOpen ? <X className="h-[22px] w-[22px]" strokeWidth={3} /> : <Menu className="h-[22px] w-[22px] sm:h-[26px] sm:w-[26px]" strokeWidth={2.8} />}
          </button>

          {/* Plancher sous `sm` : c'est le bouton du compte qui cède (pseudo
              tronqué), pas le logo qui le chevauche. Le logo ramène aux deux
              cartes de l'accueil ; déjà dessus, il remonte en haut (sur
              téléphone c'est body qui défile, pas window). */}
          <Link
            href="/"
            onClick={(event) => {
              // Un clic modifié (nouvel onglet, nouvelle fenêtre) suit le lien normalement.
              if (!home || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
              event.preventDefault()
              scrollPageTop()
            }}
            className="flex min-w-[4.5rem] flex-1 items-center gap-2.5 rounded-xl focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-gold sm:min-w-0 sm:gap-3.5"
          >
            <span className="h-[34px] w-[27px] shrink-0 transition-transform duration-200 active:scale-95 sm:h-[42px] sm:w-[34px]">
              <BrandMark />
            </span>
            <span
              className={cn(
                'min-w-0 truncate font-poster sm:text-[32px]',
                mounted && !home && pageMeta.title.length > 16 ? 'text-[22px]' : 'text-[25px]',
                'leading-[1.15]'
              )}
            >
              {home ? (
                <>
                  <span className="sm:hidden">{t('links.accueil.label')}</span>
                  <span className="hidden sm:inline">{t('brand')}</span>
                </>
              ) : mounted ? (
                pageMeta.title
              ) : (
                t('brand')
              )}
            </span>
            {mounted && !home && (
              <span className="hidden min-w-0 truncate pt-1 text-[15px] font-semibold lg:block">{pageMeta.subtitle}</span>
            )}
            {/* Après le titre visible, pas à sa place : un aria-label le masquerait au lecteur d'écran. */}
            <span className="sr-only">{t('homeLink')}</span>
          </Link>

          {/* Joueurs actifs sur le site — repris tel quel dans le menu sous `sm`. */}
          {activeCount !== null && activeCount > 0 && (
            <span
              title={t('activePlayers', { count: activeCount })}
              aria-label={t('activePlayers', { count: activeCount })}
              className="hidden h-11 shrink-0 items-center gap-1.5 whitespace-nowrap px-2 text-[15px] font-bold tabular-nums sm:flex"
            >
              <span aria-hidden className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold opacity-60" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-gold" />
              </span>
              {activeCount}
            </span>
          )}

          {/* Amis et chat : masqués sous `sm` (la barre déborderait à 360px) —
              ils sont repris dans le menu, badges compris. */}
          {user && (
            <button
              type="button"
              aria-label={t('manageFriends')}
              onClick={() => {
                setFriendsOpen((v) => {
                  if (v) void refreshBadges()
                  return !v
                })
              }}
              className={cn(barButton, 'hidden w-11 sm:flex', friendsOpen && 'bg-coal/20')}
            >
              <Users className="h-[22px] w-[22px]" strokeWidth={2.4} />
              {onlineFriendsCount > 0 && <span className={cn(barBadge, 'bg-emerald-300 text-coal')}>{onlineFriendsCount}</span>}
            </button>
          )}

          {user && (
            <button
              type="button"
              aria-label={t('chat')}
              onClick={() => setChatOpen((v) => !v)}
              className={cn(barButton, 'hidden w-11 sm:flex', chatOpen && 'bg-coal/20')}
            >
              <MessageCircle className="h-[22px] w-[22px]" strokeWidth={2.4} />
              {unread.total > 0 && (
                <span className={cn(barBadge, 'bg-gold text-coal')}>{unread.total > 9 ? '9+' : unread.total}</span>
              )}
            </button>
          )}

          <LanguageSwitcher className="hidden h-11 w-auto shrink-0 gap-2 border-transparent bg-transparent text-[15px] text-cream hover:bg-coal/20 focus-visible:outline-gold sm:flex" />

          <AccountControl level={progression?.level ?? null} compact={inGame} />

          {/* Sur téléphone, en jeu seulement : ailleurs, la place va au titre et le menu le propose. */}
          {mounted && !inApp && fsSupported && (
            <button
              type="button"
              aria-label={isFullscreen ? t('exitFullscreen') : t('fullscreen')}
              title={isFullscreen ? t('exitFullscreen') : t('fullscreen')}
              onClick={() => void toggleFullscreen()}
              className={cn(barButton, 'w-11', !inGame && 'hidden sm:flex')}
            >
              {isFullscreen ? <Minimize2 className="h-5 w-5" strokeWidth={2.6} /> : <Maximize2 className="h-5 w-5" strokeWidth={2.6} />}
            </button>
          )}
        </div>
        <AwningFringe className="absolute inset-x-0 top-full" />
      </header>

      <div
        className={cn(
          'fixed inset-0 z-50 bg-coal/60 transition-opacity duration-300',
          drawerOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        )}
        onClick={() => setDrawerOpen(false)}
        aria-hidden={!drawerOpen}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t('menuLabel')}
        className={cn(
          'fixed left-0 top-0 z-[55] flex h-full w-full flex-col bg-paper text-ink sm:w-[27rem] sm:border-r-[2.5px] sm:border-line',
          'transition-[transform,visibility] duration-300 ease-out',
          // Replié, il n'est plus atteint au clavier : la visibilité se coupe une fois le volet sorti.
          drawerOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
        )}
      >
        <div className="relative z-10 shrink-0 bg-action pt-[env(safe-area-inset-top)] text-cream">
          <div className="flex h-[var(--bar-h)] items-center pl-1.5 sm:pl-4">
            <button
              type="button"
              data-tour="nav-close"
              aria-label={t('closeMenu')}
              onClick={() => setDrawerOpen(false)}
              className={cn(barButton, 'w-11')}
            >
              <X className="h-[22px] w-[22px]" strokeWidth={3} />
            </button>
          </div>
          <AwningFringe className="absolute inset-x-0 top-full" />
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-[calc(var(--fringe-h)+0.875rem)]">
          <BistroCard className="flex min-h-full flex-col px-5 pb-6 pt-7">
            <MenuTitle>{t('menuTitle')}</MenuTitle>
            <nav aria-label={t('navigation')} className="mt-3">
              <ul>
                {links.map(({ href, key, label }) => (
                  <li key={href} className="[&:not(:first-child)]:dots-top">
                    <Link
                      href={href}
                      data-tour={key === 'regles' ? 'nav-rules' : undefined}
                      aria-current={isActive(href) ? 'page' : undefined}
                      onClick={() => setDrawerOpen(false)}
                      className={menuCourse}
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <ul className="dots-top pt-3">
              {user && (
                <>
                  <li className="sm:hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false)
                        setFriendsOpen(true)
                      }}
                      className={menuExtra}
                    >
                      <Users aria-hidden />
                      {t('manageFriends')}
                      {onlineFriendsCount > 0 && <MenuCount className="bg-emerald-300">{onlineFriendsCount}</MenuCount>}
                    </button>
                  </li>
                  <li className="sm:hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerOpen(false)
                        setChatOpen(true)
                      }}
                      className={menuExtra}
                    >
                      <MessageCircle aria-hidden />
                      {t('chat')}
                      {unread.total > 0 && <MenuCount>{unread.total > 9 ? '9+' : unread.total}</MenuCount>}
                    </button>
                  </li>
                </>
              )}
              <li>
                <button
                  type="button"
                  data-tour="nav-tour"
                  onClick={() => {
                    setDrawerOpen(false)
                    startTour()
                  }}
                  className={menuExtra}
                >
                  <GraduationCap aria-hidden />
                  {t('links.tuto.label')}
                </button>
              </li>
              {/* Masquée dans la coquille Capacitor (on n'envoie pas vers les
                  stores quelqu'un qui est déjà dans l'app). */}
              {!inApp && (
                <li>
                  <Link
                    href="/application"
                    aria-current={isActive('/application') ? 'page' : undefined}
                    onClick={() => setDrawerOpen(false)}
                    className={menuExtra}
                  >
                    <Smartphone aria-hidden />
                    {t('links.application.label')}
                  </Link>
                </li>
              )}
              <li>
                <FeedbackMenuButton
                  className={menuExtra}
                  onClick={() => {
                    setDrawerOpen(false)
                    setFeedbackOpen(true)
                  }}
                />
              </li>
              {mounted && !inApp && fsSupported && !inGame && (
                <li className="sm:hidden">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false)
                      void toggleFullscreen()
                    }}
                    className={menuExtra}
                  >
                    {isFullscreen ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
                    {isFullscreen ? t('exitFullscreen') : t('fullscreen')}
                  </button>
                </li>
              )}
            </ul>

            <div className="mt-auto space-y-3 pt-4">
              {activeCount !== null && activeCount > 0 && (
                <p className="flex items-center justify-center gap-2 text-sm font-semibold sm:hidden">
                  <span aria-hidden className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  </span>
                  {t('activePlayers', { count: activeCount })}
                </p>
              )}
              <LanguageSwitcher className="h-12" />
              <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm font-semibold text-ink/80">
                <Link href="/legal/cgu" onClick={() => setDrawerOpen(false)} className="py-1 hover:text-pop">
                  {t('legal.cgu')}
                </Link>
                <Link href="/legal/confidentialite" onClick={() => setDrawerOpen(false)} className="py-1 hover:text-pop">
                  {t('legal.confidentialite')}
                </Link>
                <Link href="/legal/mentions-legales" onClick={() => setDrawerOpen(false)} className="py-1 hover:text-pop">
                  {t('legal.mentionsLegales')}
                </Link>
                {/* Retrait du consentement aussi simple que l'accord : rouvre le
                    bandeau statistiques, sans effacer ses cookies. */}
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false)
                    openAnalyticsConsent()
                  }}
                  className="py-1 hover:text-pop"
                >
                  {t('legal.analytics')}
                </button>
              </div>
            </div>
          </BistroCard>
        </div>
      </aside>

      {feedbackMounted && <FeedbackDialog open={feedbackOpen} onOpenChange={setFeedbackOpen} />}

      {user && (friendsMounted || chatMounted) && (
        <SocialPanels
          friendsMounted={friendsMounted}
          chatMounted={chatMounted}
          friendsOpen={friendsOpen}
          chatOpen={chatOpen}
          onCloseFriends={() => {
            setFriendsOpen(false)
            void refreshBadges()
          }}
          onCloseChat={() => {
            setChatOpen(false)
            void refreshBadges()
          }}
          unread={unread}
          onRead={refreshBadges}
        />
      )}
    </>
  )
}

/**
 * Panneaux amis + chat, et la SEULE liste d'amis de la barre. Elle vivait à
 * la racine de la barre — donc chargée sur chaque page, pour un compte que
 * /api/me/nav sert déjà — et le chat en rechargeait une deuxième à lui. Ici,
 * elle ne part qu'à la première ouverture d'un des deux panneaux, et les deux
 * lisent la même. Chaque panneau n'est rendu (donc téléchargé) qu'une fois
 * ouvert au moins une fois — `friendsMounted` / `chatMounted`.
 */
function SocialPanels({
  friendsMounted,
  chatMounted,
  friendsOpen,
  chatOpen,
  onCloseFriends,
  onCloseChat,
  unread,
  onRead,
}: {
  friendsMounted: boolean
  chatMounted: boolean
  friendsOpen: boolean
  chatOpen: boolean
  onCloseFriends: () => void
  onCloseChat: () => void
  unread: ChatUnread
  onRead: () => void
}) {
  // Un seul état d'amis pour le panneau amis (gestionnaire compris), le chat
  // et « Inviter à ma table » : une mutation dans le gestionnaire se voit
  // partout sans relecture.
  const friendsState = useFriends()
  const { friends, refresh: refreshFriends } = friendsState

  // Liste relue à chaque réouverture (pas à la première : le hook vient de la
  // charger) — les amis ne sont pas sondés, c'est le seul moment où un statut
  // en ligne ou une demande reçue entre-temps peut se rafraîchir.
  const anyOpen = friendsOpen || chatOpen
  const firstOpenRef = useRef(true)
  useEffect(() => {
    if (!anyOpen) return
    if (firstOpenRef.current) {
      firstOpenRef.current = false
      return
    }
    void refreshFriends()
  }, [anyOpen]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {friendsMounted && (
        <FriendsPanel open={friendsOpen} onClose={onCloseFriends} friendsState={friendsState} />
      )}
      {chatMounted && (
        <ChatPanel
          open={chatOpen}
          onClose={onCloseChat}
          unread={unread}
          onRead={onRead}
          friends={friends}
          refreshFriends={refreshFriends}
        />
      )}
    </>
  )
}
