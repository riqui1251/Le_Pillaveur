"use client"

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { usePlayers } from '@/hooks/usePlayers'
import { Slider } from '@/components/ui/slider'
import Game from './components/game'
import { useSelectedPlayers } from '@/hooks/useSelectedPlayers'
import { LocalGamePrelobby, PrelobbyChoice, PrelobbySection } from '@/components/game/LocalGamePrelobby'

type RiskLevel = 'faible' | 'moyen' | 'eleve'

/** Ordre d'affichage du sélecteur ; les libellés vivent sous games.roue-des-gorgees.settings.risks. */
const RISK_LEVELS: RiskLevel[] = ['faible', 'moyen', 'eleve']
const MIN_SEGMENTS = 15
const MAX_SEGMENTS = 36

export default function RoueDesGorgeesPage() {
  const t = useTranslations('games.roue-des-gorgees')
  const { players, updatePlayerStats } = usePlayers()
  const { selectedIds } = useSelectedPlayers()
  const [gameStarted, setGameStarted] = useState(false)
  const [riskLevel, setRiskLevel] = useState<RiskLevel>('moyen')
  const [segmentCount, setSegmentCount] = useState<number>(16)

  const selectedPlayers = players.filter(p => selectedIds.includes(p.id))

  if (gameStarted) {
    return (
      <Game
        players={selectedPlayers}
        onGameEnd={() => setGameStarted(false)}
        updatePlayerStats={updatePlayerStats}
        riskLevel={riskLevel}
        segmentCount={segmentCount}
      />
    )
  }

  return (
    <LocalGamePrelobby gameId="roue-des-gorgees" players={selectedPlayers} minPlayers={2} onStart={() => setGameStarted(true)}>
      <PrelobbySection label={t('settings.riskLabel')}>
        <div className="space-y-2">
          {RISK_LEVELS.map(level => (
            <PrelobbyChoice
              key={level}
              active={riskLevel === level}
              onClick={() => setRiskLevel(level)}
              title={t(`settings.risks.${level}`)}
            />
          ))}
        </div>
      </PrelobbySection>

      <PrelobbySection
        label={t('settings.segments')}
        action={<span className="font-poster text-[32px] leading-none">{segmentCount}</span>}
      >
        <Slider
          aria-label={t('settings.segments')}
          value={[segmentCount]}
          onValueChange={(v) => setSegmentCount(Math.max(MIN_SEGMENTS, Math.min(MAX_SEGMENTS, v[0])))}
          min={MIN_SEGMENTS}
          max={MAX_SEGMENTS}
          step={1}
          className="py-2"
        />
        <p className="mt-1 text-[15px] font-medium">{t('settings.segmentsMin', { min: MIN_SEGMENTS })}</p>
      </PrelobbySection>
    </LocalGamePrelobby>
  )
}
