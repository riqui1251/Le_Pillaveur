"use client"

import { useState, useEffect, useRef } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { ResumeGamePrompt } from '@/components/game/ResumeGamePrompt'
import { EndHeading, EndScores } from '@/components/game/EndScores'
import { RankingRow } from '@/components/ranking/RankingRow'
import { cn } from '@/lib/utils'
import { Player } from '@/types/game'
import { ArrowLeft } from 'lucide-react'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { GameShell } from '@/components/game/GameShell'
import { FirstGameFeedbackCard } from '@/components/feedback/FirstGameFeedbackCard'
import { isSameLocalTable, useResumableLocalGame } from '@/lib/game-session'

interface GameProps {
  players: Player[]
  onGameEnd: () => void
  difficulty: 'facile' | 'normal' | 'difficile' | 'extreme'
  updatePlayerStats?: (playerId: string, gameId: string, stats: { gamesPlayed: number; totalDrinks?: number; wins?: number }) => void
}

interface Pawn {
  id: string
  playerId: string
  x: number
  y: number
  color: string
}

interface Zone {
  x: number
  y: number
  radius: number
  active: boolean
}

interface ZoneConfig {
  zoneCount: number
  zoneRadius: number
  sipsPerZone: number
  zoneDuration: number
  spawnDelay: number
}

type GameState = 'placing' | 'config' | 'playing' | 'finished'

// Reprise de partie : pions posés, réglages choisis, zones déjà tombées et
// gorgées comptées disparaissaient au moindre retour arrière. Tout est du JSON
// pur (positions en %, compteurs) : il suffit de le relire.
const SAVE_ID = 'petits-points'
const SAVE_VERSION = 1

type PetitsPointsSave = {
  /** Ordre de la table : pendant la pose, le pion n°i est celui du joueur n°i. */
  playerIds: string[]
  /** Jamais 'finished' : une partie terminée efface sa sauvegarde. */
  gameState: Exclude<GameState, 'finished'>
  pawns: Pawn[]
  customConfig: ZoneConfig
  currentZone: Zone | null
  currentRound: number
  playersInZone: string[]
  totalSips: Record<string, number>
}

/**
 * Même table ET même ordre : l'écran de pose associe le pion n°i au joueur
 * n°i (couleur, « à toi de poser »), et on peut y revenir depuis les réglages.
 * L'ordre est celui de la liste de joueurs de l'appareil, stable d'un
 * rechargement à l'autre.
 */
function isResumableForTable(save: PetitsPointsSave, players: Player[]): boolean {
  if (!isSameLocalTable(save.playerIds, players)) return false
  return save.playerIds.every((id, index) => players[index]?.id === id)
}

// Configuration selon la difficulté
const difficultyConfig = {
  facile: {
    zoneCount: 5,
    zoneRadius: 120,
    sipsPerZone: 2,
    zoneDuration: 1000,
    spawnDelay: 500
  },
  normal: {
    zoneCount: 5,
    zoneRadius: 120,
    sipsPerZone: 2,
    zoneDuration: 1000,
    spawnDelay: 500
  },
  difficile: {
    zoneCount: 5,
    zoneRadius: 120,
    sipsPerZone: 2,
    zoneDuration: 1000,
    spawnDelay: 500
  },
  extreme: {
    zoneCount: 5,
    zoneRadius: 120,
    sipsPerZone: 2,
    zoneDuration: 1000,
    spawnDelay: 500
  }
}

const playerColors = [
  '#ef4444', // rouge
  '#3b82f6', // bleu
  '#10b981', // vert
  '#f59e0b', // orange
  '#8b5cf6', // violet
  '#ec4899', // rose
  '#06b6d4', // cyan
  '#84cc16'  // lime
]

export default function Game({ players, onGameEnd, difficulty, updatePlayerStats }: GameProps) {
  const t = useTranslations('games.petits-points')
  const [gameState, setGameState] = useState<GameState>('placing')
  const statsFlushedRef = useRef(false)
  const [pawns, setPawns] = useState<Pawn[]>([])
  const [currentZone, setCurrentZone] = useState<Zone | null>(null)
  const [currentRound, setCurrentRound] = useState(0)
  const [playersInZone, setPlayersInZone] = useState<string[]>([])
  const [totalSips, setTotalSips] = useState<Record<string, number>>({})
  const session = useResumableLocalGame<PetitsPointsSave>(SAVE_ID, SAVE_VERSION, (s) =>
    isResumableForTable(s, players)
  )

  // Configuration personnalisée
  const [customConfig, setCustomConfig] = useState<ZoneConfig>({
    zoneCount: difficultyConfig[difficulty].zoneCount,
    zoneRadius: difficultyConfig[difficulty].zoneRadius,
    sipsPerZone: difficultyConfig[difficulty].sipsPerZone,
    zoneDuration: difficultyConfig[difficulty].zoneDuration,
    spawnDelay: difficultyConfig[difficulty].spawnDelay
  })
  
  // État pour l'aperçu en temps réel
  const [previewZone, setPreviewZone] = useState<Zone | null>(null)
  const [showPreview, setShowPreview] = useState(false)
  
  const boardRef = useRef<HTMLDivElement>(null)
  const config = customConfig

  // Initialiser les pions — à chaque nouvelle TABLE, pas à chaque nouveau
  // tableau : la page refiltre ses joueurs à chaque rendu, et la
  // resynchronisation du nuage (retour sur l'onglet, écran rallumé) en livre
  // un neuf aux mêmes identifiants. L'effet remettait alors tous les pions au
  // centre et les gorgées à zéro en pleine partie.
  const tableKey = players.map(player => player.id).join('|')
  useEffect(() => {
    const initialPawns: Pawn[] = players.map((player, index) => ({
      id: `pawn-${player.id}`,
      playerId: player.id,
      x: 50, // Centre par défaut
      y: 50,
      color: playerColors[index % playerColors.length]
    }))
    setPawns(initialPawns)
    
         // Initialiser les gorgées totales
     const initialTotalSips: Record<string, number> = {}
     players.forEach(player => {
       initialTotalSips[player.id] = 0
     })
     setTotalSips(initialTotalSips)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tableKey])

  // Sauvegarde continue dès le premier pion posé (une pose vierge n'a rien à
  // reprendre) et jusqu'à la fin de la partie — jamais pendant qu'une reprise
  // est proposée : elle écraserait la sauvegarde qu'on propose.
  useEffect(() => {
    if (!session.ready || session.pending || gameState === 'finished') return
    if (!pawns.some(pawn => pawn.x !== 50 || pawn.y !== 50)) return
    session.save({
      playerIds: players.map(player => player.id),
      gameState,
      pawns,
      customConfig,
      currentZone,
      currentRound,
      playersInZone,
      totalSips,
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.ready, session.pending, gameState, pawns, customConfig, currentZone, currentRound,
      playersInZone, totalSips])

  // Partie terminée : elle ne doit rien laisser derrière elle.
  useEffect(() => {
    if (gameState === 'finished') session.clear()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameState])

  const resumeSavedGame = () => {
    const saved = session.accept()
    if (!saved) return
    // Table différente (ou rangée autrement) : les pions iraient à d'autres
    // joueurs. On jette la sauvegarde et on repart d'une pose vierge.
    if (!isResumableForTable(saved, players)) {
      session.discard()
      return
    }
    setPawns(saved.pawns)
    setCustomConfig(saved.customConfig)
    setCurrentZone(saved.currentZone)
    setCurrentRound(saved.currentRound)
    setPlayersInZone(saved.playersInZone)
    setTotalSips(saved.totalSips)
    setGameState(saved.gameState)
  }

  /** Quitter depuis le jeu clôt la partie : rien à proposer de reprendre ensuite. */
  const quitGame = () => {
    session.clear()
    onGameEnd()
  }

  // Enregistre les stats une fois la partie terminée (1 partie/joueur, gorgées, victoire au plus haut score)
  useEffect(() => {
    if (gameState !== 'finished' || statsFlushedRef.current || players.length === 0) return
    statsFlushedRef.current = true
    let winnerId: string | null = null
    let maxSips = -Infinity
    players.forEach(p => {
      const s = totalSips[p.id] || 0
      if (s > maxSips) { maxSips = s; winnerId = p.id }
    })
    players.forEach(p => {
      updatePlayerStats?.(p.id, 'petits-points', {
        gamesPlayed: 1,
        wins: p.id === winnerId ? 1 : 0,
        totalDrinks: totalSips[p.id] || 0,
      })
    })
  }, [gameState, players, totalSips, updatePlayerStats])

         // Fonction pour placer un pion
    const handleBoardClick = (event: React.MouseEvent<HTMLDivElement>) => {
      if (gameState !== 'placing') return

      const board = boardRef.current
      if (!board) return

      const rect = board.getBoundingClientRect()
      const boardSize = rect.width // Le plateau est carré
      
      const clickX = event.clientX - rect.left
      const clickY = event.clientY - rect.top
      
      // Calculer la position en pourcentage directement depuis le coin supérieur gauche
      const relativeX = (clickX / boardSize) * 100
      const relativeY = (clickY / boardSize) * 100
      
      // Vérifier que le clic est dans le cercle (centre à 50%, 50%)
      const distanceFromCenter = Math.sqrt(
        Math.pow(relativeX - 50, 2) + Math.pow(relativeY - 50, 2)
      )
      
      
      if (distanceFromCenter <= 45) { // 45% du rayon pour laisser de la marge
        const placedPawns = pawns.filter(p => p.x !== 50 || p.y !== 50).length
        const currentPlayerIndex = placedPawns
        
        if (currentPlayerIndex < players.length) {
          setPawns(prev => {
            const newPawns = [...prev]
            newPawns[currentPlayerIndex] = { 
              ...newPawns[currentPlayerIndex], 
              x: relativeX, 
              y: relativeY 
            }
            return newPawns
          })
        }
      }
    }

  // Vérifier si tous les pions sont placés
  const allPawnsPlaced = pawns.every(pawn => pawn.x !== 50 || pawn.y !== 50)

  // Passer à la configuration
  const goToConfig = () => {
    setGameState('config')
  }

  // Démarrer la partie
  const startGame = () => {
    setGameState('playing')
    setCurrentRound(0) // Remettre à 0 au début de la partie
    spawnZone()
  }

  // Faire apparaître une zone
  const spawnZone = () => {
    // Vérifier si le jeu est toujours en cours
    if (gameState !== 'playing') {
      return
    }

    // Incrémenter le round AVANT de créer la zone
    const nextRound = currentRound + 1
    setCurrentRound(nextRound)

    const zone: Zone = {
      x: Math.random() * 60 + 20, // Entre 20% et 80%
      y: Math.random() * 60 + 20,
      radius: config.zoneRadius,
      active: true
    }

    setCurrentZone(zone)

    // Vérifier quels joueurs sont dans la zone
    const playersInZoneIds = pawns
      .filter(pawn => {
        const distance = Math.sqrt(
          Math.pow(pawn.x - zone.x, 2) + Math.pow(pawn.y - zone.y, 2)
        )
        // Le rayon de la zone en pourcentage (diamètre de la zone divisé par 2)
        const zoneRadiusPercent = (config.zoneRadius / 320) * 100 / 2
        return distance <= zoneRadiusPercent
      })
      .map(pawn => pawn.playerId)

    setPlayersInZone(playersInZoneIds)

    // Ajouter les gorgées aux joueurs dans la zone
    setTotalSips(prev => {
      const newTotalSips = { ...prev }
      playersInZoneIds.forEach(playerId => {
        newTotalSips[playerId] += config.sipsPerZone
      })
      return newTotalSips
    })
  }

  // Passer à la zone suivante
  const nextZone = () => {
    // Vérifier si on a atteint le nombre de zones configuré
    if (currentRound >= config.zoneCount) {
      setGameState('finished')
      return
    }

    // Effacer la zone actuelle
    setCurrentZone(null)
    setPlayersInZone([])
    
    // Créer la zone suivante
    spawnZone()
  }

  // Mettre en pause/reprendre (supprimé car plus nécessaire avec le système manuel)

  // Recommencer
  const restartGame = () => {
    session.clear()
    statsFlushedRef.current = false
    setGameState('placing')
    setCurrentRound(0)
         setCurrentZone(null)
     setPlayersInZone([])
     setPawns(prev => prev.map(pawn => ({ ...pawn, x: 50, y: 50 })))
     setTotalSips(prev => {
       const newTotalSips = { ...prev }
       Object.keys(newTotalSips).forEach(key => {
         newTotalSips[key] = 0
       })
       return newTotalSips
     })
    // Réinitialiser la configuration avec les valeurs par défaut
    setCustomConfig({
      zoneCount: difficultyConfig[difficulty].zoneCount,
      zoneRadius: difficultyConfig[difficulty].zoneRadius,
      sipsPerZone: difficultyConfig[difficulty].sipsPerZone,
      zoneDuration: difficultyConfig[difficulty].zoneDuration,
      spawnDelay: difficultyConfig[difficulty].spawnDelay
    })
  }

  // Tant que le stockage n'est pas lu, rien : pas de plateau qui clignote
  // avant l'écran de reprise.
  if (!session.ready) return null

  if (session.pending) {
    return <ResumeGamePrompt onResume={resumeSavedGame} onDiscard={session.discard} />
  }

  const panel = 'rounded-[18px] border-[2.5px] border-line bg-sheet p-4 sm:p-5'
  // Le plateau : bord de 4 px, dont dépend le calcul des positions.
  const board = 'relative game-square max-w-[440px] rounded-full border-4 border-coal bg-felt text-cream on-felt'
  const boardTag = 'absolute bottom-4 left-1/2 -translate-x-1/2 transform whitespace-nowrap rounded-full bg-coal px-3 py-1 text-[15px] font-semibold text-cream'
  const sectionTitle = 'font-poster text-[28px] leading-none text-pop'
  const pawnDot = (color: string) => (
    <span aria-hidden className="inline-block h-4 w-4 shrink-0 rounded-full border-2 border-coal" style={{ backgroundColor: color }} />
  )

  if (gameState === 'placing') {
    const placedPawns = pawns.filter(p => p.x !== 50 || p.y !== 50).length
    const currentPlayerIndex = placedPawns
    const currentPlayer = players[currentPlayerIndex]

    return (
      <div className="space-y-4">
        <div className="text-center">
          <p className="text-[15px] font-bold text-pop">{t('game.placingTitle')}</p>
          <h2 className="text-balance font-poster text-[30px] leading-[0.95]">
            {currentPlayer ? t('game.placingTurn', { name: currentPlayer.name }) : t('game.allPlaced')}
          </h2>
        </div>

        <ul className="flex flex-wrap justify-center gap-2">
          {players.map((player, index) => {
            const pawn = pawns[index]
            const isPlaced = pawn && (pawn.x !== 50 || pawn.y !== 50)
            const isCurrentPlayer = index === currentPlayerIndex

            return (
              <li
                key={player.id}
                className={cn(
                  'flex max-w-full items-center gap-2 rounded-full border-2 border-line bg-sheet px-3 py-1 text-[15px] font-semibold',
                  isCurrentPlayer && !isPlaced && 'bg-gold text-coal'
                )}
              >
                {pawnDot(playerColors[index % playerColors.length])}
                <span className="truncate">{player.name}</span>
                {isPlaced && <span className="font-bold">✓</span>}
              </li>
            )
          })}
        </ul>

        <div className="flex justify-center">
          <div
            ref={boardRef}
            className={cn(board, 'cursor-pointer')}
            onClick={handleBoardClick}
          >
             {/* Cercle de placement */}
             <div className="absolute inset-4 rounded-full border-2 border-dashed border-cream/[0.45]"></div>
             
                           {/* Zone d'exemple pour visualiser la taille */}
              <div
                className="absolute rounded-full border-2 border-gold bg-gold/20"
                style={{
                  left: '50%',
                  top: '50%',
                  width: `${(config.zoneRadius / 320) * 100}%`,
                  height: `${(config.zoneRadius / 320) * 100}%`,
                  transform: 'translate(-50%, -50%)'
                }}
              />
             
             {/* Pions placés */}
             {pawns.map((pawn, index) => {
               const isPlaced = pawn.x !== 50 || pawn.y !== 50
               const isCurrentPlayer = index === currentPlayerIndex
               
               return (
                 <div
                   key={pawn.id}
                   className={`absolute w-6 h-6 rounded-full border-2 border-line transform -translate-x-1/2 -translate-y-1/2 transition-all duration-300 ${
                     isPlaced ? 'opacity-100' : 'opacity-30'
                   } ${isCurrentPlayer && !isPlaced ? 'animate-pulse' : ''}`}
                   style={{
                     backgroundColor: pawn.color,
                     left: `${pawn.x}%`,
                     top: `${pawn.y}%`
                   }}
                 />
               )
             })}
             
             {/* Indicateur de taille */}
             <div className={boardTag}>
              {t('game.zoneSize', { size: config.zoneRadius })}
            </div>
           </div>
         </div>

        <Button
          variant="primary"
          size="gameLg"
          onClick={goToConfig}
          disabled={!allPawnsPlaced}
          className="mx-auto flex w-full max-w-md"
        >
          {t('game.configureGame')}
        </Button>
      </div>
    )
  }

       if (gameState === 'config') {
      return (
        <div className="space-y-4">
          <div className="text-center">
            <h2 className="text-balance font-poster text-[34px] leading-[0.95]">{t('game.configTitle')}</h2>
            <p className="mt-1.5 text-pretty text-base font-medium leading-snug">
              {t('game.configSubtitle')}
            </p>
          </div>

          <div className={panel}>
            <h3 className={cn(sectionTitle, 'mb-3 text-center')}>{t('game.previewTitle')}</h3>
             <div className="flex justify-center">
               <div className={board}>
                                   {/* Zone d'aperçu statique */}
                  <div
                    className="absolute rounded-full border-2 border-gold bg-gold/20"
                    style={{
                      left: '50%',
                      top: '50%',
                      width: `${(customConfig.zoneRadius / 320) * 100}%`,
                      height: `${(customConfig.zoneRadius / 320) * 100}%`,
                      transform: 'translate(-50%, -50%)'
                    }}
                  />
                 
                                   {/* Zone d'aperçu animée (si activée) */}
                  {showPreview && previewZone && (
                    <div
                      className="absolute rounded-full border-2 border-cream bg-gold/[0.65] animate-pulse"
                      style={{
                        left: `${previewZone.x}%`,
                        top: `${previewZone.y}%`,
                        width: `${(customConfig.zoneRadius / 320) * 100}%`,
                        height: `${(customConfig.zoneRadius / 320) * 100}%`,
                        transform: 'translate(-50%, -50%)'
                      }}
                    />
                  )}
                 
                                   {/* Pions d'exemple */}
                  {pawns.map((pawn) => (
                   <div
                     key={pawn.id}
                     className="absolute w-6 h-6 rounded-full border-2 border-line transform -translate-x-1/2 -translate-y-1/2"
                     style={{
                       backgroundColor: pawn.color,
                       left: `${pawn.x}%`,
                       top: `${pawn.y}%`
                     }}
                   />
                 ))}
                 
                 {/* Indicateur de durée */}
                 <div className={boardTag}>
                  {t('game.zoneVisible', { seconds: customConfig.zoneDuration / 1000 })}
                </div>
               </div>
             </div>
             <div className="flex justify-center gap-4 mt-4">
               <Button 
                 onClick={() => {
                   if (!showPreview) {
                     setShowPreview(true)
                     const zone: Zone = {
                       x: Math.random() * 60 + 20,
                       y: Math.random() * 60 + 20,
                       radius: customConfig.zoneRadius,
                       active: true
                     }
                     setPreviewZone(zone)
                     
                     // Faire disparaître la zone après la durée configurée
                     setTimeout(() => {
                       setShowPreview(false)
                       setPreviewZone(null)
                     }, customConfig.zoneDuration)
                   }
                 }}
                 disabled={showPreview}
                 variant="quiet"
                 size="game"
               >
                 {showPreview ? t('game.testInProgress') : t('game.testZone')}
              </Button>
            </div>
            <p className="mt-3 text-pretty text-center text-[15px] font-medium">
              {t('game.previewHint')}
            </p>
          </div>

          <div className={panel}>
            <div className="border-t-2 border-dashed border-line/40 py-3 first:border-t-0 first:pt-0">
              <h3 className={sectionTitle}>{t('game.zoneCount')}</h3>
              <Label htmlFor="zoneCount" className="mt-2 block text-base font-bold">{t('game.zoneCountLabel', { count: customConfig.zoneCount })}</Label>
              <Slider
                id="zoneCount"
                min={3}
                max={20}
                step={1}
                value={[customConfig.zoneCount]}
                onValueChange={(value) => setCustomConfig(prev => ({ ...prev, zoneCount: value[0] }))}
                className="w-full py-2"
              />
              <p className="text-[15px] font-medium">{t('game.zoneCountHint')}</p>
            </div>
            <div className="border-t-2 border-dashed border-line/40 py-3 first:border-t-0 first:pt-0">
              <h3 className={sectionTitle}>{t('game.zoneRadius')}</h3>
              <Label htmlFor="zoneRadius" className="mt-2 block text-base font-bold">{t('game.zoneRadiusLabel', { radius: customConfig.zoneRadius })}</Label>
              <Slider
                id="zoneRadius"
                min={0}
                max={250}
                step={5}
                value={[customConfig.zoneRadius]}
                onValueChange={(value) => setCustomConfig(prev => ({ ...prev, zoneRadius: value[0] }))}
                className="w-full py-2"
              />
              <p className="text-[15px] font-medium">{t('game.zoneRadiusHint')}</p>
            </div>
            <div className="border-t-2 border-dashed border-line/40 py-3 first:border-t-0 first:pt-0">
              <h3 className={sectionTitle}>{t('game.sipsPerZone')}</h3>
              <Label htmlFor="sipsPerZone" className="mt-2 block text-base font-bold">{t('game.sipsPerZoneLabel', { count: customConfig.sipsPerZone })}</Label>
              <Slider
                id="sipsPerZone"
                min={1}
                max={10}
                step={1}
                value={[customConfig.sipsPerZone]}
                onValueChange={(value) => setCustomConfig(prev => ({ ...prev, sipsPerZone: value[0] }))}
                className="w-full py-2"
              />
              <p className="text-[15px] font-medium">{t('game.sipsPerZoneHint')}</p>
            </div>
            <div className="border-t-2 border-dashed border-line/40 py-3 first:border-t-0 first:pt-0">
              <h3 className={sectionTitle}>{t('game.zoneDuration')}</h3>
              <Label htmlFor="zoneDuration" className="mt-2 block text-base font-bold">{t('game.zoneDurationLabel', { seconds: customConfig.zoneDuration / 1000 })}</Label>
              <Slider
                id="zoneDuration"
                min={1000}
                max={5000}
                step={500}
                value={[customConfig.zoneDuration]}
                onValueChange={(value) => setCustomConfig(prev => ({ ...prev, zoneDuration: value[0] }))}
                className="w-full py-2"
              />
              <p className="text-[15px] font-medium">{t('game.zoneDurationHint')}</p>
            </div>
            <div className="border-t-2 border-dashed border-line/40 py-3 first:border-t-0 first:pt-0">
              <h3 className={sectionTitle}>{t('game.spawnDelay')}</h3>
              <Label htmlFor="spawnDelay" className="mt-2 block text-base font-bold">{t('game.spawnDelayLabel', { seconds: customConfig.spawnDelay / 1000 })}</Label>
              <Slider
                id="spawnDelay"
                min={500}
                max={3000}
                step={100}
                value={[customConfig.spawnDelay]}
                onValueChange={(value) => setCustomConfig(prev => ({ ...prev, spawnDelay: value[0] }))}
                className="w-full py-2"
              />
              <p className="text-[15px] font-medium">{t('game.spawnDelayHint')}</p>
            </div>
          </div>

          <div className={panel}>
            <h3 className={sectionTitle}>{t('game.configSummary')}</h3>
            <ul className="mt-2">
              {[
                [t('game.summaryZones'), customConfig.zoneCount],
                [t('game.summarySize'), `${customConfig.zoneRadius}px`],
                [t('game.summarySipsPerZone'), customConfig.sipsPerZone],
                [t('game.summaryTotalDuration'), `${Math.round((customConfig.zoneCount * (customConfig.zoneDuration + customConfig.spawnDelay)) / 1000)}s`],
              ].map(([label, value]) => (
                <li key={label} className="flex items-baseline gap-2 border-t-2 border-dashed border-line/40 py-1 first:border-t-0">
                  <span className="text-base font-bold">{label}</span>
                  <span aria-hidden className="dots-leader" />
                  <span className="font-poster text-[29px] leading-[1.1]">{value}</span>
                </li>
              ))}
            </ul>
          </div>

          <Button variant="primary" size="page" onClick={startGame} className="mx-auto flex w-full max-w-md">
            {t('game.launchGame')}
          </Button>
          <Button variant="quiet" size="gameLg" onClick={() => setGameState('placing')} className="mx-auto flex w-full max-w-md gap-2">
            <ArrowLeft aria-hidden className="h-5 w-5" strokeWidth={2.6} />
            {t('game.backToPlacing')}
          </Button>
        </div>
      )
    }

           if (gameState === 'finished') {
      // Copie triée : trier la prop en place changerait l'ordre de la table,
      // donc `tableKey`, et réinitialiserait pions et gorgées au rendu suivant.
      const sortedPlayers = [...players].sort((a, b) => totalSips[b.id] - totalSips[a.id])
      const winner = sortedPlayers[0]
      const totalGorgées = Object.values(totalSips).reduce((sum, sips) => sum + sips, 0)
      const averageGorgées = Math.round(totalGorgées / players.length)

     return (
       <div className="space-y-5">
         <EndHeading title={t('game.finishedTitle')}>
           <p>{t('game.winner', { name: winner.name })}</p>
           <p>{t('game.winnerSips', { count: totalSips[winner.id] })}</p>
         </EndHeading>

         <EndScores title={t('game.finalRanking')}>
           {sortedPlayers.map((player, index) => {
             const playerIndex = players.findIndex(p => p.id === player.id)
             // Trouver le pion correspondant à ce joueur pour obtenir la bonne couleur
             const pawn = pawns.find(p => p.playerId === player.id)
             const playerColor = pawn ? pawn.color : playerColors[playerIndex % playerColors.length]
             return (
               <RankingRow
                 key={player.id}
                 position={index + 1}
                 figure={pawnDot(playerColor)}
                 name={player.name}
                 value={totalSips[player.id]}
                 note={`${t('game.sipsCount', { count: totalSips[player.id] })} (${t('game.percentOfTotal', { percent: Math.round((totalSips[player.id] / totalGorgées) * 100) })})`}
               />
             )
           })}
         </EndScores>

         <div className={cn(panel, 'mx-auto max-w-md')}>
           <h3 className={sectionTitle}>{t('game.summaryTitle')}</h3>
           <ul className="mt-2">
             {[
               [t('game.zonesPlayed'), config.zoneCount],
               [t('game.totalSips'), totalGorgées],
               [t('game.averagePerPlayer'), averageGorgées],
               [t('game.zoneSizeLabel'), `${config.zoneRadius}px`],
             ].map(([label, value]) => (
               <li key={label} className="flex items-baseline gap-2 border-t-2 border-dashed border-line/40 py-1 first:border-t-0">
                 <span className="text-base font-bold">{label}</span>
                 <span aria-hidden className="dots-leader" />
                 <span className="font-poster text-[29px] leading-[1.1]">{value}</span>
               </li>
             ))}
           </ul>
         </div>

         <div className={cn(panel, 'mx-auto max-w-md space-y-4')}>
           <h3 className={sectionTitle}>{t('game.statsTitle')}</h3>
           <div>
             <h4 className="mb-1 text-base font-bold">{t('game.configUsed')}</h4>
             <ul className="space-y-1 text-[15px] font-medium">
               <li>{t('game.configUsedZones', { count: config.zoneCount })}</li>
               <li>{config.sipsPerZone > 1
                 ? t('game.configUsedSipsPlural', { count: config.sipsPerZone })
                 : t('game.configUsedSips', { count: config.sipsPerZone })}</li>
               <li>{t('game.configUsedRadius', { radius: config.zoneRadius })}</li>
               <li>{t('game.configUsedDuration', { seconds: config.zoneDuration / 1000 })}</li>
               <li>{t('game.configUsedDelay', { seconds: config.spawnDelay / 1000 })}</li>
             </ul>
           </div>
           <div className="border-t-2 border-dashed border-line/40 pt-3">
             <h4 className="mb-1 text-base font-bold">{t('game.performance')}</h4>
             <ul className="space-y-1 text-[15px] font-medium">
               <li>{t('game.perfTotalDuration', { seconds: Math.round((config.zoneCount * (config.zoneDuration + config.spawnDelay)) / 1000) })}</li>
               <li>{t('game.perfSipsPerZone', { count: config.sipsPerZone })}</li>
               <li>{t('game.perfMaxSips', { count: config.zoneCount * config.sipsPerZone * players.length })}</li>
               <li>{t('game.perfEfficiency', { percent: Math.round((totalGorgées / (config.zoneCount * config.sipsPerZone * players.length)) * 100) })}</li>
             </ul>
           </div>
         </div>

         <FirstGameFeedbackCard mode="local" gameId="petits-points" className="mx-auto max-w-md" />

         <div className="mx-auto flex max-w-md flex-col gap-2.5">
           <Button variant="primary" size="page" onClick={restartGame} className="w-full">
             {t('game.replay')}
           </Button>
           <Button variant="quiet" size="gameLg" onClick={quitGame} className="w-full">
             {t('game.backToMenu')}
           </Button>
         </div>
       </div>
     )
   }

  return (
    <GameShell
      title={t('game.title')}
      headerSubtitle={t('game.zoneProgress', { current: currentRound, total: config.zoneCount })}
      onBack={quitGame}
      actionBar={
        <Button
          variant="primary"
          size="gameLg"
          onClick={currentRound >= config.zoneCount ? () => setGameState('finished') : nextZone}
          className="mx-auto mb-1 w-full max-w-md"
        >
          {currentRound >= config.zoneCount ? t('game.endGame') : t('game.nextZone')}
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex justify-center">
          <div ref={boardRef} className={board}>
            {/* Zone active */}
            {currentZone && (
              <div
                className="absolute rounded-full border-2 border-cream bg-gold/[0.65] animate-pulse"
                style={{
                  left: `${currentZone.x}%`,
                  top: `${currentZone.y}%`,
                  width: `${(currentZone.radius / 320) * 100}%`,
                  height: `${(currentZone.radius / 320) * 100}%`,
                  transform: 'translate(-50%, -50%)'
                }}
              />
            )}

            {/* Pions */}
            {pawns.map((pawn) => {
              const player = players.find(p => p.id === pawn.playerId)
              const isInZone = playersInZone.includes(pawn.playerId)

              return (
                <div
                  key={pawn.id}
                  className={`absolute w-6 h-6 rounded-full border-2 border-coal transform -translate-x-1/2 -translate-y-1/2 transition-all duration-300 ${
                    isInZone ? 'scale-125' : ''
                  }`}
                  style={{
                    backgroundColor: pawn.color,
                    left: `${pawn.x}%`,
                    top: `${pawn.y}%`
                  }}
                  title={player?.name}
                />
              )
            })}
          </div>
        </div>

        {/* Joueurs dans la zone */}
        {playersInZone.length > 0 && (
          <div className="rounded-2xl border-[2.5px] border-line bg-gold px-3.5 py-3 text-coal">
            <h3 className="font-poster text-[28px] leading-none">{t('game.playersInZone')}</h3>
            <ul className="mt-1.5 space-y-0.5">
              {playersInZone.map(playerId => {
                const player = players.find(p => p.id === playerId)
                return (
                  <li key={playerId} className="font-poster text-[26px] leading-[1.1]">
                    {config.sipsPerZone > 1
                      ? t('game.playerSipsPlural', { name: player?.name ?? '', count: config.sipsPerZone })
                      : t('game.playerSips', { name: player?.name ?? '', count: config.sipsPerZone })}
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        <div className={panel}>
          <h3 className={sectionTitle}>{t('game.totalSipsTitle')}</h3>
          <ul className="mt-2">
            {players.map((player, index) => {
              // Trouver le pion correspondant à ce joueur pour obtenir la bonne couleur
              const pawn = pawns.find(p => p.playerId === player.id)
              const playerColor = pawn ? pawn.color : playerColors[index % playerColors.length]

              return (
                <li key={player.id} className="flex items-baseline gap-2 border-t-2 border-dashed border-line/40 py-1 first:border-t-0">
                  <span className="self-center">{pawnDot(playerColor)}</span>
                  <span className="min-w-0 truncate text-base font-bold">{player.name}</span>
                  <span aria-hidden className="dots-leader" />
                  <span className="shrink-0 font-poster text-[29px] leading-[1.1]">{totalSips[player.id]}</span>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </GameShell>
  )
}
