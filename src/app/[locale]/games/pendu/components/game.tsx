"use client"

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { PlayerCoaster } from '@/components/ui/PlayerCoaster'
import { chipClass } from '@/components/ui/chip'
import { cn } from '@/lib/utils'
import { GameShell } from '@/components/game/GameShell'
import { ResumeGamePrompt } from '@/components/game/ResumeGamePrompt'
import { EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { Player as BasePlayer, PlayerPreferences } from '@/lib/players'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { PlayerName } from '@/components/ui/PlayerName'
import { EndConfetti } from '@/components/online/EndConfetti'
import { FirstGameFeedbackCard } from '@/components/feedback/FirstGameFeedbackCard'
import { Heart } from 'lucide-react'
import { isSameLocalTable, useResumableLocalGame } from '@/lib/game-session'
import {
  advancePenduGame,
  applyPenduHint,
  createPenduGame,
  DIFFICULTY_CONFIG,
  evaluatePenduRound,
  expirePenduTimer,
  guessPenduLetter,
  HINT_COST_SECONDS,
  MAX_HINTS,
  PENDU_ALPHABET,
  PENDU_SAVE_ID,
  PENDU_SAVE_VERSION,
  penduDisplayWord,
  penduHangmanStage,
  penduWinner,
  restorePenduSave,
  TIMEOUT_MARK,
  toPenduSave,
  type PenduDifficulty,
  type PenduSave,
  type PenduState,
} from '@/lib/pendu/engine'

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
  difficulty?: PenduDifficulty
  updatePlayerStats?: (playerId: string, gameId: string, stats: { gamesPlayed: number; totalDrinks?: number; wins?: number }) => void
}

// Types de styles de pendu
type HangmanStyle = 'classic' | 'modern' | 'space'

// Types de thèmes de couleur
type ColorTheme = 'default' | 'ocean' | 'sunset' | 'forest' | 'galaxy' | 'fire' | 'ice'

// Aplat derrière le dessin, au choix (noms via i18n)
const COLOR_THEME_STYLES = {
  default: 'bg-sheet',
  ocean: 'bg-sky-100',
  sunset: 'bg-orange-100',
  forest: 'bg-green-100',
  galaxy: 'bg-purple-100',
  fire: 'bg-red-100',
  ice: 'bg-blue-100',
}

// Composant SVG pour chaque étape du pendu
const HangmanStage = ({
  stage,
  style = 'classic',
  errorLabel,
}: {
  stage: number
  style?: HangmanStyle
  /** Écran du robot à la mort (style moderne), traduit par l'appelant. */
  errorLabel: string
}) => {
  // Couleurs selon le style
  const getStyleColors = (style: HangmanStyle) => {
    switch (style) {
      case 'modern':
        return {
          base: '#C0C0C0', // Métal
          rope: '#000000', // Noir
          head: '#FFE4C4', // Beige
          body: '#4169E1', // Bleu royal
          limbs: '#FF6347' // Rouge tomate
        }
      case 'space':
        return {
          base: '#708090', // Acier
          rope: '#00CED1', // Turquoise
          head: '#98FB98', // Vert alien
          body: '#4B0082', // Indigo
          limbs: '#FF1493' // Rose vif
        }
      default: // classic
        return {
          base: '#8B4513', // Marron pour le bois
          rope: '#654321', // Marron foncé pour la corde
          head: '#FFD700', // Doré pour la tête
          body: '#FF6B6B', // Rouge pour le corps
          limbs: '#4ECDC4' // Turquoise pour les membres
        }
    }
  }

  const stageColors = getStyleColors(style)

  // Rendu selon le style
  if (style === 'modern') {
    return (
      <svg viewBox="0 0 200 250" className="w-full h-full">
        {/* Gratte-ciel/Building */}
        {stage >= 1 && (
          <rect x="40" y="200" width="120" height="40" fill={stageColors.base} rx="2" />
        )}
        {stage >= 2 && (
          <rect x="95" y="50" width="10" height="200" fill={stageColors.base} rx="1" />
        )}
        {stage >= 3 && (
          <rect x="95" y="50" width="60" height="10" fill={stageColors.base} rx="1" />
        )}
        {/* Câble électrique */}
        {stage >= 4 && (
          <>
            <path d="M 155 60 Q 160 70 155 80 Q 150 90 155 100" stroke={stageColors.rope} strokeWidth="3" fill="none" />
            <circle cx="155" cy="100" r="5" fill="none" stroke={stageColors.rope} strokeWidth="2" />
          </>
        )}
        {/* Robot/Cyborg */}
        {stage >= 5 && (
          <>
            <rect x="145" y="110" width="20" height="20" fill={stageColors.head} rx="3" />
            <rect x="148" y="113" width="4" height="2" fill="#00FF00" />
            <rect x="152" y="113" width="4" height="2" fill="#00FF00" />
            <rect x="149" y="118" width="6" height="1" fill="#333" />
            {stage >= 8 && (
              <>
                <rect x="148" y="113" width="4" height="2" fill="#FF0000" />
                <rect x="152" y="113" width="4" height="2" fill="#FF0000" />
                <text x="155" y="125" fontSize="8" fill="#FF0000">{errorLabel}</text>
              </>
            )}
          </>
        )}
        {/* Corps mécanique */}
        {stage >= 6 && (
          <rect x="150" y="130" width="10" height="30" fill={stageColors.body} rx="2" />
        )}
        {/* Bras mécaniques */}
        {stage >= 7 && (
          <rect x="135" y="140" width="15" height="4" fill={stageColors.limbs} rx="1" />
        )}
        {stage >= 8 && (
          <>
            <rect x="160" y="140" width="15" height="4" fill={stageColors.limbs} rx="1" />
            <rect x="150" y="160" width="4" height="20" fill={stageColors.limbs} rx="1" />
            <rect x="156" y="160" width="4" height="20" fill={stageColors.limbs} rx="1" />
          </>
        )}
      </svg>
    )
  }

  if (style === 'space') {
    return (
      <svg viewBox="0 0 200 250" className="w-full h-full">
        {/* Station spatiale */}
        {stage >= 1 && (
          <ellipse cx="100" cy="230" rx="80" ry="15" fill={stageColors.base} />
        )}
        {stage >= 2 && (
          <rect x="96" y="80" width="8" height="150" fill={stageColors.base} rx="2" />
        )}
        {/* Bras robotique */}
        {stage >= 3 && (
          <>
            <rect x="96" y="80" width="40" height="6" fill={stageColors.base} rx="1" />
            <circle cx="136" cy="83" r="4" fill={stageColors.base} />
          </>
        )}
        {/* Rayon tracteur */}
        {stage >= 4 && (
          <>
            <path d="M 136 87 L 136 120" stroke={stageColors.rope} strokeWidth="3" strokeDasharray="5,3" />
            <circle cx="136" cy="120" r="8" fill="none" stroke={stageColors.rope} strokeWidth="2" opacity="0.7" />
          </>
        )}
        {/* Alien */}
        {stage >= 5 && (
          <>
            <ellipse cx="136" cy="140" rx="18" ry="15" fill={stageColors.head} stroke="#333" strokeWidth="2" />
            <ellipse cx="130" cy="135" rx="4" ry="6" fill="#000" />
            <ellipse cx="142" cy="135" rx="4" ry="6" fill="#000" />
            <ellipse cx="136" cy="148" rx="2" ry="1" fill="#333" />
            {stage >= 8 && (
              <>
                <line x1="126" y1="131" x2="134" y2="139" stroke="#FF0000" strokeWidth="2" />
                <line x1="134" y1="131" x2="126" y2="139" stroke="#FF0000" strokeWidth="2" />
                <line x1="138" y1="131" x2="146" y2="139" stroke="#FF0000" strokeWidth="2" />
                <line x1="146" y1="131" x2="138" y2="139" stroke="#FF0000" strokeWidth="2" />
              </>
            )}
          </>
        )}
        {/* Corps alien */}
        {stage >= 6 && (
          <ellipse cx="136" cy="175" rx="8" ry="20" fill={stageColors.body} />
        )}
        {/* Tentacules */}
        {stage >= 7 && (
          <path d="M 136 165 Q 120 175 115 190 Q 110 200 120 205" stroke={stageColors.limbs} strokeWidth="3" fill="none" />
        )}
        {stage >= 8 && (
          <>
            <path d="M 136 165 Q 152 175 157 190 Q 162 200 152 205" stroke={stageColors.limbs} strokeWidth="3" fill="none" />
            <path d="M 136 185 Q 125 195 120 210" stroke={stageColors.limbs} strokeWidth="3" fill="none" />
            <path d="M 136 185 Q 147 195 152 210" stroke={stageColors.limbs} strokeWidth="3" fill="none" />
          </>
        )}
        {/* Étoiles */}
        <g fill="#FFD700" opacity="0.8">
          <circle cx="30" cy="40" r="1" />
          <circle cx="170" cy="30" r="1.5" />
          <circle cx="50" cy="60" r="1" />
          <circle cx="160" cy="70" r="1" />
        </g>
      </svg>
    )
  }

  // Style classique par défaut
  return (
    <svg viewBox="0 0 200 250" className="w-full h-full">
      {/* Base - toujours visible sauf étape 0 */}
      {stage >= 1 && (
        <rect x="10" y="230" width="180" height="15" fill={stageColors.base} rx="2" />
      )}
      
      {/* Poteau vertical */}
      {stage >= 2 && (
        <rect x="30" y="20" width="8" height="210" fill={stageColors.base} rx="2" />
      )}
      
      {/* Barre horizontale */}
      {stage >= 3 && (
        <rect x="30" y="20" width="100" height="8" fill={stageColors.base} rx="2" />
      )}
      
      {/* Corde - Placée AVANT le corps et la tête pour être en arrière-plan */}
      {stage >= 4 && (
        <>
          <rect x="125" y="28" width="4" height="30" fill={stageColors.rope} rx="1" />
          <circle cx="127" cy="58" r="8" fill="none" stroke={stageColors.rope} strokeWidth="2" />
        </>
      )}
      
      {/* Corps - Placé AVANT la tête pour être en arrière-plan */}
      {stage >= 6 && (
        <rect x="125" y="95" width="4" height="60" fill={stageColors.body} rx="1" />
      )}
      
      {/* Bras gauche */}
      {stage >= 7 && (
        <line x1="127" y1="110" x2="105" y2="135" stroke={stageColors.limbs} strokeWidth="3" strokeLinecap="round" />
      )}
      
      {/* Bras droit et jambes (mort) */}
      {stage >= 8 && (
        <>
          {/* Bras droit */}
          <line x1="127" y1="110" x2="149" y2="135" stroke={stageColors.limbs} strokeWidth="3" strokeLinecap="round" />
          {/* Jambe gauche */}
          <line x1="127" y1="155" x2="110" y2="190" stroke={stageColors.limbs} strokeWidth="3" strokeLinecap="round" />
          {/* Jambe droite */}
          <line x1="127" y1="155" x2="144" y2="190" stroke={stageColors.limbs} strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      
      {/* Tête - Placée EN DERNIER pour être au premier plan */}
      {stage >= 5 && (
        <>
          <circle cx="127" cy="80" r="15" fill={stageColors.head} stroke="#333" strokeWidth="2" />
          {/* Yeux */}
          <circle cx="122" cy="76" r="2" fill="#333" />
          <circle cx="132" cy="76" r="2" fill="#333" />
          {/* Bouche */}
          <path d="M 120 85 Q 127 90 134 85" stroke="#333" strokeWidth="2" fill="none" />
          
          {/* Effet de mort - yeux en X (seulement à la mort) */}
          {stage >= 8 && (
            <>
              <g stroke="#FF0000" strokeWidth="2">
                <line x1="119" y1="73" x2="125" y2="79" />
                <line x1="125" y1="73" x2="119" y2="79" />
                <line x1="129" y1="73" x2="135" y2="79" />
                <line x1="135" y1="73" x2="129" y2="79" />
              </g>
            </>
          )}
        </>
      )}
      
      {/* Effet de particules de danger pour les dernières étapes */}
      {stage >= 7 && (
        <g>
          <circle cx="160" cy="40" r="2" fill="#FF0000" opacity="0.6">
            <animate attributeName="opacity" values="0.6;1;0.6" dur="1s" repeatCount="indefinite" />
          </circle>
          <circle cx="170" cy="60" r="1.5" fill="#FF4500" opacity="0.7">
            <animate attributeName="opacity" values="0.7;1;0.7" dur="1.2s" repeatCount="indefinite" />
          </circle>
          <circle cx="165" cy="80" r="1" fill="#FF6347" opacity="0.5">
            <animate attributeName="opacity" values="0.5;1;0.5" dur="0.8s" repeatCount="indefinite" />
          </circle>
        </g>
      )}
    </svg>
  )
}

export default function Game({ players: initialPlayers, onGameEnd, difficulty = 'normal', updatePlayerStats }: GameProps) {
  const t = useTranslations('games.pendu')
  const simCompliments = t.raw('compliments') as string[]
  const debMessages = t.raw('debMessages') as string[]
  const statsFlushedRef = useRef(false)
  /** Fin de partie atteinte : plus rien à sauvegarder, même si le minuteur s'égare ensuite. */
  const finishedRef = useRef(false)

  // La partie (mot, lettres, points, gorgées, tours) vit dans le moteur pur
  // src/lib/pendu/engine.ts ; ce composant garde l'affichage, le minuteur,
  // les fenêtres et les thèmes.
  const [game, setGame] = useState<PenduState | null>(null)
  const [started, setStarted] = useState(false)
  const session = useResumableLocalGame<PenduSave>(PENDU_SAVE_ID, PENDU_SAVE_VERSION, (s) =>
    s.difficulty === difficulty && isSameLocalTable(s.playerIds, initialPlayers)
  )

  const [showConfetti, setShowConfetti] = useState(false)
  const [showRoundDialog, setShowRoundDialog] = useState(false)
  const [roundResult, setRoundResult] = useState('')
  const [showEndDialog, setShowEndDialog] = useState(false)
  const [timeLeft, setTimeLeft] = useState(DIFFICULTY_CONFIG[difficulty].timerDuration)
  const [isTimerActive, setIsTimerActive] = useState(false)
  const [timerRef, setTimerRef] = useState<NodeJS.Timeout | null>(null)
  const [hangmanStyle, setHangmanStyle] = useState<HangmanStyle>('classic')
  const [colorTheme, setColorTheme] = useState<ColorTheme>('default')
  const [showThemeMenu, setShowThemeMenu] = useState(false)

  const config = DIFFICULTY_CONFIG[difficulty]
  const drawingFill = COLOR_THEME_STYLES[colorTheme]

  // Profils de la table (prop) + compteurs de la partie (moteur), dans l'ordre du moteur
  const players = useMemo<GamePlayer[]>(() => {
    const scores = game?.players ?? initialPlayers.map(p => ({ id: p.id, score: 0, drinks: 0, wins: 0 }))
    return scores.flatMap(({ id, score, drinks, wins }) => {
      const profile = initialPlayers.find(p => p.id === id)
      if (!profile) return []
      return [{
        ...profile,
        score,
        drinks,
        wins,
        preferences: profile.preferences || { color: 'bg-blue-500', icon: '👤' }
      }]
    })
  }, [game?.players, initialPlayers])

  const currentPlayerIndex = game?.currentPlayerIndex ?? 0
  const currentPlayer = players[currentPlayerIndex]
  const maxRounds = players.length // Un tour pour chaque joueur

  // Fin de partie : enregistre les stats (une seule fois) puis remonte au parent
  const handleFinish = () => {
    if (!statsFlushedRef.current) {
      statsFlushedRef.current = true
      players.forEach(p => {
        updatePlayerStats?.(p.id, 'pendu', {
          gamesPlayed: 1,
          totalDrinks: p.drinks,
        })
      })
    }
    // Statistiques créditées : la partie ne doit plus être proposée à la reprise.
    session.clear()
    onGameEnd()
  }

  // Dernier sixième du temps : le chiffre passe au rouge.
  const isTimeShort = (left: number) => left <= Math.floor(config.timerDuration * 0.17)

  // Démarrer le minuteur (plein, ou depuis le temps restant d'une partie reprise)
  const startTimer = useCallback((from: number = config.timerDuration) => {
    // Nettoyer l'ancien minuteur s'il existe
    setTimerRef(prevTimer => {
      if (prevTimer) {
        clearInterval(prevTimer)
      }
      return null
    })

    setTimeLeft(from)
    setIsTimerActive(true)

    const newTimer = setInterval(() => {
      setTimeLeft(prev => {
        if (prev <= 1) {
          // Nettoyer le minuteur immédiatement
          clearInterval(newTimer)
          setIsTimerActive(false)
          setTimerRef(null)

          // Temps écoulé : mot perdu, gorgées attribuées au passage au joueur suivant
          setGame(g => (g ? expirePenduTimer(g) : g))

          return 0
        }
        return prev - 1
      })
    }, 1000)

    setTimerRef(newTimer)
  }, [config])

  // Arrêter le minuteur
  const stopTimer = useCallback(() => {
    setTimerRef(prevTimer => {
      if (prevTimer) {
        clearInterval(prevTimer)
      }
      return null
    })
    setIsTimerActive(false)
  }, [])

  // Démarrer le minuteur du nouveau mot après 1 s, le temps que le joueur se prépare
  const scheduleTimerStart = useCallback(() => {
    setTimeout(() => {
      startTimer()
    }, 1000)
  }, [startTimer])

  // Première donne — jamais tant qu'une reprise est proposée : le joueur tranche.
  useEffect(() => {
    if (!session.ready || session.pending || started) return
    setGame(createPenduGame({ difficulty, playerIds: initialPlayers.map(p => p.id) }))
    setStarted(true)
    scheduleTimerStart()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.ready, session.pending, started])

  // Sauvegarde continue (minuteur compris) : un onglet recyclé ne coûte plus la partie.
  useEffect(() => {
    if (!started || !game || game.gameState === 'ended' || finishedRef.current) return
    session.save(toPenduSave(game, timeLeft))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, game, timeLeft])

  const resumeSavedGame = () => {
    const saved = session.accept()
    if (!saved) return
    // Autre niveau, autre table ou sauvegarde abîmée : partie neuve.
    const restored =
      saved.difficulty === difficulty && isSameLocalTable(saved.playerIds, initialPlayers)
        ? restorePenduSave(saved, initialPlayers.map(p => p.id))
        : null
    if (!restored) {
      session.discard()
      return
    }
    setGame(restored.state)
    setTimeLeft(restored.timeLeft)
    setStarted(true)
    // Mot en cours : le minuteur repart du temps restant, après la même seconde
    // de préparation qu'un nouveau mot. Mot déjà joué : sa fenêtre de résultat
    // se rouvre d'elle-même.
    if (restored.state.gameState === 'playing') {
      setTimeout(() => {
        startTimer(restored.timeLeft)
      }, 1000)
    }
  }

  // Système d'indices (coût : du temps de minuteur)
  const requestHint = () => {
    if (!game) return
    const hint = applyPenduHint(game, timeLeft)
    if (!hint) return
    setTimeLeft(prev => Math.max(0, prev - hint.timeCost))
    setGame(hint.state)
  }

  // Vérifier l'état du mot après chaque changement
  useEffect(() => {
    if (!game) return
    const { outcome } = evaluatePenduRound(game)
    if (!outcome) return
    setGame(g => (g ? evaluatePenduRound(g).state : g))
    // Arrêter le minuteur
    setTimerRef(prevTimer => {
      if (prevTimer) {
        clearInterval(prevTimer)
      }
      return null
    })
    setIsTimerActive(false)
    if (outcome === 'won') {
      setShowConfetti(true)
      setTimeout(() => setShowConfetti(false), 3000)
    }
  }, [game])

  // Nettoyer le minuteur au démontage du composant
  useEffect(() => {
    return () => {
      setTimerRef(prevTimer => {
        if (prevTimer) {
          clearInterval(prevTimer)
        }
        return null
      })
    }
  }, [])

  // Gérer la lettre devinée
  const handleLetterGuess = (letter: string) => {
    if (!game) return
    const { gameState } = game
    if (game.guessedLetters.includes(letter) || game.wrongLetters.includes(letter) || gameState !== 'playing' || !isTimerActive) {
      return
    }

    // Arrêter le minuteur actuel
    stopTimer()

    setGame(g => (g ? guessPenduLetter(g, letter) : g))

    // Redémarrer le minuteur après un court délai. `gameState` est celui
    // d'AVANT la lettre (toujours « playing » ici) : le minuteur repart même
    // si la lettre vient de finir le mot — comportement historique conservé.
    setTimeout(() => {
      if (gameState === 'playing') {
        startTimer()
      }
    }, 500)
  }

  // Passer au joueur suivant : gorgées du mot attribuées MAINTENANT, puis
  // nouveau mot — ou fin de partie
  const nextPlayer = () => {
    if (!game) return
    const { state, ended } = advancePenduGame(game)
    setGame(state)

    if (ended) {
      // Fin de partie : une partie terminée ne doit rien laisser derrière elle.
      finishedRef.current = true
      session.clear()
      setShowEndDialog(true)
      return
    }

    // Temps plein posé AVEC le nouveau mot : la sauvegarde continue ne doit pas
    // l'écrire avec le temps restant (parfois 0) du mot précédent pendant la
    // seconde de préparation.
    setTimeLeft(config.timerDuration)
    scheduleTimerStart()
    setShowRoundDialog(false)
  }

  // Fonction pour obtenir le type de joueur spécial
  const getSpecialPlayerType = (playerName: string): 'sim' | 'deb' | null => {
    const name = playerName.toLowerCase()
    if (name === 'sim' || name === 'riqui') return 'sim'
    if (name === 'deb') return 'deb'
    return null
  }

  const gameStateNow = game?.gameState
  const currentWordNow = game?.currentWord ?? ''
  const wrongLettersNow = game?.wrongLetters

  // Afficher le résultat du round
  useEffect(() => {
    if (!currentPlayer || !wrongLettersNow) return
    if (gameStateNow === 'won' || gameStateNow === 'lost') {
      const isWon = gameStateNow === 'won'
      const playerName = currentPlayer.name
      const specialType = getSpecialPlayerType(playerName)

      let message = ''
      if (isWon) {
        if (specialType === 'sim') {
          message = t('game.roundResult.simWon', {
            compliment: simCompliments[Math.floor(Math.random() * simCompliments.length)],
          })
        } else {
          message = t('game.roundResult.won', { name: playerName, word: currentWordNow })
        }
      } else {
        const isTimeout = wrongLettersNow.includes(TIMEOUT_MARK)
        if (isTimeout) {
          if (specialType === 'deb') {
            message = t('game.roundResult.debTimeout', {
              message: debMessages[Math.floor(Math.random() * debMessages.length)],
              word: currentWordNow,
            })
          } else {
            message = t('game.roundResult.timeout', { name: playerName, word: currentWordNow })
          }
        } else {
          if (specialType === 'deb') {
            message = t('game.roundResult.debLost', {
              message: debMessages[Math.floor(Math.random() * debMessages.length)],
              word: currentWordNow,
            })
          } else {
            message = t('game.roundResult.lost', { name: playerName, word: currentWordNow })
          }
        }
      }

      setRoundResult(message)
      setTimeout(() => setShowRoundDialog(true), 1000)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameStateNow, currentPlayer?.name, currentWordNow, wrongLettersNow, t, simCompliments, debMessages])

  // Afficher le mot avec les lettres devinées
  const displayWord = useMemo(
    () => penduDisplayWord(currentWordNow, game?.guessedLetters ?? []),
    [currentWordNow, game?.guessedLetters]
  )

  // Calculer le gagnant (le plus de points, le premier de la table à égalité)
  const winner = useMemo(() => {
    if (!game || game.gameState !== 'ended') return null
    const best = penduWinner(game)
    return best ? players.find(p => p.id === best.id) ?? null : null
  }, [game, players])

  const restartGame = () => {
    statsFlushedRef.current = false
    finishedRef.current = false
    // Arrêter le minuteur actuel
    setTimerRef(prevTimer => {
      if (prevTimer) {
        clearInterval(prevTimer)
      }
      return null
    })
    setIsTimerActive(false)
    setGame(createPenduGame({ difficulty, playerIds: initialPlayers.map(p => p.id) }))
    // Même raison qu'au joueur suivant : la sauvegarde part avec le temps plein.
    setTimeLeft(config.timerDuration)
    setShowEndDialog(false)
    scheduleTimerStart()
  }

  // Lecture du stockage en cours : rien à afficher encore
  if (!session.ready) return null

  if (session.pending) {
    return <ResumeGamePrompt onResume={resumeSavedGame} onDiscard={session.discard} />
  }

  // Première donne pas encore distribuée (un rendu, le temps de l'effet)
  if (!game || !currentPlayer) return null

  const {
    round,
    currentCategory,
    wrongLetters,
    guessedLetters,
    gameState,
    hintsUsed,
    showCompleteHangman,
  } = game

  const panel = 'rounded-[18px] border-[2.5px] border-line bg-sheet p-4 sm:p-5'
  const choice = (active: boolean) => chipClass(false, cn('h-11 text-[15px]', active && 'bg-gold text-coal hover:bg-gold'))

  return (
    <GameShell
      title={t('title')}
      headerSubtitle={t('game.roundInfo', { round, max: maxRounds })}
      onBack={onGameEnd}
      maxWidth={640}
    >
      {showConfetti && <EndConfetti rain pieces={200} className="z-[2]" />}

      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <PlayerCoaster player={currentPlayer} className="h-16 w-16 text-3xl" />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-bold text-pop">{t('game.yourTurn')}</p>
            <p className="truncate font-poster text-[44px] leading-[1.1]">
              <PlayerName player={currentPlayer} />
            </p>
          </div>
          <span className={cn('font-poster text-[52px] leading-[0.8] tabular-nums', isTimeShort(timeLeft) && 'animate-pulse text-red-300')}>
            {timeLeft}
          </span>
        </div>
        <div className="h-4 overflow-hidden rounded-full border-[2.5px] border-line bg-sheet">
          <div
            className="h-full border-r-[2.5px] border-line bg-gold transition-[width] duration-1000"
            style={{ width: `${Math.max(0, Math.min(100, (timeLeft / config.timerDuration) * 100))}%` }}
          />
        </div>

        <div className={cn(panel, 'space-y-3 text-center')}>
          <div className="relative flex justify-center">
            {/* Pendu complet en fond si le temps est écoulé */}
            {showCompleteHangman && (
              <div className="absolute inset-0 z-0 flex items-center justify-center opacity-30">
                <div className="h-36 w-28 md:h-72 md:w-60">
                  <HangmanStage stage={8} style={hangmanStyle} errorLabel={t('game.robotError')} />
                </div>
              </div>
            )}
            <div className={cn('rounded-xl border-2 border-line p-2', drawingFill, showCompleteHangman && 'relative z-10')}>
              <div className="h-36 w-28 md:h-72 md:w-60">
                <HangmanStage
                  stage={penduHangmanStage(wrongLetters.length, config.maxErrors)}
                  style={hangmanStyle}
                  errorLabel={t('game.robotError')}
                />
              </div>
            </div>
          </div>

          <div>
            <p className="text-[15px] font-bold text-pop">
              {t('game.categoryLabel', {
                category: t(`categories.${currentCategory}` as 'categories.animaux'),
              })}
            </p>
            <p className="mt-1 break-words font-poster text-[40px] leading-[1.1] tracking-[0.06em] md:text-[52px]">
              {displayWord}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <span className="text-base font-bold">
              {t('game.errors', { count: wrongLetters.length, max: config.maxErrors })}
            </span>
            <span aria-hidden className="flex gap-1">
              {Array.from({ length: config.maxErrors }).map((_, i) => (
                <Heart
                  key={i}
                  className={cn('h-5 w-5', i < config.maxErrors - wrongLetters.length ? 'text-red-300' : 'text-ink/[0.35]')}
                  fill={i < config.maxErrors - wrongLetters.length ? 'currentColor' : 'none'}
                />
              ))}
            </span>
          </div>

          {wrongLetters.length > 0 && (
            <p className="text-[15px] font-semibold text-red-300">
              {t('game.wrongLetters', {
                letters: wrongLetters.map(letter =>
                  letter === TIMEOUT_MARK ? t('game.timeExpired') : letter
                ).join(', '),
              })}
            </p>
          )}
        </div>

        <div className={panel}>
          <h3 className="sr-only">{t('game.keyboard')}</h3>
          <div className="grid grid-cols-7 gap-1.5 md:grid-cols-13">
            {PENDU_ALPHABET.map(letter => {
              const isCorrect = guessedLetters.includes(letter)
              const isWrong = wrongLetters.includes(letter)
              const isUsed = isCorrect || isWrong

              return (
                <Button
                  key={letter}
                  variant="quiet"
                  size="game"
                  onClick={() => handleLetterGuess(letter)}
                  disabled={isUsed || gameState !== 'playing' || !isTimerActive}
                  className={cn(
                    'min-w-0 touch-manipulation rounded-xl px-0 text-[26px]',
                    isCorrect && 'bg-emerald-600 text-cream disabled:opacity-100',
                    isWrong && 'bg-suit-red text-cream disabled:opacity-100'
                  )}
                >
                  {letter}
                </Button>
              )
            })}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
            <Button
              variant="quiet"
              size="game"
              onClick={requestHint}
              disabled={hintsUsed >= MAX_HINTS || gameState !== 'playing' || !isTimerActive || timeLeft <= HINT_COST_SECONDS}
            >
              {t('game.hint', { used: hintsUsed, max: MAX_HINTS })}
            </Button>
            <span className="text-[15px] font-semibold">{t('game.hintCost')}</span>
          </div>
        </div>

        <div className={panel}>
          <h3 className="font-poster text-[28px] leading-none text-pop">{t('game.scoreboard')}</h3>
          <ol className="mt-2">
            {players.map((player, index) => (
              <RankingRow
                key={player.id}
                figure={<PlayerCoaster player={player} className="h-11 w-11 text-xl" />}
                name={<PlayerName player={player} />}
                value={t('game.points', { count: player.score })}
                mine={index === currentPlayerIndex}
                lead={false}
                note={
                  <span className="flex flex-wrap gap-x-3">
                    <span>{t('game.wins', { count: player.wins })}</span>
                    {player.drinks > 0 && <span>{t('game.drinks', { count: player.drinks })}</span>}
                  </span>
                }
              />
            ))}
          </ol>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button variant="quiet" size="game" onClick={() => setShowThemeMenu(!showThemeMenu)} aria-expanded={showThemeMenu}>
            {t('game.themesButton')}
          </Button>
          <Button variant="quiet" size="game" onClick={restartGame}>
            {t('game.newGame')}
          </Button>
          <button
            type="button"
            onClick={handleFinish}
            className="min-h-[44px] text-[15px] font-bold underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line"
          >
            {t('game.quit')}
          </button>
        </div>

        {showThemeMenu && (
          <div className={cn(panel, 'space-y-4')}>
            <h3 className="font-poster text-[28px] leading-none text-pop">{t('game.themesMenuTitle')}</h3>
            <div className="space-y-2">
              <p className="text-[15px] font-bold">{t('game.hangmanStyleLabel')}</p>
              <div className="flex flex-wrap gap-2">
                {(['classic', 'modern', 'space'] as HangmanStyle[]).map(style => (
                  <button
                    key={style}
                    type="button"
                    aria-pressed={hangmanStyle === style}
                    onClick={() => setHangmanStyle(style)}
                    className={choice(hangmanStyle === style)}
                  >
                    {t(`game.styles.${style}`)}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-[15px] font-bold">{t('game.colorThemeLabel')}</p>
              <div className="flex flex-wrap gap-2">
                {(['default', 'ocean', 'sunset', 'forest', 'galaxy', 'fire', 'ice'] as ColorTheme[]).map(themeKey => (
                  <button
                    key={themeKey}
                    type="button"
                    aria-pressed={colorTheme === themeKey}
                    onClick={() => setColorTheme(themeKey)}
                    className={choice(colorTheme === themeKey)}
                  >
                    {t(`themes.${themeKey}`)}
                  </button>
                ))}
              </div>
            </div>
            <Button variant="quiet" size="game" onClick={() => setShowThemeMenu(false)}>
              {t('game.closeMenu')}
            </Button>
          </div>
        )}
      </div>

      <Dialog open={showRoundDialog} onOpenChange={setShowRoundDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="px-10 text-center">
              {gameState === 'won' ? t('game.roundDialog.wonTitle') : t('game.roundDialog.lostTitle')}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-center">
            <p className="text-pretty text-base font-medium leading-snug">{roundResult}</p>
            {gameState === 'won' && (
              <p className="rounded-2xl border-2 border-coal bg-emerald-600 px-4 py-2 font-poster text-[26px] leading-[0.95] text-cream">
                {t('game.roundDialog.bonusPoints', { count: config.bonusPoints })}
              </p>
            )}
            {gameState === 'lost' && currentPlayer.drinks > 0 && (
              <p className="font-poster text-[34px] leading-[0.95] text-red-300">
                {t('game.roundDialog.drinks', { count: Math.ceil(config.drinkMultiplier * 2) })}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="primary" size="gameLg" onClick={nextPlayer} className="w-full">
              {round >= maxRounds ? t('game.roundDialog.seeResults') : t('game.roundDialog.nextPlayer')}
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
              {t('game.endDialog.title')}
            </DialogTitle>
          </DialogHeader>
          {winner && (
            <p className="text-center text-base font-semibold">
              {t('game.endDialog.winner')} <PlayerName player={winner} />
            </p>
          )}
          <EndScores title={t('game.endDialog.finalRanking')}>
            {[...players]
              .sort((a, b) => b.score - a.score)
              .map((player, index) => (
                <RankingRow
                  key={player.id}
                  position={index + 1}
                  figure={<PlayerCoaster player={player} className="h-11 w-11 text-xl" />}
                  name={<PlayerName player={player} />}
                  value={t('game.points', { count: player.score })}
                  note={player.drinks > 0 ? t('game.drinks', { count: player.drinks }) : undefined}
                />
              ))}
          </EndScores>
          <FirstGameFeedbackCard mode="local" gameId="pendu" />
          <DialogFooter className="flex-col sm:flex-col">
            <Button variant="primary" size="page" onClick={restartGame} className="w-full">
              {t('game.endDialog.replay')}
            </Button>
            <Button variant="quiet" size="game" onClick={handleFinish} className="w-full">
              {t('game.endDialog.backToMenu')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </GameShell>
  )
}
