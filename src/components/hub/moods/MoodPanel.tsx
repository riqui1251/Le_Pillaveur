"use client"

import { useState, type CSSProperties } from 'react'
import { useTranslations } from 'next-intl'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import type { HubGame, HubGames } from '@/hooks/useHubGames'
import { cn } from '@/lib/utils'
import { MOODS, type MoodId } from '@/lib/moods'
import { useGameTags } from './GameTags'
import { CrossIcon } from './icons'
import { Mascot } from './Mascot'
import { originFor, originStyle, type Opened } from './origin'
import { useHubDialog } from './useHubDialog'

/**
 * Une envie ouverte : sa bande grandit jusqu'aux bords de l'écran, son mot
 * reste en place, et ses jeux montent dessous.
 */
export function MoodPanel({
  moodId,
  hub,
  opened,
  scope,
  scopeStyle,
  onPick,
  onClose,
}: {
  moodId: MoodId | null
  hub: HubGames
  opened: Opened<MoodId> | null
  /** Classes et variables du hub : la fenêtre se monte hors de lui. */
  scope: string
  scopeStyle: CSSProperties
  onPick: (game: HubGame, element: HTMLElement) => void
  onClose: () => void
}) {
  const t = useTranslations('hub.moods')
  const tagsOf = useGameTags(hub)
  const { tour, modal, contentProps } = useHubDialog(moodId !== null)
  // Le temps de se refermer, le panneau montre encore l'envie qu'on quitte.
  const [last, setLast] = useState(moodId)
  if (moodId && moodId !== last) setLast(moodId)
  const shown = moodId ?? last
  const origin = originFor(opened, shown)
  const mood = MOODS.find((m) => m.id === shown)
  const games = hub.groups.find((group) => group.mood.id === mood?.id)?.games ?? []

  return (
    <DialogPrimitive.Root open={moodId !== null} onOpenChange={(open) => !open && onClose()} modal={modal}>
      <DialogPrimitive.Portal>
        {mood && (
          <DialogPrimitive.Content
            data-mood={mood.id}
            data-from={origin ? 'element' : undefined}
            className={cn(scope, 'mood-panel')}
            style={{ ...scopeStyle, ...originStyle(origin), '--mood-color': mood.color, '--mood-ink': mood.ink } as CSSProperties}
            {...contentProps}
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              origin?.element.focus({ preventScroll: true })
            }}
          >
            <div className="mood-panel-scroll" data-tour-room={tour || undefined}>
              <div className="mood-panel-head">
                <DialogPrimitive.Title className="mood-name">{t(`names.${mood.id}`)}</DialogPrimitive.Title>
                <DialogPrimitive.Description className="mood-panel-hint">{t(`hints.${mood.id}`)}</DialogPrimitive.Description>
              </div>
              <ul data-tour="hub-mood-games" className="mood-games" style={{ '--count': games.length } as CSSProperties}>
                {games.map((game, index) => {
                  const tags = tagsOf(game)
                  return (
                    <li key={game.id} style={{ '--turn': index } as CSSProperties}>
                      <button
                        type="button"
                        data-dim={hub.isUnplayable(game) || undefined}
                        onClick={(event) => onPick(game, event.currentTarget)}
                      >
                        <Mascot id={game.id} />
                        <span className="mood-game-words">
                          <span className="mood-game-title">{game.title}</span>
                          <span className="mood-game-hook">{game.hook}</span>
                          {tags.length > 0 && <span className="mood-game-tags">{tags.join(' · ')}</span>}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
            {origin && <Mascot id={mood.face} alone={mood.faceAlone} className="mood-leaver" />}
            <DialogPrimitive.Close data-tour="hub-mood-close" className="mood-round mood-round-right" aria-label={t('closeMood')}>
              <CrossIcon />
            </DialogPrimitive.Close>
          </DialogPrimitive.Content>
        )}
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
