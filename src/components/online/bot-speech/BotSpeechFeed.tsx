"use client"

import { useEffect, useRef, useState, type UIEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowDown } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { BotSpeech } from '@/lib/online/bot-speech'
import { PlayerAvatarGlyph } from '@/components/icons/PlayerIcons'
import { cn } from '@/lib/utils'
import { TV_FEED_SIZE, botLine, speechFeedItems, type LineTranslator } from './bot-speech-feed'

export type FeedPlayer = { id: string; name: string; isBot: boolean }

/** La pointe d'une bulle : un coin de carton tourné vers la tête de celui qui parle, du même fond qu'elle. */
function BubbleTail({ className }: { className?: string }) {
  return <span aria-hidden className={cn('absolute -left-[7px] h-3 w-3 rotate-45 border-b-2 border-l-2 bg-inherit', className)} />
}

/** Sous cet écart au bas du fil (px), le lecteur est « en bas » : le fil suit les nouvelles paroles. */
const STICK_THRESHOLD_PX = 24

export type BotSpeechFeedProps<K extends string> = {
  speeches: readonly BotSpeech<K>[]
  round: number
  players: readonly FeedPlayer[]
  iconOf: (p: FeedPlayer) => string
  /** Spectateur local ; absent sur la TV (aucune bulle n'y est surlignée). */
  meId?: string | null
  variant: 'phone' | 'tv'
  /** Le catalogue du jeu (`games.<jeu>.game`), lu par l'appelant. */
  tr: LineTranslator
  feedAria: string
  /** Mention ajoutée aux bulles de ces kinds qui visent le spectateur (« Il t'accuse ! »). */
  aimedBadge?: { kinds: readonly K[]; text: string }
  /** Arguments propres au jeu passés à la phrase d'une parole (l'indice cité…). */
  valuesOf?: (speech: BotSpeech<K>) => Record<string, string>
  /**
   * Ce que le lecteur d'écran entend du fil (téléphone) :
   * - `all` (défaut) : chaque bulle — le fil EST l'annonce (le « Menteur ! »
   *   de la révélation du Menteur) ;
   * - `aimed` : seulement les bulles qui visent le spectateur, dans une région
   *   à part ; le fil se tait. Pour un débat où les bots parlent toutes les
   *   2,5 à 5,5 s : tout annoncer, c'était un flot sans pause.
   * La TV garde son fil annoncé tel quel.
   */
  live?: 'all' | 'aimed'
}

type Bubble = {
  key: string
  author: FeedPlayer | undefined
  authorName: string
  line: string
  badge: string | null
  aimsAtMe: boolean
}

/**
 * Fil des paroles d'un jeu à débat, bots ET humains : une bulle par parole,
 * avec l'avatar et le nom de son auteur. Téléphone : borné en hauteur, il
 * suit la dernière bulle tant que le lecteur est en bas ; remonté lire le
 * début, il n'est plus ramené à chaque parole de bot, une pastille
 * « Nouvelles paroles » le ramène. TV : les dernières paroles de la manche,
 * en grand.
 *
 * Chaque bot parle au ton de son persona quand le catalogue a la variante,
 * sinon de la voix neutre commune aux humains, et glisse son tic de langage
 * dans sa première parole de la manche (botLine). Les phrases s'accordent au
 * genre du persona, auteur comme cible, et varient d'une parole à l'autre de
 * façon déterministe : la graine est la clé de l'item, la même sur les
 * téléphones et la TV. Un kind inconnu de cet onglet (ouvert avant un
 * déploiement) est masqué plutôt que rendu en clé brute. La bulle qui VISE le
 * spectateur local est surlignée.
 *
 * Le catalogue du jeu est lu par l'appelant : le namespace est celui du jeu,
 * et le relevé des tranches de messages (src/i18n/messages-coverage.test.ts)
 * ne lit qu'un namespace littéral. L'appelant — un wrapper par jeu — passe
 * `tr`, `feedAria` et le texte du badge ; seul le libellé de la pastille,
 * commun à tous les jeux, vient du socle (`gameUi.feed`).
 *
 * La région live est montée dès l'ouverture des paroles, même vide : une
 * région aria-live doit exister avant de parler pour être annoncée
 * (VoiceOver iOS, cf. ConnectionBanner).
 */
export function BotSpeechFeed<K extends string>({
  speeches,
  round,
  players,
  iconOf,
  meId,
  variant,
  tr,
  feedAria,
  aimedBadge,
  valuesOf,
  live = 'all',
}: BotSpeechFeedProps<K>) {
  const reduced = useReducedMotion()
  const t = useTranslations('gameUi.feed')
  const listRef = useRef<HTMLUListElement>(null)
  const atEndRef = useRef(true)
  const [hasNewer, setHasNewer] = useState(false)
  const tv = variant === 'tv'
  const items = speechFeedItems(speeches, round, meId, tv ? TV_FEED_SIZE : undefined)
  const count = items.length

  const nameOf = (id: string | null) => players.find((p) => p.id === id)?.name ?? '—'

  const bubbles: Bubble[] = items.flatMap(({ key, speech, aimsAtMe, firstOfAuthor }) => {
    const author = players.find((p) => p.id === speech.playerId)
    const target = players.find((p) => p.id === speech.targetId)
    const line = botLine(speech.kind, author, target, tr, {
      withTic: firstOfAuthor,
      seed: key,
      values: valuesOf?.(speech),
    })
    if (!line) return []
    const badge = aimsAtMe && aimedBadge?.kinds.includes(speech.kind) ? aimedBadge.text : null
    return [{ key, author, authorName: nameOf(speech.playerId), line, badge, aimsAtMe }]
  })

  // Même mécanique que le chat : seul le fil défile, jamais la page — un
  // scrollIntoView entraînerait aussi les ancêtres et ferait sauter l'écran
  // du téléphone à chaque parole de bot.
  useEffect(() => {
    const el = listRef.current
    if (!el) return
    if (tv || atEndRef.current) {
      el.scrollTop = el.scrollHeight
      setHasNewer(false)
    } else {
      setHasNewer(true)
    }
  }, [count, tv])

  const onScroll = (e: UIEvent<HTMLUListElement>) => {
    const el = e.currentTarget
    atEndRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= STICK_THRESHOLD_PX
    if (atEndRef.current) setHasNewer(false)
  }

  const scrollToEnd = () => {
    const el = listRef.current
    if (!el) return
    atEndRef.current = true
    el.scrollTop = el.scrollHeight
    setHasNewer(false)
  }

  // Région « aimed » : seule la DERNIÈRE bulle qui me vise s'annonce, quand
  // elle change. L'historique présent au montage (retour sur l'onglet,
  // reconnexion) ne s'annonce pas.
  const aimedOnly = live === 'aimed' && !tv
  const lastAimed = aimedOnly ? [...bubbles].reverse().find((b) => b.aimsAtMe) ?? null : null
  const lastAimedKey = lastAimed?.key ?? null
  const lastAimedName = lastAimed?.authorName ?? ''
  const lastAimedLine = lastAimed?.line ?? ''
  const lastAimedBadge = lastAimed?.badge ?? null
  const seenAimedRef = useRef<string | null | undefined>(undefined)
  const [announced, setAnnounced] = useState<{ name: string; line: string; badge: string | null } | null>(null)
  useEffect(() => {
    if (seenAimedRef.current === undefined) {
      seenAimedRef.current = lastAimedKey
      return
    }
    if (lastAimedKey === null || lastAimedKey === seenAimedRef.current) return
    seenAimedRef.current = lastAimedKey
    setAnnounced({ name: lastAimedName, line: lastAimedLine, badge: lastAimedBadge })
  }, [lastAimedKey, lastAimedName, lastAimedLine, lastAimedBadge])

  // La TV ne défile pas : la dernière parole est en bas, et les plus anciennes
  // qui ne tiennent pas entières passent dans une deuxième colonne, hors du
  // cadre rogné par l'appelant. Jamais une bulle coupée à mi-hauteur.
  if (tv) {
    return (
      <ul
        ref={listRef}
        aria-live="polite"
        aria-label={feedAria}
        className="flex min-h-0 w-full max-w-3xl flex-col-reverse flex-wrap content-start gap-y-2 text-left"
      >
        {bubbles.map(({ key, author, authorName, line, badge }, i) => (
          <motion.li
            key={key}
            style={{ order: bubbles.length - i }}
            initial={reduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="flex w-full items-start gap-3"
          >
            <span aria-hidden className="mt-1 shrink-0 text-3xl leading-none">
              {author && <PlayerAvatarGlyph value={iconOf(author)} />}
            </span>
            <div className="relative min-w-0 flex-1 rounded-2xl border-2 border-line bg-sheet px-4 py-2 text-xl font-medium leading-snug text-ink">
              <BubbleTail className="top-3 border-line" />
              <span className="font-bold">{authorName}</span> {line}
              {badge && <span className="ml-1 font-bold text-pop">{badge}</span>}
            </div>
          </motion.li>
        ))}
      </ul>
    )
  }

  return (
    <>
      <ul
        ref={listRef}
        aria-live={aimedOnly ? 'off' : 'polite'}
        aria-label={feedAria}
        onScroll={onScroll}
        className="max-h-[13rem] space-y-2 overflow-y-auto overscroll-contain"
      >
        {bubbles.map(({ key, author, authorName, line, badge, aimsAtMe }) => (
          <motion.li
            key={key}
            initial={reduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="flex items-start gap-2"
          >
            <span aria-hidden className="mt-1.5 shrink-0 text-2xl leading-none">
              {author && <PlayerAvatarGlyph value={iconOf(author)} />}
            </span>
            {/* Une bulle en carton, l'auteur en gras sur sa ligne : à une parole
                de bot toutes les quelques secondes, le nom fondu dans la phrase
                ne se retrouvait plus. L'espace qui le suit garde le même texte
                que la bulle TV (lecteurs d'écran, copie). Qui me vise passe au
                jaune, à l'encre. */}
            <div
              className={cn(
                'relative min-w-0 flex-1 rounded-2xl border-2 px-3 py-1.5 text-base font-medium leading-snug',
                aimsAtMe ? 'border-coal bg-gold text-coal' : 'border-line bg-sheet text-ink'
              )}
            >
              <BubbleTail className={cn('top-2.5', aimsAtMe ? 'border-coal' : 'border-line')} />
              <span className="block font-bold leading-snug">{authorName}</span>{' '}
              {line}
              {badge && <span className="ml-1 font-bold">{badge}</span>}
            </div>
          </motion.li>
        ))}
        {/* Dans le fil borné, collée à son bas : posée sous la liste, la
            pastille poussait Accuser / Faire équipe de 50 px sous le doigt.
            Muette pour la région live du fil (`all`). */}
        {hasNewer && (
          <li aria-live="off" className="sticky bottom-0 flex justify-center pt-1">
            <button
              type="button"
              onClick={scrollToEnd}
              className="inline-flex h-11 items-center gap-1.5 rounded-full border-2 border-coal bg-gold px-4 text-[15px] font-bold text-coal"
            >
              <ArrowDown aria-hidden className="h-4 w-4" />
              {t('newer')}
            </button>
          </li>
        )}
      </ul>
      {aimedOnly && (
        <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {announced && (
            <>
              <span>{announced.name}</span> <span>{announced.line}</span>
              {announced.badge && <span> {announced.badge}</span>}
            </>
          )}
        </p>
      )}
    </>
  )
}
