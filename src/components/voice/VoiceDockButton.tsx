"use client"

import { useTranslations } from 'next-intl'
import { Mic, MicOff } from 'lucide-react'
import { cn } from '@/lib/utils'
import { setVoiceDockOpen, useVoiceDockAnchor, useVoiceDockStatus } from './voice-dock-store'

/** Une commande de la feuille du vocal : couper le micro, le son, partir. */
export const VOICE_CONTROL =
  'flex min-h-[68px] flex-col items-center justify-center gap-1 rounded-2xl border-[2.5px] border-line px-1 py-2 text-center text-[15px] font-bold leading-tight transition-colors [&>svg]:h-5 [&>svg]:w-5'

/**
 * Bouton micro d'EN-TÊTE (44 px) : ouvre la feuille du vocal de la salle. À
 * poser dans un bandeau du haut (lobby, PhaseHeader) — tant qu'il est monté,
 * la bulle flottante du dock se range et ne chevauche plus le bas de l'écran.
 *
 * Ne rend rien tant que le dock n'a pas sa place ici (hors salle, jeu local,
 * dock pas encore chargé) : on peut le poser sans condition. Léger : il ne
 * tire que lucide et le pont `voice-dock-store`, pas WebRTC.
 */
export function VoiceDockButton({ onPoster = false, className }: { /** Posé sur l'affiche du jeu, et non sur le papier. */ onPoster?: boolean; className?: string }) {
  const t = useTranslations('voice')
  useVoiceDockAnchor()
  const { available, open, joined, micMuted, inVoice, speaking } = useVoiceDockStatus()
  if (!available) return null

  return (
    <button
      type="button"
      onClick={() => setVoiceDockOpen((current) => !current)}
      aria-label={joined && inVoice > 1 ? t('titleWithCount', { count: inVoice }) : t('title')}
      aria-haspopup="dialog"
      aria-expanded={open}
      className={cn(
        'relative flex h-11 w-11 shrink-0 items-center justify-center border-2 border-line transition-colors',
        onPoster ? 'rounded-full border-coal' : 'rounded-xl',
        joined
          ? speaking
            ? 'bg-gold text-coal'
            : 'bg-emerald-700 text-cream'
          : onPoster
            ? 'bg-coal text-cream hover:bg-[#33221a]'
            : 'bg-sheet text-ink hover:bg-gold/40',
        className
      )}
    >
      {joined && micMuted ? <MicOff className="h-5 w-5" strokeWidth={2.4} aria-hidden /> : <Mic className="h-5 w-5" strokeWidth={2.4} aria-hidden />}
      {joined && inVoice > 1 && (
        <span
          aria-hidden
          className="absolute -right-1.5 -top-1.5 flex h-[22px] min-w-[22px] items-center justify-center rounded-full border-2 border-coal bg-carton px-1 text-sm font-bold leading-none tabular-nums text-coal"
        >
          {inVoice}
        </span>
      )}
    </button>
  )
}
