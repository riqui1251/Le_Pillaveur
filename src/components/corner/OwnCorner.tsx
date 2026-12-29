"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { pawnUnlockContext } from '@/components/pawns/pawn-screen'
import type { AuthUser } from '@/hooks/useAuth'
import { apiErrorMessage } from '@/lib/api-response'
import { SELF, findCharacter } from '@/lib/corner/characters'
import {
  SECTIONS,
  drawCharacter,
  drawOutfit,
  drawWall,
  missingAchievement,
  tabOf,
  wearing,
  xpToLevel,
  type CornerSection,
  type CornerTab,
} from '@/lib/corner/choices'
import { DEFAULT_CORNER, NAILS, framesOf, isRetouched, lookOf, newcomersOf, shelfOf, takePlace, toggleFrame } from '@/lib/corner/corner'
import { cornerLayout, roomGeometry } from '@/lib/corner/geometry'
import type { OwnCornerView } from '@/lib/corner/view'
import { accountLook, type CornerVisit } from '@/lib/corner/visit'
import type { WallId } from '@/lib/corner/walls'
import { useLocalizedGames } from '@/lib/games-i18n'
import type { AchievementType } from '@/lib/online/achievements'
import { progressForXp } from '@/lib/online/cosmetics'
import { accountPawn } from '@/lib/pawns/players'
import { BlankCards, ChoiceCards, type TryOn } from './ChoiceCards'
import { CloseCorner, CornerFrame } from './CornerFrame'
import { CornerRoom } from './CornerRoom'
import { recordPages, slateLabel } from './corner-pages'
import { DRAWER_HEIGHT, DRAWER_HEIGHT_DONE, DrawerBelow, DrawerBeside } from './OwnDrawer'
import { Bell, Bubble, Letter, NoteOnCounter, Speech, type PlateView, type SlatePage } from './room-parts'
import { useCornerFx } from './useCornerFx'
import { useCornerNames } from './useCornerNames'
import { useOwnCorner } from './useOwnCorner'

/** Le nombre de lettres que prend le serveur (PATCH /api/auth/online-display-name). */
const NAME_MAX = 30
/** Une phrase sans rien à toucher s'efface d'elle-même. */
const SAY_MS = 7000
/** Assez de hauteur pour garder « C'est bon » sous le pouce ; à côté de la pièce, il en faut moins. */
const ROOMY = 760
const ROOMY_BESIDE = 480

export type CornerOrigin = 'site' | 'table' | 'end'

type Said = { text: string; action?: { label: string; onTouch: () => void } }

/** Avant la réponse du serveur : le joueur, lampe éteinte. Ce qui se compte (niveau, choix ouverts) reste en blanc. */
function dimmed(user: AuthUser): OwnCornerView {
  return {
    mine: true,
    userId: user.id,
    name: user.displayName,
    role: user.role,
    xp: 0,
    grantedKeys: [],
    look: accountLook(user),
    corner: { ...DEFAULT_CORNER, lampOff: true },
    earned: [],
    record: { games: 0, wins: 0, streak: 0, favorite: null },
    notes: [],
  }
}

const daysSince = (iso: string) => {
  const day = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  return Math.max(0, Math.round((day(new Date()) - day(new Date(iso))) / 86_400_000))
}

/** Ton coin : la pièce, et tout ce qui s'y change. Rien à enregistrer, tout l'est au fur et à mesure. */
export function OwnCorner({
  user,
  size,
  start,
  from,
  onClose,
  onVisit,
  onAccount,
  onWriting,
}: {
  user: AuthUser
  size: { width: number; height: number }
  start?: CornerSection
  from: CornerOrigin
  onClose: () => void
  onVisit: (visit: CornerVisit) => void
  onAccount: () => void
  /** Le clavier est ouvert sur l'enseigne : la pièce ne doit pas bouger. */
  onWriting: (writing: boolean) => void
}) {
  const t = useTranslations('corner')
  const tErrors = useTranslations('onlineLobby.errors')
  const names = useCornerNames()
  const games = useLocalizedGames()

  const [section, setSection] = useState<CornerSection>(start ?? 'gens')
  const [jump, setJump] = useState(0)
  const [tryOn, setTryOn] = useState<TryOn | null>(null)
  const [said, setSaid] = useState<Said | null>(null)
  const [letter, setLetter] = useState(false)
  const [slate, setSlate] = useState(0)
  const [rung, setRung] = useState(0)
  const [draft, setDraft] = useState<string | null>(null)

  const retryRef = useRef<() => void>(() => undefined)
  const own = useOwnCorner(() => setSaid({ text: t('saveFailed'), action: { label: t('retry'), onTouch: () => retryRef.current() } }))
  const { change, patch, rename } = own
  useEffect(() => {
    retryRef.current = () => {
      setSaid(null)
      void own.retry()
    }
  })

  const ready = own.view !== null
  const view = own.view ?? dimmed(user)
  const { corner, earned } = view
  const ctx = useMemo(() => pawnUnlockContext(view.role, { xp: view.xp, grantedKeys: view.grantedKeys }), [view.role, view.xp, view.grantedKeys])

  const done = size.height >= ROOMY
  const layout = useMemo(() => cornerLayout(size.width, size.height, done ? DRAWER_HEIGHT_DONE : DRAWER_HEIGHT), [size.width, size.height, done])
  const geo = useMemo(() => roomGeometry(layout.room.width / layout.zoom, layout.room.height / layout.zoom), [layout])
  const fx = useCornerFx(layout.zoom)

  const look = tryOn ? wearing(view.look, tryOn.section, tryOn.id) : view.look
  const wall = tryOn?.section === 'mur' ? (tryOn.id as WallId) : corner.wall
  const hung = framesOf(corner, earned)
  const nails = Array.from({ length: NAILS }, (_, i) => hung[i] ?? null)
  const fresh = newcomersOf(corner, ctx)
  const progress = progressForXp(view.xp)
  const toNext = progress.required - progress.current

  useEffect(() => {
    if (!said || said.action) return
    const timer = setTimeout(() => setSaid(null), SAY_MS)
    return () => clearTimeout(timer)
  }, [said])

  /** Tout geste referme ce qui était ouvert ou à l'essai. */
  const tidyUp = useCallback(() => {
    setTryOn(null)
    setSaid(null)
    setLetter(false)
  }, [])
  const say = useCallback((text: string, action?: Said['action']) => setSaid({ text, action }), [])

  const show = (next: CornerSection) => {
    tidyUp()
    setSection(next)
    setJump((n) => n + 1)
  }
  const openTab = (tab: CornerTab) => {
    tidyUp()
    if (tab !== tabOf(section)) setSection(SECTIONS[tab][0])
  }

  const preview = (inSection: CornerSection, id: string | null) => {
    if (inSection === 'trail' && id) fx.playTrail(id)
    if (inSection === 'win' && id) fx.playWin(id)
  }

  const greet = () => {
    tidyUp()
    fx.playWin(look.pawn.win)
    const original = findCharacter(corner.who)?.look
    if (!original || !isRetouched(corner, corner.who, view.look)) return
    say(t('retouched', { name: names.person(corner.who) }), {
      label: t('restore'),
      onTouch: () => {
        setSaid(null)
        change(() => ({ look: original }))
      },
    })
  }

  const swap = (id: string) => {
    tidyUp()
    if (id === corner.who) return greet()
    change((now) => takePlace(now.corner, now.look, id, ctx))
  }

  const pick = (inSection: CornerSection, id: string | null, lockedAt: number | null) => {
    if (!ready) return
    const trying = tryOn?.section === inSection && tryOn.id === id
    tidyUp()
    setSection(inSection)
    if (inSection === 'gens') {
      if (!id) return
      if (lockedAt === null) return swap(id)
      return say(t('later', { name: names.person(id), level: lockedAt, xp: xpToLevel(view.xp, lockedAt) }))
    }
    if (inSection === 'succes') {
      const type = id as AchievementType
      if (!earned.includes(type)) return say(names.howTo(type))
      return change((now) => ({ corner: toggleFrame(now.corner, earned, type) }))
    }
    if (trying) return
    preview(inSection, id)
    if (lockedAt !== null) return setTryOn({ section: inSection, id, level: lockedAt })
    if (inSection === 'mur') return change((now) => ({ corner: { ...now.corner, wall: id as WallId } }))
    change((now) => ({ look: wearing(now.look, inSection, id) }))
  }

  const ring = () => {
    if (!ready) return
    tidyUp()
    setRung((n) => n + 1)
    const tab = tabOf(section)
    if (tab === 'gens') change((now) => takePlace(now.corner, now.look, drawCharacter(now.corner.who, ctx), ctx))
    else if (tab === 'tenue') change((now) => ({ look: drawOutfit(now.look, ctx) }))
    else change((now) => ({ corner: { ...now.corner, wall: drawWall(now.corner.wall, ctx) } }))
  }

  const touchNail = (nail: number) => {
    show('succes')
    const about = nails[nail] ?? missingAchievement(earned, nail)
    if (about) say(names.howTo(about))
  }

  const commitName = async () => {
    const wanted = draft?.trim()
    if (!wanted || wanted === view.name) return setDraft(null)
    // Sans pion choisi, le sien est tiré de son nom : on garde celui qu'il porte.
    if (!accountPawn(user.onlinePreferences)) change(() => ({}))
    const result = await rename(wanted)
    setDraft(null)
    if (result.ok) say(t('renamed'))
    else say(apiErrorMessage(result.error, tErrors, tErrors('server_error')))
  }

  const pages: SlatePage[] = ready
    ? [
        { title: t('level', { level: progress.level }), bar: progress.current / progress.required, small: t('slate.toNext', { xp: toNext }) },
        ...recordPages(t, view.record, true, (id) => games.find((game) => game.id === id)?.title),
      ]
    : [{ title: '' }]
  const page = pages[slate % pages.length]

  const guest = user.isGuest === true
  const settings: PlateView =
    from === 'site'
      ? {
          label: t('plates.account'),
          value: t(guest ? 'plates.save' : 'plates.settings'),
          tone: guest ? 'alert' : undefined,
          aria: `${t('plates.account')}, ${t(guest ? 'plates.save' : 'plates.settings')}`,
          onTouch: onAccount,
        }
      : {
          label: t('plates.level'),
          value: ready ? String(progress.level) : '',
          aria: ready ? t('level', { level: progress.level }) : t('plates.level'),
          onTouch: () => {
            if (!ready) return
            tidyUp()
            setSlate(0)
            say(t('nextLevel', { level: progress.level + 1, xp: toNext }))
          },
        }

  const note = view.notes[0]
  const tidyNote = () => {
    if (!note) return
    const rest = view.notes.slice(1)
    patch({ notes: rest })
    if (rest.length === 0) setLetter(false)
    void fetch(`/api/online/corner/notes/${encodeURIComponent(note.authorId)}`, { method: 'DELETE', credentials: 'include', keepalive: true }).catch(() => undefined)
  }
  const signed = (at: string, name: string) => {
    const days = daysSince(at)
    return days === 0 ? t('note.today', { name }) : days === 1 ? t('note.yesterday', { name }) : t('note.daysAgo', { name, days })
  }

  const message: Said | null = letter
    ? null
    : own.failed
      ? { text: t('failedOwn'), action: { label: t('retry'), onTouch: () => void own.reload() } }
      : tryOn
        ? { text: t('trying', { name: names.option(tryOn.section, tryOn.id), level: tryOn.level, xp: xpToLevel(view.xp, tryOn.level) }) }
        : said

  const cards = (inSection: CornerSection) =>
    ready ? (
      <ChoiceCards
        section={inSection}
        ctx={ctx}
        look={view.look}
        who={corner.who}
        lookOf={(id) => lookOf(corner, id, view.look)}
        wall={corner.wall}
        earned={earned}
        hung={hung}
        tryOn={tryOn}
        onPick={pick}
      />
    ) : (
      <BlankCards />
    )
  // Les cartes arrivent avec la réponse : celle qui est portée revient alors sous les yeux.
  const shown = jump + Number(ready)

  const tab = tabOf(section)
  const writing =
    ready && section === 'enseigne'
      ? {
          value: draft ?? view.name,
          max: NAME_MAX,
          onChange: (value: string) => {
            setSaid(null)
            setDraft(value)
          },
          onCommit: () => void commitName(),
          onFocus: onWriting,
        }
      : undefined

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
          writing={writing}
          close={layout.side ? undefined : <CloseCorner onTouch={onClose} onAwning />}
          view={{
            name: view.name,
            look,
            wall,
            lampOff: corner.lampOff,
            slate: { pages, index: slate, label: ready ? slateLabel(t, page) : t('plates.level') },
            nails: (ready ? nails : []).map((achievement) => ({
              achievement,
              label: achievement ? t('room.frame', { title: names.option('succes', achievement) }) : t('room.nail'),
            })),
            shelf: ready
              ? shelfOf(corner, ctx).map((id) => ({
                  id,
                  look: lookOf(corner, id, view.look),
                  name: names.option('gens', id),
                  label: t(fresh.includes(id) ? 'room.arrived' : 'room.swap', { name: names.person(id) }),
                  fresh: fresh.includes(id),
                }))
              : [],
            plates: [
              {
                label: t('plates.character'),
                value: !ready ? '' : corner.who === SELF ? t('handmade') : names.option('gens', corner.who),
                tone: tab === 'gens' ? 'on' : undefined,
                aria: !ready ? t('plates.character') : t('room.character', { name: corner.who === SELF ? t('handmade') : names.person(corner.who) }),
                onTouch: () => show('gens'),
              },
              settings,
            ],
            labels: {
              wall: t('room.wall'),
              lamp: t(corner.lampOff ? 'room.lampOn' : 'room.lampOff'),
              sign: t('room.sign'),
              icon: t('room.icon'),
              pawn: t('room.win'),
            },
          }}
          touch={{
            wall: () => show('mur'),
            lamp: () => {
              tidyUp()
              change((now) => ({ corner: { ...now.corner, lampOff: !now.corner.lampOff } }))
            },
            slate: () => {
              tidyUp()
              setSlate((slate + 1) % pages.length)
            },
            nail: touchNail,
            person: swap,
            sign: () => show('enseigne'),
            icon: () => show('icone'),
            pawn: greet,
          }}
          overlay={
            <>
              <Speech geo={geo}>
                {message && (
                  <Bubble>
                    {message.text}
                    {message.action && (
                      <button
                        type="button"
                        onClick={message.action.onTouch}
                        className="mx-auto mt-1 block min-h-[40px] px-3 font-bold underline decoration-action decoration-[3px] underline-offset-4 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus"
                      >
                        {message.action.label}
                      </button>
                    )}
                  </Bubble>
                )}
              </Speech>
              {letter && note && (
                <Letter
                  key={note.authorId}
                  geo={geo}
                  look={note.look}
                  text={t(`notes.${note.code}`)}
                  signed={signed(note.at, note.name)}
                  visit={{ label: t('note.visit', { name: note.name }), onTouch: () => onVisit({ userId: note.authorId, name: note.name, look: note.look }) }}
                  tidy={{ label: t('note.tidy'), onTouch: tidyNote }}
                  close={{ label: t('note.close'), onTouch: () => setLetter(false) }}
                />
              )}
            </>
          }
        >
          {note && (
            <NoteOnCounter
              geo={geo}
              look={note.look}
              text={t(`notes.${note.code}`)}
              more={view.notes.length - 1}
              label={t('note.from', { name: note.name })}
              onTouch={() => {
                tidyUp()
                setLetter(!letter)
              }}
            />
          )}
          <Bell
            geo={geo}
            rung={rung}
            text={t('random')}
            label={t(tab === 'gens' ? 'room.randomGens' : tab === 'tenue' ? 'room.randomTenue' : 'room.randomDecor')}
            onTouch={ring}
          />
        </CornerRoom>
      }
      panel={
        layout.side ? (
          <DrawerBeside section={section} jump={shown} onTab={openTab} onClose={onClose} cards={cards} done={size.height >= ROOMY_BESIDE} />
        ) : (
          <DrawerBelow
            section={section}
            jump={shown}
            onTab={openTab}
            onSection={(next) => {
              tidyUp()
              setSection(next)
            }}
            onClose={onClose}
            cards={cards}
            done={done}
          />
        )
      }
    />
  )
}
