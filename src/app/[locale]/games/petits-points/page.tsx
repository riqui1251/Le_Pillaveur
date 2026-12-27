"use client"

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { usePlayers } from '@/hooks/usePlayers'
import { Button } from '@/components/ui/button'
import { fieldLabel, Input, pageField } from '@/components/ui/input'
import { ArrowLeft } from 'lucide-react'
import Game from './components/game'
import { useSelectedPlayers } from '@/hooks/useSelectedPlayers'
import { LocalGamePrelobby, PrelobbyChoice, PrelobbyDisclosure, PrelobbySection } from '@/components/game/LocalGamePrelobby'

type Difficulty = 'facile' | 'normal' | 'difficile' | 'extreme'

const DIFFICULTY_KEYS: Difficulty[] = ['facile', 'normal', 'difficile', 'extreme']

export default function PetitsPointsPage() {
  const t = useTranslations('games.petits-points')
  const [gameStarted, setGameStarted] = useState(false)
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const [openSection, setOpenSection] = useState<'rules' | 'account' | null>(null)
  const { players, updatePlayerStats } = usePlayers()
  const { selectedIds } = useSelectedPlayers()
  const selectedPlayers = players.filter(p => selectedIds.includes(p.id))
  const rules = t.raw('page.rules') as string[]

  const handleGameEnd = () => setGameStarted(false)
  const toggle = (section: 'rules' | 'account') => setOpenSection(open => (open === section ? null : section))

  if (gameStarted) {
    return (
      <div className="space-y-4">
        <Button variant="quiet" size="game" onClick={handleGameEnd} className="gap-2">
          <ArrowLeft aria-hidden className="h-5 w-5" strokeWidth={2.6} />
          {t('page.back')}
        </Button>
        <Game
          players={selectedPlayers}
          onGameEnd={handleGameEnd}
          difficulty={difficulty}
          updatePlayerStats={updatePlayerStats}
        />
      </div>
    )
  }

  return (
    <LocalGamePrelobby gameId="petits-points" players={selectedPlayers} minPlayers={2} onStart={() => setGameStarted(true)}>
      <PrelobbySection label={t('page.difficulty')}>
        <div className="grid grid-cols-2 gap-2">
          {DIFFICULTY_KEYS.map(key => (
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

      <PrelobbyDisclosure label={t('page.rulesTitle')} open={openSection === 'rules'} onToggle={() => toggle('rules')}>
        <ol className="list-decimal space-y-2 pl-5 text-base font-medium leading-snug">
          {rules.map((rule, index) => (
            <li key={index}>{rule}</li>
          ))}
        </ol>
        <p className="mt-3 text-base font-bold leading-snug">{t('page.rulesNote')}</p>
      </PrelobbyDisclosure>

      <PrelobbyDisclosure label={t('page.accountTitle')} open={openSection === 'account'} onToggle={() => toggle('account')}>
        <p className="text-[15px] font-medium leading-snug">{t('page.accountReserved')}</p>
        <label className="mt-3 block">
          <span className={fieldLabel}>{t('page.passwordPlaceholder')}</span>
          <Input type="password" className={pageField} />
        </label>
        <Button variant="quiet" size="gameLg" className="mt-2.5 w-full">
          {t('page.accountAccess')}
        </Button>
      </PrelobbyDisclosure>
    </LocalGamePrelobby>
  )
}
