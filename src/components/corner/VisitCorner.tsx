"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { AuthUser } from '@/hooks/useAuth'
import { useFriends } from '@/hooks/useFriends'
import { useOnlineProgression } from '@/hooks/useOnlineProgression'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { SELF, isLevelOpen } from '@/lib/corner/characters'
import { openingLevel } from '@/lib/corner/choices'
import { NAILS } from '@/lib/corner/corner'
import { cornerLayout, roomGeometry } from '@/lib/corner/geometry'
import { TOAST_NOTE, type NoteCode } from '@/lib/corner/notes'
import type { VisitCornerView } from '@/lib/corner/view'
import { accountLook, memberVisit, type CornerVisit } from '@/lib/corner/visit'
import { DEFAULT_WALL } from '@/lib/corner/walls'
import { useLocalizedGames } from '@/lib/games-i18n'
import { CloseCorner, CornerFrame } from './CornerFrame'
import { CornerRoom } from './CornerRoom'
import { slateLabel, visitPages } from './corner-pages'
import { Bubble, Cheers, Speech } from './room-parts'
import { useCornerFx } from './useCornerFx'
import { useCornerNames } from './useCornerNames'
import { HOST_LINE, VISIT_HEIGHT, VisitPanel, type TableCorner } from './VisitPanel'

const SAY_MS = 6000
const CHEERS_MS = 1900
/** Le temps que le visiteur arrive au comptoir. */
const ARRIVE_MS = 420

/** Le coin d'un autre joueur : on regarde, on laisse un mot, on trinque. */
export function VisitCorner({
  user,
  size,
  visit,
  closeLabel,
  onClose,
  onVisit,
  onHome,
}: {
  user: AuthUser
  size: { width: number; height: number }
  visit: CornerVisit
  closeLabel?: string
  onClose: () => void
  onVisit: (visit: CornerVisit) => void
  onHome: () => void
}) {
  const t = useTranslations('corner')
  const names = useCornerNames()
  const games = useLocalizedGames()
  const { progression } = useOnlineProgression()
  const { room, kickMember } = useOnlineRoom()
  const social = useFriends()

  const [view, setView] = useState<VisitCornerView | null>(null)
  const [failed, setFailed] = useState(false)
  const [left, setLeft] = useState<NoteCode | null>(null)
  const [dark, setDark] = useState<boolean | null>(null)
  const [slate, setSlate] = useState(0)
  const [said, setSaid] = useState<string | null>(null)
  const [cheers, setCheers] = useState(0)
  const [cheering, setCheering] = useState(false)

  const load = useCallback(async () => {
    setFailed(false)
    try {
      const res = await fetch(`/api/online/corner?user=${encodeURIComponent(visit.userId)}`, { credentials: 'include', cache: 'no-store' })
      if (!res.ok) throw new Error(String(res.status))
      const { corner } = (await res.json()) as { corner: VisitCornerView }
      setView(corner)
      setLeft(corner.leftNote)
    } catch {
      setFailed(true)
    }
  }, [visit.userId])
  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!said) return
    const timer = setTimeout(() => setSaid(null), SAY_MS)
    return () => clearTimeout(timer)
  }, [said])

  const members = room?.members ?? []
  const host = members.find((m) => m.userId === visit.userId)
  const canKick = Boolean(host) && room?.status === 'waiting' && room.hostUserId === user.id

  const panelHeight = VISIT_HEIGHT + (canKick ? HOST_LINE : 0)
  const layout = useMemo(() => cornerLayout(size.width, size.height, panelHeight), [size.width, size.height, panelHeight])
  const geo = useMemo(() => roomGeometry(layout.room.width / layout.zoom, layout.room.height / layout.zoom), [layout])
  const { playCheers, playWin, ...fx } = useCornerFx(layout.zoom)

  const arrived = useRef(false)
  useEffect(() => {
    if (cheers === 0) return
    setCheering(true)
    const jump = setTimeout(playCheers, arrived.current ? 0 : ARRIVE_MS)
    arrived.current = true
    const end = setTimeout(() => setCheering(false), CHEERS_MS)
    return () => {
      clearTimeout(jump)
      clearTimeout(end)
    }
  }, [cheers, playCheers])

  const name = view?.name ?? visit.name
  const level = view?.level ?? visit.level ?? 1
  const look = view ? { ...view.look, pawn: visit.drawnPawn ?? view.look.pawn } : visit.look
  const me = { xp: progression?.xp ?? 0, role: user.role }

  /** Ce que vaut une chose vue ici : déjà à soi, pour un niveau à venir, ou rare. */
  const about = (thing: string, kind: Parameters<typeof openingLevel>[0], id: string | null) => {
    const opens = openingLevel(kind, id)
    if (opens === null) return setSaid(t('visit.rare', { thing }))
    setSaid(isLevelOpen(me, opens) ? t('visit.same', { thing }) : t('visit.later', { thing, level: opens }))
  }
  const aboutPerson = (id: string) => (id === SELF ? setSaid(t('visit.handmade')) : about(names.person(id), 'gens', id))

  const post = async (code: NoteCode, announce: boolean) => {
    const before = left
    setLeft(code)
    try {
      const res = await fetch('/api/online/corner/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ userId: visit.userId, code }),
      })
      if (!res.ok) throw new Error(String(res.status))
      if (announce) setSaid(t('visit.left', { name }))
    } catch {
      setLeft(before)
      setSaid(t('visit.notSent'))
    }
  }

  const pages = visitPages(t, level, view?.record ?? null, (id) => games.find((game) => game.id === id)?.title)
  const page = pages[slate % pages.length]
  const person = (id: string) => (id === SELF ? t('handmade') : names.option('gens', id))
  // Le temps de savoir ce qu'il y a au mur, la pièce attend dans le noir.
  const lampOff = dark ?? view?.lampOff ?? true
  const who = view?.who ?? null

  const corners: TableCorner[] = members.map((m) =>
    m.userId === user.id
      ? { userId: m.userId, name: t('people.soi'), look: accountLook(user), here: false, label: t('visit.home'), onTouch: onHome }
      : {
          userId: m.userId,
          name: m.displayName,
          look: memberVisit(m).look,
          here: m.userId === visit.userId,
          label: t('note.visit', { name: m.displayName }),
          onTouch: () => m.userId !== visit.userId && onVisit(memberVisit(m)),
        }
  )

  const message = failed ? t('failedVisit') : cheering ? null : said

  return (
    <CornerFrame
      layout={layout}
      stageRef={fx.stageRef}
      canvasRef={fx.canvasRef}
      room={
        <CornerRoom
          layout={layout}
          geo={geo}
          pawnRef={fx.pawnRef}
          visitorRef={fx.visitorRef}
          visitor={cheers > 0 ? accountLook(user) : null}
          close={layout.side ? undefined : <CloseCorner label={closeLabel} onTouch={onClose} onAwning />}
          view={{
            name,
            look,
            wall: view?.wall ?? DEFAULT_WALL,
            lampOff,
            slate: { pages, index: slate, label: slateLabel(t, page) },
            nails: Array.from({ length: view ? NAILS : 0 }, (_, i) => {
              const achievement = view?.frames[i] ?? null
              return { achievement, label: achievement ? t('room.frame', { title: names.option('succes', achievement) }) : t('room.nail') }
            }),
            shelf: (view?.shelf ?? []).map(({ id, look: worn }) => ({
              id,
              look: worn,
              name: person(id),
              label: id === SELF ? t('handmade') : names.person(id),
              fresh: false,
            })),
            plates: [
              {
                label: t('plates.character'),
                value: who ? person(who) : '…',
                aria: `${t('plates.character')}, ${who ? person(who) : '…'}`,
                onTouch: () => who && aboutPerson(who),
              },
              { label: t('plates.level'), value: String(level), aria: t('level', { level }) },
            ],
            labels: {
              wall: t('visit.wall', { name: names.option('mur', view?.wall ?? DEFAULT_WALL) }),
              lamp: t(lampOff ? 'room.lampOn' : 'room.lampOff'),
              sign: t('visit.sign', { name: names.option('enseigne', look.specialEffect) }),
              icon: t('visit.icon', { name: names.option('icone', look.icon) }),
              pawn: name,
            },
          }}
          touch={{
            wall: () => about(t('visit.wall', { name: names.option('mur', view?.wall ?? DEFAULT_WALL) }), 'mur', view?.wall ?? DEFAULT_WALL),
            lamp: () => setDark(!lampOff),
            slate: () => setSlate((slate + 1) % pages.length),
            nail: (nail) => {
              const achievement = view?.frames[nail]
              setSaid(achievement ? names.howTo(achievement) : t('visit.nail'))
            },
            person: aboutPerson,
            sign: () => about(t('visit.sign', { name: names.option('enseigne', look.specialEffect) }), 'enseigne', look.specialEffect),
            icon: () => about(t('visit.icon', { name: names.option('icone', look.icon) }), 'icone', look.icon),
            pawn: () => {
              setSaid(null)
              playWin(look.pawn.win)
            },
          }}
          overlay={
            <>
              {cheering && <Cheers key={cheers} geo={geo} text={t('visit.cheers')} />}
              <Speech geo={geo}>
                {message && (
                  <Bubble>
                    {message}
                    {failed && (
                      <button
                        type="button"
                        onClick={() => void load()}
                        className="mx-auto mt-1 block min-h-[40px] px-3 font-bold underline decoration-action decoration-[3px] underline-offset-4 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus"
                      >
                        {t('retry')}
                      </button>
                    )}
                  </Bubble>
                )}
              </Speech>
            </>
          }
        />
      }
      panel={
        <VisitPanel
          side={layout.side}
          userId={visit.userId}
          name={name}
          together={view?.together ?? null}
          atTable={Boolean(host)}
          left={left}
          onNote={(code) => void post(code, true)}
          onToast={() => {
            setSaid(null)
            setCheers((n) => n + 1)
            // Un mot déjà laissé ici vaut mieux qu'un « À la tienne ! » posé par-dessus.
            if (left === null) void post(TOAST_NOTE, false)
          }}
          social={social}
          onKick={
            canKick
              ? () => {
                  void kickMember(visit.userId)
                  onClose()
                }
              : undefined
          }
          corners={corners}
          onClose={onClose}
        />
      }
    />
  )
}
