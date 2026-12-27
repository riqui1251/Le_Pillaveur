'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslations } from 'next-intl';
import { Player } from '@/lib/players';
import { PlayerPawn, PAWN_RATIO } from '@/components/pawns/PlayerPawn';
import { tvColor } from '@/components/tv/tv-shared';
import { useLocalTablePawns } from '@/hooks/useTablePawns';
import { tablePawnOf } from '@/lib/table-pawns';
import { splitRiders } from '@/lib/race-riders';

interface BalloonRaceProps {
  players: Player[];
  playerChoices: { [playerId: string]: string };
  onRaceFinish: (winnerColor: string, sips: number) => void;
}

const RACE_HEIGHT = 400;
const MIN_SPEED = 0.5;
const MAX_SPEED = 1.5;

/** Hauteur (px) des pions pendus sous les ballons. */
const PAWN_PX = 26;
/** Ballon, nœud, ficelle et pions : ajouté à la hauteur de course pour que rien ne sorte du cadre à l'arrivée. */
const BALLOON_GROUP_PX = 100;
const FINISH_LABEL_PX = 20;
const BALLOON_SHAPE = '50% 50% 50% 50% / 44% 44% 56% 56%';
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

export default function BalloonRace({ players, playerChoices, onRaceFinish }: BalloonRaceProps) {
  const t = useTranslations('games.ballon-surprise');
  const tablePawns = useLocalTablePawns(players);
  const [positions, setPositions] = useState<{ [color: string]: number }>({});
  const [speeds, setSpeeds] = useState<{ [color: string]: number }>({});
  const [winner, setWinner] = useState<string | null>(null);
  const [finalSips, setFinalSips] = useState<number | null>(null);
  const requestRef = useRef<number | undefined>(undefined);
  const startTimeRef = useRef<number | undefined>(undefined);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [raceHeightPx, setRaceHeightPx] = useState<number>(RACE_HEIGHT);

  const playerEntries = Object.entries(playerChoices);
  // Un ballon par couleur choisie, dans l'ordre de la table : deux joueurs du même ballon y pendent ensemble.
  const balloons = Array.from(
    new Set([...players.map(p => playerChoices[p.id]), ...playerEntries.map(([, color]) => color)].filter(Boolean))
  );
  const seatOf = (id: string) => Math.max(0, players.findIndex(p => p.id === id));

  useEffect(() => {
    const initialPositions: { [color: string]: number } = {};
    const initialSpeeds: { [color: string]: number } = {};
    const uniqueColors = Array.from(new Set(Object.values(playerChoices)));
    uniqueColors.forEach(color => {
      initialPositions[color] = 0;
      initialSpeeds[color] = MIN_SPEED + Math.random() * (MAX_SPEED - MIN_SPEED);
    });
    setPositions(initialPositions);
    setSpeeds(initialSpeeds);
    setWinner(null);
    setFinalSips(null);
  }, [playerChoices]);

  const animate = useCallback((time: number) => {
    if (startTimeRef.current === undefined) {
      startTimeRef.current = time;
    }

    setPositions(prevPositions => {
      const newPositions = JSON.parse(JSON.stringify(prevPositions)); 
      let detectedWinner: string | null = null;

      for (const color in newPositions) {
        if (speeds[color] === undefined) continue; 
        if (detectedWinner) break; 
        newPositions[color] += speeds[color];
        if (newPositions[color] >= raceHeightPx) {
          newPositions[color] = raceHeightPx;
          if (!winner) {
             detectedWinner = color;
          }
        }
      }

      if (detectedWinner && !winner) {
        setWinner(detectedWinner);
        const sips = Math.floor(Math.random() * 8) + 1;
        setFinalSips(sips);
      }
      return newPositions;
    });

    if (!winner) {
      requestRef.current = requestAnimationFrame(animate);
    }
  }, [winner, speeds, raceHeightPx]);

  useEffect(() => {
    if (Object.keys(speeds).length > 0 && !winner) {
      requestRef.current = requestAnimationFrame(animate);
    }
    return () => {
      if (requestRef.current) {
        cancelAnimationFrame(requestRef.current);
        requestRef.current = undefined; 
      }
    };
  }, [speeds, winner, animate]);

  useEffect(() => {
    if (winner && finalSips !== null) {
      onRaceFinish(winner, finalSips);
      if (requestRef.current) {
         cancelAnimationFrame(requestRef.current);
         requestRef.current = undefined;
      }
    }
  }, [winner, finalSips, onRaceFinish]);

  useEffect(() => {
    const computeHeight = () => {
      const ideal = Math.round(window.innerHeight * 0.6);
      const clamped = Math.max(300, Math.min(ideal, 520));
      setRaceHeightPx(clamped);
    };
    computeHeight();
    window.addEventListener('resize', computeHeight);
    return () => window.removeEventListener('resize', computeHeight);
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-hidden rounded-[18px] border-[2.5px] border-line bg-sheet"
      style={{ height: `${raceHeightPx + BALLOON_GROUP_PX + FINISH_LABEL_PX}px` }}
    >
      <div className="absolute left-0 right-0 top-0 z-20 border-b-[3px] border-dashed border-line bg-gold py-0.5 text-center font-poster text-[20px] leading-none text-coal">
        {t('finishLine')}
      </div>

      {balloons.map((color, index) => {
        const { shown, extra } = splitRiders(players.filter(p => playerChoices[p.id] === color));
        return (
          <div
            key={color}
            className="absolute bottom-1 flex flex-col items-center transition-transform duration-100 ease-linear"
            style={{
              left: `${(index * (100 / balloons.length)) + (50 / balloons.length)}%`,
              transform: `translateX(-50%) translateY(-${positions[color] || 0}px)`,
            }}
          >
            <span className={`relative block h-10 w-8 border-2 border-coal sm:h-12 sm:w-10 ${BALLOON_FILL[color]}`} style={{ borderRadius: BALLOON_SHAPE }}>
              <span aria-hidden className="absolute left-[22%] top-[14%] h-[28%] w-[20%] rotate-[24deg] rounded-full bg-cream/[0.45]" />
            </span>
            <span aria-hidden className={`-mt-px block h-1.5 w-2.5 ${BALLOON_FILL[color]}`} style={{ clipPath: 'polygon(50% 0, 100% 100%, 0 100%)' }} />
            <svg aria-hidden viewBox="0 0 10 22" className="block h-[22px] w-2.5 overflow-visible">
              <path d="M5 0 C2 5, 8 9, 5 13 S3 19, 5 22" fill="none" stroke="currentColor" strokeOpacity={0.8} strokeWidth={1.2} strokeLinecap="round" />
            </svg>
            {/* Remonté sur le haut vide du dessin des pions : la ficelle les touche. */}
            <span className="-mt-1 flex items-end">
              {shown.map((player, i) => {
                const { look, initial } = tablePawnOf(tablePawns, player.id, player.name);
                return (
                  <span
                    key={player.id}
                    className="relative block"
                    style={i > 0 ? { marginLeft: -Math.round(PAWN_PX * PAWN_RATIO * 0.3) } : undefined}
                  >
                    <PlayerPawn look={look} height={PAWN_PX} ringColor={tvColor(seatOf(player.id))} initial={initial} label={player.name} />
                  </span>
                );
              })}
              {extra > 0 && (
                <span className="relative ml-0.5 self-center rounded-full border-2 border-coal bg-carton px-1.5 py-0.5 text-sm font-bold leading-none tabular-nums text-coal">
                  +{extra}
                </span>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );
}
