"use client"

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { usePlayers } from '@/hooks/usePlayers'
import Game from './components/game'
import { useSelectedPlayers } from '@/hooks/useSelectedPlayers'
import { LocalGamePrelobby, PrelobbyChoice, PrelobbyDisclosure, PrelobbySection } from '@/components/game/LocalGamePrelobby'

export type Difficulty = 'facile' | 'normal' | 'difficile' | 'extreme'

const DIFFICULTY_KEYS: Difficulty[] = ['facile', 'normal', 'difficile', 'extreme']

export default function PenduPage() {
  const t = useTranslations('games.pendu')
  const { players, updatePlayerStats } = usePlayers()
  const { selectedIds } = useSelectedPlayers()
  const [gameStarted, setGameStarted] = useState(false)
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const [showRules, setShowRules] = useState(false)

  const selectedPlayers = players.filter(p => selectedIds.includes(p.id))
  const rules = t.raw('page.rules') as string[]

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
    <LocalGamePrelobby gameId="pendu" players={selectedPlayers} minPlayers={2} onStart={() => setGameStarted(true)}>
      <PrelobbySection label={t('page.difficulty')}>
        <div className="grid grid-cols-2 gap-2">
          {DIFFICULTY_KEYS.map(key => (
            <PrelobbyChoice
              key={key}
              active={difficulty === key}
              onClick={() => setDifficulty(key)}
              title={t(`difficulty.${key}`)}
            />
          ))}
        </div>
        <p className="mt-3 text-pretty text-[15px] font-medium leading-snug">
          {t(`page.difficultyDescriptions.${difficulty}`)}
        </p>
      </PrelobbySection>

      <PrelobbyDisclosure label={t('page.rulesTitle')} open={showRules} onToggle={() => setShowRules(open => !open)}>
        <ol className="list-decimal space-y-2 pl-5 text-base font-medium leading-snug">
          {rules.map((rule, index) => (
            <li key={index}>{rule}</li>
          ))}
        </ol>
      </PrelobbyDisclosure>
    </LocalGamePrelobby>
  )
}
