"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { usePathname, useRouter } from '@/i18n/navigation'
import { useFormatter, useTranslations } from 'next-intl'
import { Check, ChevronDown, Lock, X } from 'lucide-react'
import { BackLink } from '@/components/layout/BackLink'
import { Button, buttonVariants } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { useOpenLobbies } from '@/hooks/useOpenLobbies'
import { useGameCatalog, useGameDifficulty, useGameDrinkLevel } from '@/hooks/useGameCatalog'
import { useFriends } from '@/hooks/useFriends'
import { useBotSeats } from '@/hooks/useBotSeats'
import { useCopyFeedback } from '@/hooks/useCopyFeedback'
import { DifficultyBadge } from '@/components/game/DifficultyBadge'
import { GameBadge } from '@/components/game/GameBadge'
import { DrinkLevelBadge } from '@/components/game/DrinkLevelBadge'
import { isGameInCatalog } from '@/lib/game-catalog'
import { GAMES, hasContentIn, type GameMeta } from '@/lib/games'
import { useLocalizedGames } from '@/lib/games-i18n'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { ConnectionBanner } from '@/components/online/ConnectionBanner'
import { FriendInviteBanner } from '@/components/online/FriendInviteBanner'
import { GameBriefing } from '@/components/online/GameBriefing'
import { RejoinBanner } from '@/components/online/RejoinBanner'
import { LiveDot } from '@/components/online/OpenLobbiesList'
import { lobbyPosterStyle } from '@/components/online/LobbyTable'
import { LobbyTeams } from '@/components/online/LobbyTeams'
import { WaitingTable } from '@/components/online/WaitingTable'
import { AccountPawnEditor } from '@/components/pawns/AccountPawnEditor'
import { cn } from '@/lib/utils'
import { isCapacitorApp } from '@/lib/native-app'
import { HUB_CLOSED, hubViewSearch } from '@/lib/moods/view'
import { shareLink } from '@/lib/native-share'
import { imposteurCountFor, maxImposteurCount, IMPOSTEUR_MIN_PLAYERS } from '@/lib/imposteur/engine'
import { lgDebateMinutes } from '@/lib/loup-garou/debate'
import { espionDiscussionMinutes } from '@/lib/espion/discussion'
import { VDN_LOBBY_COUNTS, VDN_LOBBY_DEFAULT_COUNT, VDN_THEMES } from '@/lib/vue-de-nez/themes'
import {
  PC_CHALLENGE_MODES,
  PC_DEFAULT_SETTINGS,
  PC_FUSE_RANGES_S,
  PC_FUSES,
  PC_ROUNDS_OPTIONS,
  PC_UNLIMITED_ROUNDS,
} from '@/lib/patate-chaude/engine'
import { forceLaunchDecision, lobbyLaunchStatus, MC_TEAM_MIN_PLAYERS } from '@/components/online/lobby-launch'

const VISIBILITY_OPTIONS = ['public', 'private', 'invite'] as const
type Visibility = (typeof VISIBILITY_OPTIONS)[number]

interface GameOnlineLobbyProps {
  gameId: string
  game?: GameMeta
}

/**
 * Conteneur centré partagé par tous les écrans du lobby. Le fond est celui du
 * cadre de jeu (feutre, mode Soft compris) : les halos pulsés d'ici étaient
 * en partie morts (`bg-amber-600/15` n'existe pas en Tailwind 3.3) et
 * tournaient sans fin, même pour qui coupe les animations.
 *
 * Le bandeau « Connexion perdue » y prend place EN TÊTE, dans le flux : celui
 * de la coquille flottait par-dessus le haut de « Quitter » et en
 * interceptait les touchers. Si le cadre de la page en porte déjà un, c'est
 * le sien qui parle (un seul bandeau, cf. ConnectionBanner).
 */
function LobbyShell({ top, children }: { /** Bord à bord, au-dessus de la colonne. */ top?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="relative min-h-full text-ink">
      <ConnectionBanner placement="stage" className="mb-4" />
      {top}
      <div className={cn('relative mx-auto w-full max-w-lg px-4 pb-12', top ? 'pt-5' : 'pt-8')}>{children}</div>
    </div>
  )
}

/**
 * Feuille « Changer de jeu » (hôte, table en attente) : la liste des jeux en
 * ligne, en zone pouce. Un jeu que la tablée dépasse déjà est grisé — le
 * serveur le refuserait (max_players) —, comme un jeu dont les cartes
 * n'existent pas dans la langue de la table (content_lang_unavailable). En
 * ambiance Soft, seuls les jeux prêts
 * pour elle (softModeReady), comme la grille des jeux : les autres membres
 * suivent la bascule sans rien choisir. Échap, le voile ou la croix ferment,
 * sauf pendant la bascule. Modale au clavier : Tab tourne dans la feuille, et
 * le focus revient à la fermeture sur ce qui l'avait (la puce du lobby).
 */
function GameSwitchSheet({
  currentGameId,
  humans,
  lang,
  pendingId,
  error,
  titleOf,
  onPick,
  onClose,
}: {
  currentGameId: string
  humans: number
  /** Langue de la table (RoomSettings.lang) : celle des cartes tirées. */
  lang: string | undefined
  pendingId: string | null
  error: string | null
  titleOf: (id: string) => string
  onPick: (game: GameMeta) => void
  onClose: () => void
}) {
  const tOnline = useTranslations('onlineLobby')
  // « Cartes en français uniquement » : les mots du badge du hub.
  const tHub = useTranslations('hub.jeux')
  const panelRef = useRef<HTMLDivElement>(null)
  const busy = pendingId !== null
  const { mode: ambiance } = useAmbianceMode()
  const { hiddenIds } = useGameCatalog()
  const difficultyOf = useGameDifficulty()
  const drinkLevelOf = useGameDrinkLevel()
  // Les jeux qu'on peut ouvrir en ligne (même garde que POST /rooms) ; celui de
  // la table reste, même caché depuis par l'équipe.
  const games = useMemo(
    () =>
      GAMES.filter(
        (g) =>
          g.onlineReady &&
          (g.id === currentGameId || isGameInCatalog(g, hiddenIds)) &&
          (ambiance !== 'soft' || g.softModeReady || g.id === currentGameId)
      ),
    [hiddenIds, ambiance, currentGameId]
  )
  const rows = games.map((g) => {
    const current = g.id === currentGameId
    const blockedReason =
      !current && g.maxPlayers !== undefined && humans > g.maxPlayers
        ? tOnline('gameSwitch.tooMany', { count: g.maxPlayers })
        : !current && !hasContentIn(g, lang)
          ? tHub('frOnlyHint')
          : null
    return { game: g, current, blockedReason }
  })
  const available = [...rows.filter((r) => r.current), ...rows.filter((r) => !r.current && r.blockedReason === null)]
  const unavailable = rows.filter((r) => r.blockedReason !== null)

  useEffect(() => {
    // Le focus entre dans la feuille : clavier et lecteur d'écran y sont. Il
    // revient, à la fermeture, sur ce qui l'avait — sinon on repartait du
    // haut de la page.
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    panelRef.current?.focus()
    return () => {
      if (opener?.isConnected) opener.focus()
    }
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose()
      if (e.key !== 'Tab') return
      // Tab tourne DANS la feuille (aria-modal) : le lobby en dessous n'est
      // plus atteignable tant qu'elle est ouverte.
      const panel = panelRef.current
      if (!panel) return
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')
      )
      const active = document.activeElement
      const inside = active instanceof Node && panel.contains(active) && active !== panel
      if (focusables.length === 0) {
        e.preventDefault()
        panel.focus()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (e.shiftKey && (!inside || active === first)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (!inside || active === last)) {
        e.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  // Portée sur <body> : le contenu du lobby vit dans le contexte d'empilement
  // de la scène (z-20), sous le dock vocal (z-90) — une feuille modale doit
  // passer au-dessus de tout. Montée seulement au toucher : `document` existe.
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center">
      {/* Le voile ferme au toucher ; au clavier, c'est la croix (hors tabulation). */}
      <button
        type="button"
        tabIndex={-1}
        aria-label={tOnline('close')}
        disabled={busy}
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-coal/60"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-switch-title"
        tabIndex={-1}
        className="relative flex max-h-[80dvh] w-full max-w-lg flex-col rounded-t-[26px] border-[3px] border-b-0 border-line bg-sheet pb-[max(0.75rem,env(safe-area-inset-bottom))] outline-none"
      >
        <div className="flex items-start gap-3 px-4 pb-2 pt-3">
          <div className="min-w-0 flex-1 pt-1">
            <h2 id="game-switch-title" className="font-poster text-[36px] leading-[0.95]">
              {tOnline('gameSwitch.cta')}
            </h2>
            <p className="mt-1 text-pretty text-[15px] font-medium leading-snug">{tOnline('gameSwitch.hint')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={tOnline('close')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-gold/40 disabled:opacity-40"
          >
            <X className="h-6 w-6" strokeWidth={2.6} />
          </button>
        </div>
        {error && (
          <Notice tone="error" role="alert" className="mx-4 mb-2">{error}</Notice>
        )}
        {/* Jeux possibles d'abord (le jeu en cours en tête) ; ceux que la
            table ne peut pas prendre sont rangés dessous, sous leur titre,
            grisés pour de bon (opacity-40 : l'opacity-45 d'avant n'existait
            pas) avec un cadenas et la raison. Pendant une bascule, tout se
            grise sauf le jeu demandé. */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-2">
          {[available, unavailable].map((group, groupIndex) =>
            group.length === 0 ? null : (
              <div key={groupIndex}>
                {groupIndex === 1 && (
                  <p className="mb-2 mt-4 font-poster text-[28px] leading-none text-pop">
                    {tOnline('gameSwitch.unavailableTitle')}
                  </p>
                )}
                <ul>
                  {group.map(({ game: g, current, blockedReason }) => {
                    const pending = pendingId === g.id
                    const disabled = current || blockedReason !== null || busy
                    return (
                      <li key={g.id} className="border-t-2 border-dashed border-line/40 py-1 first:border-t-0">
                        <button
                          type="button"
                          disabled={disabled}
                          aria-current={current ? 'true' : undefined}
                          onClick={() => onPick(g)}
                          className={cn(
                            '-mx-2 flex min-h-[60px] w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-1.5 text-left transition-colors',
                            current && 'bg-gold text-coal',
                            !disabled && 'hover:bg-gold/40',
                            disabled && !current && !pending && 'opacity-50'
                          )}
                        >
                          <GameBadge gameId={g.id} size="sm" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-poster text-[24px] leading-[1.05]">{titleOf(g.id)}</span>
                            {/* À la ligne plutôt que tronqué : avec la difficulté et la jauge, la raison
                                d'un jeu bloqué tombait à quelques lettres à 360 px. */}
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                              <span className={cn('min-w-0 font-semibold', !blockedReason && 'truncate')}>
                                {blockedReason ??
                                  (g.maxPlayers && g.maxPlayers < 20
                                    ? tOnline('playersRange.bounded', { min: g.minPlayers ?? 2, max: g.maxPlayers })
                                    : tOnline('playersRange.open', { min: g.minPlayers ?? 2 }))}
                              </span>
                              <DifficultyBadge level={difficultyOf(g.id)} className="shrink-0" />
                              <DrinkLevelBadge level={drinkLevelOf(g.id)} variant="icons" className="shrink-0" />
                            </span>
                          </span>
                          {current ? (
                            <span className="shrink-0 text-[15px] font-bold">{tOnline('gameSwitch.current')}</span>
                          ) : pending ? (
                            <span aria-hidden className="h-5 w-5 shrink-0 rounded-full border-[3px] border-ink/20 border-t-pop motion-safe:animate-spin" />
                          ) : blockedReason ? (
                            <Lock aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2.6} />
                          ) : null}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}

/**
 * Option de réglage (format, manches, durées, variantes). Choisie : or plein,
 * encre dessus — les dégradés par jeu portaient du blanc à 2-3:1 sur leur
 * bout clair. Pour un invité, le réglage reste lisible mais visiblement
 * inerte (`disabled:opacity-60`, légende « Réglé par … » au-dessus) : seul
 * `cursor-not-allowed` le distinguait, invisible au doigt.
 */
function optionTone(active: boolean | undefined, isHost: boolean) {
  return cn(
    'transition-colors disabled:cursor-not-allowed disabled:opacity-60',
    active
      ? 'border-line bg-gold text-coal'
      : 'border-line bg-sheet',
    isHost && !active && 'hover:bg-gold/40'
  )
}
function optionHint(active: boolean | undefined) {
  return !active && 'text-ink/75'
}

/** Formats d'équipes Toucher-Coulé. */
const TC_MODE_OPTIONS = ['1v1', '2v2', '3v3', '4v4'] as const
const TC_PLAYERS_PER_TEAM: Record<(typeof TC_MODE_OPTIONS)[number], number> = {
  '1v1': 1,
  '2v2': 2,
  '3v3': 3,
  '4v4': 4,
}

/** Difficultés Petit Buveur (mêmes clés/couleurs que la sélection en local, en pastille). */
const PB_DIFFICULTIES = ['facile', 'normal', 'difficile', 'extreme'] as const
const PB_DIFFICULTY_DOT: Record<(typeof PB_DIFFICULTIES)[number], string> = {
  facile: 'bg-emerald-600',
  normal: 'bg-gold',
  difficile: 'bg-orange-500',
  extreme: 'bg-red-600',
}

export function GameOnlineLobby({ gameId, game: gameProp }: GameOnlineLobbyProps) {
  const game = gameProp ?? GAMES.find((g) => g.id === gameId)
  const difficultyOf = useGameDifficulty()
  const drinkLevelOf = useGameDrinkLevel()
  const pathname = usePathname()
  const { user } = useAuth()
  const { room, loading, error, setError, createRoom, joinRoom, leaveRoom, setReady, launchGame, updateSettings, setTeam, inviteFriend, changeGame, refreshRoom } = useOnlineRoom()
  // « Mon pion » s'ouvre à la place du salon : la table, elle, continue d'attendre.
  const [editingPawn, setEditingPawn] = useState(false)
  const waiting = room?.status === 'waiting'
  useEffect(() => {
    if (!waiting) setEditingPawn(false)
  }, [waiting])
  const router = useRouter()
  // Assis à cette table, plus rien n'affiche celles des autres : la sienne suit son propre flux (useOnlineRoom).
  const { lobbies, liveGames, liveGamesTotal } = useOpenLobbies({ pollMs: 15_000, enabled: room?.gameId !== gameId })
  const social = useFriends()
  const { friends } = social
  // Coquille mobile : connue seulement après montage (comme dans la Navbar),
  // pour que le premier rendu client reste celui du HTML serveur.
  const [inApp, setInApp] = useState(false)
  useEffect(() => {
    setInApp(isCapacitorApp())
  }, [])
  const [joinCode, setJoinCode] = useState('')
  const [invitedIds, setInvitedIds] = useState<Set<string>>(new Set())
  const [showTv, setShowTv] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  // Anti double-tap du bouton fusionné « Lancer avec les bots » (l'appel
  // setReady préalable ne passe pas par `loading`).
  const [soloLaunching, setSoloLaunching] = useState(false)
  // Même garde pour « Lancer sans les retardataires », qui enchaîne lui aussi
  // « prêt » (l'hôte) puis le lancement forcé, et pour « Lancer la partie ».
  const [forceLaunching, setForceLaunching] = useState(false)
  const [hostLaunching, setHostLaunching] = useState(false)
  // Hauteur réelle de la barre fixe du bas (guichet ou table) : l'espace
  // réservé en fin de page la suit, au lieu d'une estimation qui laissait
  // passer des réglages sous la barre dès qu'un libellé tenait sur deux lignes.
  const [bottomBarHeight, setBottomBarHeight] = useState(0)
  const bottomBarObserverRef = useRef<ResizeObserver | null>(null)
  const bottomBarRef = useCallback((el: HTMLDivElement | null) => {
    bottomBarObserverRef.current?.disconnect()
    bottomBarObserverRef.current = null
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setBottomBarHeight(el.offsetHeight))
    observer.observe(el, { box: 'border-box' })
    bottomBarObserverRef.current = observer
  }, [])
  const tOnline = useTranslations('onlineLobby')
  const tWho = useTranslations('hub.table.who')
  const format = useFormatter()
  // Choix ouvert/privé proposé au clic « Ouvrir une table » (modifiable
  // ensuite dans les réglages du lobby).
  const [choosingVisibility, setChoosingVisibility] = useState(false)
  useEffect(() => {
    setChoosingVisibility(false)
  }, [room?.id])

  // Partage du lien de la table (boucle virale n°1) : feuille de partage de
  // l'app ou du navigateur (mobile), sinon copie dans le presse-papier — cf.
  // shareLink. Le lien /jeux?join=CODE fonctionne même pour un ami SANS
  // compte : le code est mémorisé et consommé après son inscription (voir
  // jeux/page.tsx).
  const [linkShare, setLinkShare] = useCopyFeedback()
  const shareTableLink = async () => {
    if (!room) return
    // URL SANS préfixe de langue (le rejoignant garde SA locale) via
    // /invite/CODE : la page sert un aperçu OpenGraph qui montre LA table
    // (jeu + code) sur WhatsApp/Discord, puis redirige vers /jeux?join=.
    const url = `${window.location.origin}/invite/${room.code}`
    const gameTitle = game?.title ?? 'Le Pillaveur'
    const text = tOnline('share.text', { game: gameTitle, code: room.code })
    const outcome = await shareLink({ title: 'Le Pillaveur', text, url, clipboardText: `${text}\n${url}` })
    // Feuille ouverte ou refermée : elle a parlé d'elle-même, rien à ajouter.
    if (outcome === 'copied' || outcome === 'failed') setLinkShare(outcome)
  }
  const [showInvite, setShowInvite] = useState(false)
  const [top5, setTop5] = useState<Map<string, number>>(new Map())
  const tTv = useTranslations('tv')
  const tPb = useTranslations('games.petit-buveur.page')
  const tTc = useTranslations('games.toucher-coule.lobby')
  const tQuiz = useTranslations('games.quiz.lobby')
  const tLg = useTranslations('games.loup-garou.lobby')
  const tMenteur = useTranslations('games.menteur.lobby')
  const tImposteur = useTranslations('games.imposteur.lobby')
  const tBluff = useTranslations('games.bluff.lobby')
  const tSf = useTranslations('games.sans-filtre.lobby')
  const tMc = useTranslations('games.mots-codes.lobby')
  const tDil = useTranslations('games.dilemmes.lobby')
  const tPbc = useTranslations('games.petit-bac.lobby')
  const tPre = useTranslations('games.president.lobby')
  const tEspion = useTranslations('games.espion.lobby')
  const tTabou = useTranslations('games.tabou.lobby')
  const tCrobard = useTranslations('games.crobard.lobby')
  const tCp = useTranslations('games.chiffre-piege.lobby')
  const tVdn = useTranslations('games.vue-de-nez.lobby')
  // À Vue de Nez : chaque toucher de thème envoie la liste ENTIÈRE, calculée sur la salle affichée,
  // et la route la remplace en bloc. updateSettings n’a ni mise à jour optimiste ni verrou d’envoi :
  // un second toucher parti avant le retour du premier effaçait son thème. Un envoi à la fois.
  const [vdnThemesSaving, setVdnThemesSaving] = useState(false)
  const saveVdnThemes = (vdnThemes: string[]) => {
    setVdnThemesSaving(true)
    void updateSettings({ vdnThemes })
      .catch(() => null)
      .finally(() => setVdnThemesSaving(false))
  }
  const tPc = useTranslations('games.patate-chaude.lobby')
  // Titres traduits des jeux (sélecteur « Changer de jeu », bascule de table,
  // bandeau « tu es dans le lobby X ») : `games.catalog` est au socle, lisible
  // depuis la page de n'importe quel jeu — et le titre adouci en ambiance Soft
  // (useLocalizedGames), comme partout ailleurs.
  const localizedGames = useLocalizedGames()
  const catalogTitle = (id: string | null | undefined) => {
    if (!id) return ''
    return localizedGames.find((g) => g.id === id)?.title ?? id
  }

  const gameLobbies = lobbies.filter((l) => l.gameId === gameId)
  // Parties EN COURS de ce jeu (tables publiques uniquement) : informatif, on
  // ne peut pas les rejoindre. Le reste du site n'est qu'un total anonyme —
  // c'est la seule trace laissée par les tables privées.
  const liveHere = liveGames.filter((l) => l.gameId === gameId)
  const liveElsewhere = Math.max(0, liveGamesTotal - liveHere.length)
  const isHost = room?.hostUserId === user?.id
  // Quitter la table ramène à l'affiche du jeu, pas au guichet : c'est de là qu'on vient.
  const [quitting, setQuitting] = useState(false)
  const quitTable = async () => {
    setQuitting(true)
    if (await leaveRoom()) router.replace(`/jeux${hubViewSearch('', { ...HUB_CLOSED, game: gameId })}`)
    else setQuitting(false)
  }
  const inThisGameRoom = room?.gameId === gameId
  const selfMember = room?.members.find((m) => m.isSelf)
  const visibility = (room?.visibility ?? 'public') as Visibility
  // Les bots réglés par l'hôte sont assis à la table avant même le lancement.
  const { bots, remove: removeBot } = useBotSeats(
    game?.botsFillable ? Math.max(0, room?.settings.botsCount ?? 0) : 0,
    (botsCount) => updateSettings({ botsCount })
  )

  // Changer de jeu (hôte) : la table garde son id et change de gameId. Qui
  // était assis ICI pour ce jeu suit vers la page du nouveau — sans passer
  // par « mauvais lobby, quitte-le ». Qui arrive d'ailleurs (assis à une
  // autre table, guichet d'un autre jeu) garde l'avertissement.
  const [seatedRoomId, setSeatedRoomId] = useState<string | null>(null)
  useEffect(() => {
    const seatedHere = room && room.gameId === gameId ? room.id : null
    if (seatedHere) setSeatedRoomId(seatedHere)
    else if (!room) setSeatedRoomId(null)
  }, [room, gameId])
  const tableMoved = Boolean(
    room && room.status === 'waiting' && room.gameId !== gameId && room.id === seatedRoomId
  )
  const movedGame = tableMoved ? GAMES.find((g) => g.id === room?.gameId) : undefined
  // Jeu vers lequel l'hôte vient lui-même de basculer : c'est son geste qui
  // navigue (handleSwitchGame), pas le suivi ci-dessous.
  const selfSwitchRef = useRef<string | null>(null)
  // Une seule navigation par bascule, quel que soit le nombre de relectures.
  const followedRef = useRef<string | null>(null)
  useEffect(() => {
    if (!room || !movedGame) return
    const key = `${room.id}:${movedGame.id}`
    if (selfSwitchRef.current === movedGame.id || followedRef.current === key) return
    followedRef.current = key
    router.replace(movedGame.path)
  }, [room, movedGame, router])

  const [showGameSwitch, setShowGameSwitch] = useState(false)
  const [switchingTo, setSwitchingTo] = useState<string | null>(null)
  const handleSwitchGame = async (target: GameMeta) => {
    if (switchingTo || loading || target.id === gameId) return
    setSwitchingTo(target.id)
    selfSwitchRef.current = target.id
    if (await changeGame(target.id)) {
      // La page quitte l'écran : la feuille et son indicateur partent avec.
      router.push(target.path)
      return
    }
    selfSwitchRef.current = null
    setSwitchingTo(null)
  }

  useEffect(() => {
    if (room && room.gameId !== gameId && room.status === 'waiting' && !tableMoved) {
      setError(tOnline('errors.wrongGameRoom'))
    }
  }, [room, gameId, setError, tOnline, tableMoved])

  // Badge « top 5 » : classement de CE jeu, pour repérer d'un coup d'œil les
  // meilleurs joueurs de la table avant de lancer.
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const res = await fetch(`/api/online/rankings?gameId=${gameId}`, { credentials: 'include' })
        if (!res.ok || cancelled) return
        const data = (await res.json()) as { rows: { userId: string; position: number }[] }
        if (cancelled) return
        setTop5(new Map(data.rows.slice(0, 5).map((r) => [r.userId, r.position])))
      } catch {
        // Badge purement décoratif : un échec réseau ne doit rien casser.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [gameId])

  const handleJoinByCode = () => {
    const code = joinCode.trim().toUpperCase()
    if (code.length !== 6) return
    void joinRoom({ code })
  }

  const handleInviteFriend = async (friendUserId: string) => {
    const ok = await inviteFriend(friendUserId)
    if (ok) setInvitedIds((prev) => new Set(prev).add(friendUserId))
  }

  if (!user) {
    // Le visiteur est venu ouvrir une table EN LIGNE : sans destination, le
    // formulaire de compte retombait sur /joueurs (sa valeur par défaut) et le
    // renvoyait à la sélection de joueurs LOCAUX, à l'opposé de son intention.
    // On lui passe la page courante — `?redirect=` est le seul indice dont
    // dispose AuthForm, et un chemin en /games/… lui fait aussi poser le mode
    // en ligne à l'inscription. `usePathname` (i18n) rend le chemin SANS
    // préfixe de langue, exactement ce que safeRedirect attend.
    const signInHref = `/compte?redirect=${encodeURIComponent(pathname || `/games/${gameId}`)}`
    return (
      <LobbyShell>
        <div className="rounded-[22px] border-[3px] border-line bg-sheet p-6 text-center">
          <GameBadge gameId={gameId} size="lg" className="mx-auto" />
          <p className="mt-4 text-pretty text-[17px] font-semibold leading-snug">{tOnline('signIn.prompt')}</p>
          <Button asChild variant="primary" size="page" className="mt-5 w-full">
            <Link href={signInHref}>{tOnline('signIn.cta')}</Link>
          </Button>
        </div>
      </LobbyShell>
    )
  }

  // Briefing tuto synchronisé : tout le monde lit les règles avant le début.
  if (inThisGameRoom && room && room.status === 'briefing') {
    return (
      <LobbyShell>
        <GameBriefing room={room} gameId={gameId} />
      </LobbyShell>
    )
  }

  // La table vient de changer de jeu : on part vers sa page (effet de suivi,
  // ou geste de l'hôte). Un écran de passage plutôt que le guichet de
  // l'ancien jeu et son « quitte ce lobby » ; le bouton couvre une navigation
  // qui n'aboutirait pas.
  if (tableMoved && movedGame) {
    return (
      <LobbyShell>
        <div role="status" aria-live="polite" className="flex flex-col items-center gap-4 py-20 text-center">
          <GameBadge gameId={movedGame.id} size="lg" />
          <p className="text-balance font-poster text-[32px] leading-[0.95]">
            {tOnline('gameSwitch.moving', { game: catalogTitle(movedGame.id) })}
          </p>
          <span aria-hidden className="h-7 w-7 rounded-full border-[3px] border-ink/20 border-t-pop motion-safe:animate-spin" />
          <Button variant="quiet" size="game" onClick={() => router.push(movedGame.path)}>
            {tOnline('gameSwitch.goToTable')}
          </Button>
        </div>
      </LobbyShell>
    )
  }

  if (quitting && !room) return <LobbyShell>{null}</LobbyShell>

  // Pas encore dans un lobby pour ce jeu
  if (!inThisGameRoom || room?.status !== 'waiting' || !game) {
    const wrongRoom = Boolean(room && room.gameId !== gameId)
    // Table en cours ailleurs (autre jeu) : on propose d'y aller — bascule de
    // jeu manquée onglet caché, ou simple détour par le guichet.
    const otherRoomGame = wrongRoom ? GAMES.find((g) => g.id === room?.gameId) : undefined

    return (
      <LobbyShell>
        <BackLink href="/jeux">{tOnline('back')}</BackLink>

        {/* Guichet : le jeu tient en deux lignes — l'écran sert à REJOINDRE
            (code, tables ouvertes) ; créer attend en zone pouce. */}
        <div className="mb-7 mt-1.5 flex items-center gap-4">
          <GameBadge gameId={gameId} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="text-balance font-poster text-[clamp(2.5rem,11.5vw,3.25rem)] leading-[0.86]">{game?.title}</h1>
            <p className="mt-2.5 text-base font-semibold leading-tight">
              {game?.maxPlayers && game.maxPlayers < 20
                ? tOnline('playersRange.bounded', { min: game?.minPlayers ?? 2, max: game.maxPlayers })
                : tOnline('playersRange.open', { min: game?.minPlayers ?? 2 })}
            </p>
            {game && (
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1">
                <DifficultyBadge level={difficultyOf(game.id)} />
                <DrinkLevelBadge level={drinkLevelOf(game.id)} />
              </p>
            )}
          </div>
        </div>

        {wrongRoom && (
          <div className="mb-6 rounded-[18px] border-[2.5px] border-line bg-gold p-4 text-coal">
            <p className="text-pretty text-base font-semibold leading-snug">
              {tOnline('errors.inOtherLobby', { game: catalogTitle(room?.gameId) })}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              {otherRoomGame && (
                <Button variant="primary" size="game" onClick={() => router.push(otherRoomGame.path)}>
                  {tOnline('gameSwitch.goToTable')}
                </Button>
              )}
              <Button variant="quiet" size="game" onClick={() => leaveRoom()}>
                {tOnline('quit')}
              </Button>
            </div>
          </div>
        )}

        {!wrongRoom && (
          <>
            <RejoinBanner onJoin={(roomId) => joinRoom({ roomId })} joining={loading} />
            <FriendInviteBanner onJoin={(roomId) => joinRoom({ roomId })} joining={loading} />

            <div className="mb-8">
              <p className="mb-2.5 font-poster text-[32px] leading-none text-pop">{tOnline('joinByCode.label')}</p>
              <div className="flex gap-2">
                {/* Cases façon OTP : un input invisible par-dessus, les cases
                    ne font qu'afficher — gros caractères, saisie directe. */}
                <div className="relative flex min-w-0 flex-1 gap-1.5 rounded-xl focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-4 focus-within:outline-focus">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <span
                      key={i}
                      aria-hidden
                      className={cn(
                        'flex h-14 min-w-0 flex-1 items-center justify-center rounded-xl border-[2.5px] font-poster text-[34px] leading-none',
                        joinCode[i] ? 'border-line bg-gold text-coal' : 'border-line bg-sheet'
                      )}
                    >
                      {joinCode[i]}
                    </span>
                  ))}
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleJoinByCode()
                    }}
                    aria-label={tOnline('joinByCode.label')}
                    autoCapitalize="characters"
                    autoComplete="off"
                    maxLength={6}
                    className="absolute inset-0 h-full w-full cursor-text opacity-0"
                  />
                </div>
                <Button
                  variant={joinCode.trim().length === 6 ? 'primary' : 'quiet'}
                  size="gameLg"
                  onClick={handleJoinByCode}
                  disabled={loading || joinCode.trim().length !== 6}
                  className="shrink-0"
                >
                  {tOnline('joinByCode.submit')}
                </Button>
              </div>
            </div>
          </>
        )}

        {gameLobbies.length > 0 && (
          <div className="mb-8">
            <p className="mb-1 font-poster text-[32px] leading-none text-pop">
              {tOnline('openTables.title', { count: gameLobbies.length })}
            </p>
            <ul>
              {gameLobbies.map((lobby) => (
                <li
                  key={lobby.id}
                  className="flex items-center justify-between gap-3 border-t-2 border-dashed border-line/40 py-3 first:border-t-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[17px] font-bold leading-tight">{lobby.hostName}</p>
                    <p className="mt-0.5 text-[15px] font-medium">{tOnline('playersCount', { count: lobby.memberCount })}</p>
                  </div>
                  <Button
                    variant="primary"
                    size="game"
                    disabled={loading || wrongRoom}
                    onClick={() => joinRoom({ roomId: lobby.id })}
                    className="shrink-0"
                  >
                    {tOnline('join')}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Parties en cours : le guichet doit montrer que ça joue, même quand
            aucune table n'attend. Aucun code, aucun bouton — une partie
            lancée ne se rejoint pas (le serveur répond game_already_started),
            proposer « Rejoindre » serait promettre l'impossible. */}
        {liveHere.length > 0 && (
          <div className="mb-8">
            <p className="mb-1 flex items-center gap-2.5 font-poster text-[32px] leading-none text-pop">
              <LiveDot />
              {tOnline('live.title', { count: liveHere.length })}
            </p>
            <ul>
              {liveHere.map((live) => (
                <li
                  key={live.id}
                  className="flex items-baseline gap-2 border-t-2 border-dashed border-line/40 py-2.5 text-base font-semibold first:border-t-0"
                >
                  {/* Aucun pseudo : une table en cours dit combien ils sont
                      et depuis quand, jamais qui joue. */}
                  <span>{tOnline('playersCount', { count: live.playerCount })}</span>
                  {live.isPrivate && (
                    <Lock
                      className="h-4 w-4 shrink-0 self-center"
                      strokeWidth={2.6}
                      aria-label={tOnline('recentLaunches.privateTable')}
                    />
                  )}
                  <span aria-hidden className="dots-leader" />
                  <span className="shrink-0 text-[15px] font-medium">
                    {live.openedAgoMinutes < 1
                      ? tOnline('live.justOpened')
                      : tOnline('live.openedAgo', { minutes: live.openedAgoMinutes })}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[15px] font-medium text-ink/75">{tOnline('live.notJoinable')}</p>
          </div>
        )}

        {liveElsewhere > 0 && (
          <p className="mb-4 flex items-center gap-2.5 text-[15px] font-semibold">
            <LiveDot />
            {tOnline('live.elsewhere', { count: liveElsewhere })}
          </p>
        )}

        {error && <Notice tone="error" role="alert" className="mt-4">{error}</Notice>}

        {/* « Ouvrir une table » : l'action de création attend en zone pouce.
            Le clic propose d'abord le choix ouvert/privé (modifiable ensuite
            dans les réglages du lobby). */}
        {!wrongRoom && (
          <>
            <div
              aria-hidden
              style={bottomBarHeight ? { height: bottomBarHeight } : undefined}
              className={bottomBarHeight ? undefined : 'h-[calc(5.5rem+env(safe-area-inset-bottom))]'}
            />
            <div
              ref={bottomBarRef}
              className="fixed inset-x-0 bottom-0 z-40 border-t-[2.5px] border-line bg-sheet px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            >
              <div className="mx-auto w-full max-w-lg">
                {!choosingVisibility ? (
                  <Button
                    variant="primary"
                    size="page"
                    onClick={() => setChoosingVisibility(true)}
                    disabled={loading}
                    className="w-full"
                  >
                    {loading ? tOnline('create.creating') : tOnline('create.cta')}
                  </Button>
                ) : (
                  <div>
                    <p className="mb-2.5 mt-1 text-center font-poster text-[30px] leading-none">{tOnline('create.whoCanJoin')}</p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => void createRoom(gameId, { visibility: 'public' })}
                        disabled={loading}
                        className="flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-2xl border-[2.5px] border-line bg-paper px-2.5 py-2.5 text-center transition-colors hover:bg-gold disabled:opacity-50"
                      >
                        <span className="font-poster text-[28px] leading-none text-pop">{tOnline('create.openLabel')}</span>
                        <span className="text-[15px] font-semibold leading-tight">{tOnline('create.openDesc')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void createRoom(gameId, { visibility: 'private' })}
                        disabled={loading}
                        className="flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-2xl border-[2.5px] border-line bg-paper px-2.5 py-2.5 text-center transition-colors hover:bg-gold disabled:opacity-50"
                      >
                        <span className="font-poster text-[28px] leading-none text-pop">{tOnline('create.privateLabel')}</span>
                        <span className="text-[15px] font-semibold leading-tight">{tOnline('create.privateDesc')}</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setChoosingVisibility(false)}
                      disabled={loading}
                      className="mt-1 min-h-[44px] w-full text-center text-[15px] font-bold underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line"
                    >
                      {loading ? tOnline('create.creating') : tOnline('create.cancel')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </LobbyShell>
    )
  }

  const botSeatCount = bots.length
  const totalSeatCount = room.members.length + botSeatCount

  // Hôte seul avec assez de bots pour atteindre le minimum : UN SEUL bouton
  // qui enchaîne « prêt » puis « lancer » (le serveur exige tous prêts au
  // moment du launch — l'appel setReady préalable suffit).
  const canLaunchSoloWithBots =
    isHost &&
    room.members.length === 1 &&
    botSeatCount > 0 &&
    1 + botSeatCount >= (game?.minPlayers ?? 2)
  const launchSoloWithBots = async () => {
    if (soloLaunching || loading) return
    setSoloLaunching(true)
    try {
      if (!selfMember?.isReady) await setReady(true)
      await launchGame()
    } finally {
      setSoloLaunching(false)
    }
  }

  // « Lancer sans les retardataires » : un ami parti fumer sans toucher
  // « Prêt » ne doit pas bloquer la tablée. Proposé à l'hôte dès qu'un AUTRE
  // siège n'est pas prêt ; actionnable seulement si ceux qui restent (+ bots)
  // atteignent le minimum du jeu (logique pure, cf. lobby-launch.ts). Le
  // serveur retire les non-prêts puis lance — l'hôte est mis prêt avant,
  // pour ne jamais compter parmi eux.
  // Équipes choisies au lobby : Mots Codés et Tabou Vocal les rangent sous
  // leur propre clé, avec le même équilibrage des non-assignés au lancement.
  const lobbyTeams = gameId === 'tabou' ? room.settings.tabouTeams : room.settings.mcTeams
  const forceLaunch = forceLaunchDecision({
    members: room.members.map((m) => ({
      isReady: m.isReady,
      isHost: m.isHost,
      team: lobbyTeams?.[m.userId] ?? null,
    })),
    botCount: botSeatCount,
    minPlayers: game?.minPlayers ?? 2,
    // Mots Codés et Tabou : chaque équipe doit garder 2 joueurs (humains, le
    // Tabou n'a pas de bots au lancement) une fois les retardataires retirés
    // — la même borne que la route (team_min_players), 2 pour les deux jeux.
    teamMinPlayers: gameId === 'mots-codes' || gameId === 'tabou' ? MC_TEAM_MIN_PLAYERS : undefined,
  })
  const showForceLaunch = isHost && !canLaunchSoloWithBots && forceLaunch.offered
  const launchWithoutLate = async () => {
    if (forceLaunching || loading || !forceLaunch.allowed) return
    setForceLaunching(true)
    try {
      if (!selfMember?.isReady) await setReady(true)
      await launchGame({ force: true })
    } finally {
      setForceLaunching(false)
    }
  }

  // Où en est la table (logique pure, cf. lobbyLaunchStatus) : l'hôte compte
  // prêt — c'est lui qui lance —, les invités pas prêts sont nommés. Au
  // Toucher-Coulé, le plafond est la capacité du format choisi (bots en
  // complément, pas de minimum), comme côté serveur.
  const tcMode = (room.settings.tcMode ?? '1v1') as (typeof TC_MODE_OPTIONS)[number]
  const launchStatus = lobbyLaunchStatus({
    members: room.members,
    botCount: botSeatCount,
    minPlayers: game?.minPlayers ?? 2,
    maxPlayers: gameId === 'toucher-coule' ? TC_PLAYERS_PER_TEAM[tcMode] * 2 : game?.maxPlayers,
  })
  const hostName = room.members.find((m) => m.isHost)?.displayName ?? ''
  const canInvite = isHost && visibility !== 'public'
  const lateOthers = launchStatus.late.filter((m) => !m.isSelf)
  const selfLate = launchStatus.late.some((m) => m.isSelf)
  // Jusqu'à trois prénoms (« Max et Zoé »), au-delà un nombre : la ligne doit
  // tenir sur un téléphone.
  const lateNames =
    lateOthers.length > 0 && lateOthers.length <= 3
      ? format.list(
          lateOthers.map((m) => m.displayName),
          { type: 'conjunction' }
        )
      : null
  const readyCounts = { ready: launchStatus.ready, total: launchStatus.total }
  /** Qui l'on attend, pour toute la table ; null : tout le monde est prêt. */
  const waitingFor =
    launchStatus.late.length === 0
      ? null
      : selfLate && lateOthers.length === 0
        ? tOnline('launch.status.waitingYou', readyCounts)
        : lateNames
          ? tOnline('launch.status.waitingNames', { ...readyCounts, names: lateNames })
          : tOnline('launch.status.waitingCount', { ...readyCounts, count: lateOthers.length })
  // Ce que la barre de l'hôte dit quand il ne peut pas encore lancer.
  const hostBlockedLabel = launchStatus.tooMany
    ? tOnline('gameSwitch.tooMany', {
        count: gameId === 'toucher-coule' ? TC_PLAYERS_PER_TEAM[tcMode] * 2 : (game?.maxPlayers ?? 0),
      })
    : lateNames
      ? tOnline('launch.waitingFor', { ...readyCounts, names: lateNames })
      : tOnline('launch.waitingForCount', { ...readyCounts, count: lateOthers.length })

  // « Lancer la partie » (hôte) : un seul geste, qui le met prêt puis lance —
  // comme le lancement avec les bots. Le serveur reste juge (canLaunch) : un
  // refus s'affiche sous la table.
  const launchAsHost = async () => {
    if (hostLaunching || loading) return
    setHostLaunching(true)
    try {
      if (!selfMember?.isReady) await setReady(true)
      await launchGame()
    } finally {
      setHostLaunching(false)
    }
  }

  // Invité : les réglages de l'hôte restent lisibles, grisés, et disent qui
  // les tient — un toucher sans effet ne s'explique pas tout seul.
  const hostOnlyLegend = isHost ? null : (
    <p className="pb-3 text-pretty text-[15px] font-medium leading-snug">{tOnline('settings.hostOnly', { name: hostName })}</p>
  )

  // « Mon pion », ouvert depuis son siège : la barre du bas est celle de l'éditeur.
  if (editingPawn) {
    return (
      <div className="px-4 pt-3 [--pawn-top:0px]">
        <AccountPawnEditor
          user={user}
          onBack={() => setEditingPawn(false)}
          // Le pion se lit dans le DTO de la salle : relu tout de suite, sans attendre le prochain sondage.
          onSaved={() => void refreshRoom(room.id)}
        />
      </div>
    )
  }

  // Dans le lobby en attente
  return (
    <LobbyShell
      top={
        <WaitingTable
          room={room}
          game={game}
          title={catalogTitle(gameId)}
          isHost={isHost}
          bots={bots}
          onRemoveBot={(bot) => void removeBot(bot)}
          missing={launchStatus.missingPlayers}
          waitingFor={waitingFor}
          ranks={top5}
          social={social}
          shared={linkShare}
          onShare={() => void shareTableLink()}
          onQuit={() => void quitTable()}
          gameSwitchOpen={showGameSwitch}
          onSwitchGame={() => {
            setError(null)
            setShowGameSwitch(true)
          }}
          onEditPawn={() => setEditingPawn(true)}
        />
      }
    >
      {isHost && showGameSwitch && (
        <GameSwitchSheet
          currentGameId={gameId}
          humans={room.members.length}
          lang={room.settings.lang}
          pendingId={switchingTo}
          error={error}
          titleOf={catalogTitle}
          onPick={(target) => void handleSwitchGame(target)}
          onClose={() => setShowGameSwitch(false)}
        />
      )}

      <div className="mb-4 flex gap-2.5">
        <Button variant="quiet" size="game" className="min-w-0 flex-1" onClick={() => setShowTv((v) => !v)} aria-expanded={showTv}>
          {tTv('modeTv')}
        </Button>
        {/* Une table publique est déjà dans la liste des tables ouvertes : seules les autres s'ouvrent à un ami choisi. */}
        {canInvite && (
          <Button variant="quiet" size="game" className="min-w-0 flex-1" onClick={() => setShowInvite((v) => !v)} aria-expanded={showInvite}>
            {tOnline('invites.inviteFriend')}
          </Button>
        )}
      </div>

      {showTv && (
        <div className="mb-4 flex flex-col items-center gap-3 rounded-[18px] border-[2.5px] border-line bg-sheet p-4 text-center">
          <p className="text-pretty text-base font-medium leading-snug">{tTv('modeTvHint')}</p>
          <p className="rounded-2xl border-[2.5px] border-coal bg-gold px-6 pb-1 pt-2 font-poster text-[56px] leading-[0.86] tracking-[0.12em] text-coal">
            {room.code}
          </p>
          {/* Le seul chemin vers /tv dans tout le produit : sans ce lien, il
              fallait taper l'URL à la main. Nouvel onglet (et <a> nu, sans
              préfixe de langue) — le téléphone reste la manette de la table.
              Pas dans l'app : la WebView n'ouvre pas de seconde fenêtre, le
              lien chargeait /tv À LA PLACE du lobby (sans retour) et « nouvel
              onglet » devenait faux. Il y reste le code et la consigne
              « Ouvre lepillaveur.fr/tv sur ta télé » ci-dessus. */}
          {!inApp && (
            <>
              <a
                href={`/tv/${room.code}`}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: 'primary', size: 'game', className: 'w-full' })}
              >
                {tTv('openTvScreen')}
              </a>
              <p className="text-pretty text-[15px] font-medium leading-snug">{tTv('openTvScreenHint')}</p>
            </>
          )}
        </div>
      )}

      {canInvite && showInvite && (
        <div className="mb-4 rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
          <p className="mb-1.5 font-poster text-[28px] leading-none text-pop">{tOnline('invites.inviteFriend')}</p>
          {friends.length === 0 ? (
            <p className="text-pretty text-base font-medium leading-snug">{tOnline('invites.noFriendsToInvite')}</p>
          ) : (
            <ul>
              {friends
                .filter((f) => !room.members.some((m) => m.userId === f.userId))
                .map((f) => {
                  const invited = invitedIds.has(f.userId)
                  return (
                    <li
                      key={f.userId}
                      className="flex items-center justify-between gap-3 border-t-2 border-dashed border-line/40 py-2.5 first:border-t-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={cn('h-3 w-3 shrink-0 rounded-full border-2 border-coal', f.isOnline ? 'bg-emerald-500' : 'bg-transparent')}
                        />
                        <span className="truncate text-base font-bold">{f.displayName}</span>
                      </div>
                      {invited ? (
                        <span role="status" className="shrink-0 text-[15px] font-bold text-emerald-300">
                          {tOnline('invites.pending')}
                        </span>
                      ) : (
                        <Button
                          variant="quiet"
                          size="game"
                          onClick={() => handleInviteFriend(f.userId)}
                          aria-label={tOnline('invites.inviteNamed', { name: f.displayName })}
                          className="shrink-0"
                        >
                          {tOnline('invites.invite')}
                        </Button>
                      )}
                    </li>
                  )
                })}
            </ul>
          )}
        </div>
      )}

      {gameId === 'toucher-coule' && (() => {
        const perTeam = TC_PLAYERS_PER_TEAM[tcMode]
        const teams = room.settings.tcTeams ?? {}
        const myTeam = user ? teams[user.id] : undefined
        const teamMembers = (team: 'A' | 'B') =>
          room.members.filter((m) => teams[m.userId] === team).slice(0, perTeam)
        return (
          <>
            <div className="mb-4 rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
              <p className="mb-3 font-poster text-[28px] leading-none text-pop">
                {tTc('mode')}
              </p>
              {hostOnlyLegend}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {TC_MODE_OPTIONS.map((value) => {
                  const active = tcMode === value
                  return (
                    <button
                      key={value}
                      type="button"
                      disabled={!isHost}
                      onClick={() => updateSettings({ tcMode: value })}
                      title={tTc(`modes.${value}.desc`)}
                      aria-pressed={active}
                      className={cn('rounded-xl border-2 px-2 py-3 text-center', optionTone(active, isHost))}
                    >
                      <span className="block font-poster text-[26px] leading-none">{tTc(`modes.${value}.label`)}</span>
                      <span className={cn('mt-1 block break-words text-sm font-semibold leading-tight hyphens-auto', optionHint(active))}>
                        {tTc(`modes.${value}.desc`)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="mb-4 rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
              <p className="mb-3 font-poster text-[28px] leading-none text-pop">
                {tTc('teams')}
              </p>
              <LobbyTeams
                teams={[
                  { id: 'A', name: tTc('teamA'), tone: 'blue', members: teamMembers('A') },
                  { id: 'B', name: tTc('teamB'), tone: 'red', members: teamMembers('B') },
                ]}
                mine={myTeam}
                seats={perTeam}
                emptyLabel={tTc('botSlot')}
                joinLabel={tTc('joinTeam')}
                onJoin={(team) => void setTeam(team)}
              />
              <p className="mt-2.5 text-pretty text-[15px] font-medium leading-snug">{tTc('botsFill')}</p>
            </div>

            <div className="mb-4 rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
              <p className="mb-3 font-poster text-[28px] leading-none text-pop">
                {tTc('variants')}
              </p>
              {(() => {
                const active = Boolean(room.settings.tcPowerups)
                return (
                  <button
                    type="button"
                    disabled={!isHost}
                    aria-pressed={active}
                    onClick={() => updateSettings({ tcPowerups: !active })}
                    className={cn('w-full rounded-xl border-2 px-3 py-3 text-left', optionTone(active, isHost))}
                  >
                    <span className="block font-poster text-[26px] leading-none">{tTc('powerups')}</span>
                    <span className={cn('mt-1 block text-[15px] font-medium leading-snug', optionHint(active))}>
                      {tTc('powerupsHint')}
                    </span>
                  </button>
                )
              })()}
            </div>
          </>
        )
      })()}

      {/* Réglages de table repliés : le résumé suffit tant qu'on ne touche
          à rien — visibilité, bots et options du jeu vivent dedans.
          (Les équipes Toucher-Coulé restent au-dessus : c'est un choix de
          JOUEUR, pas un réglage d'hôte.) */}
      <div className="mb-4 overflow-hidden rounded-[18px] border-[2.5px] border-line bg-sheet">
        <button
          type="button"
          onClick={() => setShowSettings((v) => !v)}
          aria-expanded={showSettings}
          className="flex min-h-[56px] w-full items-center gap-3 px-4 py-2.5 transition-colors hover:bg-gold/40"
        >
          <span className="shrink-0 font-poster text-[28px] leading-none text-pop">{tOnline('settings.title')}</span>
          <span className="flex min-w-0 flex-1 justify-end gap-2.5 truncate text-[15px] font-semibold">
            <span>{tOnline(`visibility.${visibility}`)}</span>
            {(room.settings.botsCount ?? 0) > 0 && <span>{tOnline('settings.botsSummary', { count: room.settings.botsCount ?? 0 })}</span>}
          </span>
          {!isHost && <Lock aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2.6} />}
          <ChevronDown className={cn('h-5 w-5 shrink-0 transition-transform', showSettings && 'rotate-180')} strokeWidth={2.6} />
        </button>
        <div className={cn('px-4', !showSettings && 'hidden')}>
          {hostOnlyLegend}

      <div className="border-t-2 border-dashed border-line/40 py-4">
        <p className="mb-3 font-poster text-[28px] leading-none text-pop">
          {tOnline('visibility.title')}
        </p>
        <div className="grid grid-cols-3 gap-2">
          {VISIBILITY_OPTIONS.map((value) => {
            const active = visibility === value
            return (
              <button
                key={value}
                type="button"
                disabled={!isHost}
                onClick={() => updateSettings({ visibility: value })}
                title={tOnline(`visibility.${value}Desc`)}
                aria-pressed={active}
                className={cn('min-h-[52px] rounded-xl border-2 px-1.5 py-2 text-center font-poster text-[22px] leading-[0.95]', optionTone(active, isHost))}
              >
                {tOnline(`visibility.${value}`)}
              </button>
            )
          })}
        </div>
      </div>

      {gameId === 'petit-buveur' && (
        <div className="border-t-2 border-dashed border-line/40 py-4">
          <p className="mb-3 font-poster text-[28px] leading-none text-pop">
            {tPb('difficulty')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {PB_DIFFICULTIES.map((value) => {
              const active = (room.settings.difficulty ?? 'normal') === value
              return (
                <button
                  key={value}
                  type="button"
                  disabled={!isHost}
                  onClick={() => updateSettings({ difficulty: value })}
                  aria-pressed={active}
                  className={cn('rounded-xl border-2 px-3 py-3 text-left', optionTone(active, isHost))}
                >
                  <span className="flex items-center gap-2 font-poster text-[24px] leading-none">
                    <span aria-hidden className={cn('h-4 w-4 shrink-0 rounded-full border-2 border-coal', PB_DIFFICULTY_DOT[value])} />
                    {tPb(`difficulties.${value}.label`)}
                  </span>
                  <span className={cn('mt-1 block text-[15px] font-medium leading-snug', optionHint(active))}>
                    {tPb(`difficulties.${value}.desc`)}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Nombre de bots ajoutés (hôte) : permet de lancer sous le minimum d'humains. */}
      {game?.botsFillable && (() => {
        const botsCount = Math.max(0, room.settings.botsCount ?? 0)
        const maxBots = Math.max(0, (game.maxPlayers ?? 12) - room.members.length)
        return (
          <div className="border-t-2 border-dashed border-line/40 py-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-poster text-[28px] leading-none text-pop">{tOnline('botsFill.title')}</p>
                <p className="mt-1.5 text-pretty text-[15px] font-medium leading-snug">
                  {tOnline('botsFill.hint', { min: game.minPlayers ?? 2 })}
                </p>
              </div>
              <div className="flex shrink-0 items-center overflow-hidden rounded-2xl border-[2.5px] border-line bg-sheet">
                <button
                  type="button"
                  disabled={!isHost || botsCount <= 0}
                  onClick={() => updateSettings({ botsCount: botsCount - 1 })}
                  className="game-grid-cell flex h-12 w-12 items-center justify-center text-2xl font-black transition-colors hover:bg-gold/50 disabled:opacity-30"
                  aria-label="-1 bot"
                >
                  −
                </button>
                <span className="flex h-12 w-12 items-center justify-center border-x-[2.5px] border-line bg-gold font-poster text-[32px] leading-none text-coal">
                  {botsCount}
                </span>
                <button
                  type="button"
                  disabled={!isHost || botsCount >= maxBots}
                  onClick={() => updateSettings({ botsCount: botsCount + 1 })}
                  className="game-grid-cell flex h-12 w-12 items-center justify-center text-2xl font-black transition-colors hover:bg-gold/50 disabled:opacity-30"
                  aria-label="+1 bot"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        )
      })()}

      {gameId === 'quiz' && (
        <div className="border-t-2 border-dashed border-line/40 py-4">
          <p className="mb-3 font-poster text-[28px] leading-none text-pop">
            {tQuiz('questionCount')}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {[10, 15, 20].map((value) => {
              const active = (room.settings.quizCount ?? 10) === value
              return (
                <button
                  key={value}
                  type="button"
                  disabled={!isHost}
                  onClick={() => updateSettings({ quizCount: value })}
                  aria-pressed={active}
                  className={cn('rounded-xl border-2 px-3 py-3 text-center', optionTone(active, isHost))}
                >
                  <span className="block font-poster text-[30px] leading-none">{value}</span>
                  <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                    {tQuiz('questions')}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {gameId === 'bluff' && (
        <div className="border-t-2 border-dashed border-line/40 py-4">
          <p className="mb-3 font-poster text-[28px] leading-none text-pop">
            {tBluff('roundsCount')}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {[6, 8, 10].map((value) => {
              const active = (room.settings.bluffRounds ?? 8) === value
              return (
                <button
                  key={value}
                  type="button"
                  disabled={!isHost}
                  onClick={() => updateSettings({ bluffRounds: value })}
                  aria-pressed={active}
                  className={cn('rounded-xl border-2 px-3 py-3 text-center', optionTone(active, isHost))}
                >
                  <span className="block font-poster text-[30px] leading-none">{value}</span>
                  <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                    {tBluff('rounds')}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {gameId === 'sans-filtre' && (
        <div className="border-t-2 border-dashed border-line/40 py-4">
          <p className="mb-3 font-poster text-[28px] leading-none text-pop">
            {tSf('roundsCount')}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {[5, 8, 12].map((value) => {
              const active = (room.settings.sfRounds ?? 8) === value
              return (
                <button
                  key={value}
                  type="button"
                  disabled={!isHost}
                  onClick={() => updateSettings({ sfRounds: value })}
                  aria-pressed={active}
                  className={cn('rounded-xl border-2 px-3 py-3 text-center', optionTone(active, isHost))}
                >
                  <span className="block font-poster text-[30px] leading-none">{value}</span>
                  <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                    {tSf('rounds')}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {gameId === 'dilemmes' && (
        <div className="border-t-2 border-dashed border-line/40 py-4">
          <p className="mb-3 font-poster text-[28px] leading-none text-pop">
            {tDil('roundsCount')}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {[10, 15, 20].map((value) => {
              const active = (room.settings.dilRounds ?? 10) === value
              return (
                <button
                  key={value}
                  type="button"
                  disabled={!isHost}
                  onClick={() => updateSettings({ dilRounds: value })}
                  aria-pressed={active}
                  className={cn('rounded-xl border-2 px-3 py-3 text-center', optionTone(active, isHost))}
                >
                  <span className="block font-poster text-[30px] leading-none">{value}</span>
                  <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                    {tDil('rounds')}
                  </span>
                </button>
              )
            })}
          </div>
          {/* Mode coquin : cartes grivoises par sous-entendu, opt-in de l'hôte. */}
          <button
            type="button"
            disabled={!isHost}
            aria-pressed={Boolean(room.settings.dilCoquin)}
            onClick={() => updateSettings({ dilCoquin: !room.settings.dilCoquin })}
            className={cn('mt-3 flex w-full items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-left', optionTone(room.settings.dilCoquin, isHost))}
          >
            <span>
              <span className="block font-poster text-[26px] leading-none">{tDil('coquin')}</span>
              <span className={cn('mt-1 block text-[15px] font-medium leading-snug', optionHint(room.settings.dilCoquin))}>
                {tDil('coquinHint')}
              </span>
            </span>
            <span
              className={cn(
                'shrink-0 text-[15px] font-bold',
                room.settings.dilCoquin ? 'text-coal' : 'text-ink/75'
              )}
            >
              {room.settings.dilCoquin ? tDil('coquinOn') : tDil('coquinOff')}
            </span>
          </button>
        </div>
      )}

      {gameId === 'petit-bac' && (
        <div className="border-t-2 border-dashed border-line/40 py-4">
          <p className="mb-3 font-poster text-[28px] leading-none text-pop">
            {tPbc('roundsCount')}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {[3, 5, 8].map((value) => {
              const active = (room.settings.pbcRounds ?? 3) === value
              return (
                <button
                  key={value}
                  type="button"
                  disabled={!isHost}
                  onClick={() => updateSettings({ pbcRounds: value })}
                  aria-pressed={active}
                  className={cn('rounded-xl border-2 px-3 py-3 text-center', optionTone(active, isHost))}
                >
                  <span className="block font-poster text-[30px] leading-none">{value}</span>
                  <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                    {tPbc('rounds')}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {gameId === 'president' && (
        <div className="border-t-2 border-dashed border-line/40 py-4">
          <p className="mb-3 font-poster text-[28px] leading-none text-pop">
            {tPre('manchesCount')}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {[1, 3, 5].map((value) => {
              const active = (room.settings.preManches ?? 3) === value
              return (
                <button
                  key={value}
                  type="button"
                  disabled={!isHost}
                  onClick={() => updateSettings({ preManches: value })}
                  aria-pressed={active}
                  className={cn('rounded-xl border-2 px-3 py-3 text-center', optionTone(active, isHost))}
                >
                  <span className="block font-poster text-[30px] leading-none">{value}</span>
                  <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                    {tPre('manches', { count: value })}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {gameId === 'chiffre-piege' && (
        <div className="border-t-2 border-dashed border-line/40 py-4">
          <p className="mb-3 font-poster text-[28px] leading-none text-pop">
            {tCp('range')}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {[50, 100, 200].map((value) => {
              const active = (room.settings.cpMax ?? 100) === value
              return (
                <button
                  key={value}
                  type="button"
                  disabled={!isHost}
                  onClick={() => updateSettings({ cpMax: value })}
                  aria-pressed={active}
                  className={cn('rounded-xl border-2 px-3 py-3 text-center', optionTone(active, isHost))}
                >
                  <span className="block font-poster text-[30px] leading-none">{value}</span>
                  <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                    {tCp('rangeUnit')}
                  </span>
                </button>
              )
            })}
          </div>
          <p className="mb-3 mt-4 font-poster text-[28px] leading-none text-pop">
            {tCp('rounds')}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {[3, 5, 10].map((value) => {
              const active = (room.settings.cpRounds ?? 5) === value
              return (
                <button
                  key={value}
                  type="button"
                  disabled={!isHost}
                  onClick={() => updateSettings({ cpRounds: value })}
                  aria-pressed={active}
                  className={cn('rounded-xl border-2 px-3 py-3 text-center', optionTone(active, isHost))}
                >
                  <span className="block font-poster text-[30px] leading-none">{value}</span>
                  <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                    {tCp('roundsUnit', { count: value })}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {gameId === 'vue-de-nez' && (
        <div className="border-t-2 border-dashed border-line/40 py-4">
          <p className="mb-3 font-poster text-[28px] leading-none text-pop">
            {tVdn('questionCount')}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {VDN_LOBBY_COUNTS.map((value) => {
              const active = (room.settings.vdnCount ?? VDN_LOBBY_DEFAULT_COUNT) === value
              return (
                <button
                  key={value}
                  type="button"
                  disabled={!isHost}
                  onClick={() => updateSettings({ vdnCount: value })}
                  aria-pressed={active}
                  className={cn('rounded-xl border-2 px-3 py-3 text-center', optionTone(active, isHost))}
                >
                  <span className="block font-poster text-[30px] leading-none">{value}</span>
                  <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                    {tVdn('questions')}
                  </span>
                </button>
              )
            })}
          </div>
          <p className="mb-3 mt-4 font-poster text-[28px] leading-none text-pop">
            {tVdn('themes')}
          </p>
          {/* Aucun thème retenu = tout mélanger ; décocher le dernier y revient aussi. */}
          <button
            type="button"
            disabled={!isHost || vdnThemesSaving}
            aria-pressed={!room.settings.vdnThemes?.length}
            onClick={() => saveVdnThemes([])}
            className={cn('w-full rounded-xl border-2 px-3 py-3 text-left', optionTone(!room.settings.vdnThemes?.length, isHost))}
          >
            <span className="block font-poster text-[24px] leading-none">{tVdn('themesAll')}</span>
            <span className={cn('mt-1 block text-[15px] font-medium leading-snug', optionHint(!room.settings.vdnThemes?.length))}>
              {tVdn('themesAllHint')}
            </span>
          </button>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {VDN_THEMES.map((theme) => {
              const picked = room.settings.vdnThemes ?? []
              const active = picked.includes(theme)
              return (
                <button
                  key={theme}
                  type="button"
                  disabled={!isHost || vdnThemesSaving}
                  aria-pressed={active}
                  onClick={() => saveVdnThemes(active ? picked.filter((id) => id !== theme) : [...picked, theme])}
                  className={cn('min-h-[44px] rounded-xl border-2 px-3 py-2 text-left text-[15px] font-bold', optionTone(active, isHost))}
                >
                  {tVdn(`themeNames.${theme}`)}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {gameId === 'patate-chaude' && (
        <div className="space-y-5 border-t-2 border-dashed border-line/40 py-4">
          <div>
            <p className="mb-3 font-poster text-[28px] leading-none text-pop">{tPc('challenge')}</p>
            <div className="grid grid-cols-2 gap-2">
              {PC_CHALLENGE_MODES.map((value) => {
                const active = (room.settings.pcChallenge ?? PC_DEFAULT_SETTINGS.challenge) === value
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={!isHost}
                    onClick={() => updateSettings({ pcChallenge: value })}
                    aria-pressed={active}
                    className={cn('rounded-xl border-2 px-3 py-3 text-center', optionTone(active, isHost))}
                  >
                    <span className="block font-poster text-[24px] leading-none">{tPc(`challenges.${value}`)}</span>
                  </button>
                )
              })}
            </div>
          </div>
          <div>
            <p className="mb-3 font-poster text-[28px] leading-none text-pop">{tPc('fuse')}</p>
            <div className="grid grid-cols-3 gap-2">
              {PC_FUSES.map((value) => {
                const active = (room.settings.pcFuse ?? PC_DEFAULT_SETTINGS.fuse) === value
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={!isHost}
                    onClick={() => updateSettings({ pcFuse: value })}
                    aria-pressed={active}
                    className={cn('rounded-xl border-2 px-2 py-3 text-center', optionTone(active, isHost))}
                  >
                    <span className="block font-poster text-[24px] leading-none">{tPc(`fuses.${value}`)}</span>
                    <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                      {tPc('fuseRange', { min: PC_FUSE_RANGES_S[value].min, max: PC_FUSE_RANGES_S[value].max })}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
          <div>
            <p className="mb-3 font-poster text-[28px] leading-none text-pop">{tPc('rounds')}</p>
            <div className="grid grid-cols-3 gap-2">
              {PC_ROUNDS_OPTIONS.map((value) => {
                const active = (room.settings.pcRounds ?? PC_DEFAULT_SETTINGS.rounds) === value
                const unlimited = value === PC_UNLIMITED_ROUNDS
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={!isHost}
                    onClick={() => updateSettings({ pcRounds: value })}
                    aria-pressed={active}
                    className={cn('rounded-xl border-2 px-2 py-3 text-center', optionTone(active, isHost))}
                  >
                    <span className={cn('block font-poster leading-none', unlimited ? 'text-[24px]' : 'text-[30px]')}>
                      {unlimited ? tPc('unlimited') : value}
                    </span>
                    <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                      {unlimited ? tPc('unlimitedHint') : tPc('roundsUnit', { count: value })}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {gameId === 'espion' && (
        <>
          <div className="border-t-2 border-dashed border-line/40 py-4">
            <p className="mb-3 font-poster text-[28px] leading-none text-pop">
              {tEspion('discussionMin')}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[3, 5, 7].map((value) => {
                // La durée qui sera RÉELLEMENT jouée : sans choix de l'hôte,
                // 3 min quand il est seul face aux bots (espionDiscussionMinutes,
                // la même règle que le lanceur) — surligner « 5 » mentirait.
                const active = espionDiscussionMinutes(room.settings.espionDiscussionMin, room.members.length) === value
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={!isHost}
                    onClick={() => updateSettings({ espionDiscussionMin: value })}
                    aria-pressed={active}
                    className={cn('rounded-xl border-2 px-3 py-3 text-center', optionTone(active, isHost))}
                  >
                    <span className="block font-poster text-[30px] leading-none">{value}</span>
                    <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                      {tEspion('minutes')}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
          <div className="border-t-2 border-dashed border-line/40 py-4">
            <p className="mb-3 font-poster text-[28px] leading-none text-pop">
              {tEspion('roundsToWin')}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[3, 5, 7].map((value) => {
                const active = (room.settings.espionRoundsToWin ?? 3) === value
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={!isHost}
                    onClick={() => updateSettings({ espionRoundsToWin: value })}
                    aria-pressed={active}
                    className={cn('rounded-xl border-2 px-3 py-3 text-center', optionTone(active, isHost))}
                  >
                    <span className="block font-poster text-[30px] leading-none">{value}</span>
                    <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                      {tEspion('rounds')}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </>
      )}

      {gameId === 'mots-codes' && (() => {
        const teams = room.settings.mcTeams ?? {}
        const teamMembers = (team: 'A' | 'B') => room.members.filter((m) => teams[m.userId] === team)
        const myTeam = user ? teams[user.id] : undefined
        return (
          <div className="border-t-2 border-dashed border-line/40 py-4">
            <p className="mb-3 font-poster text-[28px] leading-none text-pop">
              {tMc('teams')}
            </p>
            <LobbyTeams
              teams={[
                { id: 'A', name: tMc('teamGold'), tone: 'gold', members: teamMembers('A') },
                { id: 'B', name: tMc('teamRed'), tone: 'red', members: teamMembers('B') },
              ]}
              mine={myTeam}
              emptyLabel={tMc('autoSlot')}
              joinLabel={tMc('joinTeam')}
              onJoin={(team) => void setTeam(team)}
            />
            <p className="mt-2.5 text-pretty text-[15px] font-medium leading-snug">{tMc('teamsHint')}</p>
          </div>
        )
      })()}

      {gameId === 'tabou' && (() => {
        const teams = room.settings.tabouTeams ?? {}
        const teamMembers = (team: 'A' | 'B') => room.members.filter((m) => teams[m.userId] === team)
        const myTeam = user ? teams[user.id] : undefined
        return (
          <>
            <div className="border-t-2 border-dashed border-line/40 py-4">
              <p className="mb-3 font-poster text-[28px] leading-none text-pop">
                {tTabou('teams')}
              </p>
              <LobbyTeams
                teams={[
                  { id: 'A', name: tTabou('teamA'), tone: 'blue', members: teamMembers('A') },
                  { id: 'B', name: tTabou('teamB'), tone: 'red', members: teamMembers('B') },
                ]}
                mine={myTeam}
                emptyLabel={tTabou('openSeat')}
                joinLabel={tTabou('joinTeam')}
                onJoin={(team) => void setTeam(team)}
              />
              <p className="mt-2.5 text-pretty text-[15px] font-medium leading-snug">{tTabou('teamRule')}</p>
            </div>

            <div className="border-t-2 border-dashed border-line/40 py-4">
              <p className="mb-3 font-poster text-[28px] leading-none text-pop">
                {tTabou('targetScore')}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {[15, 20, 25].map((value) => {
                  const active = (room.settings.tabouTargetScore ?? 20) === value
                  return (
                    <button
                      key={value}
                      type="button"
                      disabled={!isHost}
                      onClick={() => updateSettings({ tabouTargetScore: value })}
                      aria-pressed={active}
                      className={cn('rounded-xl border-2 px-3 py-3 text-center', optionTone(active, isHost))}
                    >
                      <span className="block font-poster text-[30px] leading-none">{value}</span>
                      <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                        {tTabou('points')}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          </>
        )
      })()}

      {gameId === 'crobard' && (
        <div className="border-t-2 border-dashed border-line/40 py-4">
          <p className="mb-3 font-poster text-[28px] leading-none text-pop">
            {tCrobard('roundsCount')}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {[6, 8, 10].map((value) => {
              const active = (room.settings.crobardRounds ?? 8) === value
              return (
                <button
                  key={value}
                  type="button"
                  disabled={!isHost}
                  onClick={() => updateSettings({ crobardRounds: value })}
                  aria-pressed={active}
                  className={cn('rounded-xl border-2 px-3 py-3 text-center', optionTone(active, isHost))}
                >
                  <span className="block font-poster text-[30px] leading-none">{value}</span>
                  <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                    {tCrobard('rounds')}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {gameId === 'loup-garou' && (
        <div className="border-t-2 border-dashed border-line/40 py-4">
          <p className="mb-3 font-poster text-[28px] leading-none text-pop">
            {tLg('debate')}
          </p>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((value) => {
              // La durée qui sera RÉELLEMENT jouée : sans choix de l'hôte,
              // 1 min quand il est seul face aux bots (lgDebateMinutes, la
              // même règle que le lanceur) — surligner « 3 » mentirait.
              const active = lgDebateMinutes(room.settings.lgDebateMin, room.members.length) === value
              return (
                <button
                  key={value}
                  type="button"
                  disabled={!isHost}
                  onClick={() => updateSettings({ lgDebateMin: value })}
                  aria-pressed={active}
                  className={cn('rounded-xl border-2 px-2 py-3 text-center', optionTone(active, isHost))}
                >
                  <span className="block font-poster text-[30px] leading-none">{value}</span>
                  <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                    {tLg('minutes')}
                  </span>
                </button>
              )
            })}
          </div>
          {/* Loup supplémentaire : proposé uniquement aux tables de 5 (à 4,
              2 loups gagneraient d'entrée — le moteur l'ignore de toute façon). */}
          {room.members.length + (room.settings.botsCount ?? 0) === 5 && (
            <button
              type="button"
              disabled={!isHost}
              aria-pressed={Boolean(room.settings.lgExtraWolf)}
              onClick={() => updateSettings({ lgExtraWolf: !room.settings.lgExtraWolf })}
              className={cn('mt-2 w-full rounded-xl border-2 px-3 py-3 text-left', optionTone(room.settings.lgExtraWolf, isHost))}
            >
              <span className="block font-poster text-[24px] leading-none">{tLg('extraWolf')}</span>
              <span className={cn('mt-1 block text-[15px] font-medium leading-snug', optionHint(room.settings.lgExtraWolf))}>
                {tLg('extraWolfHint')}
              </span>
            </button>
          )}
        </div>
      )}

      {gameId === 'menteur' && (
        <div className="border-t-2 border-dashed border-line/40 py-4">
          <p className="mb-3 font-poster text-[28px] leading-none text-pop">
            {tMenteur('variants')}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { key: 'menteurPalifico' as const, label: tMenteur('palifico'), hint: tMenteur('palificoHint') },
                { key: 'menteurCalza' as const, label: tMenteur('calza'), hint: tMenteur('calzaHint') },
              ]
            ).map(({ key, label, hint }) => {
              const active = Boolean(room.settings[key])
              return (
                <button
                  key={key}
                  type="button"
                  disabled={!isHost}
                  aria-pressed={active}
                  onClick={() => updateSettings({ [key]: !active })}
                  className={cn('rounded-xl border-2 px-3 py-3 text-left', optionTone(active, isHost))}
                >
                  <span className="block font-poster text-[26px] leading-none">{label}</span>
                  <span className={cn('mt-1 block text-[15px] font-medium leading-snug', optionHint(active))}>
                    {hint}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {gameId === 'imposteur' && (() => {
        const estPlayers = Math.max(IMPOSTEUR_MIN_PLAYERS, room.members.length + (room.settings.botsCount ?? 0))
        const maxCount = maxImposteurCount(estPlayers)
        const current = Math.min(room.settings.imposteurCount ?? imposteurCountFor(estPlayers), maxCount)
        const options = Array.from({ length: maxCount }, (_, i) => i + 1)
        return (
          <div className="border-t-2 border-dashed border-line/40 py-4">
            <p className="mb-3 font-poster text-[28px] leading-none text-pop">
              {tImposteur('count')}
            </p>
            <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
              {options.map((value) => {
                const active = current === value
                return (
                  <button
                    key={value}
                    type="button"
                    disabled={!isHost}
                    onClick={() => updateSettings({ imposteurCount: value })}
                    aria-pressed={active}
                    className={cn('rounded-xl border-2 px-2 py-3 text-center', optionTone(active, isHost))}
                  >
                    <span className="block font-poster text-[30px] leading-none">{value}</span>
                    <span className={cn('mt-1 block truncate text-sm font-semibold', optionHint(active))}>
                      {tImposteur(value > 1 ? 'imposteursPlural' : 'imposteurSingular')}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )
      })()}

        </div>
      </div>

      {/* Espace réservé à la hauteur MESURÉE de la barre fixe (libellé sur
          deux lignes, ligne « sans les retardataires », safe-area) : rien ne
          passe sous elle. Avant la première mesure, une estimation. */}
      <div
        aria-hidden
        style={bottomBarHeight ? { height: bottomBarHeight } : undefined}
        className={bottomBarHeight ? undefined : 'h-[calc(6rem+env(safe-area-inset-bottom))]'}
      />

      {/* L'action du moment, fixe en zone pouce, à la couleur de l'affiche. Hôte : un seul bouton (il compte
          prêt, cf. lobbyLaunchStatus), qui dit combien il manque de monde avant de lancer. Invité : « Je suis
          prêt », puis l'état « Prêt », avec de quoi se raviser. */}
      <div
        ref={bottomBarRef}
        style={lobbyPosterStyle(gameId)}
        className="lobby-bar fixed inset-x-0 bottom-0 z-40 px-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3"
      >
        <div className="lobby-bar-in">
          {/* Un refus (lancement, prêt, réglage) se lit là où le doigt vient de toucher. */}
          {error && (
            <p role="alert" className="lobby-refusal">
              {error}
            </p>
          )}
          {isHost ? (
            canLaunchSoloWithBots || launchStatus.launchable ? (
              <button
                type="button"
                className="lobby-go"
                disabled={soloLaunching || hostLaunching || loading}
                onClick={() => void (canLaunchSoloWithBots ? launchSoloWithBots() : launchAsHost())}
              >
                {tWho('go', { count: totalSeatCount })}
              </button>
            ) : launchStatus.missingPlayers > 0 ? (
              <button type="button" data-short className="lobby-go" onClick={() => void shareTableLink()}>
                {tWho('more', { count: launchStatus.missingPlayers })}
              </button>
            ) : (
              <p role="status" data-short data-long className="lobby-go">
                {hostBlockedLabel}
              </p>
            )
          ) : selfMember?.isReady ? (
            <div className="lobby-ready">
              <Check aria-hidden strokeWidth={4} />
              <p role="status">{tOnline('launch.guestReady', { name: hostName, ...readyCounts })}</p>
              <button type="button" className="lobby-bar-link" onClick={() => void setReady(false)}>
                {tOnline('launch.notYet')}
              </button>
            </div>
          ) : (
            <button type="button" className="lobby-go" onClick={() => void setReady(true)}>
              {tOnline('readyButton.off')}
            </button>
          )}
          {/* « Lancer sans les retardataires » : désactivé (rappel en clair, un titre ne se lit pas au doigt)
              tant que ceux qui restent ne font pas le minimum du jeu. */}
          {showForceLaunch && (
            <div className="lobby-bar-force">
              <button
                type="button"
                className="lobby-bar-link"
                onClick={() => void launchWithoutLate()}
                disabled={!forceLaunch.allowed || forceLaunching || loading}
              >
                {tOnline('launch.force', { count: forceLaunch.late })}
              </button>
              {!forceLaunch.allowed && <p>{tOnline('launch.forceBlocked', { count: forceLaunch.missing })}</p>}
            </div>
          )}
        </div>
      </div>
    </LobbyShell>
  )
}
