"use client"

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion'
import { Mic, MicOff, PhoneOff, Volume2, VolumeX, X, Loader2 } from 'lucide-react'
import { usePathname } from '@/i18n/navigation'
import { useAuth } from '@/components/providers/AuthProvider'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { useVoiceChat } from '@/hooks/useVoiceChat'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/Notice'
import { isRoomGamePath } from '@/components/online/room-page'
import { isCapacitorApp } from '@/lib/native-app'
import { cn } from '@/lib/utils'
import { VOICE_CONTROL } from './VoiceDockButton'
import { publishVoiceDockStatus, setVoiceDockOpen, setVoicePromptHandler, useVoiceDockAnchored, useVoiceDockStatus } from './voice-dock-store'
import { deferVoicePrompt, isVoicePromptDeferred } from './voice-prompt-memory'

/**
 * Vocal de salle — monté par le layout des jeux en mode en ligne. Opt-in : le
 * micro ne s'ouvre qu'au toucher « Rejoindre le vocal ».
 *
 * Il ne se MONTRE que sur la page du jeu de la salle (isRoomGamePath) : la
 * table suivait le joueur jusque dans ses jeux locaux, question du micro et
 * bulle comprises. Exception : en plein vocal, il reste visible partout —
 * un micro ouvert doit toujours pouvoir se couper. Le hook reste monté hors de
 * la page (une bascule de jeu ne coupe pas la conversation).
 *
 * La feuille s'ouvre en BAS, en portail : le panneau poussait vers le haut
 * depuis la bulle et sortait de l'écran dès 7 joueurs, croix et commandes
 * comprises. Son ouverture passe par `voice-dock-store`, que les boutons micro
 * d'en-tête (VoiceDockButton) pilotent aussi ; tant qu'un de ces boutons est
 * monté, la bulle flottante se range.
 */
const DOCK_POS_KEY = 'lp-voice-dock-pos'

function loadDockPos(): { dx: number; dy: number } {
  if (typeof window === 'undefined') return { dx: 0, dy: 0 }
  try {
    const raw = window.localStorage.getItem(DOCK_POS_KEY)
    const p = raw ? (JSON.parse(raw) as { dx: number; dy: number }) : null
    return p && Number.isFinite(p.dx) && Number.isFinite(p.dy) ? p : { dx: 0, dy: 0 }
  } catch {
    return { dx: 0, dy: 0 }
  }
}

export function VoiceDock() {
  const { user } = useAuth()
  const { room } = useOnlineRoom()
  const pathname = usePathname()
  const t = useTranslations('voice')
  const reduceMotion = useReducedMotion()
  const titleId = useId()
  const { open } = useVoiceDockStatus()
  const anchored = useVoiceDockAnchored()

  // Bulle DÉPLAÇABLE (quand aucun bouton d'en-tête ne la remplace) : glisser
  // la repositionne (position mémorisée). Un tap simple ouvre.
  const [dockPos, setDockPos] = useState(loadDockPos)
  const dragRef = useRef<{
    startX: number
    startY: number
    baseDx: number
    baseDy: number
    moved: boolean
    lastDx: number
    lastDy: number
  } | null>(null)

  const clampPos = (dx: number, dy: number) => ({
    dx: Math.min(12, Math.max(-(window.innerWidth - 72), dx)),
    dy: Math.min(12, Math.max(-(window.innerHeight - 170), dy)),
  })

  const onDockPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseDx: dockPos.dx,
      baseDy: dockPos.dy,
      moved: false,
      lastDx: dockPos.dx,
      lastDy: dockPos.dy,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onDockPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current
    if (!d) return
    const mx = e.clientX - d.startX
    const my = e.clientY - d.startY
    if (!d.moved && Math.abs(mx) + Math.abs(my) > 8) d.moved = true
    if (d.moved) {
      const next = clampPos(d.baseDx + mx, d.baseDy + my)
      d.lastDx = next.dx
      d.lastDy = next.dy
      setDockPos(next)
    }
  }
  const onDockPointerUp = () => {
    const d = dragRef.current
    dragRef.current = null
    if (!d) return
    if (d.moved) {
      try {
        window.localStorage.setItem(DOCK_POS_KEY, JSON.stringify({ dx: d.lastDx, dy: d.lastDy }))
      } catch {
        /* stockage indisponible */
      }
    } else {
      setVoiceDockOpen((v) => !v) // tap simple = ouvrir/fermer
    }
  }

  const members = useMemo(() => room?.members ?? [], [room])
  const voice = useVoiceChat(room?.id ?? null, user?.id, members)

  const onRoomPage = isRoomGamePath(pathname, room?.gameId)
  const shown = Boolean(room && user) && (onRoomPage || voice.joined)
  const someoneSpeaking = Object.entries(voice.speaking).some(([id, s]) => s && id !== user?.id)

  // Ce que les boutons d'en-tête lisent. Hors de sa page, la feuille se ferme.
  useEffect(() => {
    publishVoiceDockStatus({
      available: shown,
      joined: voice.joined,
      micMuted: voice.micMuted,
      inVoice: voice.joined ? voice.roster.size + 1 : 0,
      speaking: someoneSpeaking && voice.joined && !voice.deafened,
      ...(shown ? {} : { open: false }),
    })
  }, [shown, voice.joined, voice.micMuted, voice.roster.size, voice.deafened, someoneSpeaking])
  useEffect(
    () => () =>
      publishVoiceDockStatus({ available: false, open: false, joined: false, micMuted: false, inVoice: 0, speaking: false, asking: false }),
    []
  )

  // « Activer le micro ? » une fois par salle, sur la page de son jeu. « Plus
  // tard » est retenu pour la session de l'onglet (voice-prompt-memory) : la
  // question ne revient plus à chaque rechargement.
  const [micPromptRoomId, setMicPromptRoomId] = useState<string | null>(null)
  const handledRoomsRef = useRef<Set<string>>(new Set())
  const roomId = room?.id ?? null
  useEffect(() => {
    if (!roomId || voice.joined || !onRoomPage) return
    if (handledRoomsRef.current.has(roomId) || isVoicePromptDeferred(roomId)) return
    setMicPromptRoomId(roomId)
  }, [roomId, voice.joined, onRoomPage])
  // La salle d'attente pose la question dans sa page, sous les joueurs : en
  // carte flottante, elle cachait le code que les autres viennent lire. Rien à
  // demander à qui est encore seul, ni en pleine partie (la scène a son bouton
  // micro, PhaseHeader) : sans réponse, elle revient au retour à la table.
  const asking =
    roomId !== null &&
    micPromptRoomId === roomId &&
    onRoomPage &&
    !voice.joined &&
    !open &&
    room?.status === 'waiting' &&
    members.length > 1
  useEffect(() => publishVoiceDockStatus({ asking }), [asking])
  const joinVoice = voice.join
  useEffect(() => {
    if (!roomId) return
    setVoicePromptHandler((accepted) => {
      handledRoomsRef.current.add(roomId)
      setMicPromptRoomId(null)
      if (!accepted) return deferVoicePrompt(roomId)
      setVoiceDockOpen(true)
      void joinVoice()
    })
  }, [roomId, joinVoice])

  // Dans l'app mobile, le micro est une autorisation ANDROID : après deux
  // refus, le système refuse seul, sans plus rien demander, et « les
  // réglages de ton navigateur » n'existent pas. On y donne le vrai chemin.
  // Lu après montage, comme partout ailleurs (Navbar, FullscreenButton).
  const [inApp, setInApp] = useState(false)
  useEffect(() => {
    setInApp(isCapacitorApp())
  }, [])

  // Feuille modale : le focus y entre, Échap la ferme, Tab y tourne, et le
  // focus revient à la fermeture sur ce qui l'avait ouverte.
  const sheetRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    sheetRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setVoiceDockOpen(false)
        return
      }
      if (e.key !== 'Tab') return
      const sheet = sheetRef.current
      if (!sheet) return
      const focusables = Array.from(
        sheet.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')
      )
      const active = document.activeElement
      const inside = active instanceof Node && sheet.contains(active) && active !== sheet
      if (focusables.length === 0) {
        e.preventDefault()
        sheet.focus()
        return
      }
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (e.shiftKey && (!inside || active === first)) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && (!inside || active === last)) {
        e.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (opener?.isConnected) opener.focus()
    }
  }, [open])

  if (!room || !user || !shown) return null

  const iconOf = (userId: string) =>
    members.find((m) => m.userId === userId)?.preferences?.icon ?? '👤'

  const sheet = (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center">
          {/* Le voile ferme au toucher ; au clavier, c'est la croix ou Échap. */}
          <motion.button
            type="button"
            tabIndex={-1}
            aria-label={t('close')}
            onClick={() => setVoiceDockOpen(false)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 cursor-default bg-coal/60"
          />
          <motion.div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={reduceMotion ? { opacity: 0 } : { y: '100%' }}
            animate={reduceMotion ? { opacity: 1 } : { y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            className="relative flex max-h-[75dvh] w-full max-w-lg flex-col rounded-t-[26px] border-x-[3px] border-t-[3px] border-line bg-sheet pb-[max(0.75rem,env(safe-area-inset-bottom))] text-ink outline-none"
          >
            <div className="flex shrink-0 items-center gap-3 pb-1 pl-5 pr-2 pt-3">
              <h2 id={titleId} className="min-w-0 flex-1 truncate py-1 font-poster text-[36px] leading-none">
                {t('title')}
              </h2>
              <button
                type="button"
                onClick={() => setVoiceDockOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-gold/40"
                aria-label={t('close')}
              >
                <X className="h-5 w-5" strokeWidth={2.6} aria-hidden />
              </button>
            </div>

            {/* Tout le corps défile : à 16 joueurs, ou sous deux avertissements,
                rien ne passe plus sous le bord de l'écran. */}
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-5 pb-2">
              {/* États d'erreur */}
              {voice.error === 'mic-denied' && <Notice tone="error">{inApp ? t('micDeniedApp') : t('micDenied')}</Notice>}
              {voice.error === 'unsupported' && <Notice>{t('unsupported')}</Notice>}
              {voice.error === 'network' && <Notice tone="error">{t('networkError')}</Notice>}
              {voice.error === 'disabled' && <Notice>{t('disabled')}</Notice>}
              {voice.error === 'banned' && <Notice tone="error">{t('banned')}</Notice>}

              {/* Pannes en cours de vocal — annoncées, avec de quoi repartir.
                  Sans ça, le vocal mourait sans un mot : le joueur croyait
                  simplement que plus personne ne parlait. */}
              {voice.joined && voice.micLost && (
                <Notice>
                  <p>{t('micLost')}</p>
                  <Button variant="quiet" size="game" onClick={() => void voice.resumeMic()} className="mt-2.5 w-full">
                    {t('resumeMic')}
                  </Button>
                </Notice>
              )}
              {voice.joined && voice.signalingLost && (
                <Notice tone="error">
                  <p>{t('signalLost')}</p>
                  <Button variant="quiet" size="game" onClick={() => void voice.reconnect()} className="mt-2.5 w-full">
                    {t('reconnect')}
                  </Button>
                </Notice>
              )}

              {/* Contrôles */}
              {!voice.joined ? (
                <Button
                  variant="primary"
                  size="page"
                  onClick={() => void voice.join()}
                  disabled={voice.joining || !voice.supported}
                  className="w-full gap-2.5"
                >
                  {voice.joining && <Loader2 className="h-6 w-6 motion-safe:animate-spin" aria-hidden />}
                  {voice.joining ? t('connecting') : t('join')}
                </Button>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={voice.toggleMic}
                    aria-pressed={voice.micMuted}
                    className={cn(VOICE_CONTROL, voice.micMuted ? 'bg-suit-red text-cream' : 'bg-sheet hover:bg-gold/40')}
                    aria-label={voice.micMuted ? t('micUnmute') : t('micMute')}
                  >
                    {voice.micMuted ? <MicOff aria-hidden /> : <Mic aria-hidden />}
                    {voice.micMuted ? t('micUnmute') : t('micMute')}
                  </button>
                  <button
                    type="button"
                    onClick={voice.toggleDeafen}
                    aria-pressed={voice.deafened}
                    className={cn(VOICE_CONTROL, voice.deafened ? 'bg-suit-red text-cream' : 'bg-sheet hover:bg-gold/40')}
                    aria-label={voice.deafened ? t('undeafen') : t('deafen')}
                  >
                    {voice.deafened ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}
                    {voice.deafened ? t('undeafen') : t('deafen')}
                  </button>
                  <button
                    type="button"
                    onClick={voice.leave}
                    className={cn(VOICE_CONTROL, 'bg-coal text-cream hover:bg-suit-red')}
                    aria-label={t('leave')}
                  >
                    <PhoneOff aria-hidden />
                    {t('leave')}
                  </button>
                </div>
              )}

              {/* Sortie audio : haut-parleur (fort) ou écouteur (discret). */}
              {voice.joined && (
                <button
                  type="button"
                  onClick={voice.toggleSpeaker}
                  className="flex min-h-[48px] w-full items-center justify-between gap-3 text-left text-base font-bold"
                  aria-label={t('speaker')}
                  aria-pressed={voice.speaker}
                >
                  {t('speaker')}
                  <span
                    className={cn(
                      'shrink-0 rounded-full border-2 border-line px-3 py-0.5 text-[15px]',
                      voice.speaker ? 'bg-emerald-700 text-cream' : 'bg-paper'
                    )}
                  >
                    {voice.speaker ? t('on') : t('off')}
                  </span>
                </button>
              )}

              {/* Joueurs de la salle */}
              <ul className="border-t-2 border-dashed border-line/40">
                {members.map((m) => {
                  const self = m.userId === user.id
                  const isSpeaking = Boolean(voice.speaking[m.userId])
                  const isMuted = voice.mutedPeers.has(m.userId)
                  // Ce qu'on affiche à droite d'un joueur, et RIEN d'autre :
                  //  - 'connected' / 'connecting' / 'failed' : état réel de la
                  //    liaison pair-à-pair (un pair annoncé en vocal mais dont
                  //    la connexion a échoué ne doit pas porter la pastille
                  //    verte : c'est ce mensonge qui laissait tout le monde
                  //    chercher pourquoi il n'entendait rien) ;
                  //  - 'absent' : on sait qu'il n'est pas en vocal ;
                  //  - null : ON NE SAIT PAS, donc on ne dit rien.
                  //
                  // Le cas `null` est la contrepartie du précédent : tant qu'on
                  // n'a pas rejoint le vocal soi-même, il n'existe aucune
                  // connexion ni aucune liste de présence — ni « en cours de
                  // connexion », ni « pas en vocal » ne seraient vrais pour les
                  // autres. Seul son propre état reste connaissable.
                  const peerState: 'connected' | 'connecting' | 'failed' | 'absent' | null = self
                    ? voice.joined
                      ? 'connected'
                      : 'absent'
                    : !voice.joined
                      ? null
                      : voice.roster.has(m.userId)
                        ? (voice.peerStatus[m.userId] ?? 'connecting')
                        : 'absent'
                  return (
                    <li
                      key={m.userId}
                      className="flex min-h-[56px] items-center gap-2.5 border-t-2 border-dashed border-line/40 py-1 first:border-t-0"
                    >
                      <span
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-lg',
                          isSpeaking && peerState === 'connected' ? 'border-line bg-gold' : 'border-transparent'
                        )}
                        aria-hidden
                      >
                        <PlayerAvatarGlyph value={iconOf(m.userId)} />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[17px] font-bold">
                        {m.displayName}
                        {self && <span className="font-medium"> {t('you')}</span>}
                      </span>
                      {peerState === 'connecting' && (
                        <span className="flex shrink-0 items-center gap-1.5 text-[15px] font-medium">
                          <Loader2 className="h-4 w-4 motion-safe:animate-spin" />
                          {t('connecting')}
                        </span>
                      )}
                      {peerState === 'connected' && (
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-line bg-emerald-600"
                          title={t('inVoice')}
                          aria-label={t('inVoice')}
                        />
                      )}
                      {peerState === 'failed' && (
                        <span className="shrink-0 text-[15px] font-bold text-red-300">
                          {t('peerFailed')}
                        </span>
                      )}
                      {peerState === 'absent' && (
                        <span className="shrink-0 text-[15px] font-medium text-ink/80">
                          {t('notInVoice')}
                        </span>
                      )}
                      {!self && peerState === 'connected' && (
                        <button
                          type="button"
                          onClick={() => voice.toggleMutePeer(m.userId)}
                          className={cn(
                            'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-line transition-colors',
                            isMuted ? 'bg-suit-red text-cream' : 'bg-sheet hover:bg-gold/40'
                          )}
                          aria-label={isMuted ? t('unmutePeer') : t('mutePeer')}
                          aria-pressed={isMuted}
                          title={isMuted ? t('unmutePeer') : t('mutePeer')}
                        >
                          {isMuted ? <VolumeX className="h-5 w-5" strokeWidth={2.4} /> : <Volume2 className="h-5 w-5" strokeWidth={2.4} />}
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
              {!voice.joined && <p className="text-pretty text-[15px] font-medium">{t('joinHint')}</p>}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )

  return (
    <>
      {createPortal(sheet, document.body)}

      {/* Bulle flottante de secours — glisser pour déplacer, tap pour ouvrir.
          Rangée dès qu'un bouton micro d'en-tête est monté. */}
      {!anchored && (
        <button
          type="button"
          onPointerDown={onDockPointerDown}
          onPointerMove={onDockPointerMove}
          onPointerUp={onDockPointerUp}
          onPointerCancel={() => {
            dragRef.current = null
          }}
          style={{ touchAction: 'none', transform: `translate(${dockPos.dx}px, ${dockPos.dy}px)` }}
          className={cn(
            'fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom))] right-3 z-[90] flex h-12 w-12 cursor-grab items-center justify-center rounded-full border-[2.5px] border-line transition-colors active:cursor-grabbing sm:right-4',
            !voice.joined
              ? 'bg-sheet'
              : someoneSpeaking && !voice.deafened
                ? 'bg-gold text-coal'
                : 'bg-emerald-700 text-cream'
          )}
          aria-label={voice.joined && voice.roster.size > 0 ? t('titleWithCount', { count: voice.roster.size + 1 }) : t('title')}
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          {voice.joined && voice.micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          {voice.joined && voice.roster.size > 0 && (
            <span
              aria-hidden
              className="absolute -right-1.5 -top-1.5 flex h-[22px] min-w-[22px] items-center justify-center rounded-full border-2 border-coal bg-carton px-1 text-sm font-bold leading-none tabular-nums text-coal"
            >
              {voice.roster.size + 1}
            </span>
          )}
        </button>
      )}
    </>
  )
}
