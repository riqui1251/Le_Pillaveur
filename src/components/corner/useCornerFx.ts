"use client"

import { useCallback, useEffect, useRef } from 'react'
import { useReducedMotion } from 'framer-motion'
import { useTranslations } from 'next-intl'
import { PAWN_MOODS, PAWN_WIN_BANNERS, PawnFx, playPawnAnim, playPawnTrail, playPawnWin, showPawnBanner, type PawnMood, type PawnPose } from '@/components/pawns/pawn-fx'
import { useAmbianceMode } from '@/components/providers/AmbianceAttribute'

const UNITS_PER_IMAGE = 1.82
/** Le bas du socle, dans la hauteur de l'image. */
const FEET = 0.9

/**
 * Le pion qui joue sa victoire ou promène sa traînée dans la pièce. La pièce
 * est agrandie d'un bloc (`zoom`), les particules volent en pixels d'écran.
 */
export function useCornerFx(zoom: number) {
  const reduced = useReducedMotion() ?? false
  const t = useTranslations('pawns')
  const soft = useAmbianceMode().mode === 'soft'
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pawnRef = useRef<HTMLImageElement>(null)
  const visitorRef = useRef<HTMLImageElement>(null)
  const fxRef = useRef<PawnFx | null>(null)
  const stops = useRef<(() => void)[]>([])

  const halt = useCallback(() => {
    for (const stop of stops.current) stop()
    stops.current = []
  }, [])

  useEffect(() => {
    if (!canvasRef.current) return
    const fx = new PawnFx(canvasRef.current, { reducedMotion: reduced })
    fxRef.current = fx
    return () => {
      halt()
      fx.destroy()
      fxRef.current = null
    }
  }, [halt, reduced])

  /** Les pieds, lus sur le cadre de l'image : lui ne bouge jamais. */
  const measure = useCallback((img: HTMLImageElement) => {
    const stage = stageRef.current?.getBoundingClientRect()
    const box = img.parentElement?.getBoundingClientRect()
    if (!stage || !box) return null
    const unit = box.height / UNITS_PER_IMAGE
    return {
      unit,
      imgUnit: unit / zoom,
      feet: (pose: PawnPose = {}) => ({
        x: box.left - stage.left + box.width / 2 + (pose.mx ?? 0) * unit,
        y: box.top - stage.top + box.height * FEET - (pose.y ?? 0) * unit,
      }),
    }
  }, [zoom])

  const run = useCallback((img: HTMLImageElement, win: string) => {
    const fx = fxRef.current
    const at = measure(img)
    if (!fx || !at) return
    stops.current.push(playPawnWin({ fx, img, win, ...at.feet(), unit: at.unit, imgUnit: at.imgUnit }))
  }, [measure])

  /** `img` : un autre pion que le sien ; sa victoire se joue alors sans bannière. */
  const playWin = useCallback((win: string, img?: HTMLImageElement) => {
    const pawn = img ?? pawnRef.current
    if (!pawn || !stageRef.current) return
    halt()
    fxRef.current?.clear()
    run(pawn, win)
    if (!img && PAWN_WIN_BANNERS.includes(win)) {
      showPawnBanner(stageRef.current, win === 'champagne' && soft ? t('banner.champagneSoft') : t(`banner.${win}`), reduced)
    }
  }, [halt, reduced, run, soft, t])

  const playTrail = useCallback((trail: string) => {
    const fx = fxRef.current
    const img = pawnRef.current
    const at = img && measure(img)
    if (!fx || !img || !at) return
    halt()
    fx.clear()
    stops.current.push(playPawnTrail({ fx, img, trail, unit: at.unit, imgUnit: at.imgUnit, feet: at.feet }))
  }, [halt, measure])

  const mood = useCallback((img: HTMLImageElement | null, which: PawnMood) => {
    const at = img && measure(img)
    if (img && at) stops.current.push(playPawnAnim(img, PAWN_MOODS[which], at.imgUnit, reduced))
  }, [measure, reduced])

  /** Il parle : un petit saut, ou l'air penaud. */
  const playMood = useCallback((which: PawnMood, img: HTMLImageElement | null = pawnRef.current) => {
    halt()
    fxRef.current?.clear()
    mood(img, which)
  }, [halt, mood])

  /** Celui qui passe saute, et l'hôte `after` millisecondes plus tard. */
  const playDuo = useCallback((after: number) => {
    halt()
    fxRef.current?.clear()
    mood(visitorRef.current, 'saut')
    const answer = setTimeout(() => mood(pawnRef.current, 'saut'), after)
    stops.current.push(() => clearTimeout(answer))
  }, [halt, mood])

  return { stageRef, canvasRef, pawnRef, visitorRef, playWin, playTrail, playMood, playDuo }
}
