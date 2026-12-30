"use client"

import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { useFormatter, useTranslations } from 'next-intl'
import { motion, useReducedMotion } from 'framer-motion'
import { ChevronDown, ChevronsUp, Flame, ShieldAlert, Trophy, Users } from 'lucide-react'
import { Link } from '@/i18n/navigation'
import { useAuth } from '@/hooks/useAuth'
import { useOnlineProgression } from '@/hooks/useOnlineProgression'
import { useAccountSheets } from '@/components/account/AccountSheets'
import { onDemandPiece } from '@/components/layout/on-demand'
import { charactersBetweenLevels, nextCharacterAfter } from '@/lib/corner/characters'
import type { CornerSection } from '@/lib/corner/choices'
import { wallsBetweenLevels } from '@/lib/corner/walls'
import type { AchievementType } from '@/lib/online/achievements'
import {
  SOLO_BOTS_LEVEL_CAP,
  cosmeticKey,
  isDefaultOnlineLook,
  levelForXp,
  nextUnlockForXp,
  progressForXp,
  unlocksBetweenLevels,
} from '@/lib/online/cosmetics'
import { nextWeekStreakBonus, streakThisWeek } from '@/lib/online/streak'
import type { XpGainDetail } from '@/lib/online/xp'
import { Notice } from '@/components/ui/Notice'
import { cn } from '@/lib/utils'
import { xpSummaryParts } from './end-screen'

// Chargée à part : elle ne sert qu'aux niveaux qui amènent quelqu'un.
const NewcomerCard = onDemandPiece(() =>
  dynamic(() => import('@/components/corner/NewcomerCard').then((m) => m.NewcomerCard), { ssr: false })
)

/**
 * Fin de partie : le gain d'XP, le niveau atteint, la série de la semaine et
 * les succès qui viennent de tomber — puis CE QU'ON EN FAIT.
 *
 * Le chiffre affiché vient du SERVEUR (`lastGain`), pas d'un recalcul local :
 * la version précédente déduisait « +50 » des constantes et ignorait le bonus
 * de série, si bien que la barre sautait de 60 à 100 en annonçant « +50 » et
 * qu'un passage de niveau dû au bonus n'était pas fêté. Ici on ne fait
 * qu'AFFICHER ce qui a été crédité.
 *
 * Faute de détail (redémarrage du serveur, partie hors périmètre), on montre
 * le niveau et la barre sans annoncer de chiffre — jamais un chiffre faux.
 *
 * La boucle de progression ne se voyait nulle part : 23 joueurs niveau 2+
 * n'avaient JAMAIS personnalisé leur profil, faute de savoir que les niveaux
 * débloquent icônes, effets de pseudo et cadres. L'écran de fin est le bon
 * moment (le joueur vient de gagner de l'XP) ; on y ajoute, sans surcharger —
 * UNE seule incitation sous l'XP, par ordre de priorité :
 *  1. niveau qui amène un personnage : il s'annonce lui-même (NewcomerCard),
 *     sans passer par « Détails » — une douzaine de fois dans la vie d'un compte ;
 *  2. autre passage de niveau : carte « Nouveau : … » + « Équiper maintenant » ;
 *  3. 1re partie : rien — la place revient à l'avis de 1re partie, que
 *     l'écran de fin pose en bandeau au-dessus de « Rejouer ». Guide, carte
 *     invité et avis empilés faisaient défiler trois appels à l'action
 *     (~650 px à 375 px) avant « Rejouer » ;
 *  4. look encore par défaut : une ligne discrète et un lien vers son coin
 *     (cf. isDefaultOnlineLook) — pas une carte : elle revient à chaque fin
 *     de partie tant que le joueur n'a rien choisi.
 * L'invité garde en plus UNE ligne (ce qu'il perdrait, et le lien pour
 * sauvegarder). Rien en aplat : le geste principal de l'écran reste
 * « Rejouer » (25 nouveaux sur 36 rejouent après une 1re partie à plusieurs
 * — rien ne doit lui voler la vedette).
 *
 * Le coin s'ouvre SUR PLACE, jamais par une navigation : quitter l'écran de
 * fin coûte la revanche et la place à table.
 *
 * Version COMPACTE par défaut : une ligne « +20 XP · Niveau 1 · 2 succès »
 * et un bouton « Détails » qui déplie la barre, la série, les succès et
 * l'incitation. Empilées, ces cartes faisaient défiler l'écran de fin ; le
 * passage de niveau reste fêté sur la ligne même. La ligne invité, qui dit
 * ce que le joueur perdrait, reste visible.
 */

const FILLER_BOT_RE = /^bot-\d+$/

/**
 * Course entre l'écran de fin et la transaction qui crédite l'XP : l'écran
 * peut lire la progression AVANT l'écriture. Sans détail de gain à la
 * première lecture, on relit une fois, un peu plus tard.
 */
const GAIN_RETRY_DELAY_MS = 1500

/** Au-delà, les cadres gagnés d'un coup se comptent au lieu de se nommer (niveau 22 : dix Orbites). */
const MAX_NAMED_FRAMES = 2

/**
 * Le détail mémorisé par le serveur est le DERNIER gain du JOUEUR (une
 * demi-heure de mémoire), pas celui de la partie qu'on est en train de
 * peindre : rouvrir un écran de fin, ou enchaîner deux parties, affichait le
 * gain d'une AUTRE partie par-dessus l'XP courante.
 *
 * Seul verdict fiable côté client : le détail dit à quel total il a mené
 * (`xpAfter`). S'il ne tombe pas sur l'XP que le compte affiche à l'instant,
 * il décrit un autre état que celui-ci — on n'annonce alors NI chiffre, NI
 * niveau gagné, NI succès (la barre et le niveau, eux, restent justes).
 * Mieux vaut une bannière sobre qu'un chiffre faux.
 */
export function gainForCurrentXp(
  xp: number,
  lastGain: XpGainDetail | null | undefined
): XpGainDetail | null {
  if (!lastGain) return null
  return lastGain.xpAfter === xp ? lastGain : null
}

/** Classes du bouton d'incitation : discret à côté de « Rejouer », cible tactile ≥ 44 px. */
const GUIDE_BUTTON =
  'mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-line bg-sheet px-4 font-poster text-[22px] leading-none text-ink transition-colors hover:bg-paper'

/**
 * Lien-bouton de la ligne « look par défaut » : un lien texte, pas un bouton
 * pleine largeur — mais la cible tactile garde ses 44 px de haut.
 */
const PROFILE_LINK =
  'inline-flex min-h-[44px] items-center gap-1.5 px-2 text-[15px] font-bold underline decoration-line/40 decoration-2 underline-offset-4 hover:decoration-line'

export function XpGainBanner({
  playerIds,
  compact = true,
  className,
}: {
  /**
   * Le joueur local a-t-il gagné ? Conservé pour les dix-huit écrans de fin
   * qui le passent, mais plus lu : c'est le serveur qui dit désormais ce qu'il
   * a crédité (victoire, défaite, participation, entraînement solo).
   */
  won?: boolean
  /** Ids des joueurs de l'état FINAL (comptes + bots) — sert au filtre anti-abus. */
  playerIds: string[]
  /** true (défaut) : une ligne et « Détails » ; false : tout déplié, sans bouton. */
  compact?: boolean
  className?: string
}) {
  const t = useTranslations('onlineXp')
  const tCorner = useTranslations('corner')
  const tAchievements = useTranslations('achievements')
  const tSeries = useTranslations('onlineCollection.seriesNames')
  const tFrames = useTranslations('players.frames')
  const tEffects = useTranslations('players.effects')
  const format = useFormatter()
  const reduceMotion = useReducedMotion()
  const { user } = useAuth()
  // Store PARTAGÉ : la bannière monte après la partie, sa lecture est donc
  // postérieure à la fin — et elle ne s'affiche qu'avec des données FRAÎCHES
  // (`fresh` : une lecture RÉUSSIE depuis son montage). Pas `!loading` : une
  // lecture échouée termine le chargement en laissant l'instantané d'avant la
  // partie, dont le gain mémorisé colle à l'XP d'avant — la bannière
  // réannonçait alors le gain et les succès de la partie précédente.
  const { progression, lastGain: rawGain, loading, fresh, refresh } = useOnlineProgression()
  const { openCorner } = useAccountSheets()
  const [expanded, setExpanded] = useState(false)
  const detailsId = useId()

  const currentGain = fresh && progression ? gainForCurrentXp(progression.xp, rawGain) : null

  // Une seule relecture si la première a échoué, ou ne porte pas le gain de
  // cette partie (cf. GAIN_RETRY_DELAY_MS). Le drapeau n'est posé qu'au
  // déclenchement : un rendu intermédiaire qui annule le minuteur ne consomme
  // pas l'essai. Si la relecture échoue aussi, la bannière ne montre rien —
  // jamais l'état d'avant la partie.
  const gainRetriedRef = useRef(false)
  const needsRetry = !loading && (!fresh || currentGain === null)
  useEffect(() => {
    if (!needsRetry || gainRetriedRef.current) return
    const timer = setTimeout(() => {
      gainRetriedRef.current = true
      void refresh()
    }, GAIN_RETRY_DELAY_MS)
    return () => clearTimeout(timer)
  }, [needsRetry, refresh])

  // Invité : le nombre de succès qu'il perdrait. Relu quand l'XP bouge (la
  // relecture ci-dessus peut arriver avec le succès « Première Tablée »).
  const isGuest = Boolean(user?.isGuest)
  const xpNow = fresh ? progression?.xp : undefined
  const [guestAchievements, setGuestAchievements] = useState<number | null>(null)
  useEffect(() => {
    if (!isGuest || xpNow === undefined) return
    let cancelled = false
    fetch('/api/achievements', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((list: unknown) => {
        if (!cancelled && Array.isArray(list)) setGuestAchievements(list.length)
      })
      .catch(() => {
        // réseau : la carte invité chiffre sans les succès
      })
    return () => {
      cancelled = true
    }
  }, [isGuest, xpNow])

  if (!fresh || !progression || !user) return null
  const { xp } = progression
  // Le gain n'est retenu que s'il colle à l'XP courante (cf. gainForCurrentXp).
  const lastGain = currentGain
  const counted = playerIds.filter((id) => !FILLER_BOT_RE.test(id)).length >= 2

  // Succès débloqués par CETTE partie : sans cette ligne, « Première Tablée »
  // ou « Premier Pote » tombaient sans que personne ne le sache.
  const unlockedTypes = (lastGain?.achievements ?? []).filter((type) =>
    tAchievements.has(`items.${type}.title`)
  )
  const achievementsCard =
    unlockedTypes.length > 0 ? (
      <div className="mt-2.5 space-y-2">
        {unlockedTypes.map((type) => (
          <Notice key={type} icon={Trophy}>
            <span className="text-base font-bold">{t('achievementUnlocked', { name: tAchievements(`items.${type}.title`) })}</span>
          </Notice>
        ))}
      </div>
    ) : null

  // Solo contre bots au plafond : plus d'XP — un rappel honnête plutôt que
  // le silence (et la raison d'inviter un pote). Le serveur tranche quand il
  // a parlé ; sinon on retombe sur les mêmes règles côté client.
  const soloCapped = lastGain
    ? lastGain.reason === 'solo' && lastGain.total === 0
    : !counted && levelForXp(xp) >= SOLO_BOTS_LEVEL_CAP

  const isSolo = lastGain ? lastGain.reason === 'solo' : !counted
  const progress = progressForXp(xp)
  // Le passage de niveau se juge sur le total CRÉDITÉ (bonus de série compris).
  const leveledUp = lastGain ? lastGain.levelAfter > lastGain.levelBefore : false

  // ── Ce que le passage de niveau vient d'ouvrir : chaque nom, et où il se porte ──
  const news: { label: string; section: CornerSection }[] = []
  if (leveledUp && lastGain) {
    const { levelBefore, levelAfter } = lastGain
    const unlocks = unlocksBetweenLevels(levelBefore, levelAfter)
    for (const id of unlocks.seriesIds) {
      if (tSeries.has(id)) news.push({ label: t('unlockSeries', { name: tSeries(id) }), section: 'icone' })
    }
    for (const id of unlocks.effectIds) {
      if (tEffects.has(id)) news.push({ label: t('unlockEffect', { name: tEffects(id) }), section: 'enseigne' })
    }
    if (unlocks.frameIds.length > MAX_NAMED_FRAMES) {
      news.push({ label: t('unlockFrames', { count: unlocks.frameIds.length }), section: 'bord' })
    } else {
      for (const id of unlocks.frameIds) {
        if (tFrames.has(id)) news.push({ label: t('unlockFrame', { name: tFrames(id) }), section: 'bord' })
      }
    }
    for (const id of wallsBetweenLevels(levelBefore, levelAfter)) {
      news.push({ label: t('unlockWall', { name: tCorner(`walls.${id}`) }), section: 'mur' })
    }
  }
  // Plusieurs niveaux d'un coup : le dernier arrivé se présente, les autres attendent sur l'étagère.
  const newcomer = leveledUp && lastGain ? charactersBetweenLevels(lastGain.levelBefore, lastGain.levelAfter).pop() : undefined

  // ── Incitation à personnaliser : une seule, par priorité (voir l'en-tête) ──
  // 1re partie : la place revient à l'avis de 1re partie (OnlineEndScreen).
  const firstGame = lastGain?.achievements.includes('first_game') ?? false
  const invite = !newcomer && news.length === 0 && !firstGame && isDefaultOnlineLook(user.onlinePreferences)
  // Ce que le joueur a DÉJÀ sous la main (au niveau 1 : la série Apéro et les
  // effets Rouge et Bleu) — « tu as déjà de quoi » pousse plus qu'un « plus tard ».
  const ownedIcons = progression.unlockedKeys.filter((key) => key.startsWith(cosmeticKey('icon', ''))).length
  const ownedEffects = progression.unlockedKeys.filter((key) => key.startsWith(cosmeticKey('effect', ''))).length

  let guideCard: ReactNode = null
  if (news.length > 0) {
    // Le moment fort : une vraie carte, avec son bouton (le nouveau venu a déjà le sien).
    guideCard = (
      <div className="mt-2.5 rounded-[18px] border-[2.5px] border-line bg-gold px-4 pb-4 pt-3 text-center text-coal">
        <p className="text-balance font-poster text-[28px] leading-[0.95]">
          {t('unlockedNew', { items: format.list(news.map((item) => item.label), { type: 'conjunction' }) })}
        </p>
        {!newcomer && (
          <button type="button" onClick={() => openCorner({ from: 'end', section: news[0].section })} className={GUIDE_BUTTON}>
            {t('equipNow')}
          </button>
        )}
      </div>
    )
  } else if (invite) {
    // Rappel récurrent (chaque fin de partie, tant que le look reste celui de
    // l'inscription) : une ligne et un lien, sans cadre ni bouton plein.
    guideCard = (
      <div className="mt-3 px-1 text-center">
        <p className="text-pretty text-[15px] font-medium leading-snug">{t('profileLoop', { icons: ownedIcons, effects: ownedEffects })}</p>
        <button type="button" onClick={() => openCorner({ from: 'end' })} className={PROFILE_LINK}>
          {tCorner('entry.open')}
        </button>
      </div>
    )
  }

  const newcomerCard = newcomer ? (
    <NewcomerCard
      id={newcomer}
      level={progress.level}
      achievement={(unlockedTypes[0] as AchievementType | undefined) ?? null}
      className="mt-2.5"
    />
  ) : null

  // Invité : la purge (90 jours d'inactivité) chiffrée juste sous la carte
  // d'XP — c'est le moment où le joueur voit ce qu'il perdrait (niveau, XP,
  // succès), donc le meilleur pour l'inciter à sauvegarder. UNE ligne et son
  // lien, qui mène droit à la carte de sauvegarde de la fiche : les
  // déblocages du niveau, eux, sont déjà nommés juste au-dessus.
  const achievementsAtRisk = Math.max(guestAchievements ?? 0, lastGain?.achievements.length ?? 0)
  const guestHeadline =
    achievementsAtRisk > 0
      ? t('guestRiskAchievements', { level: progress.level, xp, achievements: achievementsAtRisk })
      : t('guestRisk', { level: progress.level, xp })
  const guestCard = isGuest ? (
    <Link
      href="/compte?focus=sauvegarde"
      className="mt-2.5 flex min-h-[44px] items-center gap-2.5 rounded-2xl border-[2.5px] border-line bg-gold px-3.5 py-2.5 text-left text-coal transition-colors hover:bg-gold-strong"
    >
      <ShieldAlert aria-hidden strokeWidth={2.4} className="h-5 w-5 shrink-0" />
      <span className="min-w-0 flex-1 text-pretty text-[15px] font-medium leading-snug">
        {guestHeadline}{' '}
        <span className="font-bold underline decoration-2 underline-offset-2">{t('guestSaveCta')}</span>
      </span>
    </Link>
  ) : null

  // Série HEBDOMADAIRE (src/lib/online/streak.ts) : visible DÈS la première
  // semaine (elle démarre à 1, mais rien ne l'annonçait avant la deuxième).
  // Sans détail de gain, on retombe sur la semaine de Paris en cours — même
  // lecture que le serveur, ancienne forme quotidienne comprise.
  const streakWeeks = lastGain ? lastGain.streakCount : streakThisWeek(progression)
  // « Série hebdo lancée ! » UNE fois : à la partie qui vient de créditer la
  // 1re semaine (bonus > 0). Les parties suivantes de la semaine, et la
  // lecture sans détail de gain, disent l'état sans le réannoncer.
  const streakStarted = Boolean(lastGain && lastGain.streakBonus > 0)
  const streakLabel =
    streakWeeks > 1
      ? t('streak', { weeks: streakWeeks })
      : streakWeeks === 1
        ? streakStarted
          ? t('streakStart')
          : t('streakOne')
        : null
  // Le rendez-vous de la semaine prochaine, dit UNE fois par semaine : à la
  // partie qui vient de créditer le bonus. Le rythme réel est la soirée du
  // vendredi ou du dimanche — une série hebdomadaire ne retient que si le
  // joueur sait qu'elle existe et ce qu'elle rapporte en revenant.
  const streakNext =
    lastGain && lastGain.streakBonus > 0 ? nextWeekStreakBonus(lastGain.streakCount) : null

  // Prochain déblocage : le personnage qui viendra s'installer s'il arrive en premier,
  // sinon une série d'icônes, sinon cadre/effet.
  const next = nextUnlockForXp(xp)
  const nextPerson = nextCharacterAfter(progress.level)
  let nextLevel = next?.level ?? 0
  let nextLabel: string | null = null
  if (nextPerson && (!next || nextPerson.level <= next.level)) {
    nextLevel = nextPerson.level
    nextLabel = tCorner(`peopleThe.${nextPerson.id}` as Parameters<typeof tCorner>[0])
  } else if (next) {
    if (next.seriesIds.length > 0 && tSeries.has(next.seriesIds[0])) {
      nextLabel = tSeries(next.seriesIds[0])
    } else if (next.frameIds.length > 0 && tFrames.has(next.frameIds[0])) {
      nextLabel = tFrames(next.frameIds[0])
    } else if (next.effectIds.length > 0 && tEffects.has(next.effectIds[0])) {
      nextLabel = tEffects(next.effectIds[0])
    }
  }

  const cappedCard = (
    <div className="rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-3">
      <div className="flex items-center justify-center gap-2">
        <Users aria-hidden className="h-5 w-5 shrink-0" />
        <span className="text-[15px] font-medium">{t('soloCapped')}</span>
      </div>
    </div>
  )

  const gainLabel = lastGain ? (
    <span className="font-poster text-[28px] leading-none text-pop">
      {isSolo ? t('soloGained', { xp: lastGain.total }) : t('gained', { xp: lastGain.total })}
    </span>
  ) : null

  const levelLabel = leveledUp ? (
    <motion.span
      initial={reduceMotion ? false : { scale: 0.6 }}
      animate={{ scale: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 14, delay: 0.6 }}
      className="flex items-center gap-1 rounded-full border-2 border-line bg-sheet px-2.5 py-0.5 text-[15px] font-bold"
    >
      <ChevronsUp aria-hidden strokeWidth={3} className="h-4 w-4" />
      {t('levelUp', { level: progress.level })}
    </motion.span>
  ) : (
    <span className="text-[15px] font-bold">{t('level', { level: progress.level })}</span>
  )

  const streakPill = streakLabel ? (
    <span className="flex items-center gap-1 rounded-full border-2 border-coal bg-orange-500 px-2.5 py-0.5 text-[15px] font-bold text-coal">
      <Flame aria-hidden strokeWidth={2.4} className="h-4 w-4" />
      {streakLabel}
    </span>
  ) : null

  // Série, barre et prochain déblocage : le corps de la carte d'XP, dépliée
  // ou non (en version compacte, la ligne du haut est déjà dans le résumé).
  const progressBody = (
    <>
      {/* Le détail du total : « dont +30 XP de série » — le chiffre annoncé
          et la barre disent enfin la même chose. */}
      {lastGain && lastGain.streakBonus > 0 && (
        <p className="mt-1.5 text-center text-[15px] font-medium">
          {t('streakBonus', { xp: lastGain.streakBonus })}
        </p>
      )}
      {streakNext !== null && (
        <p className="mt-0.5 text-center text-[15px] font-medium">
          {t('streakNextWeek', { xp: streakNext })}
        </p>
      )}
      <div className="mt-2.5 h-4 overflow-hidden rounded-full border-[2.5px] border-line bg-sheet">
        <motion.div
          initial={reduceMotion ? false : { width: 0 }}
          animate={{
            width: `${Math.min(100, Math.round((progress.current / Math.max(1, progress.required)) * 100))}%`,
          }}
          transition={reduceMotion ? { duration: 0 } : { delay: 0.7, duration: 0.6 }}
          className="h-full border-r-[2.5px] border-line bg-gold"
        />
      </div>
      <p className="mt-1.5 text-center text-[15px] font-semibold tabular-nums">
        {t('progress', { current: progress.current, required: progress.required })}
      </p>
      {nextLabel && (
        <p className="mt-0.5 text-center text-[15px] font-medium">
          {t('nextUnlock', { level: nextLevel, name: nextLabel })}
        </p>
      )}
      {isSolo && <p className="mt-1 text-pretty text-center text-[15px] font-medium">{t('soloHint')}</p>}
    </>
  )

  const cardFrame = leveledUp
    ? 'rounded-[18px] border-[2.5px] border-line bg-gold px-4 py-3 text-coal'
    : 'rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-3'

  const appear = {
    initial: reduceMotion ? false : { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { delay: 0.35 },
  } as const

  if (!compact) {
    return (
      <motion.div {...appear} className={className}>
        {soloCapped ? (
          cappedCard
        ) : (
          <div className={cardFrame}>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {gainLabel}
              {levelLabel}
              {streakPill}
            </div>
            {progressBody}
          </div>
        )}
        {newcomerCard}
        {achievementsCard}
        {guideCard}
        {guestCard}
      </motion.div>
    )
  }

  // ── Version compacte (écran de fin) : une ligne, le reste dans « Détails » ──
  // Le dock d'actions est fixe : ce qui est ici ne repousse plus « Rejouer »,
  // mais une pile de cartes sous le classement noyait encore l'essentiel.
  const parts = xpSummaryParts({
    gained: lastGain ? lastGain.total : null,
    solo: isSolo,
    level: progress.level,
    leveledUp,
    achievements: unlockedTypes.length,
  })
  const hasDetails = !soloCapped || achievementsCard !== null || guideCard !== null
  const achievementNames = unlockedTypes.map((type) =>
    t('achievementUnlocked', { name: tAchievements(`items.${type}.title`) })
  )

  const summary = soloCapped ? (
    <span className="flex min-w-0 flex-1 items-center gap-2.5 py-1.5 text-left text-[15px] font-medium leading-snug">
      <Users aria-hidden className="h-5 w-5 shrink-0" />
      {t('soloCapped')}
    </span>
  ) : (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
      {parts.map((part) => (
        <Fragment key={part.kind}>
          {part.kind === 'gain' ? (
            gainLabel
          ) : part.kind === 'level' ? (
            levelLabel
          ) : (
            <span className="inline-flex items-center gap-1 text-[15px] font-bold">
              <Trophy aria-hidden strokeWidth={2.4} className="h-4 w-4 shrink-0" />
              {t('achievementsCount', { count: part.count })}
              {/* Les noms restent lus, dépliant fermé. */}
              {!expanded &&
                achievementNames.map((name) => (
                  <span key={name} className="sr-only">
                    {name}
                  </span>
                ))}
            </span>
          )}
        </Fragment>
      ))}
    </span>
  )

  return (
    <motion.div {...appear} className={className}>
      <div
        className={cn(
          'flex items-center gap-2 rounded-[18px] border-[2.5px] border-line pl-4 pr-2',
          leveledUp ? 'bg-gold text-coal' : 'bg-sheet'
        )}
      >
        {summary}
        {hasDetails && (
          <button
            type="button"
            onClick={() => setExpanded((open) => !open)}
            aria-expanded={expanded}
            aria-controls={expanded ? detailsId : undefined}
            className="inline-flex min-h-[48px] shrink-0 items-center gap-1 rounded-xl px-2.5 text-[15px] font-bold underline decoration-line/40 decoration-2 underline-offset-4 [touch-action:manipulation] hover:decoration-line"
          >
            {t('details')}
            <ChevronDown
              aria-hidden
              strokeWidth={2.6}
              className={cn('h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none', expanded && 'rotate-180')}
            />
          </button>
        )}
      </div>
      {expanded && (
        <div id={detailsId}>
          {!soloCapped && (
            <div className={cn('mt-2', cardFrame)}>
              {streakPill && <div className="flex justify-center">{streakPill}</div>}
              {progressBody}
            </div>
          )}
          {achievementsCard}
          {guideCard}
        </div>
      )}
      {newcomerCard}
      {guestCard}
    </motion.div>
  )
}
