"use client"

import { useEffect, useState, type CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import { Check, Crown, Hourglass } from 'lucide-react'
import type { TvRoomDto } from '@/lib/online-room'
import { cn } from '@/lib/utils'
import { crestTierForRole } from '@/lib/roles'
import { gamePoster, posterBackground } from '@/lib/moods'
import { letteringWidth } from '@/lib/moods/lettering'
import { Mascot } from '@/components/hub/moods/Mascot'
import { OnlinePlayerIcon, RankCrest } from '@/components/online/OnlinePlayerTag'
import { JoinQR } from './JoinQR'
import { tvRem } from './tv-shared'
import { TvCode, tvPlate } from './TvStage'

type Density = 'roomy' | 'medium' | 'dense' | 'packed'

/**
 * Taille des sièges selon le nombre de joueurs : la liste doit tenir dans la
 * toile (≈ 39 rem de haut) jusqu'au plafond de la table (16 humains), sans
 * défilement — TvStage coupe ce qui déborde.
 */
function densityFor(count: number): Density {
  if (count <= 5) return 'roomy'
  if (count <= 10) return 'medium'
  if (count <= 16) return 'dense'
  return 'packed'
}

const COLUMNS: Record<Density, number> = { roomy: 1, medium: 2, dense: 2, packed: 3 }
const ROWS: Record<Density, number> = { roomy: 5, medium: 5, dense: 8, packed: 8 }
const AVATAR_CLASS: Record<Density, string> = {
  roomy: 'h-[3.25rem] w-[3.25rem]',
  medium: 'h-12 w-12',
  dense: 'h-9 w-9',
  packed: 'h-9 w-9',
}
const NAME_CLASS: Record<Density, string> = {
  // L'interligne suit toujours la taille : écrit avant, `cn()` l'efface.
  roomy: 'text-[2.625rem]',
  medium: 'text-[2.25rem]',
  dense: 'text-[1.75rem]',
  packed: 'text-[1.375rem]',
}
const ROW_CLASS: Record<Density, string> = {
  roomy: 'gap-4 px-5 py-2',
  medium: 'gap-3 px-4 py-2',
  dense: 'gap-3 px-3 py-1',
  packed: 'gap-2 px-2.5 py-1',
}

/**
 * Échelle du rem TV (src/styles/tv.css) rapportée aux 16 px de la toile : sert
 * aux écussons de rôle, dessinés en px par la feuille des cosmétiques du
 * téléphone, qu'on agrandit sans toucher à leur rendu là-bas.
 */
function useRemScale(): number {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const read = () => {
      const px = parseFloat(getComputedStyle(document.documentElement).fontSize)
      setScale(Number.isFinite(px) && px > 0 ? px / 16 : 1)
    }
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [])
  return scale
}

function TvRankCrest({ role, scale }: { role: string; scale: number }) {
  // Écusson large (ailes comprises) : 42 px de la toile, ailes débordant de 7 px.
  return (
    <span className="relative inline-block shrink-0" style={{ width: tvRem(42), height: tvRem(42) }}>
      <span className="absolute left-0 top-0 origin-top-left" style={{ transform: `scale(${scale})` }}>
        <RankCrest role={role} size="lg" />
      </span>
    </span>
  )
}

/** Salle d'attente : l'affiche du jeu en grand, le code + QR sur son ticket, et les sièges (prêt / hôte), comme la table du téléphone. */
export function TvLobby({ room, joinUrl }: { room: TvRoomDto; joinUrl: string }) {
  const t = useTranslations('tv')
  const tLobby = useTranslations('onlineLobby')
  const tWho = useTranslations('hub.table.who')
  const remScale = useRemScale()

  const members = room.members
  const density = densityFor(members.length)
  const large = density === 'roomy' || density === 'medium'
  const capacity = COLUMNS[density] * ROWS[density]
  // Au-delà de la grille (salle sans plafond, Petit Buveur), le dernier siège
  // devient un « +N » plutôt que de pousser la liste hors de l'écran.
  const overflow = members.length > capacity ? members.length - (capacity - 1) : 0
  const shown = overflow > 0 ? members.slice(0, capacity - 1) : members
  const readyCount = members.filter((m) => m.isReady || m.isHost).length
  const rows = Math.min(ROWS[density], Math.ceil((shown.length + (overflow > 0 ? 1 : 0)) / COLUMNS[density]))

  const gameId = room.gameId ?? ''
  const poster = gamePoster(gameId)
  const title = members.length === 1 ? tLobby('table.alone') : tWho('titleMany', { count: members.length })

  return (
    // La marge remonte l'affiche derrière la frange du store.
    <div
      className="relative -mt-[1.75rem] flex min-h-0 flex-1 items-center gap-12 overflow-hidden px-12 pb-5 pt-[3rem]"
      style={{ background: posterBackground(poster), color: poster.ink, '--poster-x': '88%', '--poster-y': '22%' } as CSSProperties}
    >
      <div className="flex w-[25rem] shrink-0 flex-col items-center gap-6 text-center">
        <div className={cn('flex w-full flex-col items-center gap-3 rounded-[1.75rem] px-6 pb-6 pt-5', tvPlate)}>
          <p className="text-2xl font-bold">{t('scanToJoin')}</p>
          <JoinQR url={joinUrl} size={232} className="p-0" />
          <TvCode code={room.code} className="text-[6rem] leading-[0.85]" />
        </div>
        <div>
          <p className="font-poster text-[2.75rem] leading-none">{t('waiting')}</p>
          <p className="mt-2 text-xl font-semibold">{t('waitingHint')}</p>
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className={cn('flex items-center gap-6', large ? 'mb-5' : 'mb-3')}>
          <h2
            className="min-w-0 flex-1 whitespace-nowrap font-poster uppercase leading-[0.8] tracking-[-0.02em]"
            style={{ fontSize: `${Math.min(large ? 7.5 : 5.5, 23 / letteringWidth(title, -0.02))}rem` }}
          >
            {title}
          </h2>
          {members.length > 0 && (
            <p
              className={cn(
                'shrink-0 rounded-full border-[0.1875rem] border-coal px-5 py-1 text-2xl font-bold tabular-nums',
                readyCount === members.length ? 'bg-emerald-700 text-cream' : 'bg-carton text-coal'
              )}
            >
              {tLobby('readyCount', { ready: readyCount, total: members.length })}
            </p>
          )}
          {gameId && (
            <Mascot
              id={gameId}
              className={large ? '-mb-4 -mt-3 h-[10.5rem] w-[10.5rem]' : '-my-3 h-[7.5rem] w-[7.5rem]'}
            />
          )}
        </div>
        <ul
          className={cn('grid', density === 'roomy' ? 'gap-3' : 'gap-x-4 gap-y-2')}
          style={{
            gridTemplateColumns: `repeat(${COLUMNS[density]}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${rows}, auto)`,
            gridAutoFlow: 'column',
          }}
        >
          {shown.map((m) => (
            <li key={m.userId} className={cn('flex min-w-0 items-center rounded-2xl', tvPlate, ROW_CLASS[density])}>
              {/* Couronne sur le coin de l'icône, comme la table du téléphone : le nom garde sa largeur. */}
              <span className="relative shrink-0">
                <OnlinePlayerIcon
                  icon={m.preferences?.icon}
                  className={cn('border-[0.1875rem] border-coal bg-paper', AVATAR_CLASS[density])}
                />
                {m.isHost && (
                  <Crown
                    role="img"
                    aria-label={t('host')}
                    className={cn(
                      'absolute -left-2 -top-3 -rotate-12 fill-gold text-coal',
                      density === 'roomy' ? 'h-8 w-8' : 'h-6 w-6'
                    )}
                  />
                )}
              </span>
              {/* Trois colonnes : l'écusson prendrait la place du nom. */}
              {density !== 'packed' && m.role && crestTierForRole(m.role) && (
                <TvRankCrest role={m.role} scale={remScale} />
              )}
              <span className={cn(
                  'min-w-0 flex-1 truncate py-[0.08em] font-poster',
                  density === 'medium' && m.displayName.length > 12 ? 'text-[1.625rem]' : NAME_CLASS[density],
                  'leading-none'
                )}
              >
                {m.displayName}
              </span>
              {density === 'roomy' ? (
                <span className={cn('shrink-0 text-2xl font-bold', m.isReady ? 'text-emerald-600' : 'text-coal/70')}>
                  {m.isReady ? t('ready') : t('notReady')}
                </span>
              ) : m.isReady ? (
                <Check role="img" aria-label={t('ready')} className="h-7 w-7 shrink-0 text-emerald-600" strokeWidth={4} />
              ) : (
                <Hourglass role="img" aria-label={t('notReady')} className="h-6 w-6 shrink-0 text-coal/70" strokeWidth={2.5} />
              )}
            </li>
          ))}
          {overflow > 0 && (
            <li className={cn('flex items-center justify-center rounded-2xl font-poster', tvPlate, ROW_CLASS[density], NAME_CLASS[density])}>
              +{overflow}
            </li>
          )}
        </ul>
      </div>
    </div>
  )
}
