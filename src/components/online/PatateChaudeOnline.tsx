"use client"

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import { Loader2, Moon, Volume2, VolumeX, WifiOff } from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { useAdvanceTick } from '@/hooks/useBotReferee'
import { useGameAction } from '@/hooks/useGameAction'
import { useGameSounds } from '@/hooks/useGameSounds'
import { useConfirmAction } from '@/components/game/ConfirmActionDialog'
import { TurnBanner } from '@/components/game/TurnBanner'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { CoasterDisc } from '@/components/pawns/PawnCoaster'
import { Button } from '@/components/ui/button'
import { Input, pageField } from '@/components/ui/input'
import { Notice } from '@/components/ui/Notice'
import { PlayingCard } from '@/components/ui/PlayingCard'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { listed } from '@/lib/corner/end-stage'
import { botAvatarFromName } from '@/lib/online/bot-personas'
import { isSoundMuted, playGameSound } from '@/lib/sound/game-sounds'
import { cn } from '@/lib/utils'
import {
  PC_EXPLOSION_POINTS,
  PC_EXPLOSION_SIPS,
  PC_FUSE_RANGES_S,
  PC_PENALTY_POINTS,
  PC_PENALTY_SIPS,
  PC_UNLIMITED_ROUNDS,
  PC_WORD_MAX_LENGTH,
  isLastRound,
  pcTally,
  ranking,
  type PcChallenge,
  type PcRankingEntry,
} from '@/lib/patate-chaude/engine'
import {
  isPcSetAside,
  isPcTableTooSmall,
  pcEndStandings,
  type PcClientView,
  type PcEndRow,
  type PcOnlinePlayer,
} from '@/lib/patate-chaude/online-shared'
import { BombArt, BoomBurst } from '@/app/[locale]/games/patate-chaude/components/bomb'
import { useFuseTicker } from '@/app/[locale]/games/patate-chaude/components/fuse-ticker'
import { GameOnlineLobby } from './GameOnlineLobby'
import { OnlineActionBar, onlineActionBarPadding } from './OnlineActionBar'
import { OnlineEndScreen } from './OnlineEndScreen'
import { PhaseCountdown } from './PhaseCountdown'
import { PhaseCountdownLaunch } from './PhaseCountdownLaunch'
import { PhaseHeader } from './PhaseHeader'
import { XpGainBanner } from './XpGainBanner'
import { GameTutorialModal, TutorialReopenButton, useGameTutorial } from './GameTutorialModal'
import { OnlinePlayerName, useMemberCosmetics, type MemberCosmetics } from './OnlinePlayerTag'

/**
 * PATATE CHAUDE en ligne (serveur-autoritaire). Chacun joue sur son téléphone : le porteur tape
 * un mot et l'envoie, la bombe file chez le suivant. La mèche est secrète, même pour ce
 * composant : le BOUM arrive par le serveur (tick de service), jamais d'un minuteur local. Le
 * tic-tac accélère sur l'allumage public et la borne haute de la plage ; il ne sonne que chez le
 * porteur (des téléphones voisins désaccordés feraient un vacarme), la bombe bat chez tous.
 *
 * Gorgées ou points de pénalité : chaque téléphone affiche selon SA propre ambiance, à partir
 * des compteurs neutres de l'état (explosions, pénalités).
 *
 * Contester : tout joueur actif sauf l'auteur du mot et le porteur (qui gagnerait à le rayer),
 * dès que la table compte assez de votants (`contestThreshold` non nul). Terminer : tout joueur
 * actif, après confirmation. Mis de côté pour inactivité : « Je suis là » le remet en jeu.
 */

function parseView(json: string | null | undefined): PcClientView | null {
  if (!json) return null
  try {
    const v = JSON.parse(json) as PcClientView
    return Array.isArray(v.players) && typeof v.phase === 'string' && v.game && Array.isArray(v.game.words)
      ? v
      : null
  } catch {
    return null
  }
}
const BOOM_VIBRATION_MS = [220, 90, 420]

// leading-* APRÈS la taille : dans cn(), tailwind-merge efface un interlignage posé avant un text-<taille>.
// Les corps du jeu local, à la même lettre d'affiche.
const CHALLENGE_VALUE_CLASS: Record<PcChallenge['kind'], string> = {
  theme: 'text-balance text-[40px] leading-[0.95] sm:text-[52px] [@media(max-height:700px)]:text-[30px]',
  letter: 'text-[96px] leading-[0.9] sm:text-[120px] [@media(max-height:700px)]:text-[64px]',
  syllable: 'text-[80px] leading-[0.95] sm:text-[104px] [@media(max-height:700px)]:text-[56px]',
}

const CHIP = 'rounded-full border-2 border-coal bg-carton px-3 py-1 text-coal'
const PILL = 'rounded-full border-2 border-line bg-sheet px-3 py-1 text-[15px] font-semibold tabular-nums'

/** Le joueur sur son sous-verre ; la taille du texte est celle de son icône. */
function Coaster({ icon, className }: { icon: string; className?: string }) {
  return (
    <span aria-hidden className={cn('relative grid shrink-0 select-none place-items-center leading-none', className)}>
      <CoasterDisc color="#fcbb28" className="absolute inset-0 h-full w-full" />
      <span className="relative">
        <PlayerAvatarGlyph value={icon} />
      </span>
    </span>
  )
}

type Ambiance = { soft: boolean }

export function PatateChaudeOnline() {
  const { user } = useAuth()
  const { room, voteRematch, leaveRoom } = useOnlineRoom()
  const t = useTranslations('games.patate-chaude')
  const tc = useTranslations('common')
  const format = useFormatter()
  const reduceMotion = useReducedMotion()
  const { mode: ambianceMode } = useAmbianceMode()
  const soft = ambianceMode === 'soft'
  const { busy, actionError, sendAction: postAction } = useGameAction(room?.id)
  const [confirmDialog, confirm] = useConfirmAction()
  const { muted, toggleMuted } = useGameSounds()
  const [word, setWord] = useState('')
  const [liveText, setLiveText] = useState('')
  const bombRef = useRef<HTMLDivElement>(null)
  const previousRef = useRef<PcClientView | null>(null)
  /** Mèche (phaseKey) pour laquelle le serveur sait déjà que ce porteur joue malgré un mot refusé. */
  const attemptKeyRef = useRef<string | null>(null)

  const inGame = room?.gameId === 'patate-chaude' && room.status === 'playing'
  const tutorial = useGameTutorial('patate-chaude', inGame)
  const cosmetics = useMemberCosmetics(room)
  const view = useMemo(() => (inGame ? parseView(room?.gameStateJson) : null), [inGame, room?.gameStateJson])
  const live = Boolean(view && user && room && view.phase !== 'finished')
  const burning = view?.phase === 'burning'
  const isHolder = Boolean(burning && user && view?.game.holder === user.id)

  // Échéances PUBLIQUES (compte à rebours, écran du BOUM) : arbitrées par rang. La mèche, elle,
  // n'a pas d'échéance visible : seul le serveur la fait exploser.
  useAdvanceTick({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: live,
    advance:
      view && !burning && view.phaseEndsAt !== null ? { phaseKey: view.phaseKey, dueAt: view.phaseEndsAt } : null,
  })

  const holderRef = useRef(false)
  holderRef.current = isHolder
  useFuseTicker({
    active: Boolean(burning) && !room?.pause,
    roundStartedAt: burning ? (view?.game.roundStartedAt ?? null) : null,
    maxFuseMs: view?.maxFuseMs ?? 0,
    onTick: () => {
      if (holderRef.current) playGameSound('tick')
      const el = bombRef.current
      if (reduceMotion || !el || typeof el.animate !== 'function') return
      el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], {
        duration: 160,
        easing: 'ease-out',
      })
    },
  })

  // Nouvelle manche : on repart d'un champ vide (un mot du défi précédent n'a plus de sens).
  const phaseKey = view?.phaseKey
  useEffect(() => {
    setWord('')
  }, [phaseKey])

  // Ce qui vient d'arriver, dit une fois : son, vibration, annonce au lecteur d'écran. Jamais au
  // premier affichage (arrivée, reconnexion) : seulement d'une vue à la suivante.
  useEffect(() => {
    const previous = previousRef.current
    previousRef.current = view
    if (!view || !previous || previous === view || !user) return
    const nameOf = (id: string | null | undefined) => view.players.find((p) => p.id === id)?.name ?? ''
    const game = view.game
    if (previous.phase === 'burning' && view.phase === 'boom' && game.lastBoom) {
      const loser = game.lastBoom.playerId
      playGameSound('boom')
      if (loser === user.id && !isSoundMuted()) {
        try {
          navigator.vibrate?.(BOOM_VIBRATION_MS)
        } catch {
          // vibration refusée ou absente (iPhone) : l'écran rouge suffit
        }
      }
      const verdict = soft
        ? t('soft.verdict', { name: nameOf(loser), count: PC_EXPLOSION_POINTS })
        : t('boom.verdict', { name: nameOf(loser), count: PC_EXPLOSION_SIPS })
      setLiveText(t('boom.live', { name: nameOf(loser), verdict }))
      return
    }
    if (previous.phase !== 'burning' && view.phase === 'burning' && game.challenge) {
      const challenge = t(`game.announce.${game.challenge.kind}`, { value: game.challenge.value })
      setLiveText(t('game.liveLit', { challenge, name: nameOf(game.holder) }))
      return
    }
    if (!isPcSetAside(previous, user.id) && isPcSetAside(view, user.id)) {
      setLiveText(t('online.asideMine'))
      return
    }
    if (previous.phase === 'boom' && view.phase === 'ready') {
      setLiveText(t('game.liveReady', { name: nameOf(game.holder) }))
      return
    }
    if (previous.phase !== 'burning' || view.phase !== 'burning') return
    const struckBefore = previous.game.words.filter((w) => w.struck).length
    const struck = game.words.filter((w) => w.struck)
    if (struck.length > struckBefore) {
      playGameSound('skip')
      const last = struck[struck.length - 1]
      setLiveText(
        t(soft ? 'soft.struck' : 'online.struck', {
          word: last.word,
          name: nameOf(last.player),
          count: soft ? PC_PENALTY_POINTS : PC_PENALTY_SIPS,
        })
      )
      return
    }
    if (previous.game.holder !== game.holder) setLiveText(t('game.liveHolder', { name: nameOf(game.holder) }))
  }, [view, user, soft, t])

  if (!inGame) {
    return <GameOnlineLobby gameId="patate-chaude" />
  }

  if (!view || !user || !room) {
    return (
      <div role="status" className="flex flex-1 items-center justify-center p-6">
        <Loader2 aria-hidden className="h-8 w-8 text-pop motion-safe:animate-spin" />
        <span className="sr-only">{tc('loading')}</span>
      </div>
    )
  }

  const game = view.game
  const ambiance: Ambiance = { soft }
  const playerOf = (id: string | null | undefined) => view.players.find((p) => p.id === id)
  const nameOf = (id: string | null | undefined) => playerOf(id)?.name ?? ''
  const iconOf = (p: PcOnlinePlayer) =>
    p.isBot ? botAvatarFromName(p.name) : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'
  const unlimited = game.settings.rounds === PC_UNLIMITED_ROUNDS
  const amActive = game.playerIds.includes(user.id) && !game.absent.includes(user.id)
  const amAside = isPcSetAside(view, user.id)
  const asideOf = (p: PcOnlinePlayer) => isPcSetAside(view, p.id)
  // Un départ a laissé moins de deux joueurs : la partie s'arrête à l'échéance (immédiate).
  const closing = view.phase === 'ready' && isPcTableTooSmall(view)

  // Saisies partagées avec les autres (contestation, fin) : sans verrou de version, un seul
  // renvoi si une écriture concurrente l'a fait échouer (le 409 est muet).
  const sendUnlocked = async (body: Record<string, unknown>) => {
    const res = await postAction(body)
    return res?.status === 409 ? postAction(body) : res
  }

  // ── Écran de fin ──────────────────────────────────────────────────────────
  if (view.phase === 'finished') {
    // Rangs et victoire entre les joueurs encore à la table : un parti ne gagne jamais.
    const rows = pcEndStandings(view)
    // Simple virgule plutôt qu'Intl.ListFormat, absent des vieux navigateurs (TV, Safari < 14.1).
    const winners = rows.filter((row) => row.won).map((row) => nameOf(row.playerId))
    return (
      <OnlineEndScreen
        rematchVotes={view.rematchVotes ?? []}
        onRematch={voteRematch}
        onLeave={leaveRoom}
        stage={listed(view.players, rows)}
        header={
          <motion.div
            initial={reduceMotion ? false : { scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 220, damping: 18 }}
          >
            <EndHeading title={t('end.title')}>
              {winners.length > 0 && <p>{t('end.winners', { count: winners.length, names: winners.join(', ') })}</p>}
            </EndHeading>
          </motion.div>
        }
        ranking={
          <Standings
            title={t('end.ranking')}
            rows={rows}
            players={view.players}
            userId={user.id}
            iconOf={iconOf}
            asideOf={asideOf}
            cosmetics={cosmetics}
            ambiance={ambiance}
            showRank
          />
        }
        // Participation seule : « le moins d'explosions » désigne souvent la moitié de la table.
        xp={<XpGainBanner won={false} playerIds={view.players.map((p) => p.id)} className="w-full max-w-sm" />}
      />
    )
  }

  // ── Partie en cours ───────────────────────────────────────────────────────
  const holder = playerOf(game.holder)
  const nextName = nameOf(view.nextHolderId)
  const challenge = burning ? game.challenge : null
  const boom = view.phase === 'boom' ? game.lastBoom : null
  const loser = boom ? playerOf(boom.playerId) : undefined
  const openIndex = burning ? game.openWord : null
  const openWord = openIndex !== null ? game.words[openIndex] : undefined
  const contestable = Boolean(openWord && !openWord.struck && view.contestThreshold !== null)
  const iContested = game.contests.includes(user.id)
  // Ni l'auteur du mot, ni le porteur : celui à qui on vient de le passer gagnerait à le rayer.
  const canContest = contestable && amActive && !isHolder && openWord?.player !== user.id && !iContested
  const lastWord = game.words.length > 0 ? game.words[game.words.length - 1] : undefined
  const struckNotice = burning && lastWord?.struck ? lastWord : undefined
  const fuseRange = PC_FUSE_RANGES_S[game.settings.fuse]
  const fuseInfo = t('online.fuseInfo', { min: fuseRange.min, max: fuseRange.max })
  const lastRound = isLastRound(game)

  const roundLabel = unlimited
    ? t('game.round', { current: game.roundIndex + 1 })
    : t('game.roundOf', { current: game.roundIndex + 1, total: game.settings.rounds })
  const phaseTitle = closing
    ? t('end.title')
    : view.phase === 'ready'
      ? t('online.phase.ready')
      : burning
        ? t('online.phase.burning')
        : t('boom.title')

  const sendWord = async (event: FormEvent) => {
    event.preventDefault()
    const value = word.trim()
    if (!value || busy) return
    // Dans le geste : iOS n'ouvre l'audio qu'au toucher, le tic-tac en profitera ensuite.
    playGameSound('step')
    const key = view.phaseKey
    const res = await postAction({ action: 'pass', word: value })
    if (res?.ok) {
      setWord('')
      return
    }
    // Mot refusé : le serveur n'écrit rien d'un refus. Sans ce signe (une fois par mèche), un
    // BOUM juste après compterait comme une absence, et deux le mettraient de côté.
    if (res?.status === 403 && attemptKeyRef.current !== key) {
      attemptKeyRef.current = key
      void postAction({ action: 'attempt' })
    }
  }

  const contestOpenWord = () => {
    if (openIndex === null) return
    void sendUnlocked({ action: 'contest', index: openIndex })
  }

  const resume = () => {
    void sendUnlocked({ action: 'resume' })
  }

  const askEnd = async () => {
    const ok = await confirm({
      title: t('online.endConfirm.title'),
      description: t('online.endConfirm.description'),
      confirmLabel: t('online.endConfirm.confirm'),
      cancelLabel: t('online.endConfirm.cancel'),
      tone: 'danger',
    })
    if (ok) void sendUnlocked({ action: 'end' })
  }

  const contestLabel = openWord ? t('online.contest', { word: openWord.word }) : t('online.contestShort')
  const hasBar = Boolean(burning && (isHolder || canContest))
  const errorLine = actionError ? <span className="font-semibold text-red-300">{actionError}</span> : null

  const headerRight = (
    <>
      <Button
        variant="outline"
        size="gameIcon"
        onClick={toggleMuted}
        aria-label={muted ? t('game.soundOn') : t('game.soundOff')}
      >
        {muted ? <VolumeX aria-hidden className="h-5 w-5" /> : <Volume2 aria-hidden className="h-5 w-5" />}
      </Button>
      <TutorialReopenButton onClick={tutorial.reopen} className="h-11 w-11" />
    </>
  )

  return (
    <>
      {confirmDialog}
      <div
        className={cn(
          'flex flex-1 flex-col gap-3 p-3 sm:mx-auto sm:w-full sm:max-w-lg',
          burning ? onlineActionBarPadding('tall') : 'pb-6'
        )}
      >
        {/* Une seule voix pour le lecteur d'écran, montée en permanence. */}
        <p role="status" aria-live="polite" className="sr-only">
          {liveText}
        </p>

        {/* Pas de chrono d'en-tête : le compte à rebours et l'écran du BOUM ont le leur, et la
            mèche n'en a pas (elle est secrète). */}
        <PhaseHeader
          round={roundLabel}
          phase={phaseTitle}
          right={headerRight}
          status={
            <span className="flex flex-wrap gap-2">
              {burning && <span className={PILL}>{t('game.passes', { count: game.passes })}</span>}
              <span className={PILL}>{fuseInfo}</span>
            </span>
          }
        />
        {tutorial.open && <GameTutorialModal gameId="patate-chaude" onClose={tutorial.close} />}

        {amAside && (
          <Notice icon={Moon}>
            <p className="text-base font-semibold">{t('online.asideMine')}</p>
            <Button variant="primary" size="gameLg" disabled={busy} onClick={resume} className="mt-3 w-full">
              {t('online.resume')}
            </Button>
          </Notice>
        )}

        {view.phase === 'ready' &&
          (closing ? (
            <section className="flex flex-col items-center gap-4 py-6 text-center">
              <BombArt lit={false} className="h-32 w-32" />
              <p className="max-w-sm text-balance font-poster text-[34px] leading-[0.95]">{t('online.notEnough')}</p>
            </section>
          ) : (
            <section className="flex flex-col items-center gap-4 py-2 text-center">
              <PhaseCountdownLaunch
                endsAt={view.phaseEndsAt}
                className="font-poster text-[140px] leading-[0.8] tabular-nums text-pop"
              />
              <BombArt lit={false} className="h-32 w-32" />
              {holder && (
                <div className="flex min-w-0 max-w-full flex-col items-center gap-2">
                  <Coaster icon={iconOf(holder)} className="h-20 w-20 text-4xl" />
                  <p className="max-w-full text-balance break-words font-poster text-[36px] leading-[0.95]">
                    {holder.id === user.id
                      ? t('online.startsMine')
                      : game.roundIndex === 0
                        ? t('online.startsWith', { name: holder.name })
                        : t('online.startsAgain', { name: holder.name })}
                  </p>
                </div>
              )}
              <p className="max-w-sm text-pretty text-base font-medium leading-snug">{t('online.readyHint')}</p>
            </section>
          ))}

        {burning && (
          <>
            {challenge && (
              <PlayingCard corners={false} className="w-full rounded-[22px] border-[3px] px-4 pb-4 pt-3 text-center">
                <p className="text-base font-bold text-suit-red">{t(`game.kinds.${challenge.kind}`)}</p>
                <p className={cn('mt-1 break-words font-poster', CHALLENGE_VALUE_CLASS[challenge.kind])}>
                  {challenge.value}
                </p>
              </PlayingCard>
            )}

            <div className="flex items-center justify-center gap-4">
              <BombArt ref={bombRef} lit className="h-28 w-28 shrink-0 [@media(max-height:700px)]:h-16 [@media(max-height:700px)]:w-16" />
              <p aria-hidden className="font-poster text-[34px] leading-none text-pop">
                {t('game.tickTock')}
              </p>
            </div>

            {holder && (
              <TurnBanner
                mine={isHolder}
                name={holder.name}
                avatar={<PlayerAvatarGlyph value={iconOf(holder)} />}
                hint={isHolder ? t('online.mineHint', { name: nextName }) : t('online.theirHint')}
                alertOnMine
              />
            )}

            {struckNotice && (
              <p className="text-balance rounded-2xl border-2 border-coal bg-suit-red px-4 py-2 text-center font-poster text-[24px] leading-none text-cream">
                {t(soft ? 'soft.struck' : 'online.struck', {
                  word: struckNotice.word,
                  name: nameOf(struckNotice.player),
                  count: soft ? PC_PENALTY_POINTS : PC_PENALTY_SIPS,
                })}
              </p>
            )}

            <section aria-labelledby="pc-said" className="rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
              <h3 id="pc-said" className="mb-3 font-poster text-[28px] leading-none text-pop">
                {t('online.said')}
              </h3>
              {game.words.length === 0 ? (
                <p className="text-base font-medium leading-snug">{t('online.saidEmpty', { name: holder?.name ?? '' })}</p>
              ) : (
                <ul className="flex flex-wrap gap-1.5">
                  {game.words.map((said, index) => {
                    const author = playerOf(said.player)
                    const open = index === openIndex && !said.struck
                    return (
                      <li
                        key={`${index}-${said.word}`}
                        className={cn(
                          'inline-flex min-h-[2.25rem] max-w-full items-center gap-1.5 rounded-full border-2 px-3 py-1 text-base font-bold',
                          said.struck
                            ? 'border-red-700 text-red-300'
                            : open
                              ? 'border-coal bg-gold text-coal'
                              : 'border-line bg-sheet text-ink'
                        )}
                      >
                        <span className={cn('min-w-0 break-words', said.struck && 'line-through')}>{said.word}</span>
                        {/* Le nom en clair : tous les comptes démarrent avec la même icône. */}
                        {author && (
                          <span aria-hidden className="flex min-w-0 items-center gap-1 text-sm font-medium">
                            <span className="shrink-0 leading-none">
                              <PlayerAvatarGlyph value={iconOf(author)} />
                            </span>
                            <span className="max-w-[5.5rem] truncate">{author.name}</span>
                          </span>
                        )}
                        <span className="sr-only">
                          {`, ${t('online.saidBy', { name: author?.name ?? '' })}`}
                          {said.struck ? `, ${t('online.struckTag')}` : ''}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
              {contestable && openWord && view.contestThreshold !== null && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t-2 border-dashed border-line/40 pt-3">
                  <p className="min-w-0 flex-1 text-[15px] font-medium leading-snug">
                    {game.contests.length > 0
                      ? t('online.contestCount', { count: game.contests.length, total: view.contestThreshold })
                      : // L'appel à contester, seulement à qui a le bouton : ni l'auteur, ni le porteur, ni un absent.
                        t(canContest ? 'online.contestHint' : 'online.contestHintOthers', {
                          total: view.contestThreshold,
                        })}
                  </p>
                  {iContested && (
                    <span className="shrink-0 rounded-full border-2 border-coal bg-gold px-3 py-1 text-[15px] font-bold text-coal">
                      {t('online.contested')}
                    </span>
                  )}
                </div>
              )}
            </section>
          </>
        )}

        {boom && (
          <motion.section
            initial={reduceMotion ? false : { scale: 0.9, opacity: 0 }}
            animate={reduceMotion ? undefined : { scale: 1, opacity: 1, x: [0, -10, 9, -6, 4, 0] }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            className="relative flex flex-col items-center gap-4 overflow-hidden rounded-[22px] border-[3px] border-coal bg-suit-red px-4 py-6 text-center text-cream [@media(max-height:700px)]:gap-2 [@media(max-height:700px)]:py-3"
          >
            <BoomBurst />
            <p className="relative whitespace-nowrap font-poster text-[clamp(6rem,30vw,10rem)] leading-[0.85]">
              {t('boom.title')}
            </p>
            {loser && (
              <div className="relative flex max-w-full flex-col items-center gap-2">
                <Coaster icon={iconOf(loser)} className="h-20 w-20 text-4xl [@media(max-height:700px)]:hidden" />
                <p className="max-w-full text-balance break-words font-poster text-[34px] leading-none">
                  {t('boom.holder', { name: loser.name })}
                </p>
              </div>
            )}
            <p className="relative w-full text-balance rounded-[22px] border-[3px] border-coal bg-carton px-3 py-3 font-poster text-[40px] leading-[0.95] text-coal">
              {soft
                ? t('soft.verdict', { name: nameOf(boom.playerId), count: PC_EXPLOSION_POINTS })
                : t('boom.verdict', { name: nameOf(boom.playerId), count: PC_EXPLOSION_SIPS })}
            </p>
            <div className="relative flex flex-wrap justify-center gap-2 text-[15px] font-semibold">
              <span className={CHIP}>
                {t('boom.fuse')}{' '}
                <b className="tabular-nums">{t('boom.fuseValue', { seconds: Math.round(boom.fuseMs / 1000) })}</b>
              </span>
              <span className={CHIP}>
                {t('boom.passes')} <b className="tabular-nums">{format.number(boom.passes)}</b>
              </span>
            </div>
            <p className="relative font-poster text-[26px] leading-none">
              <PhaseCountdown endsAt={view.phaseEndsAt}>
                {({ seconds }) =>
                  lastRound
                    ? t('online.rankingIn', { seconds: Math.max(1, seconds) })
                    : t('online.nextRoundIn', { seconds: Math.max(1, seconds) })
                }
              </PhaseCountdown>
            </p>
          </motion.section>
        )}

        {(view.phase === 'boom' || (view.phase === 'ready' && game.roundIndex > 0) || burning) && (
          <Standings
            title={t('game.standings')}
            rows={ranking(game)}
            players={view.players}
            userId={user.id}
            iconOf={iconOf}
            asideOf={asideOf}
            cosmetics={cosmetics}
            ambiance={ambiance}
            compact={burning}
          />
        )}

        {!hasBar && errorLine && (
          <Notice tone="error" role="alert">
            {errorLine}
          </Notice>
        )}

        {/* Tout joueur actif peut arrêter la partie (le serveur l'accepte de chacun) : un hôte au
            téléphone verrouillé ne retient plus une partie illimitée. Confirmation d'abord. */}
        {amActive && !closing && (
          <Button variant="quiet" size="game" className="w-full" disabled={busy} onClick={() => void askEnd()}>
            {t('online.endGame')}
          </Button>
        )}
      </div>

      {hasBar && (
        <OnlineActionBar status={errorLine} maxWidthClass="max-w-lg">
          {isHolder ? (
            <form className="flex gap-2" onSubmit={(event) => void sendWord(event)}>
              {/* Jamais désactivé pendant l'envoi : un champ désactivé perd le focus et le
                  clavier du téléphone se refermerait à chaque mot. */}
              <Input
                value={word}
                onChange={(event) => setWord(event.target.value)}
                maxLength={PC_WORD_MAX_LENGTH}
                placeholder={t('online.wordPlaceholder')}
                aria-label={t('online.wordLabel')}
                aria-invalid={actionError ? true : undefined}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="send"
                autoFocus
                className={cn(pageField, 'min-w-0 flex-1')}
              />
              {/* mousedown sans effet : toucher « Envoyer » garde le focus, le clavier reste ouvert. */}
              <Button
                type="submit"
                variant="primary"
                size="gameLg"
                disabled={busy || !word.trim()}
                onMouseDown={(event) => event.preventDefault()}
                className="h-[58px] shrink-0 gap-1.5"
              >
                {busy && <Loader2 aria-hidden className="h-5 w-5 motion-safe:animate-spin" />}
                {tc('send')}
              </Button>
            </form>
          ) : (
            <Button variant="danger" size="gameLg" className="w-full" disabled={busy} onClick={contestOpenWord}>
              <span className="line-clamp-2 min-w-0 whitespace-normal break-words leading-none">{contestLabel}</span>
            </Button>
          )}
        </OnlineActionBar>
      )}
    </>
  )
}

/** Explosions de la table, du moins exposé au plus exposé ; gorgées ou points selon l'ambiance du téléphone. */
function Standings({
  title,
  rows,
  players,
  userId,
  iconOf,
  asideOf,
  cosmetics,
  ambiance,
  showRank = false,
  compact = false,
}: {
  title: string
  /** En fin de partie, les lignes de pcEndStandings : un parti (`left`) n'a ni rang ni or. */
  rows: readonly (PcRankingEntry | PcEndRow)[]
  players: PcOnlinePlayer[]
  userId: string
  iconOf: (p: PcOnlinePlayer) => string
  /** Mis de côté pour inactivité (sauté par la bombe, toujours à la table). */
  asideOf: (p: PcOnlinePlayer) => boolean
  cosmetics: Map<string, MemberCosmetics>
  ambiance: Ambiance
  showRank?: boolean
  compact?: boolean
}) {
  const t = useTranslations('games.patate-chaude')
  const tc = useTranslations('common')
  return (
    <EndScores title={title}>
      {rows.map((row) => {
        const player = players.find((p) => p.id === row.playerId)
        if (!player) return null
        const aside = asideOf(player)
        const left = Boolean(player.leftAt)
        const mine = player.id === userId
        const penalties = !compact && row.penalties > 0
        const ranked = showRank && !('left' in row && row.left)
        return (
          <RankingRow
            key={row.playerId}
            position={ranked ? row.rank : undefined}
            lead={showRank && Boolean('won' in row && row.won)}
            mine={mine}
            className={left || aside ? 'opacity-60' : undefined}
            figure={
              <>
                {/* Sans rang (parti), la colonne reste pour que les figures s'alignent. */}
                {showRank && !ranked && <span aria-hidden className="w-8 shrink-0" />}
                <Coaster icon={iconOf(player)} className="h-11 w-11 text-xl" />
              </>
            }
            // Le nom a sa ligne, deux au besoin ; « toi » et l'état passent dessous.
            name={
              <span className="flex min-w-0 flex-col whitespace-normal">
                <OnlinePlayerName
                  name={player.name}
                  cosmetics={cosmetics.get(player.id)}
                  className="line-clamp-2 break-words leading-none [@media(max-width:380px)]:text-[23px]"
                />
                {(mine || left || aside) && (
                  <span className="flex flex-wrap items-center gap-x-1.5 font-sans text-sm font-bold leading-snug text-ink/75">
                    {mine && <span>{t('online.you')}</span>}
                    {left && (
                      <>
                        <WifiOff aria-hidden className="h-3.5 w-3.5 shrink-0" />
                        <span className="sr-only">{t('online.leftTag')}</span>
                      </>
                    )}
                    {aside && (
                      <>
                        <Moon aria-hidden className="h-3.5 w-3.5 shrink-0" />
                        <span className="sr-only">{t('online.asideTag')}</span>
                      </>
                    )}
                  </span>
                )}
              </span>
            }
            value={
              ambiance.soft
                ? t('soft.points', { count: pcTally(row, 'soft') })
                : tc('sipsCount', { count: pcTally(row, 'alcool') })
            }
            note={[
              t('game.explosions', { count: row.explosions }),
              penalties ? t('end.penalties', { count: row.penalties }) : null,
            ]
              .filter(Boolean)
              .join(', ')}
          />
        )
      })}
    </EndScores>
  )
}
