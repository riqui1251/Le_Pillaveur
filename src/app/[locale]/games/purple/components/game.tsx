/* eslint-disable react-hooks/exhaustive-deps */
"use client"

import { useState, useEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { Player } from '@/lib/players'
import type { LocalTallyOptions } from '@/lib/local-drink-tally'
import { Check, RotateCcw } from 'lucide-react'
import { GameShell } from '@/components/game/GameShell'
import { ResumeGamePrompt } from '@/components/game/ResumeGamePrompt'
import { PassPhoneOverlay } from '@/components/game/PassPhoneOverlay'
import { useConfirmAction } from '@/components/game/ConfirmActionDialog'
import { EndActionDock } from '@/components/game/EndActionDock'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { FirstGameFeedbackCard } from '@/components/feedback/FirstGameFeedbackCard'
import { Button } from '@/components/ui/button'
import { GameMode } from '../page'
import { PlayerName } from '@/components/ui/PlayerName'
import { PlayerIcon } from '@/components/ui/PlayerIcon'
import { PlayerCoaster } from '@/components/ui/PlayerCoaster'
import { useSoireeCap } from '@/components/soiree/useSoiree'
import { isSameLocalTable, useResumableLocalGame } from '@/lib/game-session'
import {
  PURPLE_BET_META,
  PURPLE_BET_TYPES,
  PurpleBetButton,
  PurpleBetGrid,
  PurpleDrawnCards,
  PurpleHistory,
  PurplePotRow,
  PurpleVerdictDialog,
  type PurpleBetType,
} from './purple-ui'

// ─── Types ────────────────────────────────────────────────────────────────────

type CardValue = '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'V' | 'D' | 'R' | 'A'
type CardSuit = '♠' | '♥' | '♦' | '♣'
type BetType = PurpleBetType

interface PlayingCard { value: CardValue; suit: CardSuit; color: 'red' | 'black' }

interface GameProps {
  players: Player[]
  onGameEnd: () => void
  updatePlayerStats: (
    id: string,
    game: string,
    stats: { gamesPlayed: number; totalDrinks?: number; wins?: number },
    tally?: LocalTallyOptions
  ) => void
  gameMode: GameMode
}

// ─── Config ───────────────────────────────────────────────────────────────────

const cardSuits: CardSuit[] = ['♠', '♥', '♦', '♣']

// Reprise de partie : le paquet et les compteurs suffisent à rejouer la suite.
// Les états d'animation (révélation en cours, modale de résultat) ne sont pas
// sauvegardés : on repart proprement sur le choix du pari suivant.
const SAVE_ID = 'purple'
// Version 2 : la sauvegarde ne porte plus que des identifiants de joueurs
// (plus aucun profil recopié), les anciennes entrées sont donc jetées.
const SAVE_VERSION = 2

type PurpleSave = {
  /** Table de la sauvegarde : reprendre avec d'autres joueurs donnerait un
   *  index de joueur hors bornes et créditerait les gorgées aux mauvais. */
  playerIds: string[]
  deck: PlayingCard[]
  currentPlayerIndex: number
  drinkCounter: number
  gameResults: Record<string, number>
  cardHistory: PlayingCard[]
  totalCardsDrawn: number
  /** Tours finis (main passée ou perdue) : borne du Mode Soirée. Absent des sauvegardes plus anciennes. */
  turnsDone?: number
}

// Barre de décision : ligne d'enjeu, « Continuer » (56) et « Passer » (48),
// écarts et zone sûre. Les tailles de GameShell s'arrêtent à une rangée.
const DECISION_PADDING = 'pb-[calc(12rem+env(safe-area-inset-bottom,0px))]'

// ─── Helpers ──────────────────────────────────────────────────────────────────

function checkBetResult(bet: BetType, cards: PlayingCard[]): boolean {
  const colors = cards.map(c => c.color)
  switch (bet) {
    case 'rouge':         return colors.length === 1 && colors[0] === 'red'
    case 'double-rouge':  return colors.length === 2 && colors.every(c => c === 'red')
    case 'noir':          return colors.length === 1 && colors[0] === 'black'
    case 'double-noir':   return colors.length === 2 && colors.every(c => c === 'black')
    case 'purple':        return colors.length === 2 && colors[0] !== colors[1]
    case 'double-purple': {
      if (colors.length !== 4) return false
      // Deux paires Purple indépendantes : chaque paire doit alterner (R≠B)
      return colors[0] !== colors[1] && colors[2] !== colors[3]
    }
    default: return false
  }
}

// ─── Composant principal ──────────────────────────────────────────────────────

export default function Game({ players, onGameEnd, updatePlayerStats }: GameProps) {
  const t = useTranslations('games.purple')
  const tCommon = useTranslations('common')
  const tSoiree = useTranslations('soireeBar')
  const [confirmDialog, confirm] = useConfirmAction()
  const [isMounted, setIsMounted] = useState(false)
  const [deck, setDeck] = useState<PlayingCard[]>([])
  const [currentPlayerIndex, setCurrentPlayerIndex] = useState(0)
  const [drinkCounter, setDrinkCounter] = useState(0)
  const [gameResults, setGameResults] = useState<Record<string, number>>({})
  const [showResult, setShowResult] = useState(false)
  const [amountToDrink, setAmountToDrink] = useState(0)
  const [drawnCards, setDrawnCards] = useState<PlayingCard[]>([])
  const [lastBet, setLastBet] = useState<BetType | null>(null)
  const [isCorrect, setIsCorrect] = useState<boolean | null>(null)
  const [isRevealing, setIsRevealing] = useState(false)
  const [canContinue, setCanContinue] = useState(false)
  const [cardHistory, setCardHistory] = useState<PlayingCard[]>([])
  const [totalCardsDrawn, setTotalCardsDrawn] = useState(0)
  const [turnsDone, setTurnsDone] = useState(0)
  // Mode Soirée : la manche s'arrête au bout de `soireeCap` tours de table (le paquet, lui, se recharge sans fin).
  const soireeCap = useSoireeCap('purple')
  const turnLimit = soireeCap !== null ? soireeCap * Math.max(1, players.length) : null
  const lastTurn = turnLimit !== null && turnsDone + 1 >= turnLimit
  // Flash « nouveau paquet mélangé » quand le paquet épuisé est rebouclé.
  const [newDeckFlash, setNewDeckFlash] = useState(false)
  const [started, setStarted] = useState(false)
  // Bilan de fin : le jeu n'a pas de fin naturelle, ← y mène après confirmation.
  const [ended, setEnded] = useState(false)
  const session = useResumableLocalGame<PurpleSave>(SAVE_ID, SAVE_VERSION, (s) =>
    isSameLocalTable(s.playerIds, players)
  )
  /** Une partie ne doit être créditée qu'une seule fois, même si on quitte deux fois. */
  const gameCountedRef = useRef(false)

  useEffect(() => { setIsMounted(true) }, [])
  // Tant qu'une reprise est proposée, on ne distribue rien : c'est le joueur qui
  // tranche entre reprendre et repartir de zéro.
  useEffect(() => {
    if (!isMounted || !session.ready || session.pending || started) return
    if (players.length < 2) return
    initializeGame()
    setStarted(true)
  }, [isMounted, session.ready, session.pending, started, players.length])

  // Sauvegarde à chaque changement significatif : un swipe retour ne doit plus
  // coûter la partie.
  useEffect(() => {
    if (!started) return
    session.save({
      playerIds: players.map(p => p.id),
      deck,
      currentPlayerIndex,
      drinkCounter,
      gameResults,
      cardHistory,
      totalCardsDrawn,
      turnsDone,
    })
  }, [started, deck, currentPlayerIndex, drinkCounter, gameResults, cardHistory, totalCardsDrawn, turnsDone])

  const resumeSavedGame = () => {
    const saved = session.accept()
    if (!saved) return
    // Table différente : la sauvegarde ne correspond plus à ce qui vient d'être
    // demandé, on la jette et on démarre une partie neuve.
    if (!isSameLocalTable(saved.playerIds, players)) {
      session.discard()
      return
    }
    setDeck(saved.deck)
    setCurrentPlayerIndex(saved.currentPlayerIndex)
    setDrinkCounter(saved.drinkCounter)
    setGameResults(saved.gameResults)
    setCardHistory(saved.cardHistory)
    setTotalCardsDrawn(saved.totalCardsDrawn)
    setTurnsDone(saved.turnsDone ?? 0)
    setShowResult(false)
    setDrawnCards([])
    setLastBet(null)
    setIsCorrect(null)
    setIsRevealing(false)
    setCanContinue(false)
    setStarted(true)
  }

  const createDeck = (): PlayingCard[] => {
    const values: CardValue[] = ['2','3','4','5','6','7','8','9','10','V','D','R','A']
    return cardSuits.flatMap(suit =>
      values.map(value => ({ value, suit, color: (suit === '♥' || suit === '♦') ? 'red' : 'black' }))
    )
  }

  const shuffleDeck = (d: PlayingCard[]): PlayingCard[] => {
    const s = [...d]
    for (let i = s.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [s[i], s[j]] = [s[j], s[i]]
    }
    return s
  }

  const initializeGame = () => {
    if (!players.length) return
    // Nouvelle partie : elle a le droit d'être comptée à son tour.
    gameCountedRef.current = false
    setDeck(shuffleDeck(createDeck()))
    setCurrentPlayerIndex(Math.floor(Math.random() * players.length))
    setDrinkCounter(0)
    setGameResults({})
    setShowResult(false)
    setDrawnCards([])
    setLastBet(null)
    setIsCorrect(null)
    setIsRevealing(false)
    setCanContinue(false)
    setCardHistory([])
    setTotalCardsDrawn(0)
    setTurnsDone(0)
  }

  const handleBet = (bet: BetType) => {
    if (isRevealing) return
    const config = PURPLE_BET_META[bet]
    // Si pas assez de cartes, on mélange un nouveau paquet et on l'ajoute aux
    // restantes — la partie ne s'arrête jamais faute de cartes.
    let currentDeck = [...deck]
    if (currentDeck.length < config.cards) {
      currentDeck = [...currentDeck, ...shuffleDeck(createDeck())]
      setNewDeckFlash(true)
      setTimeout(() => setNewDeckFlash(false), 4000)
    }
    const drawn = currentDeck.slice(0, config.cards)
    const counter = drinkCounter
    setDeck(currentDeck.slice(config.cards))
    setTotalCardsDrawn(prev => prev + config.cards)
    setDrawnCards(drawn)
    setLastBet(bet)
    setIsRevealing(true)

    setTimeout(() => {
      const player = players[currentPlayerIndex]
      const correct = checkBetResult(bet, drawn)
      setIsCorrect(correct)
      setCardHistory(prev => [...prev, ...drawn].slice(-6))

      if (correct) {
        setDrinkCounter(prev => prev + config.gulps)
        setCanContinue(true)
      } else {
        const total = counter + config.gulps
        setAmountToDrink(total)
        setGameResults(prev => ({ ...prev, [player.id]: (prev[player.id] || 0) + total }))
        setDrinkCounter(0)
        setShowResult(true)
      }
      setIsRevealing(false)
    }, 700)
  }

  // Gardes : un double toucher sur « Passer » ou « Compris » sautait un joueur.
  const handleContinue = () => {
    if (!canContinue) return
    setDrawnCards([]); setLastBet(null); setIsCorrect(null); setCanContinue(false)
  }

  /** Le tour du joueur se termine : la main passe, sauf au dernier tour de table d'une soirée (bilan). */
  const endTurn = () => {
    const done = turnsDone + 1
    setTurnsDone(done)
    if (turnLimit !== null && done >= turnLimit) {
      creditGame()
      session.clear()
      setEnded(true)
      return
    }
    setCurrentPlayerIndex(prev => (prev + 1) % Math.max(1, players.length))
  }

  const handlePass = () => {
    if (!canContinue) return
    endTurn()
    setDrawnCards([]); setLastBet(null); setIsCorrect(null); setCanContinue(false)
  }

  const closeResult = () => {
    if (!showResult) return
    setShowResult(false)
    endTurn()
    setDrawnCards([]); setLastBet(null)
  }

  const creditGame = () => {
    // Garde de réentrance : le bouton retour peut être tapé deux fois avant que
    // la navigation ne démonte l'écran — la partie ne doit compter qu'une fois.
    if (gameCountedRef.current) return
    gameCountedRef.current = true
    // Quittée avant la première carte : la partie reste dans les statistiques
    // du téléphone, pas dans le classement de tout le site (comme en ligne).
    const tally: LocalTallyOptions | undefined = totalCardsDrawn === 0 ? { tally: 'skip' } : undefined
    players.forEach(p => updatePlayerStats(p.id, 'purple', { gamesPlayed: 1, totalDrinks: gameResults[p.id] || 0 }, tally))
  }

  const quitGame = () => {
    creditGame()
    // Une partie terminée ne doit rien laisser derrière elle.
    session.clear()
    onGameEnd()
  }

  // ← en pleine partie : on ne sort plus sans un mot, la table voit d'abord
  // qui a bu combien (les gorgées n'étaient affichées nulle part en local).
  const askFinish = async () => {
    if (isRevealing) return
    // Aucune carte tirée : rien à résumer, on sort comme avant.
    if (totalCardsDrawn === 0) {
      quitGame()
      return
    }
    const ok = await confirm({
      title: t('endConfirm.title'),
      description: t('endConfirm.description'),
      confirmLabel: t('endConfirm.confirm'),
      cancelLabel: t('endConfirm.cancel'),
      tone: 'primary',
    })
    if (!ok) return
    creditGame()
    session.clear()
    setShowResult(false)
    setEnded(true)
  }

  const replay = () => {
    initializeGame()
    setEnded(false)
  }

  // ↺ effaçait tout au premier toucher (gorgées de chacun, compteur, paquet),
  // sauvegarde de reprise comprise : un doigt qui ripe en passant le téléphone
  // suffisait. Confirmation, et la partie effacée compte quand même dans les
  // statistiques si des cartes ont été tirées.
  const askRestart = async () => {
    // Pendant la révélation, le minuteur du pari appliquerait son verdict à
    // la partie neuve.
    if (isRevealing) return
    const ok = await confirm({
      title: tCommon('confirmRestart.title'),
      description: tCommon('confirmRestart.description'),
      confirmLabel: tCommon('confirmRestart.confirm'),
      cancelLabel: tCommon('confirmRestart.cancel'),
      tone: 'danger',
    })
    if (!ok) return
    if (totalCardsDrawn > 0) creditGame()
    initializeGame()
  }

  const currentPlayer = players[currentPlayerIndex]
  const nextPlayer = players[(currentPlayerIndex + 1) % Math.max(1, players.length)]

  if (!isMounted || !session.ready) return null
  if (!players || players.length < 2) return <div className="p-6 text-center text-red-300">{t('minPlayers')}</div>

  if (session.pending) {
    return <ResumeGamePrompt onResume={resumeSavedGame} onDiscard={session.discard} />
  }

  // ── Fin de partie : qui a bu combien, du plus arrosé au plus sobre ─────────
  if (ended) {
    const tally = [...players].sort((a, b) => (gameResults[b.id] ?? 0) - (gameResults[a.id] ?? 0))
    return (
      <GameShell title={t('title')} onBack={quitGame} maxWidth={576} contentClassName="gap-6">
        <EndHeading title={t('online.finishedTitle')}>
          <p>{t('online.totalCards', { count: totalCardsDrawn })}</p>
        </EndHeading>

        <EndScores title={t('tallyTitle')}>
          {tally.map((p, index) => (
            <RankingRow
              key={p.id}
              lead={index === 0 && (gameResults[p.id] ?? 0) > 0}
              figure={<PlayerCoaster player={p} className="h-11 w-11 text-xl" />}
              name={<PlayerName player={p} />}
              value={tCommon('sipsCount', { count: gameResults[p.id] ?? 0 })}
            />
          ))}
        </EndScores>

        <EndActionDock
          voiceGutter={false}
          feedback={<FirstGameFeedbackCard variant="banner" mode="local" gameId="purple" />}
        >
          <Button variant="primary" size="page" className="w-full" onClick={replay}>
            {tCommon('replay')}
          </Button>
          <Button variant="quiet" size="game" className="w-full" onClick={quitGame}>
            {tCommon('quit')}
          </Button>
        </EndActionDock>
      </GameShell>
    )
  }

  const deciding = isCorrect === true && canContinue
  const currentName = currentPlayer?.name ?? ''

  // Le seul vrai choix du jeu, sous le pouce, avec ce qu'il engage : relancer
  // le compteur, ou le refiler au joueur suivant (il ne retombe pas à zéro).
  const decisionBar = deciding ? (
    <div className="flex w-full flex-col gap-2">
      <p className="text-balance text-center font-poster text-[28px] leading-none">
        {t('decision.stake', { count: drinkCounter, name: currentName })}
      </p>
      <Button
        variant="primary"
        size="page"
        className="w-full whitespace-normal"
        onClick={handleContinue}
      >
        <span className="line-clamp-2">{t('decision.continue', { name: currentName })}</span>
      </Button>
      <Button
        variant="quiet"
        size="game"
        className="w-full whitespace-normal leading-none"
        onClick={handlePass}
      >
        <span className="line-clamp-2">
          {lastTurn ? tSoiree('seeResults') : t('decision.pass', { name: nextPlayer?.name ?? '', count: drinkCounter })}
        </span>
      </Button>
    </div>
  ) : undefined

  return (
    <>
      {confirmDialog}
      {/* Clé nulle avant la donne : le premier joueur tiré au sort sert de
          point de départ, sans flash ; ensuite, chaque changement de main. */}
      <PassPhoneOverlay
        playerKey={started ? currentPlayer?.id : null}
        name={currentName}
        avatar={currentPlayer ? <PlayerIcon player={currentPlayer} size="lg" className="h-20 w-20 text-6xl" /> : undefined}
        enabled={!showResult}
      />
      <GameShell
        title={t('title')}
        headerSubtitle={
          soireeCap !== null
            ? tSoiree('cap.tableRounds', {
                current: Math.min(Math.floor(turnsDone / Math.max(1, players.length)) + 1, soireeCap),
                max: soireeCap,
              })
            : t('cardsLeft', { count: deck.length })
        }
        onBack={() => void askFinish()}
        maxWidth={700}
        headerRight={
          <Button
            variant="outline"
            size="gameIcon"
            onClick={() => void askRestart()}
            aria-label={tCommon('confirmRestart.confirm')}
            title={tCommon('confirmRestart.confirm')}
          >
            <RotateCcw aria-hidden className="h-5 w-5" />
          </Button>
        }
        actionBar={decisionBar}
        contentClassName={deciding ? DECISION_PADDING : undefined}
      >
        <div className="space-y-3 sm:space-y-4">

          {/* ── Joueur au tour + compteur ──────────────────────────────── */}
          <section className="flex flex-col items-center gap-2">
            <div className="flex max-w-full items-center gap-3">
              {currentPlayer && <PlayerCoaster player={currentPlayer} className="h-16 w-16 text-3xl" />}
              <div className="min-w-0">
                <p className="text-[15px] font-bold text-pop">{t('yourTurn')}</p>
                <p className="break-words font-poster text-[44px] leading-[1.1]">
                  {currentPlayer && <PlayerName player={currentPlayer} />}
                </p>
              </div>
            </div>
            <PurplePotRow
              counter={drinkCounter}
              cardsLeft={deck.length}
              newDeck={newDeckFlash}
              showCards={soireeCap !== null}
            />
          </section>

          {/* ── Cartes tirées : dos le temps de la révélation, puis retournées ── */}
          {drawnCards.length > 0 && (
            <section className="on-felt rounded-[22px] border-[3px] border-coal bg-felt p-3 text-cream sm:p-4">
              <PurpleDrawnCards cards={drawnCards} hidden={isRevealing} drawKey={totalCardsDrawn} />
              {isRevealing && (
                <p className="mt-3 text-center font-poster text-[28px] leading-none motion-safe:animate-pulse">{t('revealing')}</p>
              )}
            </section>
          )}
          {deciding && (
            <p className="flex items-center justify-center gap-1.5 text-balance rounded-2xl border-2 border-coal bg-emerald-600 px-2 py-1.5 text-center font-poster text-[24px] leading-none text-cream sm:gap-2 sm:px-4 sm:py-2 sm:text-[26px]">
              <Check aria-hidden className="h-5 w-5 shrink-0" strokeWidth={3} />
              {t('correct', { count: lastBet ? PURPLE_BET_META[lastBet].gulps : 0 })}
            </p>
          )}

          {/* Toujours montée : une région live créée avec son texte est souvent
              tue. L'échec passe par le dialogue de verdict. */}
          <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
            {deciding
              ? `${drawnCards.map(c => `${c.value} ${c.suit}`).join(', ')}. ${t('correct', { count: lastBet ? PURPLE_BET_META[lastBet].gulps : 0 })}`
              : ''}
          </p>

          {/* ── Paris ─────────────────────────────────────────────────── */}
          {!canContinue && !showResult && (
            <section data-tour="game-action" className="space-y-3">
              <h2 className="text-center font-poster text-[30px] leading-[0.95]">
                {t('chooseBet')}
              </h2>
              <PurpleBetGrid label={t('chooseBet')}>
                {PURPLE_BET_TYPES.map(bet => (
                  <PurpleBetButton key={bet} bet={bet} onClick={() => handleBet(bet)} disabled={isRevealing} />
                ))}
              </PurpleBetGrid>
            </section>
          )}

          <PurpleHistory cards={cardHistory} />
        </div>
      </GameShell>

      {/* ── Verdict : qui boit combien ─────────────────────────────────── */}
      <PurpleVerdictDialog
        open={showResult}
        name={currentName}
        amount={amountToDrink}
        cards={drawnCards}
        onDismiss={closeResult}
      >
        <Button
          variant="primary"
          size="gameLg"
          className="h-auto min-h-[3.5rem] w-full whitespace-normal py-2"
          onClick={closeResult}
        >
          {lastTurn ? tSoiree('seeResults') : t('nextTurn', { name: nextPlayer?.name ?? '' })}
        </Button>
      </PurpleVerdictDialog>
    </>
  )
}
