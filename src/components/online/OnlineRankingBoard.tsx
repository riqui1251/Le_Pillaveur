"use client"

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronDown } from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { PlayerDoor } from '@/components/corner/PlayerDoor'
import { Mascot } from '@/components/hub/moods/Mascot'
import { PlayerPawn } from '@/components/pawns/PlayerPawn'
import { RankingEmpty, RankingGap, RankingHeading, RankingRow as RankingLine } from '@/components/ranking/RankingRow'
import { Spinner } from '@/components/ui/Spinner'
import { chipClass } from '@/components/ui/chip'
import type { Passerby } from '@/lib/corner/visit'
import { useLocalizedGames } from '@/lib/games-i18n'
import { defaultPawnLook } from '@/lib/pawns/look'
import { accountPawn } from '@/lib/pawns/players'
import { cn } from '@/lib/utils'

/**
 * Classement des jeux EN LIGNE : classement général (tous jeux confondus)
 * puis un TOP 5 par jeu. Un joueur hors podium voit sa propre ligne avec sa
 * position réelle sous le top. Les gorgées ne comptent pas.
 */

/**
 * Jeux qui PRODUISENT des lignes de classement (mêmes ids que le registre
 * serveur, dans l'ordre d'affichage). La liste s'arrêtait aux six premiers :
 * sept jeux enregistraient leurs victoires en base sans jamais avoir de
 * podium à l'écran. Les jeux « participation seulement » (dilemmes, espion,
 * purple, 1220, téléphone dessiné) n'y ont pas leur place : ils n'écrivent
 * aucun résultat, un podium vide leur serait promis à tort.
 */
const RANKED_GAME_IDS = [
  'petit-buveur',
  'toucher-coule',
  'menteur',
  'imposteur',
  'quiz',
  'loup-garou',
  'president',
  'bluff',
  'crobard',
  'sans-filtre',
  'mots-codes',
  'petit-bac',
  'tabou',
  'vue-de-nez',
  'rafale',
] as const

/**
 * Doit rester égal à RANKING_OVERVIEW_TOP côté serveur
 * (src/lib/online/rankings.ts) — dupliqué ici pour ne PAS importer ce
 * module côté client (il tire tout le registre serveur des jeux).
 */
const OVERVIEW_TOP = 5

type RankingRow = {
  userId: string
  displayName: string
  preferences: NonNullable<Passerby['preferences']>
  wins: number
  losses: number
  games: number
  winRate: number
  position: number
}

type RankingBoard = {
  gameId: string | null
  rows: RankingRow[]
  me: RankingRow | null
  totalPlayers: number
}

/**
 * La vue d'ensemble telle que /api/online/rankings/overview la rend — et
 * telle que la page serveur la passe en `initialOverview` (pseudos masqués,
 * voir src/app/[locale]/classement/page.tsx).
 */
export type OverviewResponse = {
  general: RankingBoard
  perGame: RankingBoard[]
  minGamesForRate: number
}

/** Période du classement — 'week' repart de zéro chaque lundi (00:00 Paris). */
type RankingPeriod = 'all' | 'week'

function RowCard({ row, isMe, named, minGames, className }: { row: RankingRow; isMe: boolean; named: boolean; minGames: number; className?: string }) {
  const t = useTranslations('ranking.online')
  const { userId, displayName, preferences } = row
  // Sans pion choisi, celui que son pseudo lui donne aux tables et dans son coin. L'aperçu public
  // n'a ni pseudo ni pion : le siège tire le sien de sa clé de rendu.
  const look = useMemo(() => accountPawn(preferences) ?? defaultPawnLook(named ? displayName : userId), [preferences, named, displayName, userId])
  return (
    <RankingLine
      position={row.position}
      figure={<PlayerPawn look={look} height={52} />}
      name={
        <PlayerDoor row player={named ? { userId, name: displayName, preferences } : null} className="block max-w-full truncate">
          {displayName}
        </PlayerDoor>
      }
      mark={isMe ? t('you') : undefined}
      value={<span className={cn(row.games < minGames && 'text-ink/60')}>{t('rate', { value: row.winRate })}</span>}
      note={t('record', { wins: row.wins, losses: row.losses })}
      mine={isMe}
      className={className}
    />
  )
}

function BoardCard({
  figure,
  title,
  board,
  /** Valeur du `?gameId=` à interroger pour le classement complet ('all' pour le général). */
  fullGameId,
  period,
  minGames,
  viewerId,
  named,
  locked = false,
}: {
  figure?: ReactNode
  /** Sans titre : le classement général, déjà nommé par la page. */
  title?: string
  board: RankingBoard | null
  fullGameId: string
  period: RankingPeriod
  minGames: number
  viewerId: string | undefined
  /** Les vraies lignes, pas l'aperçu public : des pseudos, et des comptes derrière. */
  named: boolean
  /** Sans session : le classement complet (API sous session) n'est pas proposé. */
  locked?: boolean
}) {
  const t = useTranslations('ranking.online')
  const [expanded, setExpanded] = useState(false)
  const [full, setFull] = useState<{ rows: RankingRow[]; me: RankingRow | null } | null>(null)
  const [loadingFull, setLoadingFull] = useState(false)

  const rows = expanded && full ? full.rows : board?.rows ?? []
  const me = expanded && full ? full.me : board?.me ?? null
  const meInTop = Boolean(me && rows.some((r) => r.userId === me?.userId))
  const canExpand = (board?.totalPlayers ?? 0) > OVERVIEW_TOP

  const toggleExpanded = async () => {
    if (!expanded && !full) {
      setLoadingFull(true)
      try {
        const res = await fetch(`/api/online/rankings?gameId=${fullGameId}&period=${period}`, {
          credentials: 'include',
        })
        if (res.ok) {
          const json = (await res.json()) as { rows: RankingRow[]; me: RankingRow | null }
          setFull(json)
        }
      } finally {
        setLoadingFull(false)
      }
    }
    setExpanded((v) => !v)
  }

  return (
    <section className={cn('min-w-0', title && 'dots-top pt-6')}>
      {title && <RankingHeading figure={figure} title={title} className="mb-2" />}
      {rows.length === 0 ? (
        <RankingEmpty>{t('emptyGame')}</RankingEmpty>
      ) : (
        <>
          <ol className={cn(expanded && 'max-h-[26rem] overflow-y-auto overscroll-contain px-2')}>
            {rows.map((row) => (
              <RowCard key={row.userId} row={row} isMe={row.userId === viewerId} named={named} minGames={minGames} />
            ))}
            {me && !meInTop && (
              <>
                <RankingGap />
                {/* En liste complète, « toi » reste épinglé au bas du panneau pendant le défilement. */}
                <RowCard row={me} isMe named={named} minGames={minGames} className={expanded ? 'sticky bottom-0' : undefined} />
              </>
            )}
          </ol>
          {canExpand && !locked && (
            <button
              type="button"
              onClick={() => void toggleExpanded()}
              disabled={loadingFull}
              className="mx-auto mt-1 flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-3 text-[15px] font-bold text-pop hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus disabled:opacity-50"
            >
              {loadingFull ? (
                t('loadingMore')
              ) : (
                <>
                  {expanded ? t('showLess') : t('showFull')}
                  <ChevronDown aria-hidden className={cn('h-4 w-4', expanded && 'rotate-180')} strokeWidth={2.6} />
                </>
              )}
            </button>
          )}
        </>
      )}
    </section>
  )
}

export function OnlineRankingBoard({
  initialOverview = null,
}: {
  /**
   * L'aperçu rendu par la page serveur (période générale, pseudos masqués) :
   * affiché dès le premier rendu — dans le HTML — au lieu de la roue
   * d'attente, puis remplacé par la réponse personnalisée du fetch.
   */
  initialOverview?: OverviewResponse | null
}) {
  const t = useTranslations('ranking.online')
  const tSeat = useTranslations('onlineLobby.seat')
  const { user } = useAuth()
  const games = useLocalizedGames()
  const [data, setData] = useState<OverviewResponse | null>(initialOverview)
  const [named, setNamed] = useState(false)
  const [loading, setLoading] = useState(initialOverview === null)
  const [needsLogin, setNeedsLogin] = useState(false)
  const [filter, setFilter] = useState<'all' | (typeof RANKED_GAME_IDS)[number]>('all')
  const [period, setPeriod] = useState<RankingPeriod>('all')
  // Vrai tant que l'écran montre l'aperçu serveur : la première réponse le
  // remplace SANS passer par la roue d'attente — il est déjà là, autant le
  // laisser. Un changement de période, lui, repasse par la roue comme avant.
  const snapshotRef = useRef(initialOverview !== null)

  useEffect(() => {
    let cancelled = false
    if (!snapshotRef.current) setLoading(true)
    void (async () => {
      try {
        const res = await fetch(`/api/online/rankings/overview?period=${period}`, {
          credentials: 'include',
        })
        if (cancelled) return
        if (res.status === 401) {
          setNeedsLogin(true)
          return
        }
        if (!res.ok) return
        const json = (await res.json()) as OverviewResponse
        if (cancelled) return
        setData(json)
        setNamed(true)
      } catch {
        // Réseau : on reste sur l'état vide.
      } finally {
        if (!cancelled) {
          snapshotRef.current = false
          setLoading(false)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [period])

  // Sans session ET sans aperçu serveur : rien à montrer que l'invitation.
  // Avec l'aperçu, le visiteur garde les podiums (rangs et chiffres) ; seuls
  // les pseudos et sa propre ligne attendent la connexion — voir plus bas.
  if (needsLogin && !data) return <RankingEmpty>{t('loginRequired')}</RankingEmpty>

  const minGames = data?.minGamesForRate ?? 5
  const noneRecorded = !data || data.general.totalPlayers === 0

  // Onglets de période — toujours visibles (même sur un hebdo vide, pour
  // pouvoir revenir au général). Sans session, ils cèdent la place au mot
  // qui dit ce que la connexion débloque : l'API répondrait 401 au hebdo.
  const periodTabs = needsLogin ? (
    <p className="text-balance text-center text-[15px] font-semibold leading-snug text-ink/80">{t('loginForNames')}</p>
  ) : (
    <div className="flex justify-center gap-2">
      {(['all', 'week'] as const).map((p) => (
        <button
          key={p}
          type="button"
          aria-pressed={period === p}
          onClick={() => {
            // Un changement de période quitte l'aperçu serveur, même si sa
            // première réponse n'est jamais arrivée (effet annulé avant) :
            // sans ça, la roue ne tournait pas et l'aperçu « général »
            // restait sous l'onglet « Cette semaine » jusqu'à la réponse.
            if (p !== period) snapshotRef.current = false
            setPeriod(p)
          }}
          className={chipClass(period === p)}
        >
          {p === 'all' ? t('periodAll') : t('periodWeek')}
        </button>
      ))}
    </div>
  )

  if (loading || noneRecorded) {
    return (
      <div className="pt-5">
        {periodTabs}
        {loading ? <Spinner /> : <RankingEmpty>{t('empty')}</RankingEmpty>}
      </div>
    )
  }

  const boardFor = (gameId: string): RankingBoard | null =>
    data.perGame.find((b) => b.gameId === gameId) ?? null

  // Un jeu sans la moindre partie sur la période n'a pas de podium à montrer :
  // treize cartes vides valent moins qu'aucune. Le jeu FILTRÉ reste visible
  // (avec son message de vide) pour qu'on puisse toujours revenir en arrière.
  const activeIds = RANKED_GAME_IDS.filter((id) => (boardFor(id)?.totalPlayers ?? 0) > 0)
  const chipIds = RANKED_GAME_IDS.filter((id) => activeIds.includes(id) || id === filter)
  const shownIds = filter === 'all' ? activeIds : [filter]

  return (
    <div className="space-y-5 pt-5">
      {periodTabs}

      {/* Le hebdo ne récompense RIEN : il faut le dire, pas le laisser croire. */}
      {period === 'week' && (
        <p className="text-balance text-center text-sm leading-snug text-ink/75">{t('periodWeekHint')}</p>
      )}

      {/* Accès direct au classement d'un jeu précis. */}
      <div className="-mx-2 flex gap-1.5 overflow-x-auto px-2 py-1 [-ms-overflow-style:none] [mask-image:linear-gradient(90deg,transparent,#000_8px,#000_calc(100%-28px),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')} className={chipClass(filter === 'all')}>
          {t('filterAll')}
        </button>
        {chipIds.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(filter === id ? 'all' : id)}
            className={chipClass(filter === id)}
          >
            {games.find((g) => g.id === id)?.title ?? id}
          </button>
        ))}
      </div>

      {named && <p className="text-balance text-center text-[15px] font-semibold leading-snug text-ink/80">{tSeat('visitHint')}</p>}

      {/* Classement général — tous jeux confondus (masqué quand on filtre). */}
      {filter === 'all' && (
        <BoardCard
          // Remonté à chaque changement de période : purge le cache « complet ».
          key={`general-${period}`}
          board={data.general}
          fullGameId="all"
          period={period}
          minGames={minGames}
          viewerId={user?.id}
          named={named}
          locked={needsLogin}
        />
      )}

      {/* Top 5 par jeu */}
      <div className={cn('grid gap-x-10 gap-y-7', shownIds.length > 1 && 'lg:grid-cols-2')}>
        {shownIds.map((id) => (
          <BoardCard
            key={`${id}-${period}`}
            figure={<Mascot id={id} lazy className="h-14 w-14" />}
            title={games.find((g) => g.id === id)?.title ?? id}
            board={boardFor(id)}
            fullGameId={id}
            period={period}
            minGames={minGames}
            viewerId={user?.id}
            named={named}
            locked={needsLogin}
          />
        ))}
      </div>

      <p className="text-balance text-center text-sm text-ink/75">{t('minGamesHint', { min: minGames })}</p>
    </div>
  )
}
