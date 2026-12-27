"use client"

import { useEffect, useState, type ComponentType } from 'react'
import { useFormatter, useTranslations } from 'next-intl'
import { Crown, Gamepad2, Moon, Sparkles, Trophy, UserPlus, Users, Zap } from 'lucide-react'
import { HubShell } from '@/components/hub/HubShell'
import { PlayingCardBack } from '@/components/ui/PlayingCard'
import { cn } from '@/lib/utils'

const ACHIEVEMENT_IDS = [
  'first_game',
  'first_win',
  'first_room',
  'first_friend',
  'speed_demon',
  'perfect_game',
  'social_butterfly',
  'night_owl',
] as const

type AchievementId = (typeof ACHIEVEMENT_IDS)[number]

const ACHIEVEMENT_ICONS: Record<AchievementId, ComponentType<{ className?: string }>> = {
  first_game: Gamepad2,
  first_win: Trophy,
  first_room: Crown,
  first_friend: UserPlus,
  perfect_game: Sparkles,
  speed_demon: Zap,
  social_butterfly: Users,
  night_owl: Moon,
}

interface Achievement {
  id: AchievementId
  title: string
  description: string
  unlockedAt: string | null
}

export default function AchievementsPage() {
  const t = useTranslations('achievements')
  const tErrors = useTranslations('errors')
  const format = useFormatter()

  const baseAchievements: Achievement[] = ACHIEVEMENT_IDS.map((id) => ({
    id,
    title: t(`items.${id}.title`),
    description: t(`items.${id}.description`),
    unlockedAt: null,
  }))

  const [userAchievements, setUserAchievements] = useState<Achievement[]>(baseAchievements)

  useEffect(() => {
    async function fetchAchievements() {
      try {
        const response = await fetch('/api/achievements')
        const data = await response.json()

        setUserAchievements(
          baseAchievements.map((achievement) => ({
            ...achievement,
            unlockedAt:
              data.find((a: { type: string; unlockedAt: string }) => a.type === achievement.id)?.unlockedAt ||
              null,
          }))
        )
      } catch (error) {
        console.error(tErrors('loadAchievements'), error)
      }
    }

    fetchAchievements()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t])

  return (
    <HubShell title={t('title')} subtitle={t('subtitle')}>
      {/* Débloqué, un succès est une carte retournée, sur fond jaune ;
          verrouillé, il reste dos de carte : on sait qu'il existe, pas plus. */}
      <ul className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-3">
        {userAchievements.map((achievement) => {
          const Icon = ACHIEVEMENT_ICONS[achievement.id]
          const unlocked = Boolean(achievement.unlockedAt)
          return (
            <li
              key={achievement.id}
              className={cn(
                'flex items-center gap-4 rounded-[18px] border-[2.5px] border-line p-3.5',
                unlocked ? 'bg-gold text-coal' : 'bg-sheet'
              )}
            >
              {unlocked ? (
                <span aria-hidden className="grid h-[4.5rem] w-[3.25rem] shrink-0 place-items-center rounded-lg border-2 border-coal bg-carton">
                  <Icon className="h-7 w-7 text-suit-red" />
                </span>
              ) : (
                <PlayingCardBack className="h-[4.5rem] w-[3.25rem] shrink-0" />
              )}
              <div className="min-w-0">
                <h2 className="font-poster text-[27px] leading-[0.95]">{achievement.title}</h2>
                <p className="mt-1 text-[15px] font-medium leading-snug">{achievement.description}</p>
                <p className="mt-1 text-sm font-bold leading-snug">
                  {unlocked
                    ? t('unlockedOn', {
                        date: format.dateTime(new Date(achievement.unlockedAt as string), {
                          dateStyle: 'medium',
                        }),
                      })
                    : t('locked')}
                </p>
              </div>
            </li>
          )
        })}
      </ul>
    </HubShell>
  )
}
