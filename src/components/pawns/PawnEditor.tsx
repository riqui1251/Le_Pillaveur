"use client"

import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { useReducedMotion } from 'framer-motion'
import { Check, ChevronLeft, Lock, X } from 'lucide-react'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { TV_PALETTE } from '@/components/tv/tv-shared'
import { Button } from '@/components/ui/button'
import { usePawnImage } from '@/hooks/usePawnImage'
import type { UnlockContext } from '@/lib/online/cosmetics'
import { PAWN_CATALOG, PAWN_SLOTS, isPawnPieceUnlocked, pawnPieceRarity, type PawnPiece, type PawnSlot } from '@/lib/pawns/catalog'
import { DEFAULT_PAWN_LOOK, samePawnLook, type PawnLook } from '@/lib/pawns/look'
import { cn } from '@/lib/utils'
import { PAWN_WIN_BANNERS, PawnFx, hasPawnTrail, playPawnTrail, playPawnWin, showPawnBanner, type PawnPose } from './pawn-fx'
import { PawnPicto } from './pawn-pictos'
import {
  PAWN_RARITY_COLORS,
  pawnLockText,
  pawnRequirementShort,
  pawnSlotCounts,
  pawnSourceText,
  pawnThumbLook,
  pickPawnPiece,
  shownPawnLook,
  type PawnText,
  type PawnTryOn,
} from './pawn-screen'
import { PlayerPawn } from './PlayerPawn'

/* Trois pions d'exemple pour la case à quatre, un par style. */
const OTHER_PAWNS: readonly PawnLook[] = [
  { ...DEFAULT_PAWN_LOOK, shape: 'pion', finish: 'bleu', hat: 'pointu' },
  { ...DEFAULT_PAWN_LOOK, style: 'email', shape: 'bouchon', finish: 'ambre', acc: 'noeud' },
  { ...DEFAULT_PAWN_LOOK, style: 'bois', shape: 'de', finish: 'ivoire' },
]

/* L'image du pion fait 1,82 unité de pion de haut (viewBox 0 -12 100 142). */
const UNITS_PER_IMAGE = 1.82
const NEON_GLOW = 'drop-shadow-[0_0_6px_rgba(255,79,216,0.75)]'
const TOAST_MS = 4600
/* Hauteur de la barre du site (h-14, puis 3.75rem). */
const SITE_BAR_PX = 60

export type PawnEditorProps = {
  /** Contexte de déblocage ; null = joueur local (pièces gratuites seulement). */
  ctx: UnlockContext | null
  /** Pion enregistré (ou pion par défaut), point de départ et cible d'« Annuler ». */
  initialLook: PawnLook
  /** Un pion est déjà enregistré : sans changement, « Enregistrer » n'a rien à faire. */
  stored: boolean
  subtitle: string
  chip: string
  /** Onglet ouvert au départ. */
  initialTab?: PawnSlot
  /** Bandeau sous l'en-tête (joueur local : changer de joueur, se connecter). */
  notice?: ReactNode
  onBack: () => void
  /** Enregistre le pion ; rend false en cas d'échec. */
  onSave: (look: PawnLook) => Promise<boolean> | boolean
  savedMessage: string
}

/**
 * L'écran « Mon pion » : aperçu animé, aperçus en partie, onglets des huit
 * emplacements, grille des pièces, détail et barre d'enregistrement. Une pièce
 * verrouillée s'essaie sur l'aperçu mais n'est jamais enregistrée.
 */
export function PawnEditor({ ctx, initialLook, stored, subtitle, chip, initialTab = 'style', notice, onBack, onSave, savedMessage }: PawnEditorProps) {
  const t = useTranslations('pawns')
  const reduced = useReducedMotion() ?? false
  const soft = useAmbianceMode().mode === 'soft'
  const [saved, setSaved] = useState<PawnLook>(initialLook)
  const [hasStored, setHasStored] = useState(stored)
  const [look, setLook] = useState<PawnLook>(initialLook)
  const [tryOn, setTryOn] = useState<PawnTryOn | null>(null)
  const [tab, setTab] = useState<PawnSlot>(initialTab)
  const [sel, setSel] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const ids = useId()

  const shown = useMemo(() => shownPawnLook(look, tryOn), [look, tryOn])
  const shownSrc = usePawnImage(shown)
  const counts = useMemo(() => pawnSlotCounts(ctx), [ctx])

  const text = useCallback(
    (m: PawnText) => {
      const values = { ...m.values }
      if (typeof values.role === 'string') values.role = t(`roles.${values.role}`)
      return t(m.key, values)
    },
    [t]
  )
  const pieceName = useCallback(
    (slot: PawnSlot, id: string) =>
      soft && slot === 'win' && id === 'champagne' ? t('pieces.win.champagne.nameSoft') : t(`pieces.${slot}.${id}.name`),
    [soft, t]
  )
  const pieceDesc = (slot: PawnSlot, id: string) => (t.has(`pieces.${slot}.${id}.desc`) ? t(`pieces.${slot}.${id}.desc`) : null)

  /* ---------- Toast ---------- */
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(null), TOAST_MS)
  }, [])
  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
  }, [])

  /* ---------- Scène et effets ---------- */
  const stageRef = useRef<HTMLDivElement>(null)
  const figRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fxRef = useRef<PawnFx | null>(null)
  const stopRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const fx = new PawnFx(canvas, { reducedMotion: reduced })
    fxRef.current = fx
    return () => {
      stopRef.current?.()
      stopRef.current = null
      fx.destroy()
      fxRef.current = null
    }
  }, [reduced])

  /* Scène collée sous la barre du site : il lui faut alors un fond, sinon les pièces repassent dans ses coins arrondis. */
  const stuckMarkRef = useRef<HTMLSpanElement>(null)
  const [stuck, setStuck] = useState(false)
  useEffect(() => {
    const mark = stuckMarkRef.current
    if (!mark || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setStuck(!entry.isIntersecting && entry.boundingClientRect.top < SITE_BAR_PX), {
      rootMargin: `-${SITE_BAR_PX}px 0px 0px`,
    })
    observer.observe(mark)
    return () => observer.disconnect()
  }, [])

  /** Pieds du pion dans le repère de la scène (la figure n'est jamais transformée, seule l'image l'est). */
  const geometry = () => {
    const stage = stageRef.current?.getBoundingClientRect()
    const fig = figRef.current?.getBoundingClientRect()
    if (!stage || !fig) return null
    const unit = fig.height / UNITS_PER_IMAGE
    const feet = (pose: PawnPose = {}) => ({
      x: fig.left - stage.left + fig.width / 2 + (pose.mx ?? 0) * unit,
      y: fig.top - stage.top + fig.height * 0.9 - (pose.y ?? 0) * unit,
    })
    return { unit, feet }
  }

  const playWin = (win: string) => {
    const fx = fxRef.current
    const img = imgRef.current
    const geo = geometry()
    if (!fx || !img || !geo) return
    stopRef.current?.()
    fx.clear()
    const at = geo.feet()
    stopRef.current = playPawnWin({ fx, img, win, x: at.x, y: at.y, unit: geo.unit })
    if (PAWN_WIN_BANNERS.includes(win) && stageRef.current) {
      const banner = win === 'champagne' && soft ? t('banner.champagneSoft') : t(`banner.${win}`)
      showPawnBanner(stageRef.current, banner, reduced)
    }
  }

  const playTrail = (trail: string) => {
    const fx = fxRef.current
    const img = imgRef.current
    const geo = geometry()
    if (!fx || !img || !geo) return
    stopRef.current?.()
    fx.clear()
    stopRef.current = playPawnTrail({ fx, img, trail, unit: geo.unit, feet: geo.feet })
    if (!hasPawnTrail(trail)) showToast(t('stage.noTrail'))
  }

  /* ---------- Gestes ---------- */
  const pick = (slot: PawnSlot, id: string) => {
    setSel(id)
    const next = pickPawnPiece({ look, tryOn }, ctx, slot, id)
    setLook(next.look)
    setTryOn(next.tryOn)
    if (slot === 'win') playWin(id)
    if (slot === 'trail') playTrail(id)
  }

  const cancel = () => {
    setLook(saved)
    setTryOn(null)
    setSel(null)
    showToast(t('toast.cancelled'))
  }

  const save = async () => {
    if (saving) return
    const hadTryOn = tryOn !== null
    setTryOn(null)
    setSaving(true)
    try {
      const ok = await onSave(look)
      if (!ok) {
        showToast(t('toast.error'))
        return
      }
      setSaved(look)
      setHasStored(true)
      showToast(hadTryOn ? t('toast.savedTryOn') : savedMessage)
    } finally {
      setSaving(false)
    }
  }

  const unchanged = hasStored && samePawnLook(look, saved) && !tryOn

  /* ---------- Rendu ---------- */
  const shownShape = PAWN_CATALOG.shape.find((p) => p.id === shown.shape) ?? PAWN_CATALOG.shape[0]
  const detailId = sel && PAWN_CATALOG[tab].some((p) => p.id === sel) ? sel : look[tab]
  const detailPiece = PAWN_CATALOG[tab].find((p) => p.id === detailId) ?? PAWN_CATALOG[tab][0]
  const detailLock = pawnLockText(ctx, tab, detailPiece.id)
  const detailDesc = pieceDesc(tab, detailPiece.id)
  const neon = (l: PawnLook) => (l.finish === 'neon' ? NEON_GLOW : undefined)
  const tabPanelId = `${ids}-panel`

  return (
    <div className="mx-auto w-full max-w-[480px] pb-4 [--pawn-stage:clamp(168px,32vh,290px)] sm:landscape:max-w-[920px]">
      {/* En-tête */}
      <div className="flex items-center gap-3 px-1 pb-2.5 pt-1">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('back')}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/[0.08] text-cream/80 transition-colors hover:bg-white/[0.12]"
        >
          <ChevronLeft className="h-5 w-5" aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-extrabold leading-tight text-cream">{t('title')}</h1>
          <p className="truncate text-xs text-cream/60">{subtitle}</p>
        </div>
        <span className="shrink-0 rounded-full bg-gold px-2.5 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#24201A]">
          {chip}
        </span>
      </div>

      {notice}

      <div className="sm:landscape:grid sm:landscape:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:landscape:items-start sm:landscape:gap-6">
        {/* La scène reste sous la barre du site pendant qu'on parcourt les pièces : on voit toujours ce qu'on change.
            Écran plus large que haut : elle se tient à gauche des réglages au lieu de les recouvrir. */}
        <span ref={stuckMarkRef} aria-hidden className="block sm:landscape:hidden" />
        <div
          className={cn(
            'sticky top-14 z-20 pt-1.5 sm:top-[3.75rem] sm:landscape:pt-4',
            "before:absolute before:inset-x-0 before:bottom-1/2 before:top-0 before:bg-felt-deep before:transition-opacity before:content-['']",
            'sm:landscape:before:hidden',
            stuck ? 'before:opacity-100' : 'before:opacity-0'
          )}
        >
          <div
            ref={stageRef}
            className="relative h-[var(--pawn-stage)] overflow-hidden rounded-[22px] border border-gold/30 shadow-[0_16px_18px_-14px_rgba(0,0,0,.75)] sm:landscape:h-[clamp(170px,calc(100vh-13rem),440px)]"
            style={{
              background:
                'radial-gradient(60% 50% at 50% 34%, rgba(255,226,160,.18), transparent 70%), radial-gradient(90% 60% at 50% 100%, rgb(var(--felt-rgb) / 0.9), rgb(var(--felt-rgb)) 58%, rgb(var(--felt-deep-rgb))) rgb(var(--felt-deep-rgb))',
            }}
          >
            <span
              aria-hidden
              className="absolute bottom-[6%] left-1/2 h-[17%] w-[min(74%,300px)] -translate-x-1/2 rounded-[50%] bg-felt"
              style={{ boxShadow: '0 0 0 2px rgba(217,164,65,.55)', backgroundImage: 'radial-gradient(closest-side, rgba(0,0,0,.35), rgba(0,0,0,.12) 70%, transparent)' }}
            />
            <div
              ref={figRef}
              role="img"
              aria-label={t('stage.label', { name: pieceName('shape', shown.shape) })}
              className="absolute inset-x-0 bottom-[5%] mx-auto aspect-[100/142] h-[86%]">
              {/* eslint-disable-next-line @next/next/no-img-element -- SVG généré sur l'appareil (data URI) */}
              <img
                ref={imgRef}
                src={shownSrc}
                alt=""
                draggable={false}
                className={cn('block h-full w-full select-none', neon(shown))}
                style={{ transformOrigin: '50% 88%' }}
              />
            </div>
            <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
            {tryOn && (
              <span className="absolute left-3 top-3 rounded-full bg-gold px-2 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#24201A]">
                {t('stage.tryTag')}
              </span>
            )}
            <div className="absolute bottom-3 left-3.5 grid max-w-[30%] gap-0.5">
              <RarityTag piece={shownShape} label={t(`rarity.${pawnPieceRarity(shownShape)}`)} />
              <b className="font-display text-base font-extrabold leading-tight text-cream [text-shadow:0_2px_8px_rgba(0,0,0,.5)] sm:text-lg">
                {pieceName('shape', shown.shape)}
              </b>
            </div>
            <div className="absolute right-3 top-3 flex flex-col items-end gap-1.5">
              <StageButton onClick={() => playWin(shown.win)}>{t('stage.win')}</StageButton>
              <StageButton onClick={() => playTrail(shown.trail)}>{t('stage.trail')}</StageButton>
            </div>
          </div>
        </div>

        {/* Marges de défilement : au clavier, une pièce ne se cache ni sous la scène ni sous la barre du bas. */}
        <div className="min-w-0 [&_button]:scroll-mb-28 [&_button]:scroll-mt-[calc(var(--pawn-stage)+5rem)]">
          {/* Aperçu en partie */}
          <div role="group" aria-label={t('inGame.label')} className="grid grid-cols-3 gap-2.5 px-0.5 pb-1 pt-3">
            <figure className="m-0 grid justify-items-center gap-1.5">
              <div className="relative h-[76px] w-[72px] rounded-[11px] bg-[#EFE4C8] shadow-[inset_0_-3px_0_rgba(0,0,0,.14),0_1px_0_rgba(0,0,0,.25)]">
                <span className="absolute left-1.5 top-1 text-[11px] font-extrabold leading-none text-[#24201A]">12</span>
                <PlayerPawn look={shown} height={51} ringColor={TV_PALETTE[0]} className="absolute bottom-1.5 left-1/2 -translate-x-1/2" imgClassName={neon(shown)} />
              </div>
              <figcaption className="text-[11.5px] text-cream/60">{t('inGame.one')}</figcaption>
            </figure>
            <figure className="m-0 grid justify-items-center gap-1.5">
              <div className="relative h-[76px] w-[72px] rounded-[11px] bg-[#EFE4C8] shadow-[inset_0_-3px_0_rgba(0,0,0,.14),0_1px_0_rgba(0,0,0,.25)]">
                <span className="absolute left-1.5 top-1 text-[11px] font-extrabold leading-none text-[#24201A]">7</span>
                <span className="absolute inset-x-1.5 bottom-1 top-3.5 grid grid-cols-2 items-end justify-items-center">
                  {[shown, ...OTHER_PAWNS].map((l, i) => (
                    <PlayerPawn key={i} look={l} height={29} ringColor={TV_PALETTE[i]} imgClassName={neon(l)} />
                  ))}
                </span>
              </div>
              <figcaption className="text-[11.5px] text-cream/60">{t('inGame.four')}</figcaption>
            </figure>
            <figure className="m-0 grid justify-items-center gap-1.5">
              <div
                className="relative grid h-[76px] w-[76px] content-end justify-items-center rounded-full pb-1.5"
                style={{ background: 'radial-gradient(circle at 50% 40%, #1d7a55, #136140 60%, #0d4a31)', boxShadow: 'inset 0 0 0 2px rgba(217,164,65,.5)' }}
              >
                <PlayerPawn look={shown} height={60} ringColor={TV_PALETTE[0]} imgClassName={neon(shown)} />
                <span className="absolute -bottom-2 rounded-full bg-black/50 px-1.5 py-[3px] text-[10px] font-extrabold leading-none text-cream">
                  {t('inGame.you')}
                </span>
              </div>
              <figcaption className="text-[11.5px] text-cream/60">{t('inGame.table')}</figcaption>
            </figure>
          </div>

          {/* Onglets */}
          <div role="tablist" aria-label={t('tabsLabel')} className="mt-4 flex gap-1 overflow-x-auto border-b border-white/10 pb-1.5 [scrollbar-width:thin]">
            {PAWN_SLOTS.map((slot) => {
              const selected = tab === slot
              return (
                <button
                  key={slot}
                  type="button"
                  role="tab"
                  id={`${ids}-tab-${slot}`}
                  aria-selected={selected}
                  aria-controls={tabPanelId}
                  onClick={() => {
                    setTab(slot)
                    setSel(null)
                  }}
                  className={cn(
                    'flex min-h-[40px] shrink-0 items-baseline gap-1.5 rounded-[10px] border px-2.5 py-2 text-[13.5px] font-bold leading-none transition-colors',
                    selected ? 'border-gold/25 bg-gold/[0.15] text-cream' : 'border-transparent text-cream/75 hover:text-cream'
                  )}
                >
                  {t(`slots.${slot}.label`)}
                  <span aria-hidden className="text-[11px] tabular-nums text-cream/50">
                    {counts[slot].unlocked}/{counts[slot].total}
                  </span>
                  <span className="sr-only">{t('tabCount', counts[slot])}</span>
                </button>
              )
            })}
          </div>
          <p className="mt-2 text-[12.5px] text-cream/60">{t(`slots.${tab}.hint`)}</p>

          {tryOn && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-dashed border-gold/60 bg-gold/10 px-3 py-2.5 text-[13.5px] text-cream">
              <p className="min-w-0 flex-[1_1_200px]">
                {t.rich('tryOn.text', {
                  name: pieceName(tryOn.slot, tryOn.id),
                  lock: text(pawnLockText(ctx, tryOn.slot, tryOn.id) ?? { key: 'lock.local' }),
                  b: (chunks) => <b className="text-amber-200">{chunks}</b>,
                })}
              </p>
              <Button type="button" variant="quiet" onClick={() => setTryOn(null)} className="h-10 rounded-[10px] px-3 text-[13px]">
                {t('tryOn.stop')}
              </Button>
            </div>
          )}

          {/* Grille des pièces */}
          <div
            id={tabPanelId}
            role="tabpanel"
            aria-labelledby={`${ids}-tab-${tab}`}
            className="grid grid-cols-[repeat(auto-fill,minmax(86px,1fr))] gap-2 pt-3"
          >
            {PAWN_CATALOG[tab].map((piece) => {
              const unlocked = isPawnPieceUnlocked(ctx, tab, piece.id)
              const on = look[tab] === piece.id
              const trying = tryOn?.slot === tab && tryOn.id === piece.id
              const rarity = t(`rarity.${pawnPieceRarity(piece)}`)
              const req = text(pawnRequirementShort(piece))
              const name = pieceName(tab, piece.id)
              return (
                <button
                  key={piece.id}
                  type="button"
                  aria-pressed={on}
                  aria-label={unlocked ? t('item.unlocked', { name, rarity }) : t('item.locked', { name, rarity, req })}
                  onClick={() => pick(tab, piece.id)}
                  style={{ '--rc': PAWN_RARITY_COLORS[pawnPieceRarity(piece)] } as CSSProperties}
                  className={cn(
                    'relative grid min-w-0 content-start justify-items-center gap-1 rounded-[13px] border px-1 py-2 text-center transition-colors',
                    unlocked ? 'border-white/10 bg-white/[0.03] hover:border-gold/50' : 'border-gold/40 bg-felt-deep hover:border-gold/60',
                    on && 'border-gold bg-gold/[0.13]',
                    trying && 'outline-dashed outline-2 outline-amber-200 [outline-offset:-4px]'
                  )}
                >
                  {!unlocked && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute inset-[5px] rounded-[9px] border border-gold/30"
                      style={{
                        backgroundImage:
                          'repeating-linear-gradient(45deg, rgba(217,164,65,.15) 0 1.5px, transparent 1.5px 7px), repeating-linear-gradient(-45deg, rgba(217,164,65,.15) 0 1.5px, transparent 1.5px 7px)',
                      }}
                    />
                  )}
                  <span className={cn('grid h-[84px] w-[60px] place-items-center', !unlocked && 'opacity-60 saturate-50')}>
                    {tab === 'trail' || tab === 'win' ? (
                      <PawnPicto slot={tab} id={piece.id} />
                    ) : (
                      <PlayerPawn look={pawnThumbLook(look, tab, piece.id)} height={84} />
                    )}
                  </span>
                  <span className="relative text-xs font-bold leading-tight text-cream [text-wrap:balance]">{name}</span>
                  <span className="relative text-[10px] font-extrabold uppercase leading-none tracking-wide" style={{ color: 'var(--rc)' }}>
                    {unlocked ? rarity : req}
                  </span>
                  {on && (
                    <span aria-hidden className="absolute right-1.5 top-1.5 grid h-[18px] w-[18px] place-items-center rounded-full bg-gold text-[#24201A]">
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                  )}
                  {!unlocked && (
                    <span aria-hidden className="absolute right-1.5 top-1.5 z-[1] grid h-5 w-5 place-items-center rounded-[7px] border border-gold/50 bg-felt-deep text-gold">
                      <Lock className="h-3 w-3" strokeWidth={2.5} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {/* Détail de la pièce */}
          <div
            aria-live="polite"
            className="mt-3 grid gap-1 rounded-xl border border-white/10 bg-black/20 px-3.5 py-3"
            style={{ '--rc': PAWN_RARITY_COLORS[pawnPieceRarity(detailPiece)] } as CSSProperties}
          >
            <p className="text-[11.5px] uppercase tracking-wider text-cream/60">
              {t(`slots.${tab}.label`)} · <span className="font-extrabold" style={{ color: 'var(--rc)' }}>{t(`rarity.${pawnPieceRarity(detailPiece)}`)}</span>
            </p>
            <h2 className="font-display text-lg font-extrabold leading-tight text-cream">{pieceName(tab, detailPiece.id)}</h2>
            <p className="text-[13.5px] text-cream">{text(pawnSourceText(detailPiece))}</p>
            {detailDesc && <p className="text-[13.5px] text-cream/75">{detailDesc}</p>}
            {detailLock && <p className="text-[13.5px] text-cream/75">{text(detailLock)}</p>}
          </div>
        </div>
      </div>

      {/* Barre d'enregistrement */}
      <div
        className="sticky bottom-0 z-10 -mx-1 mt-3.5 grid grid-cols-[auto_1fr] gap-2 px-1 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5"
        style={{ background: 'linear-gradient(180deg, rgb(var(--felt-deep-rgb) / 0), rgb(var(--felt-deep-rgb) / 0.94) 30%)' }}
      >
        <Button type="button" variant="quiet" size="game" onClick={cancel}>
          {t('actions.cancel')}
        </Button>
        <Button
          type="button"
          onClick={() => {
            void save()
          }}
          disabled={saving || unchanged}
          variant="primary"
          size="game"
        >
          {saving ? t('actions.saving') : t('actions.save')}
        </Button>
      </div>

      {/* Zone d'annonce toujours montée : un lecteur d'écran n'annonce pas une région apparue avec son texte. */}
      <div role="status" aria-live="polite">
        {toast && (
          <div className="fixed bottom-[calc(16px+env(safe-area-inset-bottom))] left-1/2 z-50 flex w-max max-w-[min(92vw,520px)] -translate-x-1/2 items-center gap-3 rounded-[14px] border border-gold bg-[#0b241c] px-4 py-3 text-sm text-cream shadow-[0_14px_34px_rgba(0,0,0,.5)]">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)} aria-label={t('toast.close')} className="grid h-8 w-8 shrink-0 place-items-center text-cream/60 hover:text-cream">
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

function StageButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="min-h-[36px] rounded-full border border-gold/25 bg-black/30 px-3 text-[12.5px] font-bold leading-none text-cream transition-colors hover:border-gold"
    >
      {children}
    </button>
  )
}

function RarityTag({ piece, label }: { piece: PawnPiece; label: string }) {
  const color = PAWN_RARITY_COLORS[pawnPieceRarity(piece)]
  return (
    <span
      className="justify-self-start rounded-full bg-black/35 px-[7px] py-1 text-[10.5px] font-extrabold uppercase leading-none tracking-wider"
      style={{ color, border: `1px solid ${color}8c` }}
    >
      {label}
    </span>
  )
}
