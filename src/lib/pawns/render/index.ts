import type { PawnLook } from '../look'
import { FINISH_COLORS, HATS, accessory, body, hat, hatDefs, isDarkFinish, own, paint, sharedDefs, socle } from './engine'
import { PAWN_SHAPES, type DrawCtx } from './shapes'

export type PawnSvgOptions = {
  /** Victoires gravées sur le socle « certifié ». */
  counter?: number
  /** Fige la finition holographique. */
  reducedMotion?: boolean
}

/* Les identifiants internes (dégradés, motifs, masques) sont préfixés par ce compteur :
   deux pions en SVG inline dans la même page ne se volent pas leurs dégradés. */
let svgCount = 0

/** SVG complet du pion (viewBox "0 -12 100 142") : socle, corps, accessoire, coiffe. */
export function pawnSvg(look: PawnLook, opts: PawnSvgOptions = {}): string {
  const u = 'pw' + (++svgCount).toString(36) + '-'
  const variant = own(PAWN_SHAPES, look.shape) ?? PAWN_SHAPES.pion
  const fid = own(FINISH_COLORS, look.finish) ? look.finish : 'ivoire'
  const rm = opts.reducedMotion === true
  const counter = Number.isFinite(opts.counter) ? Math.max(0, Math.floor(opts.counter as number)) : 0
  const A = variant.anch
  const hasHat = own(HATS, look.hat) !== undefined
  const pt = paint(fid, u, rm)
  const dark = isDarkFinish(fid)
  const ctx: DrawCtx = {
    u, hat: hasHat, fid, dc: dark ? '#F3EAD3' : '#24201A',
    F: `url(#${u}f)`, G2: `url(#${u}g2)`, M: `url(#${u}m)`, W: `url(#${u}w)`, GL: `url(#${u}gl)`,
    SK: `url(#${u}sk)`, WD: `url(#${u}wd)`, CR: `url(#${u}cr)`, MK: `url(#${u}mk)`,
  }
  const sh = variant.draw(ctx)
  const so = socle(look.base, u, counter)
  let defs = pt.defs + so.defs + sharedDefs(u)
  if (hasHat) defs += hatDefs(look.hat, u)
  if (sh.defs) defs += sh.defs
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -12 100 142"><defs>${defs}</defs>${so.svg}`
  s += body(sh, pt, u)
  if (look.acc !== 'none') s += accessory(look.acc, A, fid, u)
  if (hasHat) s += hat(look.hat, A, u)
  return s + '</svg>'
}

const URI_CACHE_MAX = 400
const uriCache = new Map<string, string>()

/** Le pion en data URI, pour un <img> ; mis en cache par look rendu (borne d'environ 400 entrées). */
export function pawnDataUri(look: PawnLook, opts: PawnSvgOptions = {}): string {
  const key = `${look.shape}|${look.finish}|${look.hat}|${look.acc}|${look.base}|${opts.counter ?? 0}|${opts.reducedMotion ? 1 : 0}`
  const hit = uriCache.get(key)
  if (hit !== undefined) return hit
  const uri = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(pawnSvg(look, opts))
  if (uriCache.size >= URI_CACHE_MAX) {
    const oldest = uriCache.keys().next().value
    if (oldest !== undefined) uriCache.delete(oldest)
  }
  uriCache.set(key, uri)
  return uri
}
