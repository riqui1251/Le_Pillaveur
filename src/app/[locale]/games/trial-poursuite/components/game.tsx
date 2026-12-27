"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { motion } from 'framer-motion'
import { PlayerCoaster } from '@/components/ui/PlayerCoaster'
import { GameShell } from '@/components/game/GameShell'
import { ResumeGamePrompt } from '@/components/game/ResumeGamePrompt'
import { EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { cn } from '@/lib/utils'
import { Player as BasePlayer, PlayerPreferences } from '@/lib/players'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { PlayerName } from '@/components/ui/PlayerName'
import { EndConfetti } from '@/components/online/EndConfetti'
import { FirstGameFeedbackCard } from '@/components/feedback/FirstGameFeedbackCard'
import { Clock } from 'lucide-react'
import { isSameLocalTable, useResumableLocalGame } from '@/lib/game-session'

interface GamePlayer extends Omit<BasePlayer, 'stats' | 'createdAt'> {
  score: number
  drinks: number
  wins: number
  stats?: {
    gamesPlayed: number;
    wins: number;
    totalDrinks: number;
    favoriteGame?: string;
    lastPlayed?: number;
  }
  createdAt?: number
  preferences: PlayerPreferences
  id: string
}

interface GameProps {
  players: BasePlayer[]
  onGameEnd: () => void
  difficulty: Difficulty
  updatePlayerStats?: (playerId: string, gameId: string, stats: { gamesPlayed: number; totalDrinks?: number; wins?: number }) => void
}

type Difficulty = 'facile' | 'normal' | 'difficile' | 'extreme'

type ChallengeCategory =
  | 'geographie'
  | 'divertissement'
  | 'histoire'
  | 'artsEtLitterature'
  | 'sciencesEtNature'
  | 'sportsEtLoisirs'

const CATEGORY_ORDER: ChallengeCategory[] = [
  'geographie',
  'divertissement',
  'histoire',
  'artsEtLitterature',
  'sciencesEtNature',
  'sportsEtLoisirs',
]

const DIFFICULTY_CONFIG = {
  facile: {
    timePerChallenge: 60,
    maxChallenges: 3,
    drinkPenalty: 1,
    drinksOnComplete: 0,
    drinksOnFail: 2
  },
  normal: {
    timePerChallenge: 45,
    maxChallenges: 4,
    drinkPenalty: 1,
    drinksOnComplete: 0,
    drinksOnFail: 3
  },
  difficile: {
    timePerChallenge: 30,
    maxChallenges: 5,
    drinkPenalty: 2,
    drinksOnComplete: 0,
    drinksOnFail: 4
  },
  extreme: {
    timePerChallenge: 20,
    maxChallenges: 6,
    drinkPenalty: 2,
    drinksOnComplete: 0,
    drinksOnFail: 5
  }
}

const CATEGORY_CONFIG: Record<ChallengeCategory, {
  color: string
  order: number
  icon: string
  tokenColor: string
  neededTokenColor?: string
}> = {
  geographie: {
    color: 'bg-blue-500',
    order: 1,
    icon: '🌍',
    tokenColor: 'blue'
  },
  divertissement: {
    color: 'bg-red-500',
    order: 2,
    icon: '🎬',
    tokenColor: 'red',
    neededTokenColor: 'blue'
  },
  histoire: {
    color: 'bg-purple-500',
    order: 3,
    icon: '🏛️',
    tokenColor: 'purple',
    neededTokenColor: 'red'
  },
  artsEtLitterature: {
    color: 'bg-yellow-500',
    order: 4,
    icon: '📚',
    tokenColor: 'yellow',
    neededTokenColor: 'purple'
  },
  sciencesEtNature: {
    color: 'bg-green-500',
    order: 5,
    icon: '🔬',
    tokenColor: 'green',
    neededTokenColor: 'yellow'
  },
  sportsEtLoisirs: {
    color: 'bg-orange-500',
    order: 6,
    icon: '⚽',
    tokenColor: 'orange',
    neededTokenColor: 'green'
  }
}

// Classes écrites en entier : Tailwind ne génère pas un nom composé à l'exécution.
const TOKEN_FILL: Record<string, string> = {
  blue: 'bg-blue-500',
  red: 'bg-red-500',
  purple: 'bg-purple-500',
  yellow: 'bg-yellow-500',
  green: 'bg-green-500',
  orange: 'bg-orange-500',
}

type GameState = 'preparing' | 'playing' | 'completed' | 'failed'

// Reprise de partie : six catégories à franchir par joueur, chacun son tour —
// une course qui dure, et que le moindre retour arrière effaçait. L'état est du
// JSON pur ; les profils n'y sont pas copiés (avatars compris) : la sauvegarde
// ne porte que des identifiants et des gorgées, le reste revient de la table.
const SAVE_ID = 'trial-poursuite'
const SAVE_VERSION = 1

type TrialSave = {
  /** Difficulté de la partie sauvegardée : la reprise la garde, même si la page a été rechargée sur « normal ». */
  difficulty: Difficulty
  /** Ordre de passage de la partie : `currentPlayerIndex` s'y réfère. */
  playerIds: string[]
  drinksByPlayer: Record<string, number>
  currentPlayerIndex: number
  currentChallenge: string
  currentCategory: ChallengeCategory
  /** Secondes restantes au chrono : un rechargement n'offre pas de temps en plus. */
  timeLeft: number
  gameState: GameState
  challengesCompleted: number
  challengesFailed: number
  playerTokens: Record<string, string[]>
  playerProgress: Record<string, number>
  /** Fenêtre de résultat ouverte : les gorgées d'un échec ne sont comptées qu'au « joueur suivant ». */
  showResultDialog: boolean
  resultMessage: string
}

export default function Game({ players: initialPlayers, onGameEnd, difficulty = 'normal', updatePlayerStats }: GameProps) {
  const t = useTranslations('games.trial-poursuite')
  const tc = useTranslations('common')
  const statsFlushedRef = useRef(false)
  // La difficulté vient de la page, sauf reprise : la partie continue alors avec
  // la sienne (la page, rechargée ou quittée pour l'onglet de configuration —
  // qui démonte le jeu —, peut en afficher une autre).
  const [activeDifficulty, setActiveDifficulty] = useState<Difficulty>(difficulty)
  const [started, setStarted] = useState(false)
  const session = useResumableLocalGame<TrialSave>(SAVE_ID, SAVE_VERSION, (s) =>
    isSameLocalTable(s.playerIds, initialPlayers)
  )
  /** Chrono à reprendre au prochain démarrage du minuteur (reprise d'un défi en cours). */
  const resumeTimeLeftRef = useRef<number | null>(null)

  const trialChallenges = useMemo(
    () => t.raw('challenges') as Record<ChallengeCategory, string[]>,
    [t]
  )

  const getCategoryLabel = useCallback(
    (category: ChallengeCategory) => t(`categories.${category}`),
    [t]
  )

  const [players, setPlayers] = useState<GamePlayer[]>(
    initialPlayers.map(p => ({
      ...p,
      score: 0,
      drinks: 0,
      wins: 0,
      preferences: p.preferences || { color: 'bg-blue-500', icon: '👤' }
    }))
  )
  const [currentPlayerIndex, setCurrentPlayerIndex] = useState(0)
  const [currentChallenge, setCurrentChallenge] = useState('')
  const [currentCategory, setCurrentCategory] = useState<ChallengeCategory>('geographie')
  const [timeLeft, setTimeLeft] = useState(0)
  const [isActive, setIsActive] = useState(false)
  const [challengesCompleted, setChallengesCompleted] = useState(0)
  const [challengesFailed, setChallengesFailed] = useState(0)
  const [gameState, setGameState] = useState<GameState>('preparing')
  const [round, setRound] = useState(1)
  const [showConfetti, setShowConfetti] = useState(false)
  const [showResultDialog, setShowResultDialog] = useState(false)
  const [resultMessage, setResultMessage] = useState('')
  const [showEndDialog, setShowEndDialog] = useState(false)
  const [finalResults, setFinalResults] = useState<GamePlayer[]>([])
  const [playerTokens, setPlayerTokens] = useState<Record<string, string[]>>({})
  const [unlockedCategories, setUnlockedCategories] = useState<ChallengeCategory[]>(['geographie'])
  const [playerProgress, setPlayerProgress] = useState<Record<string, number>>({})
  const [currentCategoryIndex, setCurrentCategoryIndex] = useState(0)
  const [isAllCategoriesCompleted, setIsAllCategoriesCompleted] = useState(false)

  const config = DIFFICULTY_CONFIG[activeDifficulty]
  const currentPlayer = players[currentPlayerIndex]

  const startTimer = useCallback(() => {
    // Reprise d'un défi en cours : le chrono repart d'où il s'était arrêté.
    const resumedTimeLeft = resumeTimeLeftRef.current
    resumeTimeLeftRef.current = null
    setTimeLeft(resumedTimeLeft ?? config.timePerChallenge)
    setIsActive(true)

    const timer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          clearInterval(timer)
          setIsActive(false)
          setGameState('failed')
          setChallengesFailed(prevFailed => prevFailed + 1)
          setResultMessage(t('timeout', { name: currentPlayer.name, count: config.drinksOnFail }))
          setShowResultDialog(true)
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return timer
  }, [config, currentPlayer.name, t])

  const generateNewChallenge = useCallback(() => {
    const currentPlayerId = currentPlayer.id
    const playerCurrentProgress = playerProgress[currentPlayerId] || 0

    if (playerCurrentProgress >= CATEGORY_ORDER.length) {
      setIsAllCategoriesCompleted(true)
      setGameState('completed')
      return
    }

    const targetCategory = CATEGORY_ORDER[playerCurrentProgress]
    const challenges = trialChallenges[targetCategory]
    const randomChallenge = challenges[Math.floor(Math.random() * challenges.length)]

    setCurrentChallenge(randomChallenge)
    setCurrentCategory(targetCategory)
    setGameState('playing')
  }, [currentPlayer.id, playerProgress, trialChallenges])

  // Démarrage — jamais tant qu'une reprise est proposée : le joueur doit pouvoir
  // dire non avant qu'un défi ne soit tiré et que le chrono ne tourne.
  useEffect(() => {
    if (!session.ready || session.pending || started) return
    setStarted(true)
  }, [session.ready, session.pending, started])

  useEffect(() => {
    if (started && gameState === 'preparing') {
      generateNewChallenge()
    }
  }, [started, gameState, generateNewChallenge])

  useEffect(() => {
    if (gameState === 'playing') {
      const timer = startTimer()
      return () => clearInterval(timer)
    }
  }, [gameState, startTimer])

  // Sauvegarde continue tant que la course n'est pas gagnée (le chrono compris :
  // une écriture par seconde pendant un défi, quelques centaines d'octets).
  useEffect(() => {
    if (!started || showEndDialog || isAllCategoriesCompleted) return
    session.save({
      difficulty: activeDifficulty,
      playerIds: players.map(p => p.id),
      drinksByPlayer: Object.fromEntries(players.map(p => [p.id, p.drinks])),
      currentPlayerIndex,
      currentChallenge,
      currentCategory,
      timeLeft,
      gameState,
      challengesCompleted,
      challengesFailed,
      playerTokens,
      playerProgress,
      showResultDialog,
      resultMessage,
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, showEndDialog, isAllCategoriesCompleted, activeDifficulty, players, currentPlayerIndex,
      currentChallenge, currentCategory, timeLeft, gameState, challengesCompleted, challengesFailed,
      playerTokens, playerProgress, showResultDialog, resultMessage])

  // Course gagnée : une partie terminée ne doit rien laisser derrière elle.
  useEffect(() => {
    if (!started || !(showEndDialog || isAllCategoriesCompleted)) return
    session.clear()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, showEndDialog, isAllCategoriesCompleted])

  const resumeSavedGame = () => {
    const saved = session.accept()
    if (!saved) return
    // Table différente : les jetons et les gorgées iraient à des gens qui n'ont
    // pas joué cette course. On jette la sauvegarde, une partie neuve démarre.
    if (!isSameLocalTable(saved.playerIds, initialPlayers)) {
      session.discard()
      return
    }
    // Réhydratation dans l'ordre de passage sauvegardé : les profils viennent
    // de la table courante, la sauvegarde ne connaît que des identifiants.
    const byId = new Map(initialPlayers.map(p => [p.id, p]))
    const restoredPlayers: GamePlayer[] = saved.playerIds
      .map(id => byId.get(id))
      .filter((p): p is BasePlayer => Boolean(p))
      .map(p => ({
        ...p,
        score: 0,
        drinks: saved.drinksByPlayer[p.id] ?? 0,
        wins: 0,
        preferences: p.preferences || { color: 'bg-blue-500', icon: '👤' }
      }))
    const restoredIndex = Math.min(Math.max(0, saved.currentPlayerIndex), restoredPlayers.length - 1)
    // Défi en cours : le chrono reprend là où il en était (sinon il repartirait plein).
    resumeTimeLeftRef.current = saved.gameState === 'playing' && saved.timeLeft > 0 ? saved.timeLeft : null
    setActiveDifficulty(saved.difficulty in DIFFICULTY_CONFIG ? saved.difficulty : activeDifficulty)
    setPlayers(restoredPlayers)
    setCurrentPlayerIndex(restoredIndex)
    setCurrentChallenge(saved.currentChallenge)
    setCurrentCategory(saved.currentCategory)
    setTimeLeft(saved.timeLeft)
    setIsActive(false)
    setChallengesCompleted(saved.challengesCompleted)
    setChallengesFailed(saved.challengesFailed)
    setPlayerTokens(saved.playerTokens)
    setPlayerProgress(saved.playerProgress)
    setIsAllCategoriesCompleted(false)
    setResultMessage(saved.resultMessage)
    setShowResultDialog(saved.showResultDialog)
    setShowEndDialog(false)
    setGameState(saved.gameState)
    setStarted(true)
  }

  const completeChallenge = () => {
    setIsActive(false)
    setGameState('completed')
    setChallengesCompleted(prev => prev + 1)

    const newTokenColor = CATEGORY_CONFIG[currentCategory].tokenColor
    const currentPlayerId = currentPlayer.id

    setPlayerTokens(prev => ({
      ...prev,
      [currentPlayerId]: [...(prev[currentPlayerId] || []), newTokenColor]
    }))

    const newProgress = (playerProgress[currentPlayerId] || 0) + 1

    setPlayerProgress(prev => ({
      ...prev,
      [currentPlayerId]: newProgress
    }))

    if (newProgress >= CATEGORY_ORDER.length) {
      setIsAllCategoriesCompleted(true)
      setResultMessage(t('victoryMessage', { name: currentPlayer.name }))
      setShowResultDialog(true)
      setGameState('completed')
      setFinalResults([...players])
      setShowEndDialog(true)
      return
    }

    setResultMessage(t('successMessage', {
      name: currentPlayer.name,
      category: getCategoryLabel(currentCategory),
    }))
    setShowResultDialog(true)
  }

  const failChallenge = () => {
    setIsActive(false)
    setGameState('failed')
    setChallengesFailed(prev => prev + 1)
    setResultMessage(t('failMessage', {
      name: currentPlayer.name,
      count: config.drinksOnFail,
    }))
    setShowResultDialog(true)
  }

  const nextPlayer = () => {
    const wasSuccess = gameState === 'completed'
    const drinksToAdd = wasSuccess ? 0 : config.drinksOnFail

    if (drinksToAdd > 0) {
      setPlayers(prev => prev.map((p, i) =>
        i === currentPlayerIndex ? { ...p, drinks: p.drinks + drinksToAdd } : p
      ))
    }

    if (isAllCategoriesCompleted) {
      setGameState('completed')
      setFinalResults([...players])
      setShowEndDialog(true)
      return
    }

    const nextIndex = (currentPlayerIndex + 1) % players.length
    setCurrentPlayerIndex(nextIndex)

    setGameState('preparing')
    setShowResultDialog(false)
  }

  const handleFinish = () => {
    if (!statsFlushedRef.current) {
      statsFlushedRef.current = true
      players.forEach(p => {
        updatePlayerStats?.(p.id, 'trial-poursuite', {
          gamesPlayed: 1,
          totalDrinks: p.drinks,
        })
      })
    }
    // Quitter clôt la partie : rien à proposer de reprendre la prochaine fois.
    session.clear()
    onGameEnd()
  }

  const restartGame = () => {
    session.clear()
    statsFlushedRef.current = false
    setPlayers(
      initialPlayers.map(p => ({
        ...p,
        score: 0,
        drinks: 0,
        wins: 0,
        preferences: p.preferences || { color: 'bg-blue-500', icon: '👤' }
      }))
    )
    setCurrentPlayerIndex(0)
    setCurrentCategoryIndex(0)
    setChallengesCompleted(0)
    setChallengesFailed(0)
    setPlayerTokens({})
    setPlayerProgress({})
    setIsAllCategoriesCompleted(false)
    setGameState('preparing')
    setShowEndDialog(false)
    setIsActive(false)
    setTimeLeft(0)
  }

  const getChallengeCategoryConfig = (category: ChallengeCategory) => {
    return CATEGORY_CONFIG[category]
  }

  const getTimerColor = () => (timeLeft <= 5 ? 'animate-pulse text-red-300' : '')

  const winner = useMemo(() => {
    if (gameState !== 'completed') return null
    return players.reduce((prev, current) => {
      const currentTokens = playerTokens[current.id]?.length || 0
      const prevTokens = playerTokens[prev.id]?.length || 0
      return currentTokens > prevTokens ? current : prev
    })
  }, [players, gameState, playerTokens])

  const currentProgress = playerProgress[currentPlayer.id] || 0
  const categoryLabel = getCategoryLabel(currentCategory)
  const difficultyLabel = t(`difficulties.${activeDifficulty}`)

  // Tant que le stockage n'est pas lu, ni plateau ni proposition : pas de
  // plateau qui clignote avant l'écran de reprise.
  if (!session.ready) return null

  if (session.pending) {
    return <ResumeGamePrompt onResume={resumeSavedGame} onDiscard={session.discard} />
  }

  const panel = 'rounded-[18px] border-[2.5px] border-line bg-sheet p-4 sm:p-5'
  const sectionTitle = 'font-poster text-[28px] leading-none text-pop'
  const coaster = (player: GamePlayer) => <PlayerCoaster player={player} className="h-11 w-11 text-xl" />

  return (
    <GameShell
      title={t('title')}
      headerSubtitle={t('headerStatus', { current: Math.min(currentProgress + 1, CATEGORY_ORDER.length), total: CATEGORY_ORDER.length })}
      onBack={onGameEnd}
      maxWidth={640}
      actionBar={
        currentChallenge && gameState === 'playing' ? (
          <div className="mb-1 flex w-full flex-col gap-2">
            <Button variant="primary" size="gameLg" onClick={completeChallenge} className="w-full">
              {t('challengeSuccess')}
            </Button>
            <Button variant="quiet" size="game" onClick={failChallenge} className="w-full">
              {t('challengeFailed')}
            </Button>
          </div>
        ) : currentChallenge && gameState === 'failed' ? (
          <Button variant="quiet" size="gameLg" onClick={() => setGameState('failed')} className="mb-1 w-full">
            {t('willDrink')}
          </Button>
        ) : undefined
      }
    >
      {showConfetti && <EndConfetti rain pieces={200} className="z-[2]" />}

      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <PlayerCoaster player={currentPlayer} className="h-16 w-16 text-3xl" />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold text-pop">{t('yourTurn')}</p>
            <p className="truncate font-poster text-[44px] leading-[1.1]">
              <PlayerName player={currentPlayer} />
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Clock aria-hidden className="h-6 w-6" strokeWidth={2.6} />
            <span className={cn('font-poster text-[52px] leading-[0.8] tabular-nums', getTimerColor())}>{timeLeft}</span>
          </div>
        </div>

        {currentChallenge && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-[22px] border-[3px] border-line bg-sheet p-5 text-center"
          >
            <p className="text-[15px] font-bold text-pop">
              {getChallengeCategoryConfig(currentCategory).icon} {t('challengeLabel', { category: categoryLabel })}
              <span className="ml-2 text-ink">({difficultyLabel})</span>
            </p>
            <p className="mt-2 text-balance font-poster text-[34px] leading-[0.95]">{currentChallenge}</p>
          </motion.div>
        )}

        <div className={panel}>
          <h3 className={sectionTitle}>{t('playerProgressTitle', { name: currentPlayer.name })}</h3>
          <ul className="mt-3 flex flex-wrap gap-2">
            {CATEGORY_ORDER.map((category, index) => {
              const categoryConfig = getChallengeCategoryConfig(category)
              const currentPlayerProgress = playerProgress[currentPlayer.id] || 0
              const isCompleted = index < currentPlayerProgress
              const isCurrent = index === currentPlayerProgress
              const label = getCategoryLabel(category)

              return (
                <li
                  key={category}
                  className={cn(
                    'rounded-full border-2 border-line bg-sheet px-3 py-1 text-[15px] font-semibold',
                    isCompleted && 'bg-emerald-700 text-cream',
                    isCurrent && 'bg-gold text-coal'
                  )}
                >
                  <span aria-hidden className="mr-1">{categoryConfig.icon}</span>
                  {label}
                  {isCompleted && <span className="ml-1">✓</span>}
                </li>
              )
            })}
          </ul>
        </div>

        <div className={panel}>
          <h3 className={sectionTitle}>{t('playerTokens')}</h3>
          <ol className="mt-2">
            {players.map((player, index) => (
              <RankingRow
                key={player.id}
                figure={coaster(player)}
                name={<PlayerName player={player} />}
                value={`${playerProgress[player.id] || 0}/${CATEGORY_ORDER.length}`}
                mine={index === currentPlayerIndex}
                lead={false}
                note={
                  <span className="flex flex-wrap items-center gap-x-3">
                    <span className="flex items-center gap-1">
                      {playerTokens[player.id]?.map((token, i) => (
                        <span
                          key={i}
                          className={cn('h-4 w-4 rounded-full border-2 border-coal', TOKEN_FILL[token])}
                          title={t('tokensCount', { count: 1 })}
                        />
                      )) || <span>{t('noTokens')}</span>}
                    </span>
                    {player.drinks > 0 && <span>{t('sips', { count: player.drinks })}</span>}
                  </span>
                }
              />
            ))}
          </ol>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4">
          <Button variant="quiet" size="game" onClick={restartGame}>
            {t('restart')}
          </Button>
          <button
            type="button"
            onClick={handleFinish}
            className="min-h-[44px] text-[15px] font-bold underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line"
          >
            {tc('quit')}
          </button>
        </div>
      </div>

      <Dialog open={showResultDialog} onOpenChange={setShowResultDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="px-10 text-center">
              {gameState === 'completed' ? t('dialogSuccessTitle') : t('dialogFailTitle')}
            </DialogTitle>
          </DialogHeader>
          <p
            className={cn(
              'text-balance text-center font-poster text-[30px] leading-[0.95]',
              gameState !== 'completed' && 'text-red-300'
            )}
          >
            {resultMessage}
          </p>
          <DialogFooter>
            <Button variant="primary" size="gameLg" onClick={nextPlayer} className="w-full">
              {t('nextPlayer')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showEndDialog} onOpenChange={setShowEndDialog}>
        {/* Hauteur bornée et défilante : classement + avis de première partie
            peuvent dépasser un petit écran, et le pied (Rejouer) doit rester atteignable. */}
        <DialogContent className="max-h-[90dvh] overflow-y-auto [&>*]:min-w-0">
          <DialogHeader>
            <DialogTitle className="px-10 text-center">
              {t('gameCompletedTitle')}
            </DialogTitle>
          </DialogHeader>
          {winner && (
            <p className="text-center text-base font-semibold">
              {t('championLabel')} <PlayerName player={winner} />
            </p>
          )}
          <EndScores title={t('finalResults')}>
            {players
              .sort((a, b) => {
                const aTokens = playerTokens[a.id]?.length || 0
                const bTokens = playerTokens[b.id]?.length || 0
                return bTokens - aTokens
              })
              .map((player, index) => (
                <RankingRow
                  key={player.id}
                  position={index + 1}
                  figure={coaster(player)}
                  name={<PlayerName player={player} />}
                  value={playerTokens[player.id]?.length || 0}
                  note={
                    <span className="flex flex-wrap gap-x-3">
                      <span>{t('tokensCount', { count: playerTokens[player.id]?.length || 0 })}</span>
                      {player.drinks > 0 && <span>{t('sips', { count: player.drinks })}</span>}
                    </span>
                  }
                />
              ))}
          </EndScores>
          <FirstGameFeedbackCard mode="local" gameId="trial-poursuite" />
          <DialogFooter className="flex-col sm:flex-col">
            <Button variant="primary" size="page" onClick={restartGame} className="w-full">
              {tc('replay')}
            </Button>
            <Button variant="quiet" size="game" onClick={handleFinish} className="w-full">
              {t('backToMenu')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </GameShell>
  )
}
