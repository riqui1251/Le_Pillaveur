"use client"

import { useEffect, useMemo, useReducer } from 'react'
import { useTranslations } from 'next-intl'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { Ban, Check, Loader2, Mic, SkipForward, WifiOff } from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { GameOnlineLobby } from './GameOnlineLobby'
import { OnlineEndScreen } from './OnlineEndScreen'
import { OnlineActionBar, onlineActionBarPadding } from './OnlineActionBar'
import { PhaseCountdown } from './PhaseCountdown'
import { PhaseCountdownLaunch } from './PhaseCountdownLaunch'
import { PhaseHeader } from './PhaseHeader'
import { TurnBanner } from '@/components/game/TurnBanner'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import { PlayingCard, PlayingCardBack } from '@/components/ui/PlayingCard'
import { sided } from '@/lib/corner/end-stage'
import { cn } from '@/lib/utils'
import {
  TABOU_BOT_DESCRIBER_ROUND_MS,
  TABOU_ROUND_MS,
  tabouRoundIsPlayable,
  tabouStalledAt,
  type TabouClientView,
  type TabouPlayerView,
  type TabouTeam,
} from '@/lib/tabou/engine'
import { botAvatarFromName, botTickDelayMs } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { useAdvanceTick, useBotReferee } from '@/hooks/useBotReferee'
import { useGameAction } from '@/hooks/useGameAction'
import { GameTutorialModal, TutorialReopenButton, useGameTutorial } from './GameTutorialModal'
import { OnlinePlayerName, useMemberCosmetics } from './OnlinePlayerTag'
import { XpGainBanner } from './XpGainBanner'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { genreOf } from './bot-speech/bot-speech-feed'

/**
 * TABOU VOCAL en ligne (serveur-autoritaire). Pendant la manche, `currentWord`
 * va au décrivant et à l'équipe adverse, qui guette les mots interdits pour
 * crier TABOU — jamais aux coéquipiers, qui devinent (cf. tabouSeesCurrentWord).
 * `lastRoundWord` devient public au bilan.
 *
 * Compte à rebours, manche et bilan partagent un même arbre : le bandeau de
 * tour y reste monté, et sonne quand le rôle de décrivant ARRIVE au joueur
 * (dès le bilan qui l'annonce) au lieu de se remonter muet à chaque phase.
 */

/**
 * Vrai à partir de l'instant `at`, avec un re-rendu programmé à cet instant :
 * rien d'autre ne réveille l'écran quand un délai s'écoule sans qu'aucun état
 * ne change. `null` : jamais.
 */
function useReached(at: number | null): boolean {
  const [, wake] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    if (at === null || !Number.isFinite(at)) return
    const wait = at - Date.now()
    if (wait <= 0) return
    const id = setTimeout(wake, wait + 50)
    return () => clearTimeout(id)
  }, [at])
  return at !== null && Date.now() >= at
}

function parseView(json: string | null | undefined): TabouClientView | null {
  if (!json) return null
  try {
    const v = JSON.parse(json) as TabouClientView
    return Array.isArray(v.players) && typeof v.phase === 'string' ? v : null
  } catch {
    return null
  }
}

/** Les deux camps, en aplats : les mêmes couleurs que les miniatures des règles. */
const TEAM_BADGE: Record<TabouTeam, string> = {
  A: 'bg-chip-blue text-cream',
  B: 'bg-suit-red text-cream',
}

/** Corps du mot à faire deviner, selon son morceau le plus long : il ne se coupe pas au milieu. */
function wordSize(word: string): string {
  const longest = Math.max(...word.split(/[\s-]+/).map((part) => Array.from(part).length))
  if (longest <= 8) return 'text-[68px]'
  if (longest <= 11) return 'text-[56px]'
  return 'text-[42px]'
}

/**
 * Carte du mot, carton et encre : le mot en énorme, ses quatre interdits en
 * rouge carreau dessous, comme une liste. `compact` : le rappel au bilan.
 */
function WordCard({
  label,
  word,
  tabooLabel,
  taboo,
  compact = false,
}: {
  label: string
  word: string
  tabooLabel: string
  taboo: readonly string[]
  compact?: boolean
}) {
  return (
    <PlayingCard corners={false} className="rounded-[22px] border-[3px] px-4 pb-2 pt-3 text-center">
      <p className="text-[15px] font-bold">{label}</p>
      <p
        className={cn(
          'mt-1 break-words font-poster [overflow-wrap:anywhere]',
          compact ? 'text-[44px]' : wordSize(word),
          'leading-[0.95]',
          // Petit téléphone : le mot et ses interdits doivent tenir sans défiler.
          !compact && '[@media(max-height:700px)]:text-[44px]'
        )}
      >
        {word}
      </p>
      <p className="mt-3 border-t-[2.5px] border-coal pt-2 text-[15px] font-bold text-suit-red">{tabooLabel}</p>
      <ul className={compact ? 'flex flex-wrap justify-center gap-x-4 gap-y-1 py-1.5' : 'mt-1'}>
        {taboo.map((w) => (
          <li
            key={w}
            className={cn(
              'break-words font-poster text-suit-red',
              compact
                ? 'text-[26px]'
                : 'border-t-2 border-dashed border-coal/30 py-1 text-[30px] first:border-t-0 [@media(max-height:700px)]:py-0.5 [@media(max-height:700px)]:text-[24px]',
              // leading-* APRÈS la taille : cn() l'effacerait sinon.
              'leading-none'
            )}
          >
            {w}
          </li>
        ))}
      </ul>
    </PlayingCard>
  )
}

/** Un chiffre du bilan de manche. */
function Stat({ value, label, className }: { value: number; label: string; className?: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1 border-l-2 border-dashed border-line/40 px-1 text-center first:border-l-0">
      <span className={cn('font-poster text-[52px] leading-[0.8] tabular-nums', className)}>{value}</span>
      <span className="text-[15px] font-bold">{label}</span>
    </div>
  )
}

export function TabouOnline() {
  const { user } = useAuth()
  const { room, voteRematch, leaveRoom } = useOnlineRoom()
  const t = useTranslations('games.tabou.game')
  const tc = useTranslations('common')
  const { busy, actionError, sendAction: postAction } = useGameAction(room?.id)
  const reduceMotion = useReducedMotion()

  const inGame = room?.gameId === 'tabou' && room.status === 'playing'
  const view = useMemo(() => (inGame ? parseView(room?.gameStateJson) : null), [inGame, room?.gameStateJson])
  const tutorial = useGameTutorial('tabou', inGame)
  const cosmetics = useMemberCosmetics(room)
  // Partie bloquée : même instant que le moteur (un parti est perdu à la fin
  // de son délai de retour), sinon le bouton du bilan promettait une manche
  // que le clic transformait en fin de partie.
  const stalled = useReached(view ? tabouStalledAt(view.players) : null)

  // ÉCHÉANCE DE PHASE : tick « advance » générique, arbitré par rang.
  useAdvanceTick({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    advance:
      view && view.phaseEndsAt !== null ? { phaseKey: view.phaseKey, dueAt: view.phaseEndsAt } : null,
  })

  // Ticks « arbitre » (bots en attente au bilan + remplacement), avec secours
  // par rang (cf. useBotReferee).
  const roundEndActor =
    view?.phase === 'roundEnd'
      ? view.players.find((p) => p.id === room?.currentTurnUserId)
      : undefined
  useBotReferee({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    botTick: roundEndActor?.isBot
      ? { body: { action: 'bot' }, delayMs: botTickDelayMs(roundEndActor.name) }
      : null,
    replaceLeft: Boolean(view?.players.some((p) => !p.isBot && p.leftAt)),
  })

  if (!inGame) {
    return <GameOnlineLobby gameId="tabou" />
  }

  if (!view || !user || !room) {
    return (
      <div role="status" className="flex flex-1 items-center justify-center p-6">
        <Loader2 aria-hidden className="h-8 w-8 text-pop motion-safe:animate-spin" />
        <span className="sr-only">{tc('loading')}</span>
      </div>
    )
  }

  const me = view.players.find((p) => p.id === user.id)
  const describer = view.players.find((p) => p.id === view.describerId)
  const describerName = describer?.name ?? ''
  const myTeam = me?.team
  const isTeammate = !view.isDescriber && Boolean(myTeam) && describer?.team === myTeam
  const isOpponent = !view.isDescriber && Boolean(myTeam) && Boolean(describer) && describer?.team !== myTeam
  const finished = view.phase === 'finished'
  const won = finished && myTeam && view.winnerTeam === myTeam
  // Fin sans que la cible soit atteinte : partie arrêtée faute de joueurs.
  const targetReached = view.scores.A >= view.targetScore || view.scores.B >= view.targetScore

  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'

  // Verrou de version conservé ; le hook lit la réponse et annonce les refus.
  const sendAction = (body: Record<string, unknown>) =>
    postAction({ ...body, expectedVersion: room.stateVersion })

  const teamName = (team: TabouTeam) => (team === 'A' ? t('teamA') : t('teamB'))

  const renderTeams = () => (
    <div className="grid grid-cols-2 gap-3 rounded-[18px] border-[2.5px] border-line bg-sheet p-3">
      {(['A', 'B'] as const).map((team) => (
        <section key={team} aria-label={teamName(team)} className="min-w-0">
          <p
            className={cn(
              'rounded-xl border-2 border-coal px-2 pb-1 pt-1.5 text-center font-poster text-[24px] leading-none',
              TEAM_BADGE[team]
            )}
          >
            {teamName(team)}
          </p>
          <ul className="mt-1">
            {view.players.filter((p) => p.team === team).map((p) => (
              <li
                key={p.id}
                className={cn(
                  'flex min-w-0 items-center gap-1.5 border-t-2 border-dashed border-line/40 py-1.5 text-[15px] font-semibold leading-tight first:border-t-0',
                  p.leftAt && 'opacity-40'
                )}
              >
                <span aria-hidden className="shrink-0 text-base leading-none">
                  <PlayerAvatarGlyph value={iconOf(p)} />
                </span>
                <span className="min-w-0 break-words">
                  <OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} />
                  {p.id === user.id && <span className="text-sm font-medium"> {t('you')}</span>}
                </span>
                {/* Au bilan, le micro resterait sur l'ANCIEN décrivant alors que le
                    bandeau annonce le suivant : marqueur limité à la manche. */}
                {(view.phase === 'countdown' || view.phase === 'describing') && p.id === view.describerId && (
                  <>
                    <Mic aria-hidden className="h-4 w-4 shrink-0 text-pop" />
                    <span className="sr-only">{t('describerTag')}</span>
                  </>
                )}
                {p.leftAt && (
                  <>
                    <WifiOff aria-hidden className="h-4 w-4 shrink-0" />
                    <span className="sr-only">{t('leftTag')}</span>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )

  // ── Écran de fin ─────────────────────────────────────────────────────────
  if (finished) {
    return (
      <OnlineEndScreen
        confetti
        won={Boolean(won)}
        rematchVotes={view.rematchVotes ?? []}
        onRematch={voteRematch}
        onLeave={leaveRoom}
        stage={sided(view.players, (p) => p.team === view.winnerTeam)}
        header={
          <motion.div
            initial={reduceMotion ? false : { scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 220, damping: 18 }}
          >
            <EndHeading
              title={
                view.winnerTeam === 'A'
                  ? t('victory.teamAWin')
                  : view.winnerTeam === 'B'
                    ? t('victory.teamBWin')
                    : t('victory.draw')
              }
            >
              {!targetReached && <p>{t('victory.stopped')}</p>}
            </EndHeading>
          </motion.div>
        }
        ranking={
          <EndScores title={t('finalScores')}>
            {[...(['A', 'B'] as const)]
              .sort((a, b) => view.scores[b] - view.scores[a])
              .map((team) => (
                <RankingRow
                  key={team}
                  figure={
                    <span
                      aria-hidden
                      className={cn(
                        'grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-coal font-poster text-[26px] leading-none',
                        TEAM_BADGE[team]
                      )}
                    >
                      {team}
                    </span>
                  }
                  name={teamName(team)}
                  mark={team === myTeam ? t('you') : undefined}
                  value={view.scores[team]}
                  note={view.players
                    .filter((p) => p.team === team)
                    .map((p) => p.name)
                    .join(', ')}
                  mine={team === myTeam}
                  lead={view.winnerTeam === team}
                />
              ))}
          </EndScores>
        }
        xp={<XpGainBanner won={Boolean(won)} playerIds={view.players.map((p) => p.id)} className="w-full max-w-sm" />}
      />
    )
  }

  // ── Compte à rebours, manche en cours, bilan : un seul arbre ─────────────
  const countdown = view.phase === 'countdown'
  const describing = view.phase === 'describing'
  const roundEnd = view.phase === 'roundEnd'
  // Même règle que le moteur : cible atteinte, ou plus aucune équipe en état de marquer.
  const gameDecided = targetReached || stalled
  // Durée à l'ouverture de la manche (elle ne change pas si quelqu'un part ou
  // revient ensuite). États d'avant ce champ : seul un décrivant bot l'écourtait.
  const roundTotal = view.roundMs ?? (describer?.isBot ? TABOU_BOT_DESCRIBER_ROUND_MS : TABOU_ROUND_MS)
  const shortRound = roundTotal < TABOU_ROUND_MS
  // « Trouvé » ne compte que si quelqu'un décrit : le moteur le refuse sinon.
  const canScore = tabouRoundIsPlayable(view.players, view.describerId)

  // En pleine manche, la carte dit déjà tout au décrivant : son bandeau
  // s'allège pour que la carte entière tienne sur un petit écran.
  const roleHint = view.isDescriber
    ? countdown
      ? t('describerHint')
      : undefined
    : isTeammate
      ? t('teammateHint', { name: describerName })
      : isOpponent
        ? t('opponentHint', { name: describerName, genre: genreOf(describer) })
        : undefined

  // Au bilan, le bandeau annonce le PROCHAIN décrivant (même rotation que le moteur).
  const order = view.describerOrder ?? []
  const nextDescriber: TabouPlayerView | undefined =
    roundEnd && !gameDecided && order.length > 0
      ? view.players.find((p) => p.id === order[(view.describerIdx + 1) % order.length])
      : undefined
  const turn: { player: TabouPlayerView; mine: boolean; hint?: string } | null = roundEnd
    ? nextDescriber
      ? {
          player: nextDescriber,
          mine: nextDescriber.id === user.id,
          hint: nextDescriber.id === user.id ? t('roundEnd.nextHintMine') : t('roundEnd.nextHint'),
        }
      : null
    : describer
      ? { player: describer, mine: view.isDescriber, hint: roleHint }
      : null

  const leftPlayer = view.players.find((p) => !p.isBot && p.leftAt)
  const hasBar = describing || roundEnd

  const spinner = busy && <Loader2 aria-hidden className="mr-2 h-5 w-5 shrink-0 motion-safe:animate-spin" />

  const statsLine = (
    <span className="inline-flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-semibold">
      <span className="inline-flex items-center gap-1">
        <Check aria-hidden className="h-4 w-4 text-emerald-300" strokeWidth={3} />
        <span className="font-poster text-[24px] leading-none tabular-nums">{view.roundStats.found}</span> {t('roundEnd.found')}
      </span>
      <span className="inline-flex items-center gap-1">
        <SkipForward aria-hidden className="h-4 w-4" />
        <span className="font-poster text-[24px] leading-none tabular-nums">{view.roundStats.passed}</span> {t('roundEnd.passed')}
      </span>
      <span className="inline-flex items-center gap-1">
        <Ban aria-hidden className="h-4 w-4 text-red-300" />
        <span className="font-poster text-[24px] leading-none tabular-nums">{view.roundStats.taboo}</span> {t('roundEnd.taboo')}
      </span>
    </span>
  )

  const barStatus = actionError ? (
    <span className="font-semibold text-red-300">{actionError}</span>
  ) : describing ? (
    statsLine
  ) : null

  const phaseTitle = countdown ? t('countdown.title') : roundEnd ? t('roundEnd.title') : t('phaseDescribingTitle')

  return (
    <>
      <div
        className={cn(
          'flex flex-1 flex-col gap-3 p-3 sm:mx-auto sm:w-full sm:max-w-lg',
          hasBar ? onlineActionBarPadding('tall') : 'pb-6'
        )}
      >
        <PhaseHeader
          round={t('roundLabel', { n: view.round, target: view.targetScore })}
          phase={phaseTitle}
          endsAt={describing ? view.phaseEndsAt : null}
          total={roundTotal}
          dangerMs={shortRound ? 0 : 15_000}
          right={<TutorialReopenButton onClick={tutorial.reopen} className="h-11 w-11" />}
          status={
            <div className="grid grid-cols-2 gap-2">
              {(['A', 'B'] as const).map((team) => (
                <div
                  key={team}
                  className={cn(
                    'flex min-w-0 items-center justify-between gap-2 rounded-2xl border-[2.5px] border-coal px-3 py-1',
                    TEAM_BADGE[team]
                  )}
                >
                  <span className="min-w-0">
                    <span className="block font-poster text-[24px] leading-none">{teamName(team)}</span>
                    {team === myTeam && <span className="block text-sm font-bold leading-tight">{t('yourTeam')}</span>}
                  </span>
                  <span className="font-poster text-[46px] leading-[0.9] tabular-nums [@media(max-height:700px)]:text-[34px]">{view.scores[team]}</span>
                </div>
              ))}
            </div>
          }
        />

        {turn && (
          // Petit écran, et c'est moi qui décris : la carte du mot passe avant le
          // bandeau « À toi », masqué (pas démonté : il porte le signal sonore).
          <div className={cn(describing && turn.mine && '[@media(max-height:700px)]:hidden')}>
            <TurnBanner
              mine={turn.mine}
              name={turn.player.name}
              avatar={<PlayerAvatarGlyph value={iconOf(turn.player)} />}
              hint={turn.hint}
              alertOnMine
            />
          </div>
        )}

        {leftPlayer?.leftAt && (
          <Notice icon={WifiOff}>
            <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
              {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
            </PhaseCountdown>
          </Notice>
        )}

        {/* Cinq secondes au lieu de soixante : sans ce mot, la manche semble sauter. */}
        {describing && shortRound && <Notice>{t('shortRound')}</Notice>}

        {countdown && (
          <div className="flex flex-col items-center gap-3 py-5 text-center">
            <PhaseCountdownLaunch
              endsAt={view.phaseEndsAt}
              className="font-poster text-[140px] leading-[0.8] tabular-nums text-pop"
            />
            <p className="font-poster text-[30px] leading-[0.95]">{t('countdown.hint')}</p>
          </div>
        )}

        {describing &&
          (view.currentWord && (view.isDescriber || isOpponent) ? (
            <motion.div
              key={view.currentWord.word}
              initial={reduceMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <WordCard
                label={view.isDescriber ? t('yourWord') : t('theirWord', { name: describerName })}
                word={view.currentWord.word}
                tabooLabel={view.isDescriber ? t('tabooWords') : t('watchWords')}
                taboo={view.currentWord.taboo}
              />
            </motion.div>
          ) : isTeammate ? (
            <div className="flex flex-col items-center gap-4 rounded-[22px] border-[3px] border-line bg-sheet px-5 py-6 text-center">
              <PlayingCardBack className="h-32 w-24 shrink-0" />
              <p className="text-balance font-poster text-[30px] leading-[0.95]">{t('teammateSecret')}</p>
            </div>
          ) : null)}

        {roundEnd && (
          <>
            {/* Le bouton dit « Voir le résultat » loin de la cible : il faut dire pourquoi. */}
            {gameDecided && !targetReached && <Notice>{t('victory.stopped')}</Notice>}
            <div className="grid grid-cols-3 rounded-[18px] border-[2.5px] border-line bg-sheet px-2 py-3">
              <Stat value={view.roundStats.found} label={t('roundEnd.found')} className="text-emerald-300" />
              <Stat value={view.roundStats.passed} label={t('roundEnd.passed')} />
              <Stat value={view.roundStats.taboo} label={t('roundEnd.taboo')} className="text-red-300" />
            </div>
            {view.lastRoundWord && (
              <WordCard
                compact
                label={t('roundEnd.wordWasLabel')}
                word={view.lastRoundWord.word}
                tabooLabel={t('tabooWords')}
                taboo={view.lastRoundWord.taboo}
              />
            )}
          </>
        )}

        {renderTeams()}
      </div>

      {hasBar && (
        <OnlineActionBar status={barStatus} maxWidthClass="max-w-lg">
          {describing && view.isDescriber ? (
            <Button
              variant="quiet"
              size="gameLg"
              className="w-full"
              disabled={busy}
              aria-busy={busy}
              onClick={() => void sendAction({ action: 'pass' })}
            >
              {spinner}
              {t('passButton')}
            </Button>
          ) : describing && isTeammate ? (
            <Button
              variant="primary"
              size="page"
              className="w-full"
              disabled={busy || !canScore}
              aria-busy={busy}
              onClick={() => void sendAction({ action: 'found' })}
            >
              {spinner}
              {t('foundButton')}
            </Button>
          ) : describing && isOpponent ? (
            <Button
              variant="primary"
              size="page"
              className="w-full"
              disabled={busy}
              aria-busy={busy}
              onClick={() => void sendAction({ action: 'taboo-called' })}
            >
              {spinner}
              {t('tabooButton')}
            </Button>
          ) : roundEnd ? (
            <Button
              variant="primary"
              size="gameLg"
              className="w-full whitespace-normal"
              disabled={busy}
              aria-busy={busy}
              onClick={() => void sendAction({ action: 'continue' })}
            >
              {spinner}
              {/* Libellé nominatif : n'importe qui peut lancer, et le chrono du
                  prochain décrivant part aussitôt (pas de compte à rebours). */}
              <span className="min-w-0 break-words">
                {gameDecided
                  ? t('roundEnd.seeResult')
                  : nextDescriber
                    ? nextDescriber.id === user.id
                      ? t('roundEnd.startMyRound')
                      : t('roundEnd.startNextRound')
                    : t('roundEnd.continue')}
              </span>
            </Button>
          ) : null}
        </OnlineActionBar>
      )}

      <AnimatePresence>
        {tutorial.open && <GameTutorialModal gameId="tabou" onClose={tutorial.close} />}
      </AnimatePresence>
    </>
  )
}
