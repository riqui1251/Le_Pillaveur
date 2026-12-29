"use client"

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { UserMinus, UserPlus, Users } from 'lucide-react'
import type { useFriends } from '@/hooks/useFriends'
import type { CornerLook } from '@/lib/corner/characters'
import { NOTE_CODES, TOAST_NOTE, type NoteCode } from '@/lib/corner/notes'
import type { Together } from '@/lib/corner/view'
import { cn } from '@/lib/utils'
import { CloseCorner } from './CornerFrame'
import { PaperButton, PawnHead } from './room-parts'

/** Hauteur du tiroir d'une visite, et de la ligne de l'hôte en plus. */
export const VISIT_HEIGHT = 226
export const HOST_LINE = 44

/** « Retirer » reste armé trois secondes ; un double toucher ne suffit pas à confirmer. */
const ARMED_MS = 3000
const BOUNCE_MS = 250

const ring = 'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-1 focus-visible:outline-focus'

export type TableCorner = { userId: string; name: string; look: CornerLook; here: boolean; label: string; onTouch: () => void }

/** Ce qui se fait chez quelqu'un : lui laisser un mot, trinquer, l'ajouter en ami. */
export function VisitPanel({
  side,
  userId,
  name,
  together,
  atTable,
  left,
  onNote,
  onToast,
  social,
  onKick,
  corners,
  onClose,
}: {
  side: boolean
  userId: string
  name: string
  /** null : pas encore reçu. */
  together: Together | null
  atTable: boolean
  left: NoteCode | null
  onNote: (code: NoteCode) => void
  onToast: () => void
  social: ReturnType<typeof useFriends>
  /** L'hôte d'une table qui attend, face à un de ses joueurs. */
  onKick?: () => void
  corners: readonly TableCorner[]
  onClose: () => void
}) {
  const t = useTranslations('corner')
  const score = together && scoreText(t, together, name, atTable)

  const notes = (
    <div role="group" aria-label={t('visit.noteLabel')} className={cn('flex gap-1.5', side ? 'flex-wrap' : 'corner-row shrink-0 overflow-x-auto px-3 py-1')}>
      {NOTE_CODES.filter((code) => code !== TOAST_NOTE).map((code) => (
        <button
          key={code}
          type="button"
          aria-pressed={left === code}
          onClick={() => onNote(code)}
          className={cn(
            'h-11 flex-auto whitespace-nowrap rounded-[14px] border-[2.5px] border-coal px-2.5 font-poster leading-none text-coal transition-colors',
            ring,
            side ? 'text-[22px]' : 'text-[19px]',
            left === code ? 'bg-gold' : 'bg-cream'
          )}
        >
          {t(`notes.${code}`)}
        </button>
      ))}
    </div>
  )

  if (!side) {
    return (
      <div className="flex h-full flex-col">
        <h2 className="truncate px-4 pt-2.5 font-poster text-[32px] leading-[34px]">{t('visit.title', { name })}</h2>
        <p className="min-h-[44px] px-4 text-[15px] font-semibold leading-[22px]">
          <span className="block truncate">{score}</span>
          <span className="block truncate">{left ? t('visit.left', { name }) : t('visit.leave')}</span>
        </p>
        {notes}
        <div className="flex shrink-0 gap-2 px-3 pt-1.5">
          <PaperButton onClick={onToast} className="h-[56px] flex-[1.35] rounded-[17px] bg-gold px-2 text-[31px]">
            {t('visit.toast')}
          </PaperButton>
          <Friendship userId={userId} social={social} className="h-[56px] min-w-0 flex-1 rounded-[17px] px-2 text-[19px]" />
        </div>
        {onKick && <KickLine name={name} onKick={onKick} />}
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto overscroll-contain px-[26px] pb-6 pt-3.5" style={{ scrollbarWidth: 'thin', scrollbarColor: 'var(--coal) transparent' }}>
      <div className="flex items-start gap-2.5">
        <h2 className="min-w-0 flex-1 text-balance break-words pt-1 font-poster text-[clamp(34px,3.4vw,44px)] leading-[0.95]">{t('visit.title', { name })}</h2>
        <CloseCorner onTouch={onClose} />
      </div>
      <p className="mt-3 min-h-[46px] text-[17px] font-semibold leading-[23px]">
        <span className="block">{score}</span>
        <span className="block">{left ? t('visit.left', { name }) : t('visit.leave')}</span>
      </p>
      <div className="mt-4">{notes}</div>
      <PaperButton onClick={onToast} className="mt-4 h-[68px] rounded-[18px] bg-gold text-[38px]">
        {t('visit.toast')}
      </PaperButton>
      <Friendship userId={userId} social={social} className="mt-3 h-[56px] rounded-[18px] text-[25px]" />
      {onKick && <KickLine name={name} onKick={onKick} />}
      {corners.length > 1 && (
        <>
          <h3 className="mb-3 mt-7 font-poster text-[30px] leading-none">{t('visit.corners')}</h3>
          <ul className="flex flex-wrap gap-x-3 gap-y-4">
            {corners.map((corner) => (
              <li key={corner.userId}>
                <button
                  type="button"
                  aria-label={corner.label}
                  aria-current={corner.here || undefined}
                  onClick={corner.onTouch}
                  className={cn('block w-20 rounded-xl', ring)}
                >
                  <PawnHead look={corner.look} size={80} className={cn(corner.here && 'border-4 border-gold')} />
                  <span className="mt-1.5 block truncate text-center text-base font-bold leading-[22px]">{corner.name}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}

/** « 5 soirées ensemble, 3 victoires à 2 pour Lina. » */
function scoreText(t: ReturnType<typeof useTranslations<'corner'>>, { evenings: count, mine, theirs }: Together, name: string, atTable: boolean): string {
  if (count === 0) return t(atTable ? 'visit.first' : 'visit.never')
  const evenings = t('visit.evenings', { count })
  if (mine === 0 && theirs === 0) return t('visit.scoreNone', { evenings })
  if (mine === theirs) return t('visit.scoreTie', { evenings, count: mine })
  return mine > theirs
    ? t('visit.scoreMine', { evenings, high: mine, low: theirs })
    : t('visit.scoreTheirs', { evenings, high: theirs, low: mine, name })
}

function Friendship({ userId, social, className }: { userId: string; social: ReturnType<typeof useFriends>; className: string }) {
  const t = useTranslations('account.friends')
  const { friends, incoming, outgoing, loading, acceptRequest, sendRequestToUser } = social
  const request = incoming.find((r) => r.userId === userId)
  const friend = friends.some((f) => f.userId === userId)
  const asked = outgoing.some((r) => r.userId === userId)
  const settled = friend || asked
  const Icon = friend ? Users : UserPlus
  return (
    <PaperButton
      disabled={loading}
      aria-disabled={settled || undefined}
      onClick={() => {
        if (settled) return
        void (request ? acceptRequest(request.id) : sendRequestToUser(userId))
      }}
      className={cn('gap-2 whitespace-normal text-balance disabled:opacity-100', settled ? 'border-coal/40 bg-carton active:scale-100' : 'bg-cream', className, 'leading-[0.95]')}
    >
      <Icon className="h-5 w-5 shrink-0" strokeWidth={2.6} aria-hidden />
      {t(friend ? 'alreadyFriend' : request ? 'accept' : asked ? 'requestSent' : 'sendRequest')}
    </PaperButton>
  )
}

/** Le retrait d'un joueur s'arme au premier toucher et n'agit qu'au second. */
function KickLine({ name, onKick }: { name: string; onKick: () => void }): ReactNode {
  const t = useTranslations('onlineLobby.seat')
  const [armed, setArmed] = useState(false)
  const armedAt = useRef(0)
  useEffect(() => {
    if (!armed) return
    const timer = setTimeout(() => setArmed(false), ARMED_MS)
    return () => clearTimeout(timer)
  }, [armed])
  return (
    <button
      type="button"
      aria-label={t(armed ? 'kickConfirmLabel' : 'kick', { name })}
      onClick={() => {
        if (!armed) {
          armedAt.current = Date.now()
          return setArmed(true)
        }
        if (Date.now() - armedAt.current < BOUNCE_MS) return
        setArmed(false)
        onKick()
      }}
      className={cn('mx-auto mt-1 flex h-11 shrink-0 items-center gap-2 rounded-xl px-4 text-[15px] font-bold', ring, armed && 'bg-coal text-cream')}
    >
      <UserMinus className="h-[18px] w-[18px]" strokeWidth={2.6} aria-hidden />
      {armed ? t('kickConfirm') : t('kick', { name })}
    </button>
  )
}
