"use client"

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { useReducedMotion } from 'framer-motion'
import { ArrowLeft, Check, Lock, X } from 'lucide-react'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'
import { TV_PALETTE } from '@/components/tv/tv-shared'
import { Button } from '@/components/ui/button'
import { chipClass } from '@/components/ui/chip'
import { usePawnImage } from '@/hooks/usePawnImage'
import type { UnlockContext } from '@/lib/online/cosmetics'
import { PAWN_CATALOG, PAWN_SLOTS, isPawnPieceUnlocked, pawnPieceRarity, type PawnPiece, type PawnSlot } from '@/lib/pawns/catalog'
import { DEFAULT_PAWN_LOOK, samePawnLook, type PawnLook } from '@/lib/pawns/look'
import { cn } from '@/lib/utils'
import { PAWN_WIN_BANNERS, PawnFx, hasPawnTrail, playPawnTrail, playPawnWin, showPawnBanner, type PawnPose } from './pawn-fx'
import { CoasterDisc } from './PawnCoaster'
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
  /** Sous l'en-tête (joueur local : changer de joueur). */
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
    <div className="mx-auto w-full max-w-[480px] [--pawn-stage:clamp(168px,32vh,290px)] sm:landscape:max-w-[920px]">
      <header className="mb-3 flex items-start gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label={t('back')}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-[2.5px] border-line bg-sheet text-ink transition-colors hover:bg-gold/40 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={2.8} aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="font-poster text-[46px] leading-[0.9] tracking-[-0.02em] sm:text-[60px]">{t('title')}</h1>
          <p className="mt-1 text-[15px] font-semibold leading-snug">{subtitle}</p>
          {notice}
        </div>
        <span className="shrink-0 rounded-full border-2 border-line bg-gold px-3 py-1.5 text-sm font-bold leading-none text-coal">{chip}</span>
      </header>

      <div className="sm:landscape:grid sm:landscape:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:landscape:items-start sm:landscape:gap-6">
        {/* La scène reste sous la barre du site pendant qu'on parcourt les pièces : on voit toujours ce qu'on change.
            Écran plus large que haut : elle se tient à gauche des réglages au lieu de les recouvrir.
            Le papier passe devant elle jusqu'à mi-hauteur : sans lui, les pièces repassent dans ses coins arrondis. */}
        <div
          className={cn(
            'sticky top-[var(--pawn-top,calc(var(--bar-h)+var(--fringe-h)))] z-20 pt-1.5 sm:landscape:pt-4',
            "before:absolute before:-inset-x-1 before:bottom-1/2 before:top-0 before:bg-paper before:content-[''] sm:landscape:before:hidden"
          )}
        >
          <div
            ref={stageRef}
            className="on-felt relative h-[var(--pawn-stage)] overflow-hidden rounded-[22px] border-[2.5px] border-coal bg-felt sm:landscape:h-[clamp(170px,calc(100vh-15rem),440px)]"
            style={{ backgroundImage: STAGE_RAYS }}
          >
            <CoasterDisc color="var(--gold)" className="absolute left-1/2 top-[4%] h-[92%] -translate-x-1/2" />
            <div
              ref={figRef}
              role="img"
              aria-label={t('stage.label', { name: pieceName('shape', shown.shape) })}
              className="absolute inset-x-0 bottom-[7%] mx-auto aspect-[100/142] h-[86%]">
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
              <span className="absolute left-3 top-3 rounded-full border-2 border-coal bg-gold px-2.5 py-1.5 text-sm font-bold leading-none text-coal">
                {t('stage.tryTag')}
              </span>
            )}
            <div className="absolute bottom-3 left-3 grid max-w-[40%] gap-1.5 rounded-xl border-2 border-coal bg-carton px-2.5 py-2 text-coal">
              <b className="text-balance font-poster text-2xl leading-[0.92]">{pieceName('shape', shown.shape)}</b>
              <RarityTag piece={shownShape} label={t(`rarity.${pawnPieceRarity(shownShape)}`)} className="justify-self-start" />
            </div>
            <div className="absolute right-3 top-3 flex flex-col items-end gap-2">
              <StageButton onClick={() => playWin(shown.win)}>{t('stage.win')}</StageButton>
              <StageButton onClick={() => playTrail(shown.trail)}>{t('stage.trail')}</StageButton>
            </div>
          </div>
        </div>

        {/* Marges de défilement : au clavier, une pièce ne se cache ni sous la scène ni sous la barre du bas. */}
        <div className="min-w-0 [&_button]:scroll-mb-28 [&_button]:scroll-mt-[calc(var(--pawn-stage)+7rem)]">
          {/* Aperçu en partie */}
          <div role="group" aria-label={t('inGame.label')} className="grid grid-cols-3 gap-2.5 px-0.5 pb-1 pt-4">
            <InGame caption={t('inGame.one')}>
              <div className="relative h-[80px] w-[76px] rounded-xl border-2 border-coal bg-carton">
                <span className="absolute left-1.5 top-1 font-poster text-lg leading-none text-coal">12</span>
                <PlayerPawn look={shown} height={51} ringColor={TV_PALETTE[0]} className="absolute bottom-1.5 left-1/2 -translate-x-1/2" imgClassName={neon(shown)} />
              </div>
            </InGame>
            <InGame caption={t('inGame.four')}>
              <div className="relative h-[80px] w-[76px] rounded-xl border-2 border-coal bg-carton">
                <span className="absolute left-1.5 top-1 font-poster text-lg leading-none text-coal">7</span>
                <span className="absolute inset-x-1.5 bottom-1 top-3.5 grid grid-cols-2 items-end justify-items-center">
                  {[shown, ...OTHER_PAWNS].map((l, i) => (
                    <PlayerPawn key={i} look={l} height={29} ringColor={TV_PALETTE[i]} imgClassName={neon(l)} />
                  ))}
                </span>
              </div>
            </InGame>
            <InGame caption={t('inGame.table')}>
              <div className="relative grid h-[80px] w-[80px] content-end justify-items-center rounded-full border-2 border-coal bg-felt pb-1.5 shadow-[inset_0_0_0_4px_var(--gold),inset_0_0_0_6px_var(--coal)]">
                <PlayerPawn look={shown} height={58} ringColor={TV_PALETTE[0]} imgClassName={neon(shown)} />
                <span className="absolute -bottom-2.5 rounded-full border-2 border-coal bg-carton px-2 py-0.5 text-sm font-bold leading-none text-coal">
                  {t('inGame.you')}
                </span>
              </div>
            </InGame>
          </div>

          {/* Onglets : jusqu'au bord de l'écran, pour qu'on voie qu'il y en a d'autres. */}
          <div role="tablist" aria-label={t('tabsLabel')} className="-mx-4 mt-5 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:px-1 sm:landscape:flex-wrap sm:landscape:overflow-visible">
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
                  className={chipClass(selected, 'h-11 text-[15px]')}
                >
                  {t(`slots.${slot}.label`)}
                  <span aria-hidden className="text-sm font-semibold tabular-nums opacity-80">
                    {counts[slot].unlocked}/{counts[slot].total}
                  </span>
                  <span className="sr-only">{t('tabCount', counts[slot])}</span>
                </button>
              )
            })}
          </div>
          <p className="mt-2.5 text-[15px] font-medium leading-snug">{t(`slots.${tab}.hint`)}</p>

          {tryOn && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-[2.5px] border-line bg-gold px-3.5 py-3 text-[15px] font-medium leading-snug text-coal">
              <p className="min-w-0 flex-[1_1_200px]">
                {t.rich('tryOn.text', {
                  name: pieceName(tryOn.slot, tryOn.id),
                  lock: text(pawnLockText(ctx, tryOn.slot, tryOn.id) ?? { key: 'lock.local' }),
                  b: (chunks) => <b className="font-bold">{chunks}</b>,
                })}
              </p>
              <Button type="button" variant="outline" onClick={() => setTryOn(null)} className="h-11 text-[15px]">
                {t('tryOn.stop')}
              </Button>
            </div>
          )}

          {/* Grille des pièces */}
          <div
            id={tabPanelId}
            role="tabpanel"
            aria-labelledby={`${ids}-tab-${tab}`}
            className="grid grid-cols-[repeat(auto-fill,minmax(98px,1fr))] gap-2 pt-3"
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
                  className={cn(
                    'relative grid min-w-0 content-start justify-items-center gap-1 rounded-2xl border-2 border-line px-1 pb-2.5 pt-2 text-center transition-colors focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus',
                    on ? 'bg-gold text-coal' : unlocked ? 'bg-sheet hover:bg-gold/40' : 'border-dashed border-line/60 hover:bg-gold/20',
                    trying && 'border-solid border-line outline outline-[3px] outline-offset-2 outline-focus'
                  )}
                >
                  <span className={cn('grid h-[84px] w-[60px] place-items-center', !unlocked && 'opacity-70')}>
                    {tab === 'trail' || tab === 'win' ? (
                      <PawnPicto slot={tab} id={piece.id} />
                    ) : (
                      <PlayerPawn look={pawnThumbLook(look, tab, piece.id)} height={84} />
                    )}
                  </span>
                  <span className="text-sm font-bold leading-tight [text-wrap:balance]">{name}</span>
                  <RarityTag piece={piece} label={unlocked ? rarity : req} />
                  {on && (
                    <span aria-hidden className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-coal text-cream">
                      <Check className="h-4 w-4" strokeWidth={3.5} />
                    </span>
                  )}
                  {!unlocked && (
                    <span aria-hidden className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full border-2 border-line bg-sheet">
                      <Lock className="h-3 w-3" strokeWidth={3} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {/* Détail de la pièce */}
          <div aria-live="polite" className="mb-5 mt-4 rounded-[18px] border-[2.5px] border-line bg-sheet p-4">
            <div className="flex items-start justify-between gap-3">
              <h2 className="min-w-0 text-balance font-poster text-[30px] leading-[0.95]">{pieceName(tab, detailPiece.id)}</h2>
              <RarityTag piece={detailPiece} label={t(`rarity.${pawnPieceRarity(detailPiece)}`)} className="mt-1" />
            </div>
            <div className="mt-2 space-y-1 text-[15px] font-medium leading-snug">
              <p>{text(pawnSourceText(detailPiece))}</p>
              {detailDesc && <p>{detailDesc}</p>}
              {detailLock && <p className="font-bold">{text(detailLock)}</p>}
            </div>
          </div>
        </div>
      </div>

      {/* Barre d'enregistrement */}
      <div className="sticky bottom-0 z-10 -mx-4 grid grid-cols-[auto_1fr] gap-2.5 border-t-[2.5px] border-line bg-sheet px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3 sm:mx-0 sm:rounded-t-[22px] sm:border-x-[2.5px]">
        <Button type="button" variant="quiet" size="gameLg" onClick={cancel}>
          {t('actions.cancel')}
        </Button>
        <Button
          type="button"
          onClick={() => {
            void save()
          }}
          disabled={saving || unchanged}
          variant="primary"
          size="gameLg"
        >
          {saving ? t('actions.saving') : t('actions.save')}
        </Button>
      </div>

      {/* Zone d'annonce toujours montée : un lecteur d'écran n'annonce pas une région apparue avec son texte. */}
      <div role="status" aria-live="polite">
        {toast && (
          <div className="fixed bottom-[calc(16px+env(safe-area-inset-bottom))] left-1/2 z-50 flex w-max max-w-[min(92vw,520px)] -translate-x-1/2 items-center gap-3 rounded-2xl bg-coal py-3 pl-4 pr-2.5 text-[15px] font-bold leading-snug text-cream">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast(null)} aria-label={t('toast.close')} className="grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors hover:bg-cream/20">
              <X className="h-5 w-5" strokeWidth={2.6} aria-hidden />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/** Les rayons d'une affiche, tirés du sous-verre. */
const STAGE_RAYS =
  'repeating-conic-gradient(from 6deg at 50% 58%, rgba(255,250,240,0.09) 0deg 12deg, transparent 12deg 24deg)'

function InGame({ caption, children }: { caption: string; children: ReactNode }) {
  return (
    <figure className="m-0 grid justify-items-center gap-2 text-center">
      {children}
      <figcaption className="text-sm font-semibold leading-tight">{caption}</figcaption>
    </figure>
  )
}

function StageButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="h-10 rounded-full border-2 border-coal bg-carton px-3.5 text-[15px] font-bold leading-none text-coal transition-colors hover:bg-gold focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-focus"
    >
      {children}
    </button>
  )
}

function RarityTag({ piece, label, className }: { piece: PawnPiece; label: string; className?: string }) {
  return (
    <span
      className={cn('shrink-0 rounded-full border-[1.5px] border-coal px-2 py-1 text-sm font-bold leading-none text-coal', className)}
      style={{ background: PAWN_RARITY_COLORS[pawnPieceRarity(piece)] }}
    >
      {label}
    </span>
  )
}
