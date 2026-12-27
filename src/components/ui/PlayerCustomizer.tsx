"use client"

import { useState, useEffect, useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { Lock } from 'lucide-react'
import { Player, PLAYER_ICONS, PlayerSpecialEffect, PlayerIconFrame, PlayerPreferences } from '@/lib/players'
import { usePlayerEffectLabels, usePlayerFrameLabels } from '@/lib/players-i18n'
import { useAuth } from '@/hooks/useAuth'
import { canCustomizePlayerFrame } from '@/lib/roles'
import { cosmeticKey, findCosmetic, type CosmeticKind } from '@/lib/online/cosmetics'
import { PlayerIcon } from '@/components/ui/PlayerIcon'
import { PlayerName } from '@/components/ui/PlayerName'
import { LocalPlayerPawnLink } from '@/components/pawns/PawnEntryLink'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { SectionTitle } from '@/components/layout/PageTitle'
import { Button } from '@/components/ui/button'
import { tileClass } from '@/components/ui/chip'

interface PlayerCustomizerProps {
  player: Player | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSave: (playerId: string, preferences: Partial<PlayerPreferences>) => void
  /**
   * Mode ONLINE : progression du compte. Quand fourni, les cosmétiques suivent
   * les déblocages par niveau (cadenas + « Nv. X ») et les cadres deviennent
   * accessibles à tous les comptes (plus seulement au staff). Absent = mode
   * LOCAL historique : effets libres, cadres réservés au staff.
   */
  progression?: { level: number; unlockedKeys: string[] } | null
}

export function PlayerCustomizer({ player, open, onOpenChange, onSave, progression }: PlayerCustomizerProps) {
  const t = useTranslations('players.customizer')
  const tCommon = useTranslations('common')
  const effectLabels = usePlayerEffectLabels()
  const frameLabels = usePlayerFrameLabels()
  const { user } = useAuth()
  const canSetFrame = progression ? true : canCustomizePlayerFrame(user?.role)
  const [selectedIcon, setSelectedIcon] = useState<string>('')
  const [selectedEffect, setSelectedEffect] = useState<PlayerSpecialEffect>(null)
  const [selectedFrame, setSelectedFrame] = useState<PlayerIconFrame>(null)

  useEffect(() => {
    if (player) {
      setSelectedIcon(player.preferences.icon || PLAYER_ICONS[0])
      setSelectedEffect(player.preferences.specialEffect ?? null)
      setSelectedFrame(player.preferences.iconFrame ?? null)
    }
  }, [player])

  /** En mode online : null = déverrouillé, sinon niveau requis (cadenas). */
  const lockedLevel = (kind: CosmeticKind, id: string | null): number | null => {
    if (!progression || id === null) return null
    if (progression.unlockedKeys.includes(cosmeticKey(kind, id))) return null
    return findCosmetic(kind, id)?.unlockLevel ?? null
  }

  /** Le cadre staff n'apparaît en ligne que s'il est débloqué (rôle staff). */
  const frameVisible = (id: PlayerIconFrame): boolean => {
    if (!progression || id !== 'staff') return true
    return progression.unlockedKeys.includes(cosmeticKey('frame', 'staff'))
  }

  const previewPlayer = useMemo<Player | null>(() => {
    if (!player) return null
    return {
      ...player,
      preferences: {
        ...player.preferences,
        icon: selectedIcon,
        specialEffect: selectedEffect,
        iconFrame: canSetFrame ? selectedFrame : player.preferences.iconFrame,
      },
    }
  }, [player, selectedIcon, selectedEffect, selectedFrame, canSetFrame])

  const handleSave = () => {
    if (!player) return
    const preferences: Partial<PlayerPreferences> = {
      icon: selectedIcon,
      specialEffect: selectedEffect,
    }
    if (canSetFrame) {
      preferences.iconFrame = selectedFrame
    }
    onSave(player.id, preferences)
    onOpenChange(false)
  }

  return (
    <Dialog open={open && player !== null} onOpenChange={onOpenChange}>
      {player && previewPlayer && (
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="pr-12">{t('title', { name: player.name })}</DialogTitle>
          </DialogHeader>

          <div className="mt-1 flex items-center gap-4 rounded-[18px] border-[2.5px] border-line bg-paper p-4">
            <PlayerIcon player={previewPlayer} size="lg" />
            <div className="min-w-0">
              <p className="text-sm font-semibold">{t('preview')}</p>
              <p className="truncate text-xl leading-tight">
                <PlayerName player={previewPlayer} />
              </p>
            </div>
          </div>

          <section className="mt-3 space-y-3">
            <SectionTitle>{t('icon')}</SectionTitle>
            <div className="grid max-h-56 grid-cols-6 gap-1.5 overflow-y-auto p-1 sm:grid-cols-8">
              {PLAYER_ICONS.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  aria-pressed={selectedIcon === icon}
                  onClick={() => setSelectedIcon(icon)}
                  className={tileClass(selectedIcon === icon, 'grid aspect-square place-items-center text-2xl')}
                >
                  {icon}
                </button>
              ))}
            </div>
          </section>

          <section className="mt-3 space-y-3">
            <SectionTitle>{t('effect')}</SectionTitle>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {effectLabels.map((effect) => {
                const effectPreview: Player = {
                  ...player,
                  name: effect.label,
                  preferences: {
                    ...player.preferences,
                    specialEffect: effect.id,
                  },
                }
                const locked = lockedLevel('effect', effect.id)
                return (
                  <button
                    key={effect.id ?? 'classic'}
                    type="button"
                    aria-pressed={selectedEffect === effect.id}
                    disabled={locked !== null}
                    onClick={() => setSelectedEffect(effect.id)}
                    className={tileClass(
                      selectedEffect === effect.id,
                      'flex min-h-[3rem] items-center justify-between gap-2 px-3 py-2 text-left text-base leading-tight'
                    )}
                  >
                    <PlayerName player={effectPreview} />
                    {locked !== null && (
                      <span className="flex shrink-0 items-center gap-1 text-sm font-semibold">
                        <Lock className="h-3.5 w-3.5" strokeWidth={2.6} aria-hidden />
                        {t('lockedLevel', { level: locked })}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </section>

          {canSetFrame && (
            <section className="mt-3 space-y-3">
              <div>
                <SectionTitle>{t('frame')}</SectionTitle>
                {!progression && <p className="mt-1 text-[15px] font-medium leading-snug">{t('frameStaffOnly')}</p>}
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {frameLabels.filter((f) => frameVisible(f.id)).map((frame) => {
                  const framePreview: Player = {
                    ...player,
                    preferences: {
                      ...player.preferences,
                      icon: selectedIcon,
                      iconFrame: frame.id,
                    },
                  }
                  const locked = lockedLevel('frame', frame.id)
                  return (
                    <button
                      key={frame.id ?? 'none'}
                      type="button"
                      aria-pressed={selectedFrame === frame.id}
                      disabled={locked !== null}
                      onClick={() => setSelectedFrame(frame.id)}
                      className={tileClass(
                        selectedFrame === frame.id,
                        'flex flex-col items-center gap-1.5 px-1.5 pb-2 pt-3'
                      )}
                    >
                      <PlayerIcon player={framePreview} size="md" />
                      <span className="flex items-center gap-1 text-center text-sm font-semibold leading-tight">
                        {locked !== null && <Lock className="h-3.5 w-3.5 shrink-0" strokeWidth={2.6} aria-hidden />}
                        {locked !== null ? t('lockedLevel', { level: locked }) : frame.label}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          )}

          {/* Le pion se choisit sur son propre écran : la grille des pièces ne tient pas dans cette feuille. */}
          {!progression && <LocalPlayerPawnLink player={player} onNavigate={() => onOpenChange(false)} />}

          <DialogFooter className="mt-3">
            <Button variant="quiet" size="gameLg" onClick={() => onOpenChange(false)}>
              {tCommon('cancel')}
            </Button>
            <Button variant="primary" size="gameLg" onClick={handleSave}>
              {tCommon('save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  )
}
