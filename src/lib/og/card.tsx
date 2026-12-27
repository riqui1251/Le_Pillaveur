import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { CSSProperties, ReactNode } from 'react'
import { BRAND_MARK_SVG } from '@/components/brand/brand-mark'
import { gamePoster } from '@/lib/moods'
import { fitTitle } from '@/lib/moods/lettering'

/**
 * Les images de partage (WhatsApp, Discord, SMS…), aux couleurs du site : le
 * store rouge, la lettre d'affiche, le personnage du jeu. Rendues par next/og,
 * qui ne lit ni les classes, ni les variables CSS, ni le woff2 : couleurs en
 * toutes lettres, police en TTF (src/fonts/affiche.ttf), dessins lus dans le
 * dépôt. Aucun appel réseau.
 */
export const OG_SIZE = { width: 1200, height: 630 }

export const OG_INK = '#1a100b'
export const OG_CREAM = '#fdeccb'
export const OG_CARTON = '#fffaf0'
export const OG_RED = '#bd2c37'
export const OG_BLUE = '#3352cc'

const uri = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`

/** Une police ou un dessin introuvable ne doit pas coûter l'aperçu : la carte se passe de lui. */
async function orNull<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read
  } catch {
    return null
  }
}

export async function ogFonts() {
  const data = await orNull(readFile(join(process.cwd(), 'src/fonts/affiche.ttf')))
  return data ? [{ name: 'Affiche', data, weight: 900 as const, style: 'normal' as const }] : undefined
}

async function gameArt(id: string, layer: 'back' | 'front') {
  const svg = await orNull(readFile(join(process.cwd(), 'src/lib/moods/art', `${id}-${layer}.svg`), 'utf8'))
  return svg && uri(svg)
}

async function homeArt(name: 'hand-back' | 'hand-front' | 'libre-back' | 'libre-front' | 'soiree-back' | 'soiree-front') {
  const svg = await orNull(readFile(join(process.cwd(), 'src/components/home/art', `${name}.svg`), 'utf8'))
  return svg && uri(svg)
}

/** Seize rayons qui partent de derrière le dessin. */
function rays(color: string, accent: string, x: number, y: number) {
  const reach = 1400
  const at = (deg: number) => `${(x + reach * Math.cos((deg * Math.PI) / 180)).toFixed(1)} ${(y + reach * Math.sin((deg * Math.PI) / 180)).toFixed(1)}`
  const wedges = Array.from({ length: 16 }, (_, i) => `M${x} ${y}L${at(i * 22.5 + 6)}L${at(i * 22.5 + 17.25)}Z`).join('')
  return uri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630"><path d="M0 0H1200V630H0Z" fill="${color}"/><path d="${wedges}" fill="${accent}"/></svg>`
  )
}

const AWNING = (() => {
  const scallop = (i: number) => `M${i * 60 - 30} -10V44a30 28 0 0 0 60 0V-10Z`
  const every = (from: number) => Array.from({ length: 11 }, (_, i) => scallop(i * 2 + from)).join('')
  return uri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="80" viewBox="0 0 1200 80"><path d="${every(0)}" fill="${OG_RED}"/><path d="${every(1)}" fill="${OG_CARTON}"/><path d="${every(0)}${every(1)}" fill="none" stroke="${OG_INK}" stroke-width="5"/></svg>`
  )
})()

/* eslint-disable @next/next/no-img-element, jsx-a11y/alt-text -- next/og dessine ces balises dans une image, il n'y a pas de page */
const fill: CSSProperties = { position: 'absolute', left: 0, top: 0 }

/** Le fond, le store, et ce qu'on pose dessus. */
export function OgFrame({ color, accent, ink, artX = 900, children }: { color: string; accent: string; ink: string; /** Centre du dessin, d'où partent les rayons. */ artX?: number; children: ReactNode }) {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', position: 'relative', background: color, color: ink, fontFamily: 'Affiche' }}>
      <img src={rays(color, accent, artX, 350)} width={1200} height={630} style={fill} />
      {children}
      <img src={AWNING} width={1200} height={80} style={fill} />
    </div>
  )
}

/** La marque, en petit, sous le store. */
export function OgBrand() {
  return (
    <div style={{ position: 'absolute', left: 60, top: 104, display: 'flex', alignItems: 'center', gap: 16, fontSize: 46, lineHeight: 1 }}>
      <img src={uri(BRAND_MARK_SVG)} width={52} height={65} />
      <div style={{ display: 'flex' }}>Le Pillaveur</div>
    </div>
  )
}

export async function OgMascot({ gameId, size = 470, x = 900, y = 352 }: { gameId: string; size?: number; x?: number; y?: number }) {
  const [back, front] = await Promise.all([gameArt(gameId, 'back'), gameArt(gameId, 'front')])
  return (
    <div style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, display: 'flex' }}>
      {back && <img src={back} width={size} height={size} style={fill} />}
      {front && <img src={front} width={size} height={size} style={fill} />}
    </div>
  )
}

/** Un titre d'affiche en capitales, aussi grand que la place le permet. */
export function OgTitle({ title, width = 560, height = 330 }: { title: string; width?: number; height?: number }) {
  const cap = (count: number) => Math.min(230, height / count / 0.96)
  const { lines, em, roofed } = fitTitle(title, { width, cap, tracking: -0.02 })
  const fontSize = Math.floor(Math.min(cap(lines.length), width / em))
  return (
    <div style={{ display: 'flex', flexDirection: 'column', fontSize, lineHeight: roofed ? 0.96 : 0.84, letterSpacing: '-0.02em' }}>
      {lines.map((line) => (
        <div key={line} style={{ display: 'flex', whiteSpace: 'nowrap' }}>
          {line.toUpperCase()}
        </div>
      ))}
    </div>
  )
}

/** Les deux cartes de l'accueil, tendues par la main gantée. */
export async function OgHand() {
  const [handBack, handFront, libreBack, libreFront, soireeBack, soireeFront] = await Promise.all([
    homeArt('hand-back'),
    homeArt('hand-front'),
    homeArt('libre-back'),
    homeArt('libre-front'),
    homeArt('soiree-back'),
    homeArt('soiree-front'),
  ])
  const card = (left: number, turn: number, figure: number, layers: (string | null)[]) => (
    <div
      style={{
        position: 'absolute',
        left,
        top: 128,
        width: 226,
        height: 318,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: OG_CARTON,
        border: `5px solid ${OG_INK}`,
        borderRadius: 24,
        transform: `rotate(${turn}deg)`,
      }}
    >
      <div style={{ display: 'flex', position: 'relative', width: figure, height: figure }}>
        {layers.map((src, i) => src && <img key={i} src={src} width={figure} height={figure} style={fill} />)}
      </div>
    </div>
  )
  return (
    <div style={{ position: 'absolute', left: 640, top: 0, width: 560, height: 630, display: 'flex' }}>
      {handBack && <img src={handBack} width={330} height={330} style={{ position: 'absolute', left: 112, top: 330 }} />}
      {card(66, -9, 208, [soireeBack, soireeFront])}
      {card(264, 9, 214, [libreBack, libreFront])}
      {handFront && <img src={handFront} width={330} height={330} style={{ position: 'absolute', left: 112, top: 330 }} />}
    </div>
  )
}
/* eslint-enable @next/next/no-img-element, jsx-a11y/alt-text */

/** Un nom composé ne se coupe pas au trait d'union : « Loup-Garou » reste entier. */
export const unbroken = (text: string) => text.replace(/(\p{L})-\u2060?(?=\p{L})/gu, '$1\u2011')

/** Les couleurs de l'affiche d'un jeu ; celles du site si on ne le connaît pas. */
export function ogColors(gameId: string | null): { color: string; accent: string; ink: string } {
  return gameId ? gamePoster(gameId) : { color: OG_RED, accent: '#cb3a45', ink: OG_CREAM }
}
