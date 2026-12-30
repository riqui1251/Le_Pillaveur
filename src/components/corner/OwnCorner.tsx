"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { DoorOpen } from 'lucide-react'
import { pawnUnlockContext } from '@/components/pawns/pawn-screen'
import type { AuthUser } from '@/hooks/useAuth'
import { apiErrorMessage } from '@/lib/api-response'
import { SELF, findCharacter, voiceOf } from '@/lib/corner/characters'
import {
  SECTIONS,
  drawCharacter,
  drawOutfit,
  drawTemper,
  drawWall,
  isMoment,
  missingAchievement,
  tabOf,
  wearing,
  xpToLevel,
  type CornerSection,
  type CornerTab,
} from '@/lib/corner/choices'
import { DEFAULT_CORNER, NAILS, framesOf, isLineOpen, isRetouched, lookOf, newcomersOf, shelfOf, takePlace, toggleFrame } from '@/lib/corner/corner'
import { PANEL, cornerLayout, roomGeometry } from '@/lib/corner/geometry'
import { isReaction, reactionAct } from '@/lib/corner/reactions'
import {
  MOMENTS,
  answerAct,
  isReworked,
  sameVoice,
  speechOf,
  turnFace,
  turnLine,
  type Moment,
  type Tone,
  type Voice,
} from '@/lib/corner/temperaments'
import type { OwnCornerView } from '@/lib/corner/view'
import { accountLook, drawNeighbour, visitOf, type CornerVisit } from '@/lib/corner/visit'
import type { WallId } from '@/lib/corner/walls'
import { useLocalizedGames } from '@/lib/games-i18n'
import type { AchievementType } from '@/lib/online/achievements'
import { progressForXp } from '@/lib/online/cosmetics'
import { accountPawn } from '@/lib/pawns/players'
import { cn } from '@/lib/utils'
import { BlankCards, ChoiceCards, type TryOn } from './ChoiceCards'
import { CloseCorner, CornerFrame, OpenAccount } from './CornerFrame'
import { CornerRoom } from './CornerRoom'
import { recordPages, slateLabel } from './corner-pages'
import { NeighbourCards } from './NeighbourCards'
import { DrawerBelow, DrawerBeside } from './OwnDrawer'
import { quietFace } from './PawnFace'
import { Bell, Bubble, FaceButton, Letter, LineArrow, NoteOnCounter, Speech, type SlatePage } from './room-parts'
import { RoomVoices, arrowReach, type RoomVoice } from './RoomVoices'
import { useCornerFx } from './useCornerFx'
import { useCornerNames } from './useCornerNames'
import type { NeighbourList } from './useNeighbours'
import { useOwnCorner } from './useOwnCorner'
import { useSpeech } from './useSpeech'

/** Le nombre de lettres que prend le serveur (PATCH /api/auth/online-display-name). */
const NAME_MAX = 30
/** Une phrase sans rien à toucher s'efface d'elle-même. */
const SAY_MS = 7000
/** Le temps d'une réplique ; après quoi le mur se revoit en entier. */
const TALK_MS = 5500
/** Le pion salue une fois le coin ouvert. */
const GREET_MS = 350
/** Celui de l'étagère laisse finir le comptoir, en secondes. */
const REPLY_AFTER = 0.55
/** Assez de hauteur pour garder « C'est bon » sous le pouce ; à côté de la pièce, il en faut moins. */
const ROOMY = 760
const ROOMY_BESIDE = 480
/** En dessous, « Rendre visite » laisse la place de sa porte à la phrase d'à côté. */
const NARROW = 350

export type CornerOrigin = 'site' | 'table' | 'end'

type Said = { text: string; action?: { label: string; onTouch: () => void } }
/** Ce que dit le pion, et qui lui répond de l'étagère. */
type Talk = { n: number; moment: Moment; reply: { id: string; tone: Tone } | null }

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
  backFrom,
  neighbours,
  from,
  onClose,
  onVisit,
  onAccount,
  onWriting,
}: {
  user: AuthUser
  size: { width: number; height: number }
  start?: CornerSection
  /** On revient de chez lui : la liste de chez qui passer était ouverte, elle l'est encore. */
  backFrom?: string
  neighbours: NeighbourList
  from: CornerOrigin
  onClose: () => void
  /** `listed` : choisi dans cette liste. */
  onVisit: (visit: CornerVisit, listed?: boolean) => void
  onAccount: () => void
  /** Le clavier est ouvert sur l'enseigne : la pièce ne doit pas bouger. */
  onWriting: (writing: boolean) => void
}) {
  const t = useTranslations('corner')
  const tErrors = useTranslations('onlineLobby.errors')
  const locale = useLocale()
  const names = useCornerNames()
  const speech = useSpeech()
  const games = useLocalizedGames()

  const [section, setSection] = useState<CornerSection>(start ?? 'gens')
  /** Le tiroir montre chez qui passer. */
  const [calling, setCalling] = useState(backFrom !== undefined)
  const [jump, setJump] = useState(0)
  const [tryOn, setTryOn] = useState<TryOn | null>(null)
  const [said, setSaid] = useState<Said | null>(null)
  const [talk, setTalk] = useState<Talk | null>(null)
  /** Quelqu'un vient de prendre la place : la phrase sous les onglets le présente. */
  const [arrived, setArrived] = useState(false)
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
  const layout = useMemo(() => cornerLayout(size.width, size.height, done ? PANEL.ownDone : PANEL.own), [size.width, size.height, done])
  const geo = useMemo(() => roomGeometry(layout.room.width / layout.zoom, layout.room.height / layout.zoom), [layout])
  const fx = useCornerFx(layout.zoom)

  const look = tryOn ? wearing(view.look, tryOn.section, tryOn.id) : view.look
  const voice = voiceOf(look, view.userId, corner.who)
  const wall = tryOn?.section === 'mur' ? (tryOn.id as WallId) : corner.wall
  const hung = framesOf(corner, earned)
  const nails = Array.from({ length: NAILS }, (_, i) => hung[i] ?? null)
  const fresh = newcomersOf(corner, ctx)
  const shelf = ready ? shelfOf(corner, ctx) : []
  /** Ceux de l'étagère qu'on voit : une pièce basse n'en a pas. */
  const near = shelf.slice(0, geo.shelf?.places.length ?? 0)
  const progress = progressForXp(view.xp)
  const toNext = progress.required - progress.current
  const tab = calling ? null : tabOf(section)

  const { people, load: readNeighbours } = neighbours
  useEffect(() => {
    if (calling) void readNeighbours()
  }, [calling, readNeighbours])

  useEffect(() => {
    if (!said || said.action) return
    const timer = setTimeout(() => setSaid(null), SAY_MS)
    return () => clearTimeout(timer)
  }, [said])
  useEffect(() => {
    if (!talk) return
    const timer = setTimeout(() => setTalk(null), TALK_MS)
    return () => clearTimeout(timer)
  }, [talk])

  /** Tout geste referme ce qui était ouvert, dit ou à l'essai. */
  const tidyUp = useCallback(() => {
    setTryOn(null)
    setSaid(null)
    setTalk(null)
    setArrived(false)
    setLetter(false)
  }, [])
  const say = useCallback((text: string, action?: Said['action']) => setSaid({ text, action }), [])

  /** Le dernier moment dit : toucher son pion passe au suivant. */
  const lastMoment = useRef<Moment>('arrive')
  const speak = useCallback((moment: Moment, replier: string | null | undefined) => {
    lastMoment.current = moment
    setTalk((now) => ({ n: (now?.n ?? 0) + 1, moment, reply: replier ? { id: replier, tone: moment === 'perd' ? 'teased' : 'usual' } : null }))
  }, [])

  const greeting = useRef(() => undefined as void)
  useEffect(() => {
    greeting.current = () => {
      if (section === 'gens') speak('arrive', near[0])
    }
  })
  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => greeting.current(), GREET_MS)
    return () => clearTimeout(timer)
  }, [ready])

  const show = (next: CornerSection) => {
    tidyUp()
    setCalling(false)
    setSection(next)
    setJump((n) => n + 1)
  }
  const openTab = (next: CornerTab) => {
    tidyUp()
    setCalling(false)
    if (next !== tab) setSection(SECTIONS[next][0])
  }
  const openSection = (next: CornerSection) => {
    // Un caractère à l'essai s'écoute à tous les moments.
    const trial = tryOn && isMoment(tryOn.section) && isMoment(next) ? { ...tryOn, section: next } : null
    tidyUp()
    setTryOn(trial)
    setSection(next)
    if (isMoment(next)) fx.playMood(next === 'perd' ? 'penaud' : 'saut')
  }

  const preview = (inSection: CornerSection, id: string | null) => {
    if (inSection === 'trail' && id) fx.playTrail(id)
    if (inSection === 'win' && id) fx.playWin(id)
  }

  /** Retouche ce que le pion dit ou la tête qu'il fait ; un caractère à l'essai s'en va. */
  const retouch = (update: (voice: Voice) => Voice) => {
    if (!ready) return
    setTryOn(null)
    change((now) => ({ look: { ...now.look, voice: update(voiceOf(now.look, view.userId, now.corner.who)) } }))
    fx.playMood('saut')
  }

  const turns = useRef(0)
  /** Toucher son pion : il dit ce qu'il dit au moment suivant, et quelqu'un lui répond. */
  const touchPawn = () => {
    if (isMoment(section)) return retouch((now) => turnFace(now, section))
    tidyUp()
    const moment = MOMENTS[(MOMENTS.indexOf(lastMoment.current) + 1) % MOMENTS.length]
    speak(moment, near[turns.current++ % Math.max(1, near.length)])
    if (moment === 'gagne') fx.playWin(look.pawn.win)
    else fx.playMood(moment === 'perd' ? 'penaud' : 'saut')
  }

  /** `seen` : choisi ailleurs que sur sa carte, elle vient alors sous les yeux. */
  const swap = (id: string, seen = false) => {
    tidyUp()
    setCalling(false)
    if (seen) setJump((n) => n + 1)
    if (id !== corner.who) {
      change((now) => takePlace(now.corner, now.look, id, ctx))
      setArrived(true)
    }
    if (isMoment(section)) setSection('arrive')
    else speak('arrive', id === corner.who ? null : corner.who)
    fx.playMood('saut')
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
    if (isMoment(inSection)) fx.playMood(inSection === 'perd' ? 'penaud' : 'saut')
    preview(inSection, id)
    if (lockedAt !== null) return setTryOn({ section: inSection, id, level: lockedAt })
    if (inSection === 'mur') return change((now) => ({ corner: { ...now.corner, wall: id as WallId } }))
    change((now) => ({ look: wearing(now.look, inSection, id) }))
  }

  const ring = () => {
    if (calling) {
      setRung((n) => n + 1)
      const someone = people && drawNeighbour(people, backFrom ?? null)
      if (someone) onVisit(visitOf(someone), true)
      return
    }
    if (!ready) return
    setRung((n) => n + 1)
    if (tab === 'gens') return swap(drawCharacter(corner.who, ctx), true)
    tidyUp()
    setJump((n) => n + 1)
    if (isMoment(section)) {
      change((now) => ({ look: wearing(now.look, section, drawTemper(voiceOf(now.look, view.userId, now.corner.who).temper, ctx, now.corner.who)) }))
      fx.playMood('saut')
    } else if (tab === 'tenue') change((now) => ({ look: drawOutfit(now.look, ctx) }))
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

  const note = isMoment(section) ? undefined : view.notes[0]
  const noteFace = note && isReaction(note.code) ? reactionAct(note.code).face : undefined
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

  /** Un caractère à l'essai se lit sur sa plaque : la bulle, c'est lui qui parle. */
  const trial = tryOn && isMoment(tryOn.section) ? tryOn : null
  const trying = tryOn && t('trying', { name: names.option(tryOn.section, tryOn.id), level: tryOn.level, xp: xpToLevel(view.xp, tryOn.level) })
  const message: Said | null = letter
    ? null
    : own.failed
      ? { text: t('failedOwn'), action: { label: t('retry'), onTouch: () => void own.reload() } }
      : trying && !trial
        ? { text: trying }
        : said

  const moment = isMoment(section) ? section : talk?.moment
  const act = moment ? speechOf(voice, moment) : { face: quietFace(look) }
  const wornBy = (id: string) => lookOf(corner, id, view.look)
  const temperOf = (id: string) => voiceOf(wornBy(id), view.userId, id).temper
  const replying = talk?.reply && near.includes(talk.reply.id) ? talk.reply : null
  const voices: RoomVoice[] =
    !ready || letter || message || !moment
      ? []
      : isMoment(section)
        ? [{ key: names.line(voice, moment), text: names.line(voice, moment), look: look.pawn, from: 'counter', loud: true }]
        : [
            { key: `${talk?.n}`, text: names.line(voice, moment), look: look.pawn, from: 'counter' },
            ...(replying
              ? [
                  {
                    key: `${talk?.n}-${replying.id}`,
                    text: speech.answer(temperOf(replying.id), replying.tone),
                    look: wornBy(replying.id).pawn,
                    from: { shelf: near.indexOf(replying.id) },
                    delay: REPLY_AFTER,
                  },
                ]
              : []),
          ]

  const original = findCharacter(corner.who)?.look
  const reworked = original !== undefined && (isRetouched(corner, corner.who, view.look) || !sameVoice(voice, original.voice))
  const introduce = () => {
    if (!original) return t('nature.self')
    const name = names.person(corner.who)
    if (isRetouched(corner, corner.who, view.look) || isReworked(voice)) return t('retouched', { name })
    if (corner.who === 'timide' && voice.temper === original.voice.temper) return t('nature.shy')
    const temper = names.option('arrive', voice.temper).toLocaleLowerCase(locale)
    return t(voice.temper === original.voice.temper ? 'nature.born' : 'nature.changed', { name, temper })
  }
  const restorable = ready && reworked && !calling
  // Au téléphone, la rangée ne tient pas tout : « Remettre d'origine » y prend la place de la phrase, et
  // quand la phrase vient de changer, c'est « Rendre visite » qui se réduit à sa porte.
  const tight = !layout.roomy && restorable
  const hint = (
    <span className="flex min-w-0 flex-1 items-center gap-3">
      <span className={cn('flex min-w-0 flex-1 items-center gap-x-3', layout.roomy && 'flex-wrap')}>
        <span
          role="status"
          className={
            layout.roomy
              ? 'min-w-0 flex-[1_1_12rem]'
              : tight && !arrived
                ? 'sr-only'
                : 'line-clamp-2 min-w-0 flex-1 text-pretty leading-[19px]'
          }
        >
          {calling ? t('calls.hint') : arrived ? introduce() : t('hint')}
        </span>
        {restorable && (
          <button
            type="button"
            onClick={() => {
              tidyUp()
              if (original) change(() => ({ look: original }))
              fx.playMood('saut')
            }}
            className="min-h-[44px] shrink-0 whitespace-nowrap font-bold underline decoration-action decoration-[3px] underline-offset-4 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus"
          >
            {t('restore')}
          </button>
        )}
      </span>
      <button
        type="button"
        aria-pressed={calling}
        aria-label={t('calls.go')}
        onClick={() => {
          tidyUp()
          setCalling(!calling)
        }}
        className={cn(
          'touch-target flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border-[2.5px] border-coal font-poster text-[21px] font-normal leading-none text-coal transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-1 focus-visible:outline-focus',
          tight && arrived ? 'w-10' : 'whitespace-nowrap pl-3 pr-3.5',
          calling ? 'bg-gold' : 'bg-cream'
        )}
      >
        {(size.width >= NARROW || (tight && arrived)) && <DoorOpen className="h-5 w-5" strokeWidth={2.4} aria-hidden />}
        {!(tight && arrived) && t('calls.go')}
      </button>
    </span>
  )

  const cards = (inSection: CornerSection) =>
    ready ? (
      <ChoiceCards
        section={inSection}
        ctx={ctx}
        look={view.look}
        voice={voiceOf(view.look, view.userId, corner.who)}
        who={corner.who}
        lookOf={wornBy}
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

  const guest = user.isGuest === true
  const temperName = isReworked(voice) ? t('yourWay') : names.option('arrive', voice.temper)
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

  const drawer = {
    tab,
    section,
    jump: shown,
    onTab: openTab,
    onSection: openSection,
    onClose,
    cards,
    hint,
    neighbours: <NeighbourCards neighbours={neighbours} roomy={layout.roomy} last={backFrom ?? null} onVisit={(visit) => onVisit(visit, true)} />,
  }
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
          aside={
            from === 'site' && <OpenAccount label={`${t('plates.account')}, ${t(guest ? 'plates.save' : 'plates.settings')}`} alert={guest} onTouch={onAccount} />
          }
          view={{
            name: view.name,
            look,
            act,
            wall,
            lampOff: corner.lampOff,
            spot: ready && tab === 'car',
            slate: { pages, index: slate, label: ready ? slateLabel(t, page) : t('title') },
            nails: (ready ? nails : []).map((achievement) => ({
              achievement,
              label: achievement ? t('room.frame', { title: names.option('succes', achievement) }) : t('room.nail'),
            })),
            shelf: shelf.map((id) => ({
              id,
              look: wornBy(id),
              name: names.option('gens', id),
              label: t(fresh.includes(id) ? 'room.arrived' : 'room.swap', { name: names.person(id) }),
              fresh: fresh.includes(id),
              face: replying?.id === id ? answerAct(temperOf(id), replying.tone).face : undefined,
            })),
            plates: [
              {
                label: t('plates.character'),
                value: !ready ? '' : corner.who === SELF ? t('handmade') : names.option('gens', corner.who),
                tone: tab === 'gens' ? 'on' : undefined,
                aria: !ready ? t('plates.character') : t('room.character', { name: corner.who === SELF ? t('handmade') : names.person(corner.who) }),
                onTouch: () => show('gens'),
              },
              {
                label: trial ? t('slate.toNext', { xp: xpToLevel(view.xp, trial.level) }) : t('plates.temper'),
                value: ready ? temperName : '',
                tone: trial ? 'trial' : tab === 'car' ? 'on' : undefined,
                aria: ready ? t('room.temper', { name: temperName }) : t('plates.temper'),
                onTouch: () => show('arrive'),
              },
            ],
            labels: {
              wall: t('room.wall'),
              lamp: t(corner.lampOff ? 'room.lampOn' : 'room.lampOff'),
              sign: t('room.sign'),
              icon: t('room.icon'),
              pawn: t(isMoment(section) ? 'room.face' : 'room.speak'),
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
            person: (id) => swap(id, true),
            sign: () => show('enseigne'),
            icon: () => show('icone'),
            pawn: touchPawn,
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
              <p role="status" className="sr-only">
                {trial && trying}
              </p>
              <RoomVoices geo={geo} voices={voices}>
                {({ bottom }) =>
                  isMoment(section) &&
                  ([-1, 1] as const).map((step) => (
                    <LineArrow
                      key={step}
                      step={step}
                      left={step === 1 ? geo.cx + arrowReach(geo) : geo.cx - arrowReach(geo) - 46}
                      top={Math.max(80, bottom - 84)}
                      label={t(step === 1 ? 'lineAfter' : 'lineBefore')}
                      onTouch={() => retouch((now) => turnLine(now, section, step, (line) => isLineOpen(ctx, line, corner.who)))}
                    />
                  ))
                }
              </RoomVoices>
              {letter && note && (
                <Letter
                  key={note.authorId}
                  geo={geo}
                  look={note.look}
                  face={noteFace}
                  text={names.note(note.code)}
                  signed={signed(note.at, note.name)}
                  visit={{ label: t('note.visit', { name: note.name }), onTouch: () => onVisit({ userId: note.authorId, name: note.name, look: note.look }) }}
                  tidy={{ label: t('note.tidy'), onTouch: tidyNote }}
                  close={{ label: t('note.close'), onTouch: () => setLetter(false) }}
                />
              )}
            </>
          }
        >
          {ready && isMoment(section) && <FaceButton geo={geo} text={t('face')} onTouch={() => retouch((now) => turnFace(now, section))} />}
          {note && (
            <NoteOnCounter
              geo={geo}
              look={note.look}
              face={noteFace}
              text={names.note(note.code)}
              more={view.notes.length - 1}
              label={t('note.from', { name: note.name })}
              onTouch={() => {
                tidyUp()
                setLetter(!letter)
              }}
            />
          )}
          <Bell geo={geo} night={corner.lampOff || isMoment(section)} rung={rung} text={t('random')} label={t(`room.random${tab ? RANDOM[tab] : 'Visit'}`)} onTouch={ring} />
        </CornerRoom>
      }
      panel={
        layout.roomy ? (
          <DrawerBeside {...drawer} lines={names.lines(voice)} done={size.height >= ROOMY_BESIDE} cross={layout.side} />
        ) : (
          <DrawerBelow {...drawer} done={done} />
        )
      }
    />
  )
}

const RANDOM = { gens: 'Gens', car: 'Car', tenue: 'Tenue', decor: 'Decor' } as const
