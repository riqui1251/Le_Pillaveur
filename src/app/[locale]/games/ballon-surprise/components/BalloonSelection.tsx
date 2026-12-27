'use client';

import React, { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { PlayerCoaster } from "@/components/ui/PlayerCoaster";
import { cn } from "@/lib/utils";
import { Player } from '@/lib/players';
import { CheckCircle } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

// Classes écrites en entier : Tailwind ne génère pas un nom composé à l'exécution.
const BALLOON_FILL: Record<string, string> = {
  red: 'bg-red-500',
  blue: 'bg-blue-500',
  green: 'bg-green-500',
  yellow: 'bg-yellow-500',
  purple: 'bg-purple-500',
  orange: 'bg-orange-500',
  pink: 'bg-pink-500',
  cyan: 'bg-cyan-500',
};
const balloonColors = Object.keys(BALLOON_FILL);

interface BalloonSelectionProps {
  players: Player[];
  onBalloonsSelected: (choices: { [playerId: string]: string }) => void;
}

export default function BalloonSelection({ players, onBalloonsSelected }: BalloonSelectionProps) {
  const t = useTranslations('games.ballon-surprise.selection');
  const [choices, setChoices] = useState<{ [playerId: string]: string }>({});
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(players.length > 0 ? players[0].id : null);

  useEffect(() => {
    if (!selectedPlayerId && players.length > 0) {
      setSelectedPlayerId(players[0].id);
    }
    if (selectedPlayerId && !players.some(p => p.id === selectedPlayerId)) {
      setSelectedPlayerId(players.length > 0 ? players[0].id : null);
    }
  }, [players, selectedPlayerId]);

  const handleColorSelect = (color: string) => {
    if (!selectedPlayerId) return;
    const newChoices = { ...choices, [selectedPlayerId]: color };
    setChoices(newChoices);
  };

  const allPlayersAssigned = players.length > 0 && players.every(player => choices[player.id] !== undefined);
  const selectedPlayer = players.find(p => p.id === selectedPlayerId);

  return (
    <TooltipProvider delayDuration={100}>
      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-3">
        <div className="rounded-[18px] border-[2.5px] border-line bg-sheet p-4 sm:p-5 md:col-span-1">
          <h2 className="mb-2 font-poster text-[28px] leading-none text-pop">{t('players')}</h2>
          <div>
            {players.map((player) => {
              const isSelected = player.id === selectedPlayerId;
              const assignedColor = choices[player.id];
              return (
                <div key={player.id} className="border-t-2 border-dashed border-line/40 py-1 first:border-t-0">
                  <div
                    onClick={() => setSelectedPlayerId(player.id)}
                    className={cn(
                      'flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl px-2 py-1',
                      isSelected ? 'bg-gold text-coal' : 'hover:bg-gold/40'
                    )}
                  >
                    <PlayerCoaster player={player} className="h-10 w-10 text-lg" />
                    <span className="min-w-0 flex-1 truncate text-base font-bold">{player.name}</span>
                    {assignedColor ? (
                      <div className={`h-6 w-6 shrink-0 rounded-full border-2 border-coal ${BALLOON_FILL[assignedColor]}`} />
                    ) : isSelected ? (
                      <CheckCircle className="h-5 w-5 shrink-0" />
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4 md:col-span-2">
          <h2 className="text-balance text-center font-poster text-[30px] leading-[0.95]">
            {selectedPlayer
              ? t('pickTurn', { name: selectedPlayer.name })
              : t('selectPlayer')}
          </h2>
          <div className="grid grid-cols-4 gap-3">
            {balloonColors.map((color) => {
              const playersWithThisColor = players.filter(p => choices[p.id] === color);
              return (
                <Tooltip key={color}>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => handleColorSelect(color)}
                      disabled={!selectedPlayerId}
                      className={`relative flex aspect-square items-end justify-center rounded-full border-[2.5px] border-coal p-1 active:scale-[0.96] disabled:opacity-50 ${BALLOON_FILL[color]}`}
                      aria-label={t('balloonAria', { color })}
                    >
                      {playersWithThisColor.length > 0 && (
                        <span className="flex -space-x-1">
                          {playersWithThisColor.slice(0, 2).map(p => (
                            <PlayerCoaster key={p.id} player={p} className="h-6 w-6 text-sm" />
                          ))}
                          {playersWithThisColor.length > 2 && (
                            <span className="relative grid h-6 min-w-[1.5rem] place-items-center rounded-full border-2 border-coal bg-carton px-1 text-sm font-bold text-coal">
                              +{playersWithThisColor.length - 2}
                            </span>
                          )}
                        </span>
                      )}
                    </button>
                  </TooltipTrigger>
                  {playersWithThisColor.length > 0 && (
                    <TooltipContent>
                      <p>{playersWithThisColor.map(p => p.name).join(', ' )}</p>
                    </TooltipContent>
                  )}
                </Tooltip>
              );
            })}
          </div>

          <Button
            variant="primary"
            size="page"
            onClick={() => onBalloonsSelected(choices)}
            disabled={!allPlayersAssigned}
            className="w-full"
          >
            {t('startRace')}
          </Button>
        </div>
      </div>
    </TooltipProvider>
  );
}
