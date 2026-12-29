"use client"

import { useMemo, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { Check, Loader2, WifiOff } from 'lucide-react'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { GameOnlineLobby } from './GameOnlineLobby'
import { PhaseCountdown } from './PhaseCountdown'
import { PhaseCountdownLaunch } from './PhaseCountdownLaunch'
import { PhaseHeader } from './PhaseHeader'
import { OnlineActionBar, onlineActionBarPadding } from './OnlineActionBar'
import { TargetGrid } from './TargetGrid'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import { EndHeading } from '@/components/game/EndScores'
import { typeset } from '@/i18n/typography'
import { together } from '@/lib/corner/end-stage'
import { cn } from '@/lib/utils'
import { DIL_VOTE_MS, type DilClientView } from '@/lib/dilemmes/engine'
import { dilMinorityChoice, dilWhoTally } from '@/lib/dilemmes/reveal'
import { botAvatarFromName, botTickDelayMs } from '@/lib/online/bot-personas'
import { ONLINE_REPLACE_GRACE_MS } from '@/lib/online/replacement'
import { useAdvanceTick, useBotReferee } from '@/hooks/useBotReferee'
import { useGameAction } from '@/hooks/useGameAction'
import { GameTutorialModal, TutorialReopenButton, useGameTutorial } from './GameTutorialModal'
import { OnlinePlayerName, useMemberCosmetics } from './OnlinePlayerTag'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { XpGainBanner } from './XpGainBanner'
import { OnlineEndScreen } from './OnlineEndScreen'

/**
 * DILEMMES en ligne (serveur-autoritaire). Votes SECRETS pendant la manche
 * (seul `hasVoted` circule), révélés d'un coup — la minorité trinque en mode
 * Apéro. Pas de score ni de vainqueur : c'est le brise-glace de la soirée.
 *
 * Voter se fait en DEUX TEMPS : un toucher choisit, le bouton de la barre du
 * bas envoie. Le vote est définitif côté moteur (ALREADY_VOTED), et la carte
 * se fait défiler au pouce : un toucher accroché en passant votait.
 */

function parseView(json: string | null | undefined): DilClientView | null {
  if (!json) return null
  try {
    const v = JSON.parse(json) as DilClientView
    return Array.isArray(v.players) && typeof v.phase === 'string' ? v : null
  } catch {
    return null
  }
}

/**
 * Réponse d'un « Tu préfères » / « Je n'ai jamais » : A en rouge, B en bleu.
 * Pendant le vote, une grande tuile qu'on choisit (bouton à bascule) ; à la
 * révélation, deux colonnes côte à côte avec leur part et leurs votants. Chaque
 * état a son signe hors couleur : coche quand elle est choisie, roue quand le
 * vote part, pastille « Ton vote ».
 */
function ChoiceCard({
  choice,
  label,
  interactive,
  selected,
  pending,
  mine,
  dimmed,
  minority,
  results,
  labels,
  onToggle,
}: {
  choice: 'A' | 'B'
  label: string
  interactive: boolean
  selected: boolean
  pending: boolean
  mine: boolean
  dimmed: boolean
  minority: boolean
  results: { pct: number; voters: string[] } | null
  labels: { yourVote: string; minority: string; sending: string }
  onToggle: () => void
}) {
  const marked = selected || mine
  const className = cn(
    'relative flex w-full min-w-0 flex-col items-center rounded-[22px] border-[3px] border-coal text-center text-cream transition-all',
    choice === 'A' ? 'bg-suit-red' : 'bg-chip-blue',
    results ? 'gap-3 px-2.5 py-4' : 'min-h-[7rem] justify-center gap-2 px-10 py-4 [@media(max-height:700px)]:min-h-[5rem] [@media(max-height:700px)]:py-3',
    marked && 'ring-[5px] ring-line',
    selected && '-translate-y-0.5',
    interactive && !selected && 'hover:-translate-y-0.5 active:scale-[0.98]',
    dimmed && 'opacity-60'
  )
  const body = (
    <>
      {results && <span className="font-poster text-[60px] leading-[0.85] tabular-nums">{results.pct} %</span>}
      <span
        className={cn(
          'max-w-full text-balance break-words font-poster',
          results ? 'text-[22px] leading-[1]' : 'text-[32px] leading-[1] [@media(max-height:700px)]:text-[26px]'
        )}
      >
        {label}
      </span>
      {pending ? (
        <Loader2 className="h-6 w-6 shrink-0 motion-safe:animate-spin" aria-hidden />
      ) : selected ? (
        <span className="absolute -right-1.5 -top-2.5 flex h-8 w-8 items-center justify-center rounded-full border-2 border-coal bg-gold text-coal" aria-hidden>
          <Check className="h-5 w-5" strokeWidth={3} />
        </span>
      ) : null}
      {(mine || minority) && (
        <span className="flex flex-wrap justify-center gap-1.5">
          {mine && (
            <span className="inline-flex items-center gap-1 rounded-full border-2 border-coal bg-gold px-2.5 py-0.5 text-sm font-bold text-coal">
              <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
              {labels.yourVote}
            </span>
          )}
          {minority && (
            <span className="inline-flex items-center rounded-full border-2 border-suit-red bg-cream px-2.5 py-0.5 text-sm font-bold text-suit-red">
              {labels.minority}
            </span>
          )}
        </span>
      )}
      {/* Les PSEUDOS des votants, directement lisibles (pas d'icônes). */}
      {results && results.voters.length > 0 && (
        <span className="flex w-full flex-col gap-1">
          {results.voters.map((name, i) => (
            <span key={`${name}-${i}`} className="truncate rounded-full bg-cream px-2 py-1 text-[15px] font-bold text-coal">
              {name}
            </span>
          ))}
        </span>
      )}
      {pending && <span className="sr-only">{` (${labels.sending})`}</span>}
    </>
  )

  if (!interactive && !pending && results) {
    return <div className={className}>{body}</div>
  }
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={!interactive}
      aria-pressed={marked}
      aria-busy={pending || undefined}
      className={className}
    >
      {body}
    </button>
  )
}

export function DilemmesOnline() {
  const { user } = useAuth()
  const { room, voteRematch, leaveRoom } = useOnlineRoom()
  const t = useTranslations('games.dilemmes.game')
  const tCommon = useTranslations('common')
  const { busy, actionError, sendAction } = useGameAction(room?.id)
  const reduceMotion = useReducedMotion()
  // Choix soulevé, rattaché à la manche où il a été fait : la carte suivante
  // (ou le chrono échu) l'oublie sans effet à part.
  const [pick, setPick] = useState<{ key: string; choice: string } | null>(null)
  const [sending, setSending] = useState<string | null>(null)

  const inGame = room?.gameId === 'dilemmes' && room.status === 'playing'
  const view = useMemo(() => (inGame ? parseView(room?.gameStateJson) : null), [inGame, room?.gameStateJson])
  const tutorial = useGameTutorial('dilemmes', inGame)
  const cosmetics = useMemberCosmetics(room)
  const isSoft = user?.ambianceMode === 'soft'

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

  // Ticks « arbitre » (bots + remplacement), avec secours par rang.
  const pendingBot =
    view?.phase === 'vote'
      ? view.players.find((p) => p.isBot && !p.hasVoted && !p.leftAt)
      : undefined
  const revealActor =
    view?.phase === 'reveal'
      ? view.players.find((p) => p.id === room?.currentTurnUserId)
      : undefined
  useBotReferee({
    roomId: room?.id,
    stateVersion: room?.stateVersion,
    userId: user?.id,
    players: view?.players,
    enabled: Boolean(view && user && room && view.phase !== 'finished'),
    botTick: pendingBot
      ? // Tempo de « réflexion » du persona : les votes bots s'étalent dans la manche.
        { body: { action: 'bot' }, delayMs: botTickDelayMs(pendingBot.name) }
      : revealActor?.isBot
        ? // Le bot meneur enchaîne à son tempo, mais laisse le temps de lire la révélation.
          { body: { action: 'bot' }, delayMs: Math.max(3500, botTickDelayMs(revealActor.name)) }
        : null,
    replaceLeft: Boolean(view?.players.some((p) => !p.isBot && p.leftAt)),
  })

  if (!inGame) {
    return <GameOnlineLobby gameId="dilemmes" />
  }

  if (!view || !user || !room) {
    return (
      <div role="status" className="flex flex-1 items-center justify-center p-6 text-ink/80">
        <div aria-hidden className="h-8 w-8 rounded-full border-[3px] border-ink/20 border-t-pop motion-safe:animate-spin" />
        <span className="sr-only">{tCommon('loading')}</span>
      </div>
    )
  }

  const finished = view.phase === 'finished'
  const card = view.card
  const nameOf = (id: string) => view.players.find((p) => p.id === id)?.name ?? '—'
  const iconOf = (p: { id: string; name: string; isBot: boolean }) =>
    p.isBot
      ? botAvatarFromName(p.name)
      : room.members.find((m) => m.userId === p.id)?.preferences?.icon ?? '👤'

  const votedCount = view.players.filter((p) => p.hasVoted && !p.leftAt).length
  const activeCount = view.players.filter((p) => !p.leftAt).length
  const reveal = view.lastReveal

  // ── Fin de partie ────────────────────────────────────────────────────────
  if (finished) {
    return (
      <OnlineEndScreen
        rematchVotes={view.rematchVotes ?? []}
        onRematch={voteRematch}
        onLeave={leaveRoom}
        stage={together(view.players)}
        header={
          <EndHeading title={t('finished.title')} className="soiree-pop">
            <p>{t('finished.subtitle')}</p>
          </EndHeading>
        }
        // XP de participation (jeu sans gagnant) — won:false → +20.
        xp={<XpGainBanner won={false} playerIds={view.players.map((p) => p.id)} className="w-full max-w-sm" />}
      />
    )
  }

  // ── Compte à rebours ─────────────────────────────────────────────────────
  if (view.phase === 'countdown') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center text-ink">
        <p className="text-balance font-poster text-[30px] leading-[0.95]">{t('countdown.title')}</p>
        <PhaseCountdownLaunch endsAt={view.phaseEndsAt} className="font-poster text-[140px] leading-[0.8] tabular-nums text-pop" />
        <p className="text-balance text-base font-medium">{t('countdown.hint')}</p>
      </div>
    )
  }

  // ── Manche en cours ──────────────────────────────────────────────────────
  const leftPlayer = view.players.find((p) => !p.isBot && p.leftAt)
  const isVote = view.phase === 'vote'
  const isReveal = view.phase === 'reveal'
  const isWho = card?.kind === 'who'
  // Un membre hors partie, ou parti en pleine manche, verrait son vote refusé
  // (UNKNOWN_PLAYER) : il regarde sans pouvoir choisir.
  const amSeated = view.players.some((p) => p.id === user.id && !p.leftAt)
  const canVote = isVote && amSeated && !view.myVote && card !== null
  // « Carte suivante » : le moteur l'accepte de tout joueur de la partie, pas
  // d'un membre arrivé après le lancement (UNKNOWN_PLAYER).
  const canContinue = isReveal && view.players.some((p) => p.id === user.id)
  const whoTargets = view.players.filter((p) => !p.leftAt && p.id !== user.id)

  // Choix soulevé encore valable : même manche, vote pas encore parti, cible
  // toujours à la table (une resynchro peut l'avoir fait partir).
  const picked =
    canVote && pick && pick.key === view.phaseKey
      ? isWho
        ? whoTargets.some((p) => p.id === pick.choice)
          ? pick.choice
          : null
        : pick.choice === 'A' || pick.choice === 'B'
          ? pick.choice
          : null
      : null
  const selectChoice = (choice: string | null) => setPick(choice ? { key: view.phaseKey, choice } : null)
  // sendAction ne lève jamais : `ok` faux (refus, réseau) garde le choix pour
  // réessayer, le message d'erreur s'affiche dans la barre.
  const confirmVote = async () => {
    if (!picked) return
    setSending(picked)
    const res = await sendAction({ action: 'vote', choice: picked })
    setSending(null)
    if (res?.ok) setPick(null)
  }

  const revealEntries = isReveal ? reveal ?? [] : []
  const minority = isReveal && !isWho ? dilMinorityChoice(revealEntries) : null
  const choiceLabels = { yourVote: t('yourVote'), minority: t('minority'), sending: tCommon('sending') }

  const choiceCard = (choice: 'A' | 'B', label: string) => {
    const voters = revealEntries.filter((r) => r.choice === choice)
    return (
      <ChoiceCard
        key={choice}
        choice={choice}
        label={label}
        interactive={canVote && !busy}
        selected={picked === choice}
        pending={sending === choice}
        mine={view.myVote === choice}
        // Vote parti : l'autre réponse s'efface, la sienne reste en pleine lumière.
        dimmed={isVote && Boolean(view.myVote) && view.myVote !== choice}
        minority={minority === choice}
        results={
          isReveal
            ? {
                pct: Math.round((voters.length / (revealEntries.length || 1)) * 100),
                voters: voters.map((r) => nameOf(r.voterId)),
              }
            : null
        }
        labels={choiceLabels}
        onToggle={() => selectChoice(picked === choice ? null : choice)}
      />
    )
  }

  const tally = isReveal && isWho ? dilWhoTally(view.players, revealEntries) : null
  const iAmTop = Boolean(tally?.topIds.includes(user.id))

  const voteButtonLabel = picked
    ? isWho
      ? t('designate', { name: nameOf(picked) })
      : t('confirmVote')
    : isWho
      ? t('pickPlayer')
      : t('pickChoice')

  // Un refus du serveur prend la ligne d'état (3 s) : un bloc de plus
  // dépasserait la réserve `tall` et masquerait le bas du flux.
  const barStatus: ReactNode = actionError ? (
    <span className="font-semibold text-red-300">{actionError}</span>
  ) : isVote
    ? view.myVote
      ? t('voted', { count: votedCount, total: activeCount })
      : t('voteProgress', { count: votedCount, total: activeCount })
    : null

  return (
    <>
    <div
      className={cn(
        'flex flex-1 flex-col gap-3 p-3 text-ink sm:mx-auto sm:w-full sm:max-w-lg',
        onlineActionBarPadding('tall')
      )}
    >
      <PhaseHeader
        round={t('round', { n: view.round + 1, total: view.totalRounds })}
        phase={isReveal ? t('phaseReveal') : t('phaseVote')}
        endsAt={isVote ? view.phaseEndsAt : null}
        total={DIL_VOTE_MS}
        dangerMs={8_000}
        right={<TutorialReopenButton onClick={tutorial.reopen} className="h-11 w-11" />}
      />

      {leftPlayer?.leftAt && (
        <Notice className="text-center font-semibold">
          <PhaseCountdown endsAt={leftPlayer.leftAt + ONLINE_REPLACE_GRACE_MS}>
            {({ seconds }) => t('waitingReturn', { name: leftPlayer.name, seconds })}
          </PhaseCountdown>
        </Notice>
      )}

      {/* La carte */}
      {card && (card.kind === 'who' ? (
        <div className="space-y-4">
          <p className="text-balance py-2 text-center font-poster text-[36px] leading-[0.98]">
            {t('whoPrompt')} {typeset(card.text)}
          </p>
          {/* Au vote, on ne se désigne pas soi-même : la grille sans moi. */}
          {isVote && (
            <TargetGrid
              mode="select"
              players={whoTargets}
              iconOf={iconOf}
              selectedId={picked}
              onSelect={selectChoice}
              chosenId={view.myVote ?? null}
              disabled={!canVote || busy}
              pendingId={sending}
              youLabel={t('you')}
              selfId={user.id}
            />
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-balance py-1 text-center font-poster text-[36px] leading-[0.98] [@media(max-height:700px)]:py-0 [@media(max-height:700px)]:text-[28px]">
            {card.kind === 'prefer' ? t('preferPrompt') : `${t('neverPrompt')} ${typeset(card.text)}`}
          </p>
          {isReveal && !isSoft && (
            <p className="rounded-2xl border-2 border-coal bg-gold px-4 py-2 text-center font-poster text-[30px] leading-[0.95] text-coal">
              {t('minorityDrinks')}
            </p>
          )}
          {isReveal ? (
            <div className="grid grid-cols-2 items-stretch gap-2.5">
              {choiceCard('A', card.kind === 'prefer' ? typeset(card.a) : t('neverDid'))}
              {choiceCard('B', card.kind === 'prefer' ? typeset(card.b) : t('neverNever'))}
            </div>
          ) : (
            <>
              {choiceCard('A', card.kind === 'prefer' ? typeset(card.a) : t('neverDid'))}
              <p aria-hidden className="text-center font-poster text-[26px] leading-none text-pop">{t('or')}</p>
              {choiceCard('B', card.kind === 'prefer' ? typeset(card.b) : t('neverNever'))}
            </>
          )}
        </div>
      ))}

      {/* « Qui de la table » révélé : le verdict nommé, puis TOUTE la table
          (moi compris) classée par voix — on voit aussi celles qu'on a reçues. */}
      {tally && (
        <>
          <motion.section
            aria-labelledby="dil-verdict"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={reduceMotion ? { duration: 0.2 } : { type: 'spring', stiffness: 260, damping: 20 }}
            className="rounded-[22px] border-[3px] border-coal bg-gold px-4 py-5 text-center text-coal"
          >
            {tally.topIds.length > 0 ? (
              <>
                <h3 id="dil-verdict" className="text-balance font-poster text-[28px] leading-[0.95]">
                  {isSoft
                    ? t('who.topTitle', { count: tally.topIds.length })
                    : t('who.topDrinks', { count: tally.topIds.length })}
                </h3>
                {iAmTop && <p className="mt-1.5 text-base font-bold">{t('who.itsYou')}</p>}
                <ul className="mt-3 space-y-2">
                  {tally.topIds.map((id) => {
                    const p = view.players.find((x) => x.id === id)
                    return (
                      <li key={id} className="flex items-center justify-center gap-2.5">
                        {p && (
                          <span aria-hidden className="shrink-0 text-[36px] leading-none">
                            <PlayerAvatarGlyph value={iconOf(p)} />
                          </span>
                        )}
                        <span className="min-w-0 break-words font-poster text-[48px] leading-[0.95]">
                          {nameOf(id)}
                          {id === user.id && <span className="font-sans text-base font-bold"> {t('you')}</span>}
                        </span>
                      </li>
                    )
                  })}
                </ul>
                <p className="mt-3 text-base font-bold">{t('who.votes', { count: tally.top })}</p>
              </>
            ) : (
              <h3 id="dil-verdict" className="text-balance font-poster text-[30px] leading-[0.95]">{t('who.nobody')}</h3>
            )}
          </motion.section>

          <section aria-labelledby="dil-ranking" className="rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-4">
            <h3 id="dil-ranking" className="mb-1 text-center font-poster text-[28px] leading-none text-pop">
              {t('who.rankingTitle')}
            </h3>
            <ol>
              {tally.rows.map((row) => {
                const p = view.players.find((x) => x.id === row.id)
                const mine = row.id === user.id
                const top = tally.topIds.includes(row.id)
                return (
                  <li key={row.id} className="border-t-2 border-dashed border-line/40 py-2.5 first:border-t-0">
                    <div className={cn('flex items-center gap-2', mine && '-mx-2 rounded-xl bg-[#fee1a0] px-2 text-coal')}>
                      {p && (
                        <span aria-hidden className="shrink-0 text-2xl leading-none">
                          <PlayerAvatarGlyph value={iconOf(p)} />
                        </span>
                      )}
                      <OnlinePlayerName
                        name={nameOf(row.id)}
                        cosmetics={cosmetics.get(row.id)}
                        className="min-w-0 truncate font-poster text-[26px] leading-[1.15]"
                      />
                      {mine && <span className="shrink-0 text-sm font-bold">{t('you')}</span>}
                      {/* Parti après avoir reçu des voix : il reste au classement, signalé. */}
                      {Boolean(p?.leftAt) && (
                        <>
                          <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
                          <span className="sr-only">{` (${t('awayTag')})`}</span>
                        </>
                      )}
                      <span className="ml-auto shrink-0 font-poster text-[24px] leading-[1.15] tabular-nums">
                        {t('who.votes', { count: row.votes })}
                      </span>
                    </div>
                    <div aria-hidden className="mt-1.5 h-3 overflow-hidden rounded-full border-2 border-line bg-sheet">
                      <div
                        className={cn('h-full', top ? 'bg-suit-red' : 'bg-gold')}
                        style={{ width: `${tally.top > 0 ? (row.votes / tally.top) * 100 : 0}%` }}
                      />
                    </div>
                    {row.voterIds.length > 0 && (
                      <p className="mt-1 break-words text-[15px] font-medium leading-snug">
                        {t('who.by', { names: row.voterIds.map(nameOf).join(', ') })}
                      </p>
                    )}
                  </li>
                )
              })}
            </ol>
          </section>
        </>
      )}

      {/* Table pendant le vote : qui a voté (jamais QUOI) — chaque état a son signe. */}
      {isVote && (
        <ul aria-label={t('tableLabel')} className="flex flex-wrap justify-center gap-2">
          {view.players.map((p) => {
            const away = Boolean(p.leftAt)
            const voted = p.hasVoted && !away
            return (
              <li
                key={p.id}
                className={cn(
                  'inline-flex max-w-full items-center gap-1.5 rounded-full border-2 border-line bg-sheet px-3 py-1 text-[15px] font-semibold',
                  away && 'opacity-40'
                )}
              >
                <span aria-hidden className="shrink-0">
                  <PlayerAvatarGlyph value={iconOf(p)} />
                </span>
                <OnlinePlayerName name={p.name} cosmetics={cosmetics.get(p.id)} className="min-w-0 truncate" />
                {voted && (
                  <>
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-emerald-600 text-cream" aria-hidden>
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                    <span className="sr-only">{` (${t('votedTag')})`}</span>
                  </>
                )}
                {away && (
                  <>
                    <WifiOff className="h-4 w-4 shrink-0" aria-hidden />
                    <span className="sr-only">{` (${t('awayTag')})`}</span>
                  </>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>

    {/* Montée toute la manche : sa région live annonce le décompte des votes ;
        seuls les boutons du moment vont et viennent. Un simple spectateur n'a
        rien à faire de la révélation : pas de barre vide. */}
    {(isVote || canContinue) && (
      <OnlineActionBar status={barStatus} maxWidthClass="max-w-lg">
        {canVote && (
          <div className="flex gap-2">
            <Button
              variant="quiet"
              size="gameLg"
              className="shrink-0 px-4"
              disabled={!picked || busy}
              onClick={() => setPick(null)}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              variant="primary"
              size="gameLg"
              className="min-w-0 flex-1 whitespace-normal px-2 leading-[0.95]"
              disabled={!picked || busy}
              onClick={() => void confirmVote()}
            >
              {sending !== null && <Loader2 className="mr-2 h-5 w-5 shrink-0 motion-safe:animate-spin" aria-hidden />}
              <span className="line-clamp-2 break-words">{voteButtonLabel}</span>
            </Button>
          </div>
        )}
        {canContinue && (
          <Button
            variant="primary"
            size="gameLg"
            className="w-full"
            disabled={busy}
            onClick={() => void sendAction({ action: 'continue' })}
          >
            {busy && <Loader2 className="mr-2 h-5 w-5 shrink-0 motion-safe:animate-spin" aria-hidden />}
            {view.round + 1 >= view.totalRounds ? t('seeEnd') : t('nextCard')}
          </Button>
        )}
      </OnlineActionBar>
    )}

    <AnimatePresence>
      {tutorial.open && <GameTutorialModal gameId="dilemmes" onClose={tutorial.close} />}
    </AnimatePresence>
    </>
  )
}
