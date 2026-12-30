"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { AuthUser } from '@/hooks/useAuth'
import { useFriends } from '@/hooks/useFriends'
import { useOnlineProgression } from '@/hooks/useOnlineProgression'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { reactAtTable } from '@/hooks/table-reactions'
import { SELF, isLevelOpen, voiceOf } from '@/lib/corner/characters'
import { openingLevel } from '@/lib/corner/choices'
import { NAILS } from '@/lib/corner/corner'
import { PANEL, cornerLayout, roomGeometry } from '@/lib/corner/geometry'
import { TOAST_NOTE, type NoteCode } from '@/lib/corner/notes'
import { answerTone, reactionAct, type Reaction } from '@/lib/corner/reactions'
import { MOMENTS, answerAct, isReworked, speechOf, type Act, type Moment } from '@/lib/corner/temperaments'
import type { VisitCornerView } from '@/lib/corner/view'
import { accountLook, memberVisit, type CornerVisit } from '@/lib/corner/visit'
import { DEFAULT_WALL } from '@/lib/corner/walls'
import { useLocalizedGames } from '@/lib/games-i18n'
import { CloseCorner, CornerFrame } from './CornerFrame'
import { CornerRoom } from './CornerRoom'
import { slateLabel, visitPages } from './corner-pages'
import { quietFace } from './PawnFace'
import { Bubble, Cheers, Speech } from './room-parts'
import { RoomVoices, type RoomVoice } from './RoomVoices'
import { useCornerFx } from './useCornerFx'
import { useCornerNames } from './useCornerNames'
import { useSpeech } from './useSpeech'
import { VisitPanel, type TableCorner } from './VisitPanel'

const SAY_MS = 6000
/** Le temps d'une réplique, et d'un « TCHIN ! ». */
const TALK_MS = 5500
const CHEERS_MS = 1900
/** L'hôte accueille une fois la lampe allumée. */
const GREET_MS = 350
/** Le temps que le visiteur arrive au comptoir, puis que l'hôte lui réponde. */
const ARRIVE_MS = 420
const ANSWER_MS = 500
/** Le mot part une fois le doigt reposé : essayer les huit têtes n'en envoie pas huit. */
const NOTE_PAUSE_MS = 900

const CHEERING: Act = { face: 'rire', gesture: 'sante' }

/** Ce qui se passe dans la pièce. `moment` null : il accueille. `wait` : le temps que le visiteur s'accoude. */
type Scene =
  | { kind: 'host'; moment: Moment | null }
  | { kind: 'person'; id: string }
  | { kind: 'react'; reaction: Reaction; wait: number }
  | { kind: 'cheers'; wait: number }

/** Le mot laissé sur son comptoir : un seul par visiteur, le dernier choisi. */
function useCounterNote(userId: string, onFailed: () => void) {
  const [left, setLeft] = useState<NoteCode | null>(null)
  const kept = useRef<NoteCode | null>(null)
  const waiting = useRef<{ code: NoteCode; timer: ReturnType<typeof setTimeout> } | null>(null)
  const failed = useRef(onFailed)
  useEffect(() => {
    failed.current = onFailed
  })

  const send = useCallback(async () => {
    const note = waiting.current
    if (!note) return
    clearTimeout(note.timer)
    waiting.current = null
    try {
      const res = await fetch('/api/online/corner/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        keepalive: true,
        body: JSON.stringify({ userId, code: note.code }),
      })
      if (!res.ok) throw new Error(String(res.status))
      kept.current = note.code
    } catch {
      if (waiting.current) return
      setLeft(kept.current)
      failed.current()
    }
  }, [userId])
  // Sorti avant la pause : le mot part quand même.
  useEffect(() => () => void send(), [send])

  const leave = useCallback((code: NoteCode) => {
    setLeft(code)
    if (waiting.current) clearTimeout(waiting.current.timer)
    waiting.current = { code, timer: setTimeout(() => void send(), NOTE_PAUSE_MS) }
  }, [send])
  /** Ce que le serveur sait déjà. */
  const found = useCallback((code: NoteCode | null) => {
    kept.current = code
    if (!waiting.current) setLeft(code)
  }, [])
  return { left, leave, found }
}

/** Le coin d'un autre joueur : on regarde, on écoute, on réagit, on trinque. */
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
  const speech = useSpeech()
  const games = useLocalizedGames()
  const { progression } = useOnlineProgression()
  const { room, kickMember } = useOnlineRoom()
  const social = useFriends()

  const [view, setView] = useState<VisitCornerView | null>(null)
  const [failed, setFailed] = useState(false)
  const [dark, setDark] = useState<boolean | null>(null)
  const [slate, setSlate] = useState(0)
  const [said, setSaid] = useState<string | null>(null)
  /** Sous les réactions, le temps qu'on écoute quelqu'un de l'étagère : comment l'avoir chez soi. */
  const [aside, setAside] = useState<string | null>(null)
  const [scene, setScene] = useState<(Scene & { n: number }) | null>(null)
  const [answered, setAnswered] = useState(0)
  /** Le visiteur est venu s'accouder ; il y reste. */
  const [here, setHere] = useState(false)
  const turns = useRef(0)

  const play = useCallback((next: Scene | null) => {
    setSaid(null)
    setAside(null)
    setScene(next && { ...next, n: ++turns.current })
  }, [])
  const tell = (text: string) => {
    play(null)
    setSaid(text)
  }

  const { left, leave, found } = useCounterNote(visit.userId, () => tell(t('visit.notSent')))
  const load = useCallback(async () => {
    setFailed(false)
    try {
      const res = await fetch(`/api/online/corner?user=${encodeURIComponent(visit.userId)}`, { credentials: 'include', cache: 'no-store' })
      if (!res.ok) throw new Error(String(res.status))
      const { corner } = (await res.json()) as { corner: VisitCornerView }
      setView(corner)
      found(corner.leftNote)
    } catch {
      setFailed(true)
    }
  }, [visit.userId, found])
  useEffect(() => {
    void load()
  }, [load])

  const ready = view !== null
  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => turns.current === 0 && play({ kind: 'host', moment: null }), GREET_MS)
    return () => clearTimeout(timer)
  }, [ready, play])

  useEffect(() => {
    if (!said) return
    const timer = setTimeout(() => setSaid(null), SAY_MS)
    return () => clearTimeout(timer)
  }, [said])

  const members = room?.members ?? []
  const host = members.find((m) => m.userId === visit.userId)
  /** La table d'attente où il est assis avec nous : ce qu'on lui lance s'y voit aussi. */
  const table = host && room?.status === 'waiting' ? room : null
  const canKick = table?.hostUserId === user.id

  const layout = useMemo(() => cornerLayout(size.width, size.height, PANEL.visit), [size.width, size.height])
  const geo = useMemo(() => roomGeometry(layout.room.width / layout.zoom, layout.room.height / layout.zoom), [layout])
  const { playDuo, playWin, playMood, ...fx } = useCornerFx(layout.zoom)

  useEffect(() => {
    if (!scene) return
    const wait = 'wait' in scene ? scene.wait : 0
    const timers = [
      setTimeout(() => {
        setScene(null)
        setAside(null)
      }, wait + (scene.kind === 'cheers' ? CHEERS_MS : TALK_MS)),
    ]
    if ('wait' in scene) timers.push(setTimeout(() => playDuo(scene.kind === 'react' ? ANSWER_MS : 0), wait))
    if (scene.kind === 'react') timers.push(setTimeout(() => setAnswered(scene.n), wait + ANSWER_MS))
    return () => timers.forEach(clearTimeout)
  }, [scene, playDuo])

  const name = view?.name ?? visit.name
  const level = view?.level ?? visit.level
  const look = view ? { ...view.look, pawn: visit.drawnPawn ?? view.look.pawn } : visit.look
  const who = view?.who ?? null
  const voice = voiceOf(look, visit.userId, who ?? undefined)
  const mine = useMemo(() => accountLook(user), [user])
  const me = { xp: progression?.xp ?? 0, role: user.role }

  /** Ce que vaut une chose vue ici : déjà à soi, pour un niveau à venir, ou rare. */
  const worth = (thing: string, kind: Parameters<typeof openingLevel>[0], id: string | null) => {
    const opens = openingLevel(kind, id)
    if (opens === null) return t('visit.rare', { thing })
    return isLevelOpen(me, opens) ? t('visit.same', { thing }) : t('visit.later', { thing, level: opens })
  }
  const about = (...thing: Parameters<typeof worth>) => tell(worth(...thing))
  const worthOf = (id: string) => (id === SELF ? t('visit.handmade') : worth(names.person(id), 'gens', id))

  const lastMoment = useRef<Moment>('perd')
  /** Toucher l'hôte : il dit ce qu'il dit au moment suivant. */
  const listen = () => {
    const moment = MOMENTS[(MOMENTS.indexOf(lastMoment.current) + 1) % MOMENTS.length]
    lastMoment.current = moment
    play({ kind: 'host', moment })
    if (moment === 'gagne') playWin(look.pawn.win)
    else playMood(moment === 'perd' ? 'penaud' : 'saut')
  }
  const listenTo = (id: string) => {
    play({ kind: 'person', id })
    setAside(worthOf(id))
  }
  const come = () => {
    setHere(true)
    return here ? 0 : ARRIVE_MS
  }

  const pages = visitPages(t, level, view?.record ?? null, (id) => games.find((game) => game.id === id)?.title)
  const page = pages[slate % pages.length]
  const person = (id: string) => (id === SELF ? t('handmade') : names.option('gens', id))
  // Le temps de savoir ce qu'il y a au mur, la pièce attend dans le noir.
  const lampOff = dark ?? view?.lampOff ?? true
  const wall = view?.wall ?? DEFAULT_WALL

  const corners: TableCorner[] = members.map((m) =>
    m.userId === user.id
      ? { userId: m.userId, name: t('people.soi'), look: mine, here: false, label: t('visit.home'), onTouch: onHome }
      : {
          userId: m.userId,
          name: m.displayName,
          look: memberVisit(m).look,
          here: m.userId === visit.userId,
          label: t('note.visit', { name: m.displayName }),
          onTouch: () => m.userId !== visit.userId && onVisit(memberVisit(m)),
        }
  )

  const shelf = view?.shelf ?? []
  const speaker = scene?.kind === 'person' ? shelf.findIndex(({ id }) => id === scene.id) : -1
  const speakerVoice = speaker >= 0 ? voiceOf(shelf[speaker].look, visit.userId, shelf[speaker].id) : null
  const cheering = scene?.kind === 'cheers'
  const reaction = scene?.kind === 'react' ? scene.reaction : null

  const hostAct: Partial<Act> = cheering
    ? CHEERING
    : scene?.kind === 'host'
      ? speechOf(voice, scene.moment ?? 'arrive')
      : reaction && answered === scene?.n
        ? answerAct(voice.temper, answerTone(reaction))
        : { face: quietFace(look) }
  const myAct: Partial<Act> = cheering ? CHEERING : reaction ? reactionAct(reaction) : { face: quietFace(mine) }

  const message = failed ? t('failedVisit') : said
  const voices = ((): RoomVoice[] => {
    if (!scene || message) return []
    const from = here ? 'host' : 'counter'
    switch (scene.kind) {
      case 'host':
        return [{ key: scene.n, text: scene.moment ? names.line(voice, scene.moment) : speech.welcome(voice.temper), look: look.pawn, from }]
      case 'person':
        return speakerVoice ? [{ key: scene.n, text: names.line(speakerVoice, 'arrive'), look: shelf[speaker].look.pawn, from: { shelf: speaker } }] : []
      case 'react':
        return [
          { key: scene.n, text: speech.reaction(scene.reaction), look: mine.pawn, from: 'self', delay: scene.wait / 1000 },
          {
            key: -scene.n,
            text: speech.answer(voice.temper, answerTone(scene.reaction)),
            look: look.pawn,
            from: 'host',
            delay: (scene.wait + ANSWER_MS) / 1000,
          },
        ]
      case 'cheers':
        return []
    }
  })()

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
          visitor={here ? mine : null}
          visitorAct={myAct}
          close={layout.side ? undefined : <CloseCorner label={closeLabel} onTouch={onClose} onAwning />}
          view={{
            name,
            look,
            act: hostAct,
            wall,
            lampOff,
            slate: { pages, index: slate, label: slateLabel(t, page) },
            nails: Array.from({ length: view ? NAILS : 0 }, (_, i) => {
              const achievement = view?.frames[i] ?? null
              return { achievement, label: achievement ? t('room.frame', { title: names.option('succes', achievement) }) : t('room.nail') }
            }),
            shelf: shelf.map(({ id, look: worn }, i) => ({
              id,
              look: worn,
              name: person(id),
              label: t('visit.listen', { name: id === SELF ? t('handmade') : names.person(id) }),
              fresh: false,
              face: speakerVoice && i === speaker ? speechOf(speakerVoice, 'arrive').face : undefined,
            })),
            plates: [
              {
                label: t('plates.character'),
                value: who ? person(who) : '…',
                aria: `${t('plates.character')}, ${who ? person(who) : '…'}`,
                onTouch: () => who && tell(worthOf(who)),
              },
              {
                label: t('plates.temper'),
                value: !view ? '…' : isReworked(voice) ? t('visit.theirWay') : names.option('arrive', voice.temper),
                aria: t('visit.temper', { name: isReworked(voice) ? t('visit.theirWay') : names.option('arrive', voice.temper) }),
                onTouch: listen,
              },
            ],
            labels: {
              wall: t('visit.wall', { name: names.option('mur', wall) }),
              lamp: t(lampOff ? 'room.lampOn' : 'room.lampOff'),
              sign: t('visit.sign', { name: names.option('enseigne', look.specialEffect) }),
              icon: t('visit.icon', { name: names.option('icone', look.icon) }),
              pawn: t('visit.listen', { name }),
            },
          }}
          touch={{
            wall: () => about(t('visit.wall', { name: names.option('mur', wall) }), 'mur', wall),
            lamp: () => setDark(!lampOff),
            slate: () => setSlate((slate + 1) % pages.length),
            nail: (nail) => {
              const achievement = view?.frames[nail]
              tell(achievement ? names.howTo(achievement) : t('visit.nail'))
            },
            person: listenTo,
            sign: () => about(t('visit.sign', { name: names.option('enseigne', look.specialEffect) }), 'enseigne', look.specialEffect),
            icon: () => about(t('visit.icon', { name: names.option('icone', look.icon) }), 'icone', look.icon),
            pawn: listen,
          }}
          overlay={
            <>
              {cheering && <Cheers key={scene.n} geo={geo} text={t('visit.cheers')} />}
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
              <RoomVoices geo={geo} voices={voices} />
            </>
          }
        />
      }
      panel={
        <VisitPanel
          roomy={layout.roomy}
          cross={layout.side}
          userId={visit.userId}
          name={name}
          look={mine}
          together={view?.together ?? null}
          atTable={Boolean(host)}
          hears={table !== null}
          left={left}
          aside={aside}
          onReact={(code) => {
            play({ kind: 'react', reaction: code, wait: come() })
            leave(code)
            if (table) reactAtTable(table.id, user.id, code)
          }}
          onToast={() => {
            play({ kind: 'cheers', wait: come() })
            // Un mot déjà laissé ici vaut mieux qu'un « Santé ! » posé par-dessus.
            if (left === null) leave(TOAST_NOTE)
            if (table) reactAtTable(table.id, user.id, 'sante')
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
          onBlock={() =>
            void social.blockPlayer(visit.userId).then((blocked) => {
              if (blocked) onClose()
              else tell(t('visit.blockFailed'))
            })
          }
          corners={corners}
          onClose={onClose}
        />
      }
    />
  )
}
