"use client"

import type { ReactNode, Ref } from 'react'
import { Settings, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { CornerLayout } from '@/lib/corner/geometry'
import { cn } from '@/lib/utils'

/** La pièce, et ce qui la règle : dessous au téléphone, à droite sur grand écran. */
export function CornerFrame({
  layout,
  room,
  panel,
  stageRef,
  canvasRef,
}: {
  layout: CornerLayout
  room: ReactNode
  panel: ReactNode
  stageRef: Ref<HTMLDivElement>
  canvasRef: Ref<HTMLCanvasElement>
}) {
  return (
    <>
      <div ref={stageRef} className="absolute left-0 top-0 overflow-hidden" style={{ width: layout.room.width, height: layout.room.height }}>
        {room}
        <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
      </div>
      <div
        className={cn('absolute bg-carton text-coal', layout.side ? 'inset-y-0 right-0 border-l-[2.5px] border-coal' : 'inset-x-0 bottom-0 border-t-[2.5px] border-coal')}
        style={layout.side ? { width: layout.panel } : { height: layout.panel }}
      >
        {panel}
      </div>
    </>
  )
}

/** Le compte, à l'autre bout du store. `alert` : un invité, dont le coin ne tient qu'à ce téléphone. */
export function OpenAccount({ label, alert, onTouch }: { label: string; alert: boolean; onTouch: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onTouch}
      className={cn(
        'relative grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full border-[2.5px] border-coal focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus',
        alert ? 'bg-gold text-coal' : 'bg-coal text-cream'
      )}
    >
      <Settings className="h-[22px] w-[22px]" strokeWidth={2.4} aria-hidden />
      {alert && (
        <span aria-hidden className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full border-2 border-coal bg-carton font-poster text-[16px] leading-none text-coal">
          !
        </span>
      )}
    </button>
  )
}

/** Sortir : le rond d'encre sur le store, ou le trait nu en haut du panneau. */
export function CloseCorner({ label, onTouch, onAwning = false }: { label?: string; onTouch: () => void; onAwning?: boolean }) {
  const t = useTranslations('common')
  return (
    <button
      type="button"
      aria-label={label ?? t('close')}
      onClick={onTouch}
      className={cn(
        'grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full border-[2.5px] border-coal focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus',
        onAwning ? 'bg-coal text-cream' : 'bg-cream text-coal transition-colors hover:bg-gold/40'
      )}
    >
      <X className="h-5 w-5" strokeWidth={3} aria-hidden />
    </button>
  )
}
