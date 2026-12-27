"use client"

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { usePlayers } from '@/hooks/usePlayers'
import Game from './components/game'
import { useSelectedPlayers } from '@/hooks/useSelectedPlayers'
import { LocalGamePrelobby, PrelobbyChoice, PrelobbySection } from '@/components/game/LocalGamePrelobby'

type Difficulty = 'facile' | 'normal' | 'difficile' | 'extreme'

const DIFFICULTY_KEYS: Difficulty[] = ['facile', 'normal', 'difficile', 'extreme']

export default function TrialPoursuitePage() {
  const t = useTranslations('games.trial-poursuite')
  const { players, updatePlayerStats } = usePlayers()
  const [gameStarted, setGameStarted] = useState(false)
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const { selectedIds } = useSelectedPlayers()

  const selectedPlayers = players.filter(p => selectedIds.includes(p.id))

  if (gameStarted) {
    return (
      <Game
        players={selectedPlayers}
        onGameEnd={() => setGameStarted(false)}
        difficulty={difficulty}
        updatePlayerStats={updatePlayerStats}
      />
    )
  }

  return (
    <LocalGamePrelobby
      gameId="trial-poursuite"
      players={selectedPlayers}
      minPlayers={2}
      onStart={() => setGameStarted(true)}
      startLabel={t('page.startRace')}
    >
      <PrelobbySection label={t('page.difficulty')}>
        <div className="grid grid-cols-2 gap-2">
          {DIFFICULTY_KEYS.map((key) => (
            <PrelobbyChoice
              key={key}
              active={difficulty === key}
              onClick={() => setDifficulty(key)}
              title={t(`page.difficulties.${key}.name`)}
            />
          ))}
        </div>
        <p className="mt-3 text-pretty text-[15px] font-medium leading-snug">
          {t(`page.difficulties.${difficulty}.description`)}
        </p>
      </PrelobbySection>
    </LocalGamePrelobby>
  )
}
