"use client"

import { useState, type CSSProperties, type MutableRefObject } from 'react'
import { useTranslations } from 'next-intl'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { TableScene } from '@/components/table-scene/TableScene'
import type { HubGame } from '@/hooks/useHubGames'
import { letteringWidth } from '@/lib/moods/lettering'
import { HUB_CLOSED, hubViewSearch } from '@/lib/moods/view'
import { seatsFor } from '@/lib/moods/ways'
import { defaultPawnLook } from '@/lib/pawns/look'
import { FirstName } from './FirstName'
import { Hero } from './Hero'
import type { Box } from './origin'

/**
 * Ouvrir une table sans compte : un prénom, et son pion est le premier assis.
 * Les téléphones vides autour sont ceux qu'il reste à inviter.
 */
export function WhoOpens({ game, seen, onNamed }: { game: HubGame; seen: MutableRefObject<Box | null>; onNamed: () => void }) {
  const t = useTranslations('hub.table')
  const [name, setName] = useState('')
  const title = t('name.title')
  const me = name.trim()
  return (
    <div className="mood-who">
      <Hero id={game.id} seen={seen} className="mood-who-hero" />
      <header className="mood-who-head">
        <DialogPrimitive.Title className="mood-who-title" style={{ '--title-em': letteringWidth(title, -0.02).toFixed(3) } as CSSProperties}>
          {title}
        </DialogPrimitive.Title>
        <DialogPrimitive.Description className="mood-who-text">{t('name.hint', { game: game.title })}</DialogPrimitive.Description>
      </header>
      <div className="mood-who-scene">
        <TableScene
          way="chacun"
          pawns={me ? [{ id: 'moi', name: me, look: defaultPawnLook(me) }] : []}
          missing={Math.max(2, seatsFor(game, 'chacun').min) - (me ? 1 : 0)}
        />
      </div>
      <FirstName
        name={name}
        onName={setName}
        submitLabel={t('name.open')}
        accountHref={`/jeux${hubViewSearch('', { ...HUB_CLOSED, game: game.id })}`}
        onNamed={onNamed}
      />
    </div>
  )
}
