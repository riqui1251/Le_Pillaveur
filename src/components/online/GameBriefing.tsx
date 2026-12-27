"use client"

import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { motion, AnimatePresence } from 'framer-motion'
import { Check, ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { GameBadge } from '@/components/game/GameBadge'
import { SectionTitle } from '@/components/layout/PageTitle'
import { BRIEFING_TIMEOUT_MS } from '@/lib/online/briefing'
import { TUTORIAL_VISUALS } from '@/lib/online/tutorial-visuals'
import type { RoomDto } from '@/lib/online-room'
import { markGameTutorialSeen, type TutorialStep } from './GameTutorialModal'
import { StepDots } from './StepDots'
import { OnlinePlayerIcon } from './OnlinePlayerTag'
import { PhaseCountdown } from './PhaseCountdown'

/**
 * Briefing tuto synchronisé (salon en statut 'briefing') : chaque joueur lit
 * les règles à son rythme puis se déclare prêt — la partie ne démarre que
 * quand TOUT LE MONDE a fini (ou au timeout de 90 s, filet anti-AFK envoyé
 * par tous les clients, même principe que le tick `advance` des phases).
 * Chaque étape porte un facsimilé de l'écran réel (Direction B « La
 * Vitrine », voir tutorial-visuals.tsx) — même contenu et mêmes visuels que
 * la modale 💡 réouvrable en partie (GameTutorialModal), une seule source.
 */
export function GameBriefing({ room, gameId }: { room: RoomDto; gameId: string }) {
  const { user } = useAuth()
  const { refreshRoom } = useOnlineRoom()
  const t = useTranslations('briefing')
  const tTutorial = useTranslations(`games.${gameId}.tutorial`)
  let steps: TutorialStep[] = []
  try {
    const raw = tTutorial.raw('steps') as TutorialStep[] | undefined
    if (Array.isArray(raw)) steps = raw
  } catch {
    // Jeu sans tuto : on passe directement au bouton « prêt ».
  }
  const visuals = TUTORIAL_VISUALS[gameId]
  const [idx, setIdx] = useState(0)
  const [sending, setSending] = useState(false)
  const timeoutSentRef = useRef(false)

  const acks = room.briefing?.acks ?? []
  const startedAt = room.briefing?.startedAt ?? Date.now()
  const hasAcked = Boolean(user && acks.includes(user.id))
  const deadline = startedAt + BRIEFING_TIMEOUT_MS

  const postAck = useCallback(
    async (timeout: boolean) => {
      if (sending) return
      setSending(true)
      // Lu manuellement (pas le filet anti-AFK) : inutile de rejouer la même
      // modale 💡 juste après l'entrée en partie (GameTutorialModal, même
      // contenu) — un seul passage du tuto par joueur et par appareil.
      if (!timeout) markGameTutorialSeen(gameId)
      try {
        await fetch(`/api/online/rooms/${room.id}/briefing-ack`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(timeout ? { timeout: true } : {}),
        })
        await refreshRoom(room.id)
      } finally {
        setSending(false)
      }
    },
    [room.id, refreshRoom, sending, gameId]
  )

  // Tick timeout (tous les clients l'envoient, le serveur vérifie l'échéance
  // — la partie démarre même si un joueur reste AFK). La barre et le
  // décompte affichés vivent dans PhaseCountdown, sans horloge ici.
  useEffect(() => {
    const delay = Math.max(250, deadline - Date.now() + 300 + Math.random() * 700)
    const timer = setTimeout(() => {
      if (timeoutSentRef.current) return
      timeoutSentRef.current = true
      void fetch(`/api/online/rooms/${room.id}/briefing-ack`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ timeout: true }),
      })
    }, delay)
    return () => clearTimeout(timer)
  }, [deadline, room.id])

  const step = steps[idx]
  const isLast = idx >= steps.length - 1

  return (
    <div className="space-y-6">
      <header className="flex items-center gap-3.5">
        <GameBadge gameId={gameId} />
        <div className="min-w-0">
          <h1 className="text-balance font-poster text-[40px] leading-[0.9]">{t('title')}</h1>
          <p className="mt-1 text-pretty text-[15px] font-medium leading-snug">{t('subtitle')}</p>
        </div>
      </header>

      <div className="rounded-[22px] border-[3px] border-line bg-sheet p-4 sm:p-5">
        {/* Les 90 s avant le départ automatique : rouge seulement dans les 5
            dernières secondes, le temps de lire sans pression. */}
        <div className="mb-4">
          <PhaseCountdown
            variant="bar"
            endsAt={deadline}
            total={BRIEFING_TIMEOUT_MS}
            dangerMs={5_000}
            className="h-3.5 overflow-hidden rounded-full border-2 border-line bg-paper"
            colorClassName="bg-gold"
          />
          <p className="mt-1.5 flex justify-between gap-3 text-[15px] font-semibold">
            <span className="text-pop">{!hasAcked && t('stepCounter', { n: idx + 1, total: steps.length })}</span>
            <span className="tabular-nums">
              <PhaseCountdown endsAt={deadline}>{({ seconds }) => t('autoStart', { s: seconds })}</PhaseCountdown>
            </span>
          </p>
        </div>

        {hasAcked ? (
          <p className="flex items-center gap-3 rounded-2xl border-[2.5px] border-coal bg-emerald-600 px-4 py-4 font-poster text-[28px] leading-[0.95] text-cream">
            <Check aria-hidden strokeWidth={3} className="h-8 w-8 shrink-0" />
            {t('youAreReady')}
          </p>
        ) : (
          <>
            {visuals?.[idx] && <div className="mb-3">{visuals[idx]}</div>}

            <AnimatePresence mode="wait">
              <motion.div
                key={idx}
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.15 }}
                className="min-h-[6rem] text-center"
              >
                <h2 className="text-balance font-poster text-[34px] leading-[0.95]">{step?.title}</h2>
                <p className="mt-1.5 text-pretty text-base font-medium leading-[1.38]">{step?.body}</p>
              </motion.div>
            </AnimatePresence>

            <StepDots count={steps.length} current={idx} className="mt-3 justify-center" />

            <div className="mt-4 flex items-center gap-2">
              {idx > 0 && (
                <Button
                  onClick={() => setIdx((i) => Math.max(0, i - 1))}
                  variant="quiet"
                  size="page"
                  className="w-16 shrink-0 px-0"
                  aria-label={t('prev')}
                >
                  <ChevronLeft aria-hidden className="h-6 w-6" strokeWidth={3} />
                </Button>
              )}
              {isLast ? (
                <Button
                  onClick={() => void postAck(false)}
                  disabled={sending}
                  variant="primary"
                  size="page"
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700"
                >
                  {t('ready')}
                </Button>
              ) : (
                <Button
                  onClick={() => setIdx((i) => Math.min(steps.length - 1, i + 1))}
                  variant="primary"
                  size="page"
                  className="flex-1"
                >
                  {t('next')}
                </Button>
              )}
            </div>

            {!isLast && (
              <button
                type="button"
                onClick={() => void postAck(false)}
                disabled={sending}
                className="mt-2 min-h-[44px] w-full text-center text-[15px] font-bold underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line disabled:opacity-50"
              >
                {t('skip')}
              </button>
            )}
          </>
        )}
      </div>

      {/* Qui a fini de lire */}
      <section>
        <SectionTitle>{t('waitingCount', { n: acks.length, total: room.members.length })}</SectionTitle>
        <ul className="mt-1.5">
          {room.members.map((m) => {
            const ready = acks.includes(m.userId)
            return (
              // Marge à droite sur téléphone : la bulle du micro flotte au-dessus de la liste.
              <li
                key={m.userId}
                className="flex items-center gap-3 border-t-2 border-dashed border-line/40 py-2.5 pr-14 first:border-t-0 sm:pr-0"
              >
                <OnlinePlayerIcon icon={m.preferences?.icon} className="h-8 w-8 shrink-0 bg-ink/10" />
                <span className="min-w-0 flex-1 truncate text-base font-bold">
                  {m.displayName}
                  {m.isSelf && <span className="font-medium"> {t('you')}</span>}
                </span>
                {ready ? (
                  <span className="flex shrink-0 items-center gap-1 text-[15px] font-bold text-emerald-300">
                    <Check aria-hidden className="h-4 w-4" strokeWidth={3} />
                    {t('done')}
                  </span>
                ) : (
                  <span className="shrink-0 text-[15px] font-medium text-ink/75">{t('reading')}</span>
                )}
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}
