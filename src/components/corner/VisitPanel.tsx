"use client"

import { useEffect, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { UserMinus, UserPlus, Users, UserX, type LucideIcon } from 'lucide-react'
import type { useFriends } from '@/hooks/useFriends'
import type { CornerLook } from '@/lib/corner/characters'
import type { NoteCode } from '@/lib/corner/notes'
import type { Reaction } from '@/lib/corner/reactions'
import type { Together } from '@/lib/corner/view'
import { cn } from '@/lib/utils'
import { CloseCorner } from './CornerFrame'
import { PawnHead } from './PawnFace'
import { ReactionRow } from './ReactionRow'
import { PaperButton } from './room-parts'

/** « Retirer » et « Bloquer » restent armés trois secondes ; un double toucher ne suffit pas à confirmer. */
const ARMED_MS = 3000
const BOUNCE_MS = 250

const ring = 'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-1 focus-visible:outline-focus'

export type TableCorner = { userId: string; name: string; look: CornerLook; here: boolean; label: string; onTouch: () => void }

/** Ce qui se fait chez quelqu'un : réagir, trinquer, l'ajouter en ami, ou ne plus en entendre parler. */
export function VisitPanel({
  roomy,
  cross,
  userId,
  name,
  look,
  together,
  atTable,
  hears,
  left,
  aside,
  onReact,
  onToast,
  social,
  onKick,
  onBlock,
  corners,
  onClose,
}: {
  /** Assez de place pour tout montrer, les coins de la table compris. */
  roomy: boolean
  /** À côté de la pièce, la croix est ici. */
  cross: boolean
  userId: string
  name: string
  /** Soi : c'est son pion qui réagit. */
  look: CornerLook
  /** null : pas encore reçu. */
  together: Together | null
  atTable: boolean
  /** Il est à la même table d'attente : il voit les réactions tout de suite. */
  hears: boolean
  left: NoteCode | null
  /** Prend la place de la phrase, le temps qu'on écoute quelqu'un. */
  aside: string | null
  onReact: (reaction: Reaction) => void
  onToast: () => void
  social: ReturnType<typeof useFriends>
  /** L'hôte d'une table qui attend, face à un de ses joueurs. */
  onKick?: () => void
  onBlock: () => void
  corners: readonly TableCorner[]
  onClose: () => void
}) {
  const t = useTranslations('corner')
  const tSeat = useTranslations('onlineLobby.seat')
  // Une seule place : à sa table, l'hôte retire ; partout ailleurs, on bloque.
  const away = onKick
    ? { icon: UserMinus, text: tSeat('kick', { name }), armedText: tSeat('kickConfirm'), armedLabel: tSeat('kickConfirmLabel', { name }), onAct: onKick }
    : { icon: UserX, text: t('visit.block', { name }), armedText: t('visit.blockArmed'), armedLabel: t('visit.blockConfirm', { name }), onAct: onBlock }
  const score = together && scoreText(t, together, name, atTable)
  const phrase = aside ?? t(hears ? (left ? 'visit.left' : 'visit.leave') : left ? 'visit.leftAway' : 'visit.leaveAway', { name })

  if (!roomy) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-2 pl-4 pr-2.5 pt-2.5">
          <h2 className="min-w-0 flex-1 truncate font-poster text-[32px] leading-[34px]">{t('visit.title', { name })}</h2>
          <TwoTaps {...away} />
        </div>
        <p className="min-h-[22px] truncate px-4 text-[15px] font-semibold leading-[22px]">{score}</p>
        <ReactionRow look={look} chosen={left} onReact={onReact} className="mt-1.5" />
        <div className="flex shrink-0 gap-2 px-3 pt-1">
          <PaperButton onClick={onToast} className="h-[56px] flex-[1.35] rounded-[17px] bg-gold px-2 text-[31px]">
            {t('visit.toast')}
          </PaperButton>
          <Friendship userId={userId} social={social} className="h-[56px] min-w-0 flex-1 rounded-[17px] px-2 text-[19px]" />
        </div>
        <p role="status" className="truncate px-4 pt-2 text-center text-sm font-semibold leading-[18px]">
          {phrase}
        </p>
      </div>
    )
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto overscroll-contain px-[26px] pb-6 pt-3.5" style={{ scrollbarWidth: 'thin', scrollbarColor: 'var(--coal) transparent' }}>
      <div className="flex items-start gap-2.5">
        <h2 className="min-w-0 flex-1 text-balance break-words pt-1 font-poster text-[clamp(34px,3.4vw,44px)] leading-[0.95]">{t('visit.title', { name })}</h2>
        {cross && <CloseCorner onTouch={onClose} />}
      </div>
      <p className="mt-2 min-h-[23px] text-[17px] font-semibold leading-[23px]">{score}</p>
      <ReactionRow look={look} chosen={left} onReact={onReact} wrap className="-mx-2 mt-4 shrink-0" />
      <p role="status" className="mt-2 text-pretty text-[15px] font-semibold leading-5">
        {phrase}
      </p>
      <div className={cn('mt-4 grid shrink-0 gap-3', !cross && 'grid-cols-2')}>
        <PaperButton onClick={onToast} className="h-[68px] rounded-[18px] bg-gold text-[38px]">
          {t('visit.toast')}
        </PaperButton>
        <Friendship userId={userId} social={social} className={cn('rounded-[18px] text-[25px]', cross ? 'h-[56px]' : 'h-[68px]')} />
      </div>
      <TwoTaps {...away} spelled />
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

/** Un geste lourd s'arme au premier toucher et n'agit qu'au second. `spelled` : la place d'écrire ce qu'il fait. */
function TwoTaps({
  icon: Icon,
  text,
  armedText,
  armedLabel,
  onAct,
  spelled = false,
}: {
  icon: LucideIcon
  text: string
  armedText: string
  armedLabel: string
  onAct: () => void
  spelled?: boolean
}) {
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
      aria-label={armed ? armedLabel : text}
      onClick={() => {
        if (!armed) {
          armedAt.current = Date.now()
          return setArmed(true)
        }
        if (Date.now() - armedAt.current < BOUNCE_MS) return
        setArmed(false)
        onAct()
      }}
      className={cn(
        'flex shrink-0 items-center justify-center gap-2 text-[15px] font-bold',
        ring,
        spelled ? 'mx-auto mt-1 h-11 rounded-xl px-4' : cn('touch-target my-[-1px] h-9 rounded-full', armed ? 'px-3.5' : 'w-9'),
        armed ? 'bg-coal text-cream' : !spelled && 'bg-cream'
      )}
    >
      <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={2.6} aria-hidden />
      {armed ? armedText : spelled && <span className="min-w-0 truncate">{text}</span>}
    </button>
  )
}
