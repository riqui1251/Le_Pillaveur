'use client';

import React, { useEffect } from 'react';
import { useTranslations } from 'next-intl';
import BalloonSelection from './components/BalloonSelection';
import BalloonRace from './components/BalloonRace';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/Notice';
import { EndHeading } from '@/components/game/EndScores';
import { GameShell } from '@/components/game/GameShell';
import { FirstGameFeedbackCard } from '@/components/feedback/FirstGameFeedbackCard';
import { usePlayers } from '@/hooks/usePlayers';
import { Player } from '@/lib/players';
import { useSelectedPlayers } from '@/hooks/useSelectedPlayers';

export default function BallonSurprisePage() {
  const t = useTranslations('games.ballon-surprise');
  const { players: allPlayers, updatePlayerStats } = usePlayers();
  const { selectedIds } = useSelectedPlayers();
  const statsFlushedRef = React.useRef(false);
  const [gameStep, setGameStep] = React.useState<'balloonSelection' | 'race' | 'results'>('balloonSelection');

  const [selectedPlayers, setSelectedPlayers] = React.useState<Player[]>([]);
  const [playerChoices, setPlayerChoices] = React.useState<{ [playerId: string]: string }>({});
  const [raceResult, setRaceResult] = React.useState<{ winnerColor: string; sips: number } | null>(null);

  useEffect(() => {
    const selected = selectedIds.map(id => allPlayers.find(p => p.id === id)).filter(Boolean) as Player[];
    setSelectedPlayers(selected);
  }, [allPlayers, selectedIds]);

  const handleBalloonsSelected = (choices: { [playerId: string]: string }) => {
    setPlayerChoices(choices);
    setGameStep('race');
  };

  const handleRaceFinish = (winnerColor: string, sips: number) => {
    setRaceResult({ winnerColor, sips });
    setGameStep('results');
  };

  const winnerPlayer = React.useMemo(() => {
    if (!raceResult) return null;
    const winnerId = Object.keys(playerChoices).find(playerId => playerChoices[playerId] === raceResult.winnerColor);
    return selectedPlayers.find(p => p.id === winnerId) || null;
  }, [raceResult, playerChoices, selectedPlayers]);

  useEffect(() => {
    if (gameStep !== 'results' || !raceResult || statsFlushedRef.current) return;
    if (selectedPlayers.length === 0) return;
    statsFlushedRef.current = true;
    selectedPlayers.forEach(p => {
      updatePlayerStats(p.id, 'ballon-surprise', {
        gamesPlayed: 1,
        wins: winnerPlayer && winnerPlayer.id === p.id ? 1 : 0,
      });
    });
  }, [gameStep, raceResult, selectedPlayers, winnerPlayer, updatePlayerStats]);

  const handleReplay = () => {
    statsFlushedRef.current = false;
    setGameStep('balloonSelection');
    setPlayerChoices({});
    setRaceResult(null);
  };

  return (
    <GameShell title={t('title')} backHref="/jeux" maxWidth={900}>
      {selectedPlayers.length < 2 ? (
        <Notice>{t('needPlayers')}</Notice>
      ) : (
        <>
          {gameStep === 'balloonSelection' && (
            <BalloonSelection players={selectedPlayers} onBalloonsSelected={handleBalloonsSelected} />
          )}

          {gameStep === 'race' && (
            <BalloonRace players={selectedPlayers} playerChoices={playerChoices} onRaceFinish={handleRaceFinish} />
          )}

          {gameStep === 'results' && raceResult && (
            <div className="mx-auto w-full max-w-md space-y-5 py-4 text-center">
              <EndHeading title={t('results.title')}>
                <p>{t('results.winnerBalloon', { color: raceResult.winnerColor.toUpperCase() })}</p>
              </EndHeading>
              <p className="text-balance font-poster text-[30px] leading-[0.95] text-pop">
                {winnerPlayer
                  ? t('results.winnerPlayer', { name: winnerPlayer.name, count: raceResult.sips })
                  : t('results.noWinner', { color: raceResult.winnerColor, count: raceResult.sips })}
              </p>

              <FirstGameFeedbackCard mode="local" gameId="ballon-surprise" className="mx-auto max-w-sm" />

              <Button variant="primary" size="page" onClick={handleReplay} className="w-full">
                {t('results.replay')}
              </Button>
            </div>
          )}
        </>
      )}
    </GameShell>
  );
}
