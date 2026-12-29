"use client"

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useFormatter, useLocale, useTranslations } from 'next-intl'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { Bot, KeyRound, Loader2, Skull, WifiOff } from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { GameOnlineLobby } from './GameOnlineLobby'
import { OnlineEndScreen } from './OnlineEndScreen'
import { OnlineActionBar, onlineActionBarPadding } from './OnlineActionBar'
import { PhaseCountdown } from './PhaseCountdown'
import { PhaseCountdownLaunch } from './PhaseCountdownLaunch'
import { PhaseHeader } from './PhaseHeader'
import { TurnBanner } from '@/components/game/TurnBanner'
import { ConfirmActionDialog } from '@/components/game/ConfirmActionDialog'
import { EndHeading } from '@/components/game/EndScores'
import { Button } from '@/components/ui/button'
import { Input, pageField } from '@/components/ui/input'
import { Notice } from '@/components/ui/Notice'
import { sided } from '@/lib/corner/end-stage'
import { cn } from '@/lib/utils'
import {
  MC_CLUE_MAX_LEN,
  MC_CLUE_MS,
  MC_GUESS_MS,
  mcClueOnGrid,
  type MCClientView,
  type MCTeam,
  type MCTileView,
} from '@/lib/mots-codes/engine'
import { mcTileStyle } from '@/lib/mots-codes/tile-text'
import { botTickDelayMs } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { useAdvanceTick, useBotReferee } from '@/hooks/useBotReferee'
import { useGameAction } from '@/hooks/useGameAction'
import { GameTutorialModal, TutorialReopenButton, useGameTutorial } from './GameTutorialModal'
import { OnlinePlayerName, useMemberCosmetics } from './OnlinePlayerTag'
import { XpGainBanner } from './XpGainBanner'
import { PlayingCardBack } from '@/components/ui/PlayingCard'

/**
 * MOTS CODÉS en ligne (serveur-autoritaire). Vue déjà filtrée : seuls les
 * maîtres-mots reçoivent la solution ; les autres ne voient que les tuiles
 * révélées. L'indice se donne À VOIX HAUTE au vocal, le champ le fige pour
 * l'arbitrage (mot + nombre affichés à tous).
 */

function parseView(json: string | null | undefined): MCClientView | null {
  if (!json) return null
  try {
    const v = JSON.parse(json) as MCClientView
    return Array.isArray(v.players) && typeof v.phase === 'string' ? v : null
  } catch {
    return null
  }
}

/**
 * Chaque équipe a une FORME en plus de sa couleur : l'or et le rouge se
 * confondent pour un daltonien, et le même ◆ servait aux deux équipes.
 * U+FE0E : le cœur reste un glyphe de texte (à la couleur de l'équipe) au
 * lieu de virer à l'emoji rouge sur certains téléphones.
 */
const TEAM_GLYPH: Record<MCTeam, string> = { gold: '◆', red: '♥︎' }
const TEAM_BADGE: Record<MCTeam, string> = {
  gold: 'bg-gold text-coal',
  red: 'bg-suit-red text-cream',
}

const otherTeamOf = (team: MCTeam): MCTeam => (team === 'gold' ? 'red' : 'gold')

/** Padding du flux sous la barre de l'indice : ligne d'état, champ h-[58px], bouton h-14. */
const CLUE_BAR_PADDING = 'pb-[calc(13rem+env(safe-area-inset-bottom,0px))]'

type TileLike = Pick<MCTileView, 'kind' | 'revealed'>

/**
 * Habillage d'une tuile, en aplats.
 * - CLÉ du maître-mot (couleur connue, pas encore révélée) : aplat plein cerné
 *   d'encre, comme la carte-clé du vrai jeu.
 * - RÉVÉLÉE, sur un écran qui voit aussi la clé (`attenuee`) : teinte pâle,
 *   cadre en pointillé et mot barré, pour ne jamais la confondre avec la clé.
 *   Chez les devineurs, l'aplat reste plein : c'est tout ce qu'ils savent.
 * - Inconnue : carton.
 */
function tileFace(tile: TileLike, attenuee: boolean): string {
  const done = tile.revealed && attenuee
  switch (tile.kind) {
    case 'gold':
      return done ? 'border-dashed border-coal bg-gold/[0.35] text-ink' : 'border-coal bg-gold text-coal'
    case 'red':
      return done ? 'border-dashed border-coal bg-suit-red/[0.2] text-ink' : 'border-coal bg-suit-red text-cream'
    case 'neutral':
      return tile.revealed ? 'border-dashed border-line/40 bg-paper text-ink/75' : 'border-coal bg-carton text-coal'
    case 'assassin':
      return 'border-coal bg-coal text-cream'
    default:
      return 'border-coal bg-carton text-coal'
  }
}

/** La pastille d'une équipe : sa couleur ET sa forme. */
function TeamDot({ team, className }: { team: MCTeam; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('grid shrink-0 place-items-center rounded-full border-2 border-coal leading-none', TEAM_BADGE[team], className)}
    >
      {TEAM_GLYPH[team]}
    </span>
  )
}

/**
 * Marque de coin (◆ Or, ♥ Rouge, crâne de l'assassin) : la forme double la
 * couleur. Elle prend l'encre de la tuile : sur une tuile révélée (aplat
 * atténué), l'or du ◆ ne se détachait qu'à 2,8:1, alors que c'est justement
 * la forme qui distingue l'or du rouge pour un daltonien.
 */
function TileMark({ tile }: { tile: TileLike }) {
  if (tile.kind === 'assassin') {
    return <Skull aria-hidden className="pointer-events-none absolute left-0.5 top-0.5 h-3 w-3" />
  }
  if (tile.kind !== 'gold' && tile.kind !== 'red') return null
  return (
    <span aria-hidden className="pointer-events-none absolute left-1 top-0.5 text-sm leading-none">
      {TEAM_GLYPH[tile.kind]}
    </span>
  )
}

/** L'assassin retourné : un dos de carte à l'encre, marqué du crâne. */
function AssassinTile({ label }: { label: string }) {
  return (
    <div className="relative aspect-[5/4]">
      <PlayingCardBack className="h-full w-full rounded-lg bg-coal" />
      <Skull aria-hidden className="absolute inset-0 m-auto h-8 w-8 rounded-full bg-coal p-1 text-cream" />
      <span className="sr-only">{label}</span>
    </div>
  )
}

/** Bandeau « Ton équipe : Or », clé en plus pour le maître-mot. */
function TeamBadge({ team, label, masterLabel }: { team: MCTeam; label: string; masterLabel?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-2xl border-[2.5px] border-coal px-5 pb-1.5 pt-2 font-poster text-[34px] leading-none',
        TEAM_BADGE[team]
      )}
    >
      <span aria-hidden>{TEAM_GLYPH[team]}</span>
      {label}
      {masterLabel && (
        <>
          <KeyRound aria-hidden className="h-6 w-6" strokeWidth={2.6} />
          <span className="sr-only">{masterLabel}</span>
        </>
      )}
    </span>
  )
}

export function MotsCodesOnline() {
  const { user } = useAuth()
  const { room, voteRematch, leaveRoom } = useOnlineRoom()
  const t = useTranslations('games.mots-codes.game')
  const tc = useTranslations('common')
  const tl = useTranslations('onlineLobby.seat')
  const locale = useLocale()
  const format = useFormatter()
  const { busy, actionError, sendAction } = useGameAction(room?.id)
  const reduceMotion = useReducedMotion()
  const [clueWord, setClueWord] = useState('')
  const [clueCount, setClueCount] = useState(2)
  // Tuile désignée, attachée à SA phase : une sélection ne ressurgit pas au
  // tour suivant de l'équipe, même si la tuile n'a pas été jouée.
  const [pick, setPick] = useState<{ phaseKey: string; tile: number } | null>(null)
  const [sendingTile, setSendingTile] = useState<number | null>(null)
  // « Passer la main ? » demandé pendant CETTE phase : le dialogue se referme
  // seul si la main passe entre-temps (erreur d'un coéquipier, temps écoulé),
  // au lieu de rester ouvert sur une question périmée.
  const [passAskKey, setPassAskKey] = useState<string | null>(null)

  const inGame = room?.gameId === 'mots-codes' && room.status === 'playing'
  const view = useMemo(() => (inGame ? parseView(room?.gameStateJson) : null), [inGame, room?.gameStateJson])
  const tutorial = useGameTutorial('mots-codes', inGame)
  const cosmetics = useMemberCosmetics(room)
  const currentPhaseKey = view?.phaseKey

  // Tick « advance » à l'échéance, arbitré par rang (cf. useAdvanceTick).
  useAdvanceTick({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    advance:
      view && view.phaseEndsAt !== null ? { phaseKey: view.phaseKey, dueAt: view.phaseEndsAt } : null,
  })

  // Ticks bots (maître-mot devenu bot, équipe muette) + remplacement, avec
  // secours par rang (cf. useBotReferee).
  const clueMaster =
    view?.phase === 'clue'
      ? view.players.find((p) => p.team === view.activeTeam && p.isSpymaster)
      : undefined
  const activeGuessers =
    view?.phase === 'guess'
      ? view.players.filter((p) => p.team === view.activeTeam && !p.isSpymaster && !p.leftAt)
      : null
  const masterIsBot = Boolean(clueMaster?.isBot)
  const guessersAllBots = activeGuessers !== null && activeGuessers.every((p) => p.isBot)
  useBotReferee({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    botTick:
      masterIsBot || guessersAllBots
        ? {
            body: { action: 'bot' },
            delayMs: botTickDelayMs(masterIsBot ? clueMaster?.name : activeGuessers?.[0]?.name),
          }
        : null,
    replaceLeft: Boolean(view?.players.some((p) => !p.isBot && p.leftAt)),
  })

  // Champ vidé à chaque nouvelle phase seulement : un départ ou un retour de
  // joueur (nouvelle version d'état) n'efface plus l'indice en cours de frappe.
  useEffect(() => {
    setClueWord('')
  }, [currentPhaseKey])

  if (!inGame) {
    return <GameOnlineLobby gameId="mots-codes" />
  }

  if (!view || !user || !room) {
    return (
      <div role="status" className="flex flex-1 items-center justify-center p-6 text-ink/80">
        <Loader2 aria-hidden className="h-8 w-8 animate-spin text-pop" />
        <span className="sr-only">{tc('loading')}</span>
      </div>
    )
  }

  const me = view.players.find((p) => p.id === user.id)
  const finished = view.phase === 'finished'
  const activeMaster = view.players.find((p) => p.team === view.activeTeam && p.isSpymaster)
  const myMaster = me ? view.players.find((p) => p.team === me.team && p.isSpymaster) : undefined
  const iAmActiveMaster = view.phase === 'clue' && activeMaster?.id === user.id
  const iCanGuess = Boolean(
    view.phase === 'guess' && me && me.team === view.activeTeam && !me.isSpymaster && !me.leftAt
  )

  const totalPhaseMs = view.phase === 'clue' ? MC_CLUE_MS : MC_GUESS_MS
  const teamName = (team: MCTeam) => (team === 'gold' ? t('teamGold') : t('teamRed'))
  const tileSrLabel = (tile: TileLike) => {
    if (!tile.kind) return null
    const kind =
      tile.kind === 'neutral' ? t('tileNeutral') : tile.kind === 'assassin' ? t('tileAssassin') : teamName(tile.kind)
    return tile.revealed ? `${kind}, ${t('tileRevealed')}` : kind
  }

  // ── Écran de fin ─────────────────────────────────────────────────────────
  if (finished) {
    const won = me && view.winnerTeam === me.team
    return (
      <OnlineEndScreen
        confetti={Boolean(won)}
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
            className="flex flex-col items-center gap-3"
          >
            <EndHeading
              title={view.winnerTeam ? t('victory.teamWins', { team: teamName(view.winnerTeam) }) : t('victory.tie')}
            >
              {view.loseReason === 'assassin' && (
                <p className="flex items-center justify-center gap-1.5 text-red-300">
                  <Skull aria-hidden className="h-5 w-5 shrink-0" />
                  {t('victory.assassin')}
                </p>
              )}
            </EndHeading>
            {me && <TeamBadge team={me.team} label={t('yourTeam', { team: teamName(me.team) })} />}
          </motion.div>
        }
        ranking={
          // Grille résolue : la clé en aplat, les tuiles jouées pâlies et barrées.
          <div className="grid w-full max-w-sm grid-cols-5 gap-1">
            {view.tiles.map((tile, i) =>
              tile.kind === 'assassin' ? (
                <AssassinTile key={i} label={`${tile.word}, ${t('tileAssassin')}`} />
              ) : (
                <div
                  key={i}
                  className={cn(
                    'relative flex aspect-[5/4] items-center justify-center rounded-lg border-2 text-center font-poster uppercase hyphens-auto [overflow-wrap:anywhere]',
                    'leading-[0.95]',
                    tileFace(tile, true)
                  )}
                  style={mcTileStyle(tile.word)}
                >
                  <TileMark tile={tile} />
                  <span className={cn('min-w-0', tile.revealed && 'line-through decoration-2')}>{tile.word}</span>
                  <span className="sr-only">{`, ${tileSrLabel(tile) ?? ''}`}</span>
                </div>
              )
            )}
          </div>
        }
        xp={<XpGainBanner won={Boolean(won)} playerIds={view.players.map((p) => p.id)} className="w-full max-w-sm" />}
      />
    )
  }

  // ── Compte à rebours ─────────────────────────────────────────────────────
  if (view.phase === 'countdown') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-5 p-6 text-center text-ink">
        <p className="text-balance font-poster text-[30px] leading-[0.95]">{t('countdown.title')}</p>
        <PhaseCountdownLaunch
          endsAt={view.phaseEndsAt}
          className="font-poster text-[140px] leading-[0.8] tabular-nums text-pop"
        />
        {me && (
          <TeamBadge
            team={me.team}
            label={t('yourTeam', { team: teamName(me.team) })}
            masterLabel={me.isSpymaster ? t('roleMaster') : undefined}
          />
        )}
        <p className="max-w-xs text-pretty text-base font-semibold leading-snug">
          {me?.isSpymaster ? t('countdown.hintMaster') : t('countdown.hintGuesser')}
        </p>
      </div>
    )
  }

  // ── Partie en cours ──────────────────────────────────────────────────────
  const leftPlayer = view.players.find((p) => !p.isBot && p.leftAt)
  const myTurn = view.phase === 'clue' ? iAmActiveMaster : iCanGuess

  // Tuile désignée (désigner puis valider) : valable pour cette phase, et
  // tant que personne ne l'a révélée entre-temps.
  const pickTile =
    iCanGuess && pick && pick.phaseKey === view.phaseKey && !view.tiles[pick.tile]?.revealed ? pick.tile : null
  // En capitales, comme sur la tuile (CSS `uppercase`) : le joueur relit dans
  // le bouton exactement le mot qu'il a désigné.
  const pickWord = pickTile !== null ? view.tiles[pickTile].word.toLocaleUpperCase(locale) : null

  const clueTrimmed = clueWord.trim()
  const clueHasSpace = /\s/.test(clueTrimmed)
  const clueIsOnGrid = clueTrimmed.length > 0 && !clueHasSpace && mcClueOnGrid(view.tiles, clueTrimmed)
  const clueOk = clueTrimmed.length > 0 && clueTrimmed.length <= MC_CLUE_MAX_LEN && !clueHasSpace && !clueIsOnGrid

  // Qui a la main, nommément : le Maître-mot à l'indice, ses devineurs ensuite
  // (« Au tour de Chloé et Damien ») plutôt qu'un « En attente des autres
  // joueurs » qui ne dit pas quelle équipe joue.
  const turnName =
    view.phase === 'clue'
      ? activeMaster?.name
      : activeGuessers && activeGuessers.length > 0
        ? format.list(activeGuessers.map((p) => p.name), { type: 'conjunction' })
        : undefined
  let turnHint: ReactNode
  if (view.phase === 'clue') {
    turnHint = iAmActiveMaster
      ? t('cluePrompt')
      : !me
        ? undefined
        : me.team === view.activeTeam
          ? t('turn.clueTeam')
          : t('turn.clueOther', { team: teamName(view.activeTeam) })
  } else {
    // À moi : la barre du bas dit déjà quoi faire, et la grille a besoin de la place.
    turnHint = iCanGuess
      ? undefined
      : me?.isSpymaster && me.team === view.activeTeam
        ? t('turn.guessMaster')
        : t('waitingGuess', { team: teamName(view.activeTeam) })
  }

  const errorLine = actionError ? <span className="font-semibold text-red-300">{actionError}</span> : null
  const clueLength = view.clue ? Array.from(view.clue.word).length : 0
  const showClueBar = iAmActiveMaster
  const showGuessBar = iCanGuess

  const submitClue = async () => {
    if (!clueOk || busy) return
    await sendAction({ action: 'clue', word: clueTrimmed, count: clueCount })
  }

  const confirmGuess = async () => {
    if (pickTile === null || busy) return
    setSendingTile(pickTile)
    const res = await sendAction({ action: 'guess', tile: pickTile })
    setSendingTile(null)
    if (res?.ok) setPick(null)
  }

  // Passer la main clôt le tour de l'équipe : un toucher égaré à côté de
  // « Révéler » ne doit pas le décider seul.
  const passOpen = iCanGuess && passAskKey === view.phaseKey

  return (
    <>
    <div
      className={cn(
        'flex flex-1 flex-col gap-3 p-3 sm:mx-auto sm:w-full sm:max-w-lg',
        showClueBar ? CLUE_BAR_PADDING : showGuessBar ? onlineActionBarPadding('tall') : 'pb-6'
      )}
    >
      <PhaseHeader
        phase={
          view.phase === 'clue'
            ? t('phaseClue', { team: teamName(view.activeTeam) })
            : t('phaseGuess', { team: teamName(view.activeTeam) })
        }
        endsAt={view.phaseEndsAt}
        total={totalPhaseMs}
        dangerMs={15_000}
        timerColorClassName={view.activeTeam === 'gold' ? 'bg-gold' : 'bg-suit-red'}
        right={<TutorialReopenButton onClick={tutorial.reopen} className="h-11 w-11" />}
        status={
          // Les deux camps : combien il leur reste, et lequel est le mien.
          <div className="grid grid-cols-2 gap-2">
            {(['gold', 'red'] as const).map((team) => (
              <div
                key={team}
                className={cn(
                  'flex min-w-0 items-center justify-between gap-2 rounded-2xl border-[2.5px] border-coal px-3 py-1',
                  TEAM_BADGE[team]
                )}
              >
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 font-poster text-[26px] leading-none">
                    <span aria-hidden>{TEAM_GLYPH[team]}</span>
                    {teamName(team)}
                  </span>
                  {me?.team === team && (
                    <span className="flex items-center gap-1 text-sm font-bold leading-tight">
                      {t('myTeam')}
                      {me.isSpymaster && (
                        <>
                          <KeyRound aria-hidden className="h-4 w-4 shrink-0" />
                          <span className="sr-only">{t('roleMaster')}</span>
                        </>
                      )}
                    </span>
                  )}
                </span>
                <span className="font-poster text-[46px] leading-[0.9] tabular-nums [@media(max-height:700px)]:text-[34px]">
                  {view.remaining[team]}
                  <span className="sr-only"> {t('tvRemaining')}</span>
                </span>
              </div>
            ))}
          </div>
        }
      />

      <TurnBanner
        mine={myTurn}
        name={turnName}
        avatar={<TeamDot team={view.activeTeam} className="h-9 w-9 text-lg" />}
        hint={turnHint}
        alertOnMine
      />

      {/* Coup refusé hors barre d'action (la barre l'affiche elle-même) — 3 s */}
      {actionError && !showClueBar && !showGuessBar && (
        <Notice tone="error" role="alert">
          {actionError}
        </Notice>
      )}
      {leftPlayer?.leftAt && (
        <Notice icon={WifiOff}>
          <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
            {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
          </PhaseCountdown>
        </Notice>
      )}

      {/* Indice courant : le mot, et son nombre en énorme. */}
      {view.phase === 'guess' && view.clue && (
        <div className="flex items-center gap-4 rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-1.5">
          <div className="min-w-0 flex-1">
            <p>
              <span className="sr-only">{t('clueLabel')} </span>
              <span
                className={cn(
                  'block break-words font-poster uppercase [overflow-wrap:anywhere]',
                  clueLength <= 8 ? 'text-[42px]' : clueLength <= 12 ? 'text-[34px]' : 'text-[28px]',
                  'leading-none'
                )}
              >
                {view.clue.word}
              </span>
            </p>
            <p className="text-[15px] font-semibold leading-snug">{t('guessesLeft', { count: view.guessesLeft })}</p>
          </div>
          <p className="shrink-0 font-poster text-[66px] leading-[0.8] tabular-nums text-pop [@media(max-height:700px)]:text-[48px]">{view.clue.count}</p>
        </div>
      )}

      {/* Grille 5×5 : c'est l'écran. Le mot est aussi grand que sa longueur le
          permet (jamais sous 14 px) ; les très longs sont coupés par la césure
          au lieu de déborder. */}
      <div className="-mx-1.5 grid grid-cols-5 gap-1">
        {view.tiles.map((tile, i) => {
          if (tile.kind === 'assassin' && tile.revealed) {
            return (
              <AssassinTile key={i} label={`${tile.word}, ${t('tileAssassin')}`} />
            )
          }
          // `playable` porte l'aspect (relief), `clickable` le geste : pendant
          // un envoi, la grille reste en relief au lieu de clignoter.
          const playable = iCanGuess && !tile.revealed
          const clickable = playable && !busy
          const selected = pickTile === i
          const pending = sendingTile === i
          // Devineur qui attend son tour : la grille s'efface, et s'allume
          // quand c'est à lui. La clé du maître-mot, elle, reste vive.
          const dimmed = !view.iSeeSolution && !iCanGuess && !tile.revealed
          const sr = tileSrLabel(tile)
          return (
            <button
              key={i}
              type="button"
              onClick={() => {
                if (!clickable) return
                setPick(selected ? null : { phaseKey: view.phaseKey, tile: i })
              }}
              disabled={!clickable}
              aria-pressed={playable ? selected : undefined}
              className={cn(
                'relative flex aspect-[5/4] items-center justify-center rounded-lg border-2 text-center font-poster uppercase transition-transform hyphens-auto [overflow-wrap:anywhere] motion-reduce:transition-none',
                'leading-[0.95]',
                tileFace(tile, view.iSeeSolution),
                clickable && 'hover:-translate-y-0.5 active:scale-95',
                dimmed && 'opacity-70',
                (selected || pending) &&
                  'z-10 -translate-y-1 outline outline-[3px] outline-offset-1 outline-coal'
              )}
              style={mcTileStyle(tile.word, true)}
            >
              <TileMark tile={tile} />
              <span className={cn('min-w-0', tile.revealed && 'line-through decoration-2')}>{tile.word}</span>
              {sr && <span className="sr-only">{`, ${sr}`}</span>}
              {pending && (
                <Loader2 aria-hidden className="absolute right-0.5 top-0.5 h-3.5 w-3.5 animate-spin text-coal" />
              )}
            </button>
          )
        })}
      </div>

      {/* Clé du maître-mot : rôle sur sa propre ligne, légende juste pour SON équipe. */}
      {view.iSeeSolution && me && (
        <section className="rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
          <p className="flex items-start gap-2 text-[15px] font-semibold leading-snug">
            <KeyRound aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-pop" />
            {t('youAreMaster')}
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[15px] font-semibold leading-tight">
            {(
              [
                { tile: { kind: me.team, revealed: false }, label: t('legend.mine', { team: teamName(me.team) }) },
                {
                  tile: { kind: otherTeamOf(me.team), revealed: false },
                  label: t('legend.theirs', { team: teamName(otherTeamOf(me.team)) }),
                },
                { tile: { kind: 'neutral', revealed: false }, label: t('legend.neutral') },
                { tile: { kind: 'assassin', revealed: false }, label: t('legend.assassin') },
              ] satisfies { tile: TileLike; label: string }[]
            ).map(({ tile, label }) => (
              <li key={tile.kind} className="flex min-w-0 items-center gap-2">
                <span aria-hidden className={cn('relative h-7 w-9 shrink-0 rounded-md border-[2.5px]', tileFace(tile, true))}>
                  <TileMark tile={tile} />
                </span>
                <span className="min-w-0">{label}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Joueurs, rangés par équipe */}
      <section className="rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-2">
        {me && !me.isSpymaster && myMaster && (
          <p className="flex items-center gap-2 py-1.5 text-[15px] font-semibold">
            <KeyRound aria-hidden className="h-4 w-4 shrink-0 text-pop" />
            {t('masterIs', { name: myMaster.name })}
          </p>
        )}
        {(['gold', 'red'] as const).map((team) => (
          <div key={team} className="border-t-2 border-dashed border-line/40 py-2.5 first:border-t-0">
            <p className="mb-2 flex items-center gap-2 font-poster text-[24px] leading-none">
              <TeamDot team={team} className="h-7 w-7 text-sm" />
              {teamName(team)}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {view.players
                .filter((p) => p.team === team)
                .map((p) => {
                  const isMe = p.id === user.id
                  return (
                    <span
                      key={p.id}
                      className={cn(
                        'inline-flex min-w-0 max-w-full items-center gap-1 rounded-full border-2 border-line px-3 py-1 text-[15px] font-semibold',
                        isMe ? 'bg-[#fee1a0]' : 'bg-sheet',
                        p.leftAt && 'opacity-60'
                      )}
                    >
                      {p.isSpymaster && (
                        <>
                          <KeyRound aria-hidden className="h-4 w-4 shrink-0" />
                          <span className="sr-only">{t('roleMaster')}</span>
                        </>
                      )}
                      {p.isBot && (
                        <>
                          <Bot aria-hidden className="h-4 w-4 shrink-0" />
                          <span className="sr-only">{tl('bot')}</span>
                        </>
                      )}
                      {p.leftAt && <WifiOff aria-hidden className="h-4 w-4 shrink-0" />}
                      <OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} className="truncate" />
                      {isMe && <span className="shrink-0 font-normal">{t('you')}</span>}
                    </span>
                  )
                })}
            </div>
          </div>
        ))}
      </section>
    </div>

    {/* L'indice : champ et nombre au-dessus du bouton d'envoi, sous le pouce
        (et au-dessus du clavier quand il s'ouvre). */}
    {showClueBar && (
      <OnlineActionBar
        maxWidthClass="max-w-lg"
        status={
          errorLine ??
          (clueHasSpace ? (
            <span className="font-semibold text-red-300">{t('clueOneWord')}</span>
          ) : clueIsOnGrid ? (
            <span className="font-semibold text-red-300">{t('clueOnGrid')}</span>
          ) : (
            t('clueHint')
          ))
        }
      >
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void submitClue()
          }}
        >
          <div className="flex gap-2">
            <Input
              value={clueWord}
              onChange={(e) => setClueWord(e.target.value)}
              maxLength={MC_CLUE_MAX_LEN}
              placeholder={t('cluePlaceholder')}
              aria-label={t('cluePlaceholder')}
              aria-invalid={clueHasSpace || clueIsOnGrid}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="send"
              className={cn(pageField, 'min-w-0 flex-1')}
            />
            <select
              value={clueCount}
              onChange={(e) => setClueCount(Number(e.target.value))}
              aria-label={t('clueCountAria')}
              className="h-[58px] w-[5rem] shrink-0 rounded-2xl border-[2.5px] border-line bg-sheet px-3 font-poster text-[30px] leading-none text-ink"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <option key={n} value={n} className="bg-sheet text-ink">{n}</option>
              ))}
            </select>
          </div>
          <Button
            type="submit"
            variant="primary"
            size="gameLg"
            className="w-full min-w-0"
            disabled={busy || !clueOk}
          >
            {busy && <Loader2 aria-hidden className="mr-2 h-5 w-5 shrink-0 animate-spin" />}
            <span className="truncate">
              {clueOk
                ? t('clueSendWith', { word: clueTrimmed.toLocaleUpperCase(locale), count: clueCount })
                : t('clueSend')}
            </span>
          </Button>
        </form>
      </OnlineActionBar>
    )}

    {/* Deviner : désigner une tuile, PUIS la révéler — un toucher égaré
        pendant le débat ne retourne plus l'assassin. */}
    {showGuessBar && (
      <OnlineActionBar maxWidthClass="max-w-lg" status={errorLine ?? (pickTile !== null ? t('pickConfirm') : null)}>
        <div className="flex gap-2">
          {pickTile !== null ? (
            <Button
              variant="quiet"
              size="gameLg"
              className="w-2/5 shrink-0 whitespace-normal px-2"
              disabled={busy}
              onClick={() => setPick(null)}
            >
              {tc('cancel')}
            </Button>
          ) : (
            <Button
              variant="quiet"
              size="gameLg"
              className="w-2/5 shrink-0 whitespace-normal px-2"
              disabled={busy}
              onClick={() => setPassAskKey(view.phaseKey)}
            >
              {t('pass')}
            </Button>
          )}
          <Button
            variant="primary"
            size="gameLg"
            className="min-w-0 flex-1 whitespace-normal px-3"
            disabled={pickTile === null || busy}
            onClick={() => void confirmGuess()}
          >
            {sendingTile !== null && <Loader2 aria-hidden className="mr-2 h-5 w-5 shrink-0 animate-spin" />}
            <span className="min-w-0 break-words">
              {pickWord !== null ? t('reveal', { word: pickWord }) : t('pickTile')}
            </span>
          </Button>
        </div>
      </OnlineActionBar>
    )}

    <ConfirmActionDialog
      open={passOpen}
      onOpenChange={(open) => {
        if (!open) setPassAskKey(null)
      }}
      onConfirm={() => void sendAction({ action: 'pass' })}
      title={t('passConfirm.title')}
      description={t('passConfirm.description', { team: teamName(otherTeamOf(view.activeTeam)) })}
      confirmLabel={t('pass')}
      tone="primary"
    />
    <AnimatePresence>
      {tutorial.open && <GameTutorialModal gameId="mots-codes" onClose={tutorial.close} />}
    </AnimatePresence>
    </>
  )
}
