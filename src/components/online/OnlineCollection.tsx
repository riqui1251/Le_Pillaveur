"use client"

import { useEffect, useMemo, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Lock } from 'lucide-react'
import {
  COSMETICS,
  GRANT_ONLY_FRAME_LEVEL,
  ICON_SERIES,
  ROLE_FRAME_MIN_RANK,
  VIP_FRAME_IDS,
  cosmeticKey,
  effectRarity,
  type CosmeticRarity,
} from '@/lib/online/cosmetics'
import type { OnlinePreferences } from '@/lib/online-preferences'
import type { PlayerIconFrame, PlayerSpecialEffect } from '@/lib/players'
import { OnlinePlayerIcon, OnlinePlayerName, RankCrest, type MemberCosmetics } from './OnlinePlayerTag'
import { PlayerIconById, playerIconLabel } from '@/components/icons/PlayerIcons'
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
import { cn } from '@/lib/utils'

/**
 * Personnalisation EN LIGNE — remplace le PlayerCustomizer (local) pour
 * l'identité online : icônes en séries, effets par rareté, cadres (niveau +
 * rôle si débloqués). Tout est régi par la progression (voir cosmetics.ts) ;
 * un item verrouillé reste visible (cadenas + niveau requis) sauf les cadres
 * de rôle, masqués tant qu'ils ne sont pas débloqués par le grade.
 *
 * Ouverte depuis la fiche compte, le siège du lobby ou l'écran de fin de
 * partie : toujours SUR PLACE (jamais une navigation — quitter l'écran de fin
 * coûte la revanche et la place à table). D'où `contentClassName` /
 * `overlayClassName` : les écrans de fin du Petit Buveur et du Toucher-Coulé
 * sont des surcouches en z-[110], le dock vocal du lobby en z-90 ; la modale
 * (z-50 par défaut) doit passer au-dessus, voile compris.
 */

const RARITIES: CosmeticRarity[] = ['commun', 'rare', 'epique', 'legendaire']
const ROLE_FRAME_IDS = Object.keys(ROLE_FRAME_MIN_RANK)
const LEVEL_FRAMES = COSMETICS.filter((c) => c.kind === 'frame' && c.unlockLevel < GRANT_ONLY_FRAME_LEVEL)

export function OnlineCollection({
  open,
  onOpenChange,
  displayName,
  role,
  preferences,
  progression,
  onSave,
  contentClassName,
  overlayClassName,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  displayName: string
  role: string
  preferences: OnlinePreferences
  progression: { level: number; unlockedKeys: string[] } | null
  /** Rien n'est attendu : la modale se ferme dès l'appel, l'appelant annonce l'issue. */
  onSave: (preferences: Partial<OnlinePreferences>) => void
  /** Classes ajoutées au contenu (ex. 'z-[120]' au-dessus d'une surcouche z-[110]). */
  contentClassName?: string
  /** Classes ajoutées au voile — à relever avec le contenu (même z-index). */
  overlayClassName?: string
}) {
  const t = useTranslations('onlineCollection')
  const tCommon = useTranslations('common')
  const tEffects = useTranslations('players.effects')
  const tFrames = useTranslations('players.frames')

  const [icon, setIcon] = useState(preferences.icon ?? '')
  const [effect, setEffect] = useState<PlayerSpecialEffect>(preferences.specialEffect ?? null)
  const [frame, setFrame] = useState<PlayerIconFrame>(preferences.iconFrame ?? null)

  useEffect(() => {
    if (!open) return
    setIcon(preferences.icon ?? '')
    setEffect(preferences.specialEffect ?? null)
    setFrame(preferences.iconFrame ?? null)
  }, [open, preferences.icon, preferences.specialEffect, preferences.iconFrame])

  const unlocked = useMemo(() => new Set(progression?.unlockedKeys ?? []), [progression])
  const isUnlocked = (kind: 'icon' | 'effect' | 'frame', id: string) => unlocked.has(cosmeticKey(kind, id))

  const previewCosmetics: MemberCosmetics = {
    preferences: { ...preferences, icon, specialEffect: effect, iconFrame: frame },
    level: progression?.level ?? 1,
    role,
  }

  const effectsByRarity = useMemo(() => {
    const groups = new Map<CosmeticRarity, typeof COSMETICS>()
    for (const r of RARITIES) groups.set(r, [])
    for (const c of COSMETICS.filter((c) => c.kind === 'effect')) {
      groups.get(effectRarity(c.unlockLevel))!.push(c)
    }
    return groups
  }, [])

  const visibleRoleFrames = ROLE_FRAME_IDS.filter((id) => isUnlocked('frame', id))
  const visibleVipFrames = VIP_FRAME_IDS.filter((id) => isUnlocked('frame', id))

  const handleSave = () => {
    onSave({ icon, specialEffect: effect, iconFrame: frame })
    onOpenChange(false)
  }

  const swatch = (id: PlayerIconFrame) => (
    <OnlinePlayerIcon
      icon={icon}
      cosmetics={{ preferences: { ...preferences, icon, iconFrame: id }, level: progression?.level ?? 1, role }}
      className="h-10 w-10 text-lg"
    />
  )
  const frameTile = (id: PlayerIconFrame, label: string, lockedAt?: number) => (
    <button
      key={id ?? 'none'}
      type="button"
      aria-pressed={frame === id}
      disabled={lockedAt !== undefined}
      onClick={() => setFrame(id)}
      className={tileClass(frame === id, 'flex flex-col items-center gap-2 px-1.5 pb-2 pt-3.5')}
    >
      <span className={cn(lockedAt !== undefined && 'opacity-50')}>{swatch(id)}</span>
      <span className="flex items-center gap-1 text-center text-sm font-semibold leading-tight">
        {lockedAt !== undefined && <Lock className="h-3.5 w-3.5 shrink-0" strokeWidth={2.6} aria-hidden />}
        {lockedAt !== undefined ? t('unlockAt', { level: lockedAt }) : label}
      </span>
    </button>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        overlayClassName={overlayClassName}
        className={cn('max-h-[90vh] overflow-y-auto sm:max-w-lg', contentClassName)}
      >
        <DialogHeader>
          <DialogTitle className="pr-12">{t('title', { name: displayName })}</DialogTitle>
        </DialogHeader>

        <div className="mt-1 flex items-center gap-4 rounded-[18px] border-[2.5px] border-line bg-paper p-4">
          <RankCrest role={role} size="lg" />
          <OnlinePlayerIcon icon={icon} cosmetics={previewCosmetics} className="h-14 w-14 text-2xl" />
          <div className="min-w-0">
            <p className="text-sm font-semibold">{t('preview')}</p>
            <p className="truncate text-xl leading-tight">
              <OnlinePlayerName name={displayName} cosmetics={previewCosmetics} />
            </p>
          </div>
        </div>

        <section className="mt-3 space-y-4">
          <SectionTitle>{t('icons')}</SectionTitle>
          {ICON_SERIES.map((series) => {
            const seriesUnlocked = series.icons.some((i) => isUnlocked('icon', i))
            return (
              <div key={series.id}>
                <p className="mb-1.5 flex items-baseline justify-between gap-2 text-[15px] font-bold leading-tight">
                  {t(`seriesNames.${series.id}`)}
                  {!seriesUnlocked && (
                    <span className="flex items-center gap-1 self-center text-sm font-semibold">
                      <Lock className="h-3.5 w-3.5" strokeWidth={2.6} aria-hidden />
                      {series.unlockLevel >= 900 ? t('grantOnly') : t('unlockAt', { level: series.unlockLevel })}
                    </span>
                  )}
                </p>
                <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
                  {series.icons.map((i) => {
                    const locked = !isUnlocked('icon', i)
                    return (
                      <button
                        key={i}
                        type="button"
                        aria-pressed={icon === i}
                        disabled={locked}
                        onClick={() => setIcon(i)}
                        title={playerIconLabel(i)}
                        aria-label={playerIconLabel(i)}
                        className={tileClass(icon === i, 'grid aspect-square place-items-center p-2')}
                      >
                        <PlayerIconById id={i} className={cn('h-full w-full', locked && 'opacity-30 grayscale')} />
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </section>

        <section className="mt-3 space-y-4">
          <SectionTitle>{t('effects')}</SectionTitle>
          <button
            type="button"
            aria-pressed={effect === null}
            onClick={() => setEffect(null)}
            className={tileClass(effect === null, 'w-full px-3.5 py-3 text-left text-base font-semibold')}
          >
            {tEffects('classic')}
          </button>
          {RARITIES.map((rarity) => {
            const items = effectsByRarity.get(rarity) ?? []
            if (items.length === 0) return null
            return (
              <div key={rarity}>
                <p className="mb-1.5 text-[15px] font-bold leading-tight">{t(`rarity.${rarity}`)}</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {items.map((c) => {
                    const locked = !isUnlocked('effect', c.id)
                    return (
                      <button
                        key={c.id}
                        type="button"
                        aria-pressed={effect === c.id}
                        disabled={locked}
                        onClick={() => setEffect(c.id as PlayerSpecialEffect)}
                        className={tileClass(
                          effect === c.id,
                          'flex min-h-[3rem] items-center justify-between gap-2 px-3 py-2 text-left text-base leading-tight'
                        )}
                      >
                        <span className={cn('on-fx', `on-fx-${c.id}`)}>{tEffects(c.id)}</span>
                        {locked && (
                          <span className="flex shrink-0 items-center gap-1 text-sm font-semibold">
                            <Lock className="h-3.5 w-3.5" strokeWidth={2.6} aria-hidden />
                            {t('unlockAt', { level: c.unlockLevel })}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </section>

        <section className="mt-3 space-y-3">
          <SectionTitle>{t('frames')}</SectionTitle>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {frameTile(null, tFrames('none'))}
            {LEVEL_FRAMES.map((c) =>
              frameTile(c.id as PlayerIconFrame, tFrames(c.id), isUnlocked('frame', c.id) ? undefined : c.unlockLevel)
            )}
          </div>
        </section>

        {/* Cadres de grade et cadres VIP : montrés à ceux qui les ont, jamais promis aux autres. */}
        {visibleRoleFrames.length > 0 && (
          <section className="mt-3 space-y-3">
            <div>
              <SectionTitle>{t('roleFrames')}</SectionTitle>
              <p className="mt-1 text-[15px] font-medium leading-snug">{t('roleFramesHint')}</p>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {visibleRoleFrames.map((id) => frameTile(id as PlayerIconFrame, tFrames(id)))}
            </div>
          </section>
        )}
        {visibleVipFrames.length > 0 && (
          <section className="mt-3 space-y-3">
            <div>
              <SectionTitle>{t('vipFrames')}</SectionTitle>
              <p className="mt-1 text-[15px] font-medium leading-snug">{t('vipFramesHint')}</p>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {visibleVipFrames.map((id) => frameTile(id as PlayerIconFrame, tFrames(id)))}
            </div>
          </section>
        )}

        <DialogFooter className="mt-3">
          <Button variant="quiet" size="gameLg" onClick={() => onOpenChange(false)}>
            {tCommon('cancel')}
          </Button>
          <Button variant="primary" size="gameLg" onClick={handleSave}>
            {tCommon('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
