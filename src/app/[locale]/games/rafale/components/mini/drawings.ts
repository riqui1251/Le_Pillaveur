/** Les accessoires des scènes. Chaque dessin tourne autour de son point d'appui (0, 0), dit au-dessus de lui. */

import { createRng } from '@/lib/petit-buveur/rng'
import type { ClubFilling } from '@/lib/rafale/mini/club'
import type { HurdleKind } from '@/lib/rafale/mini/saute'
import { between } from '@/lib/rafale/mini/kit'
import { CREAM, GOLD, INK, PAPER, RED, at, circle, flat, group, halo, inked, line, place, ring } from './svg'

const SKIN = '#f5c69a'
const SKIN_SHADE = '#d8966a'
const APPLE_RED = '#c8323c'
const APPLE_SHADE = '#841a2a'
const BRASS = '#c98f1a'

/* ── La main gantée. (0, 0) : le bout de l'index, la main dessous. ── */
const HAND =
  'M-8 38V5C-8-6 8-6 8 5V29C10 22 21 22 22 31C26 25 36 27 35 36C39 32 47 36 45 44L41 62C40 68 37 71 33 73H1C-5 67-13 59-20 50C-26 41-17 34-10 41Z'
export const hand =
  halo(HAND) +
  halo('M-3 72H37V83H-3Z', 9) +
  inked(HAND, PAPER) +
  flat('M41 40C42 52 37 64 26 71H33C38 68 40 62 41 58L45 44C45 40 43 39 41 40Z', '#d9cbb2') +
  inked('M8 29V42M22 31V43M35 36V45', 'none', 2.6) +
  inked('M9 54V61M18 55V62M27 55V61', 'none', 2.6) +
  inked('M-3 71H37C42 71 42 84 37 84H-3C-8 84-8 71-3 71Z', RED)

/* ── Rond de verre. (0, 0) : le centre du verre, vu du dessus. ── */
export const glassFromAbove =
  `<ellipse cx="5" cy="8" rx="42" ry="41" fill="#2b1206" opacity=".35"/>` +
  circle(40, CREAM) +
  circle(36, '#d5ece9', ring(3)) +
  circle(29, '#e79a2c') +
  flat('M18-23A29 29 0 1 1-26 12A33 33 0 0 0 18-23Z', '#b9691a', 'opacity=".65"') +
  `<g stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"><rect x="-19" y="-13" width="19" height="19" rx="5" fill="#fbfdf8" transform="rotate(-16 -10 -4)"/><rect x="-1" y="0" width="17" height="17" rx="5" fill="#eaf6f3" transform="rotate(22 8 8)"/></g>` +
  line('M-15-10h7M4 5h5', '#fff', 3) +
  at(
    27,
    -27,
    circle(16.5, CREAM) + circle(13.5, '#f7d23b', ring(2.6)) + circle(9.5, '#fdf0a4') + line('M0-9V9M-8-4.5 8 4.5M-8 4.5 8-4.5', '#f0b91f', 2)
  ) +
  line('M-27-14A31 31 0 0 1-9-29', '#fff', 4)

/* ── 1, 2, 3, zinc ! : le barman. (0, 0) : le milieu du comptoir. ── */
const BUST = 'M-52 2C-56-40-48-66-24-74L24-74C48-66 56-40 52 2Z'
const SKULL = 'M-29-108C-30-134-15-146 0-146S30-134 29-108C28-90 16-80 0-80S-28-90-29-108Z'
const SHIRT = '#f6efe0'
const HAIR = '#4b2a18'
const ears = inked('M-28-112C-39-118-41-96-28-98Z', SKIN, 2.8) + inked('M28-112C39-118 41-96 28-98Z', SKIN, 2.8)

export const barmanBack = (() => {
  const straps = 'M-23-72 0-34 23-72M0-34V1'
  const arm = 'M46-58C62-54 72-34 62-16L46-22C50-34 46-42 40-46Z'
  const otherArm = 'M-46-58C-62-54-70-34-60-16L-46-22C-50-34-46-42-40-46Z'
  return (
    halo(BUST) +
    halo(SKULL) +
    inked('M-11-84H11V-68H-11Z', SKIN_SHADE, 2.6) +
    inked(BUST, SHIRT) +
    flat('M30-71C47-62 53-38 50 0H36C40-26 40-50 30-71Z', '#d9cbb2') +
    line(straps, INK, 11.5) +
    line(straps, RED, 6.5) +
    `<g class="head">${ears}${inked(SKULL, SKIN)}${flat('M-29-112C-30-100-26-80 0-80S30-100 29-112C22-98 12-96 0-96S-22-98-29-112Z', HAIR)}${inked('M-29-112C-22-98-12-96 0-96S22-98 29-112', 'none', 2.6)}${line('M-13-134C-9-139-4-140 0-140', '#fff', 4, 'opacity=".8"')}</g>` +
    `<g class="arm">${halo(arm, 7)}${inked(arm, SHIRT)}${at(58, -14, inked('M-13-6C-4-14 14-10 16 2C17 13 2 16-8 12C-17 9-19-1-13-6Z', '#cfe3ea', 2.8) + line('M-6-2C0-5 8-3 10 3', '#8fb2bf', 2.4))}</g>` +
    halo(otherArm, 7) +
    inked(otherArm, SHIRT)
  )
})()

export const barmanFace = (() => {
  const sleeve = 'M44-60C66-54 78-24 66 2H44C52-16 48-34 38-44Z'
  const arm = (side: number) =>
    `<g transform="scale(${side} 1)">${halo(sleeve, 7)}${inked(sleeve, SHIRT)}${inked('M40-6C46-14 66-14 72-4C75 4 70 9 62 9H46C38 9 36 0 40-6Z', SKIN, 2.8)}${inked('M50-1V8M59-1V8', 'none', 2.2)}</g>`
  const eye = (side: number) =>
    at(12 * side, -113, `<ellipse rx="8" ry="10" fill="#fff" ${ring(2.6)}/><ellipse class="pupil" cy="3" rx="3.6" ry="5" fill="${INK}"/>`)
  return (
    halo(BUST) +
    halo(SKULL) +
    inked('M-11-84H11V-68H-11Z', SKIN_SHADE, 2.6) +
    inked(BUST, SHIRT) +
    inked('M-32 2V-44C-24-40-20-52-19-72H19C20-52 24-40 32-44V2Z', '#1f5a47') +
    flat('M32 2V-44C28-42 25-46 23-52C24-30 22-14 18 2Z', '#123c2f') +
    arm(1) +
    arm(-1) +
    `<g class="head">${ears}${inked(SKULL, SKIN)}${flat('M20-140C32-128 32-100 20-86C28-98 28-124 20-140Z', SKIN_SHADE, 'opacity=".7"')}${flat('M-29-110C-31-122-27-130-23-134C-24-124-25-118-29-110ZM29-110C31-122 27-130 23-134C24-124 25-118 29-110Z', HAIR)}` +
    eye(-1) +
    eye(1) +
    line('M-24-130-5-122M24-130 5-122', INK, 6.5) +
    inked('M-6-106C-8-97 8-97 6-106', SKIN, 2.6) +
    inked('M0-97C-9-104-24-101-34-90C-28-86-24-87-20-85C-14-82-5-84 0-90C5-84 14-82 20-85C24-87 28-86 34-90C24-101 9-104 0-97Z', HAIR, 2.6) +
    `</g>` +
    at(0, -70, inked('M0 0C-6-7-16-10-20-8V10C-16 12-6 7 0 0C6-7 16-10 20-8V10C16 12 6 7 0 0Z', RED, 2.6) + circle(4.5, RED, ring(2.4)))
  )
})()

const BOTTLES = ['#2f7d58', '#b5542f', '#c9972f', '#6d4aa0', '#2d6f8f', '#8e2b3a', '#4e8a3c', '#d07a3c']
/** (0, 0) : le milieu de sa base. */
function shelfBottle(color: string, tall: number, wide: number): string {
  const half = wide / 2
  const neck = wide * 0.2
  const y = (part: number) => (-tall * part).toFixed(1)
  const glass = `M${-half} 0V${y(0.55)}C${-half} ${y(0.72)} ${-neck} ${y(0.72)} ${-neck} ${y(0.82)}V${-tall}H${neck}V${y(0.82)}C${neck} ${y(0.72)} ${half} ${y(0.72)} ${half} ${y(0.55)}V0Z`
  return `<g opacity=".9">${inked(glass, color, 2)}<rect x="${-half + 1}" y="${y(0.42)}" width="${wide - 2}" height="${tall * 0.24}" fill="${CREAM}" opacity=".75"/></g>`
}
/** Une étagère garnie, bien plus large que la scène : elle court jusqu'au bord des grands écrans. (0, 0) : le bord haut de la planche. */
export function shelf(seed: number, right = 1120): string {
  const left = -440
  const rng = createRng(seed)
  let bottles = ''
  for (let x = left + 14; x < right - 8; x += between(rng, 21, 30)) {
    bottles += at(Math.round(x), 0, shelfBottle(rng.pick(BOTTLES), Math.round(between(rng, 38, 60)), Math.round(between(rng, 14, 20))))
  }
  return `${bottles}<rect x="${left}" y="0" width="${right - left}" height="9" fill="#7d4526" ${ring(2.4)}/>`
}

/** La sonnette du comptoir. (0, 0) : sa base. */
export const counterBell =
  inked('M-13-4C-13-19 13-19 13-4Z', GOLD, 2.6) +
  inked('M-16-4H16V1H-16Z', BRASS, 2.4) +
  `<circle cy="-18" r="3" fill="${GOLD}" ${ring(2.2)}/>` +
  line('M-7-9C-6-12-4-13-1-14', '#fff3c4', 2.4)

/* ── La photo : le souffle d'un dormeur, trois Z. (0, 0) : là où il part. ── */
export const snore = `<g>${inked('M-6-7H6L-6 7H6', 'none', 10)}${line('M-6-7H6L-6 7H6', PAPER, 4.5)}</g>`.repeat(3)

/* ── Toc toc. (0, 0) : le milieu du seuil de la porte. ── */
export const door = (() => {
  const planks = [-66, -33, 0, 33, 66]
  const strap = (y: number) =>
    inked(`M-96 ${y - 11}H54C64 ${y - 11} 70 ${y - 5} 70 ${y}S64 ${y + 11} 54 ${y + 11}H-96Z`, '#5f5a63', 2.8) +
    [-80, -48, -16, 16, 48].map((x) => `<circle cx="${x}" cy="${y}" r="3.8" fill="#a39da8" ${ring(2)}/>`).join('')
  const knocker = 'M0-122A21 21 0 1 1-.1-122'
  return (
    inked('M-112 0V-300C-112-352-60-372 0-372S112-352 112-300V0Z', '#4d2a1c', 3.4) +
    `<g class="leaf">` +
    inked('M-96 0V-296C-96-338-50-354 0-354S96-338 96-296V0Z', '#a4412f') +
    flat('M62-342C86-332 96-318 96-296V0H66V-300C66-318 66-330 62-342Z', '#7a2a20', 'opacity=".75"') +
    planks.map((x) => line(`M${x} 0V${(-351 + Math.abs(x) * 0.13).toFixed(1)}`, '#74261c', 3)).join('') +
    strap(-262) +
    strap(-46) +
    // Le judas : une fente, des yeux derrière, un volet.
    `<rect x="-52" y="-212" width="104" height="42" rx="9" fill="${INK}"/>` +
    [-1, 1]
      .map((side) => at(19 * side, -191, `<ellipse rx="13" ry="13.5" fill="#fff"/><ellipse class="pupil" cy="2" rx="5" ry="6.5" fill="${INK}"/>`))
      .join('') +
    `<g class="brows">${line('M-36-206-8-196M36-206 8-196', HAIR, 8)}</g>` +
    `<rect class="shutter" x="-52" y="-212" width="104" height="42" rx="7" fill="#837d88" ${ring(2.8)}/>` +
    `<rect x="-58" y="-218" width="116" height="54" rx="12" fill="none" ${ring(13)}/><rect x="-58" y="-218" width="116" height="54" rx="12" fill="none" stroke="#5f5a63" stroke-width="8"/>` +
    at(0, -128, circle(13, GOLD, ring(3)) + line('M-6-5C-4-8-1-9 2-9', '#fff3c4', 3)) +
    `<g class="knocker">${line(knocker, INK, 12)}${line(knocker, GOLD, 6.5)}</g>` +
    `</g>`
  )
})()
/** Ce qu'on voit derrière, une fois ouverte. */
export const lightBehindDoor = flat('M-96 0V-296C-96-338-50-354 0-354S96-338 96-296V0Z', '#ffd36b') + flat('M-60 0V-250C-60-300 60-300 60-250V0Z', '#fff0bd')

/** La lanterne. (0, 0) : son attache au mur. */
export const lantern =
  `<circle cy="38" r="62" fill="${GOLD}" opacity=".13"/><circle cy="38" r="38" fill="${GOLD}" opacity=".2"/>` +
  inked('M-3-10H3V8H-3Z', '#5f5a63', 2.6) +
  inked('M-16 12H16L11 4H-11Z', '#5f5a63', 2.6) +
  inked('M-14 12H14L18 54H-18Z', '#ffe08a', 2.8) +
  flat('M4 14H13L16 52H8Z', '#f3b62f') +
  inked('M-20 54H20L14 63H-14Z', '#5f5a63', 2.6) +
  line('M-7 20-9 44', '#fffbe6', 4)

/* ── Glissade : le sous-bock visé. (0, 0) : son centre. ── */
export const coaster =
  `<ellipse cx="3" cy="6" rx="49" ry="48" fill="#2b1206" opacity=".3"/>` +
  circle(47, CREAM, ring(3)) +
  circle(33, 'none', `stroke="${RED}" stroke-width="8"`) +
  circle(13, RED) +
  circle(5, CREAM) +
  circle(43, 'none', 'stroke="#d8b67c" stroke-width="1.6" stroke-dasharray="3 5"')
/** Un plot de laiton où s'accroche l'élastique. (0, 0) : son centre. */
export const peg =
  `<ellipse cx="2" cy="4" rx="12" ry="11" fill="#2b1206" opacity=".35"/>` + circle(10, GOLD, ring(3)) + circle(4, BRASS) + line('M-5-3C-4-5-2-6 0-6', '#fff3c4', 2.6)

/* ── Club sandwich : une tranche de cette largeur. (0, 0) : le milieu de son bord bas. ── */
export const SLICE_THICK: Readonly<Record<ClubFilling, number>> = { bread: 21, ham: 12, salad: 15, cheese: 11, tomato: 14 }
export function slice(kind: ClubFilling, width: number, seed = 0): string {
  const thick = SLICE_THICK[kind]
  const left = -width / 2
  const right = width / 2
  const waves = (amp: number, pace: number, way: 1 | -1) => {
    const n = Math.max(1, Math.round(width / pace))
    const step = (width / n) * way
    return Array.from({ length: n }, (_, i) => `q${step / 2} ${i % 2 ? amp : -amp} ${step} 0`).join('')
  }
  const body = (d: string, color: string) => halo(d, 8) + inked(d, color, 2.8)
  if (kind === 'bread') {
    const r = Math.min(9, width / 2)
    const crumbs = Array.from(
      { length: Math.floor(width / 24) },
      (_, i) => `<circle cx="${left + 15 + i * 24 + ((i * 7 + seed) % 5)}" cy="${-thick / 2 + ((i * 5) % 7) - 1}" r="1.7" fill="#d99f55"/>`
    ).join('')
    return (
      body(
        `M${left} ${-r}V${-thick + r}Q${left} ${-thick} ${left + r} ${-thick}H${right - r}Q${right} ${-thick} ${right} ${-thick + r}V${-r}Q${right} 0 ${right - r} 0H${left + r}Q${left} 0 ${left} ${-r}Z`,
        '#c98440'
      ) + (width > 14 ? `<rect x="${left + 4.5}" y="${-thick + 4.5}" width="${width - 9}" height="${thick - 9}" rx="4" fill="#f7dca4"/>${crumbs}` : '')
    )
  }
  if (kind === 'salad') {
    return (
      body(`M${left} ${-thick + 5}${waves(5, 17, 1)}V-5${waves(-6, 15, -1)}Z`, '#7db343') +
      (width > 20 ? line(`M${left + 8} ${-thick / 2}H${right - 8}`, '#b7d977', 2.4, 'stroke-dasharray="9 8"') : '')
    )
  }
  if (kind === 'cheese') {
    const corner = width > 46 ? `H${left + width * 0.62}L${left + width * 0.5} 11L${left + width * 0.38} -1` : ''
    const holes = [0.16, 0.8].map((part, i) => `<ellipse cx="${left + width * part}" cy="${-thick / 2 - (i ? 0 : 0.5)}" rx="4.5" ry="2.7" fill="#dd9417"/>`)
    return body(`M${left} ${-thick}H${right}V-1${corner}H${left}Z`, '#fcc33a') + (width > 40 ? holes.join('') : '')
  }
  if (kind === 'tomato') {
    const r = Math.min(7, width / 2)
    const pips = Array.from(
      { length: Math.max(0, Math.floor((width - 8) / 19)) },
      (_, i) => `<ellipse cx="${left + 14 + i * 19}" cy="${-thick / 2}" rx="5.5" ry="3.3" fill="#f58a62"/>`
    )
    return (
      body(
        `M${left} ${-r}Q${left} ${-thick} ${left + r} ${-thick}H${right - r}Q${right} ${-thick} ${right} ${-r}Q${right} 0 ${right - r} 0H${left + r}Q${left} 0 ${left} ${-r}Z`,
        '#d9382f'
      ) + pips.join('')
    )
  }
  return (
    body(
      `M${left} ${-thick + 3}Q${left} ${-thick} ${left + 3} ${-thick}H${right - 3}Q${right} ${-thick} ${right} ${-thick + 3}V-3${waves(-5, 21, -1)}Z`,
      '#f08d92'
    ) + (width > 14 ? line(`M${left + 6} ${-thick + 4.5}H${right - 6}`, '#ffd9d2', 3) : '')
  )
}
export const plate =
  `<ellipse cy="9" rx="118" ry="20" fill="#2b1206" opacity=".3"/>` +
  inked('M-112 0C-112 12-62 21 0 21S112 12 112 0C112-12 62-19 0-19S-112-12-112 0Z', PAPER) +
  `<ellipse cy="-2" rx="84" ry="11.5" fill="#e8dcc2"/>`
/** Le pique et son olive. (0, 0) : la pointe. */
export const skewer =
  line('M0 0V-46', INK, 7) +
  line('M0 0V-46', '#e6b56a', 3) +
  inked('M-11-52A11 10 0 1 1 11-52A11 10 0 1 1-11-52Z', '#8da63a', 2.8) +
  `<circle cx="4" cy="-53" r="3.6" fill="${RED}"/>` +
  line('M-6-55C-5-58-3-59-1-59', '#d9e59a', 2.4)

/* ── Trois gobelets. (0, 0) : le milieu du bord posé sur la table. ── */
const CUP = 'M-29-98Q-29-104-23-104H23Q29-104 29-98L42-9Q43 0 34 0H-34Q-43 0-42-9Z'
export const cup =
  halo(CUP, 9) +
  inked(CUP, APPLE_RED, 3.2) +
  flat('M9-102.5H23Q27.5-102.5 27.5-98L40.5-9Q41-1.5 34-1.5H20C24-30 20-70 9-102.5Z', APPLE_SHADE, 'opacity=".7"') +
  inked('M-35-58H35L39-31H-39Z', CREAM, 2.8) +
  flat('M15-56.5H34L37.5-32.5H20Z', '#dcc698') +
  at(0, -44, flat('M0-9 2.6-3 9-2.6 4 1.6 5.7 8 0 4.4-5.7 8-4 1.6-9-2.6-2.6-3Z', RED)) +
  line('M-20-92-24-66', '#ff9d96', 5) +
  inked('M-41-10H41', 'none', 2.6)

/* ── Cacahuètes. (0, 0) : le centre de chaque chose, ou le milieu du bord du bol. ── */
const NUT = 'M-20-3C-21-13-9-15-3-10C1-7 4-9 8-11C16-14 23-6 21 2C19 11 9 12 4 8C0 5-4 7-8 9C-15 12-20 5-20-3Z'
export const nut =
  halo(NUT, 7.5) +
  inked(NUT, '#e0a55a', 2.8) +
  flat('M21 2C19 11 9 12 4 8C10 8 16 4 18-6C21-4 21.5-1 21 2Z', '#a9672c', 'opacity=".75"') +
  line('M-14-6-10 5M-7-9-3 5M10-7 7 5M16-5 14 4', '#a9672c', 2) +
  line('M-14-9C-12-11-10-11-8-11', '#ffdfa6', 2.6)
const CUBE = 'M-15-9-1-17Q0-17.5 1-17L15-9Q16-8 16-7V8Q16 9.5 15 10L1 18Q0 18.5-1 18L-15 10Q-16 9.5-16 8V-7Q-16-8-15-9Z'
export const iceCube =
  halo(CUBE, 7.5) +
  inked(CUBE, '#a9dcea', 2.8) +
  flat('M-14-8 0-16 14-8 0 0Z', '#eefbff') +
  flat('M1 1 15-7V8L1 16.5Z', '#6db3cd') +
  inked('M-15-8 0 .5 15-8M0 .5V18', 'none', 2.2) +
  line('M-11-2V5', '#fff', 3)
const BOWL = 'M-50 0H50C50 27 33 44 14 47H-14C-33 44-50 27-50 0Z'
export const bowl =
  halo(BOWL, 9) +
  inked(BOWL, APPLE_RED, 3.2) +
  flat('M50 0C50 27 33 44 14 47H-2C22 40 34 24 36 0Z', APPLE_SHADE, 'opacity=".7"') +
  line('M-46 12-36 21-26 12-16 21-6 12 4 21 14 12 24 21 34 12 44 20', CREAM, 4.5) +
  inked('M-54-6H54V5H-54Z', CREAM, 2.8)

/* ── Saute-bouchon. (0, 0) : le point qui touche le comptoir ; `.rolls` tourne autour de son centre. ── */
const CORK = 'M-15-9C-21-11-21 11-15 9L-4 7H14C17 7 17-7 14-7H-4Z'
const LIME = 'M-20 0A20 20 0 1 1 20 0A20 20 0 1 1-20 0Z'
const LYING = 'M-44-3V-25Q-44-29-40-29H8C20-29 22-21 32-21H42Q45-21 45-18V-10Q45-7 42-7H32C22-7 20 1 8 1H-40Q-44 1-44-3Z'
const CHIP_SHIFTS = [0, 2.5, -2, 1]
export const hurdles: Readonly<Record<HurdleKind, string>> = {
  cork: at(
    0,
    -13,
    `<g class="rolls">${halo(CORK, 8)}${inked(CORK, '#d9a566', 2.8)}${flat('M-4 1H14C16.5 1 16.5 6 14 6H-4L-15 8C-18 8.5-19 4-18.5 1Z', '#a86c34', 'opacity=".7"')}<circle cx="4" cy="-3" r="1.5" fill="#8f5429"/><circle cx="10" cy="1" r="1.4" fill="#8f5429"/><circle cx="-11" cy="-3" r="1.6" fill="#8f5429"/></g>`
  ),
  lime: at(
    0,
    -20,
    `<g class="rolls">${halo(LIME, 8)}${inked(LIME, '#7cb342')}${circle(14.5, '#e9f5b8')}${line('M0-13V13M-11.3-6.5 11.3 6.5M-11.3 6.5 11.3-6.5', '#9ccc4f', 2.6)}</g>`
  ),
  chips:
    CHIP_SHIFTS.map((x, i) => halo(`M${x - 17} ${-13 * i}V${-13 * i - 13}H${x + 17}V${-13 * i}Z`, 8)).join('') +
    CHIP_SHIFTS.map((x, i) => {
      const y = -13 * i
      return inked(
        `M${x - 17} ${y - 3}Q${x - 17} ${y} ${x - 14} ${y}H${x + 14}Q${x + 17} ${y} ${x + 17} ${y - 3}V${y - 10}Q${x + 17} ${y - 13} ${x + 14} ${y - 13}H${x - 14}Q${x - 17} ${y - 13} ${x - 17} ${y - 10}Z`,
        i % 2 ? CREAM : RED,
        2.6
      )
    }).join(''),
  bottle:
    halo(LYING, 8) +
    inked(LYING, '#2f9e5b', 3) +
    flat('M-43-6H10C22-6 24-12 34-12H43V-9Q43-8 42-8H32C22-8 20 0 8 0H-40Q-43 0-43-3Z', '#18643a', 'opacity=".8"') +
    inked('M-30-27.5H-4V-.5H-30Z', CREAM, 2.4) +
    line('M-23-18H-11M-23-11H-14', RED, 3) +
    inked('M37-22H45V-6H37Z', GOLD, 2.4) +
    line('M2-24H8', '#a8e6c1', 3.4),
}

/* ── Tiens debout : le tabouret. (0, 0) : le sol, sous son axe ; l'assise est à -160. ── */
export const stool = (() => {
  const leg = (top: number, foot: number) =>
    line(`M${top}-132 ${foot} 0`, INK, 12.5) +
    line(`M${top}-132 ${foot} 0`, '#b06c36', 7) +
    line(`M${top + (top < 0 ? 1 : -1.5)}-126 ${foot + (foot < 0 ? 1.5 : -1.5)}-8`, '#d99a5b', 2)
  return (
    line('M-24-132-44 0M24-132 44 0', CREAM, 19) +
    leg(-10, -15) +
    leg(10, 15) +
    line('M-36-52H36', INK, 11) +
    line('M-36-52H36', GOLD, 6) +
    leg(-24, -44) +
    leg(24, 44) +
    halo('M-50-146Q-50-160-36-160H36Q50-160 50-146Q50-130 36-130H-36Q-50-130-50-146Z', 9) +
    inked('M-46-142H46V-136Q46-128 36-128H-36Q-46-128-46-136Z', GOLD) +
    inked('M-50-146Q-50-160-36-160H36Q50-160 50-146Q50-138 40-138H-40Q-50-138-50-146Z', APPLE_RED) +
    flat('M18-158H36Q48-158 48-146Q48-140 40-140H24C34-144 30-154 18-158Z', APPLE_SHADE, 'opacity=".7"') +
    line('M-36-152C-32-154-24-155-16-155', '#ff9d96', 4)
  )
})()

/* ── Au trait : la tireuse. (0, 0) : le milieu du plateau ; le bec est à -196. ── */
export const beerTap =
  inked('M-24 0V-214H24V0Z', BRASS, 3.2) +
  flat('M-20-2V-212H-6V-2Z', '#f6c64a') +
  flat('M10-2V-212H21V-2Z', '#8f5f0c') +
  line('M-13-206V-8', '#fff3c4', 4) +
  inked('M-60-250Q-60-262-46-262H46Q60-262 60-250V-232Q60-220 46-220H-46Q-60-220-60-232Z', BRASS, 3.2) +
  flat('M-57-250Q-57-259-46-259H46Q57-259 57-250V-246H-57Z', '#ffe08a') +
  flat('M-57-231H57Q57-223 46-223H-46Q-57-223-57-231Z', '#8f5f0c') +
  inked('M-11-222H11L8-196H-8Z', BRASS, 3) +
  flat('M-7-220H0L-1-198H-5Z', '#ffe08a')
/** Le levier. (0, 0) : son axe ; le pion se tient sur son socle, à -26. */
export const tapLever =
  inked('M-6 0V-18H6V0Z', '#8f5f0c', 2.8) + inked('M-24-26H24Q28-26 28-22T24-16H-24Q-28-16-28-20T-24-26Z', BRASS, 3) + circle(8, GOLD, ring(3))

/* Le verre : 78 de large en bas, 100 en haut. (0, 0) : le milieu de sa base. */
const PINT = 'M-46 6L-57-156H57L46 6Z'
export const PINT_TALL = 150
export const pintHalfWidth = (level: number) => 39 + 11 * level
export const pintBack = `<clipPath id="rfm-pint"><path d="${PINT}"/></clipPath>${halo(PINT, 9)}${flat(PINT, '#cfe6df', 'opacity=".5"')}`
export const pintFront =
  inked(PINT, 'none', 3.4) +
  inked('M-40-1H40L41 6H-41Z', '#e4f3ee', 2.6) +
  line('M-44-140-38-40', '#fff', 6, 'opacity=".75"') +
  line('M-36.5-28-36-16', '#fff', 6, 'opacity=".75"')
/** Ce que contient le verre jusqu'à cette hauteur (0 à 1), et l'épaisseur de sa mousse. */
export function pintFilled(level: number, foam: number): string {
  if (level <= 0.004) return ''
  const top = -level * PINT_TALL
  const wide = pintHalfWidth(level)
  const foamTop = top - foam
  const foamWide = pintHalfWidth(Math.min(1.04, level + foam / PINT_TALL))
  const bubbles = Array.from(
    { length: 5 },
    (_, i) =>
      `<circle cx="${-foamWide + 7 + (i * (2 * foamWide - 14)) / 4}" cy="${foamTop + 3 - (i % 2) * 2.5}" r="${8.5 + (i % 2) * 2}" fill="${PAPER}"/>`
  )
  return (
    flat(`M-39 0L${-wide} ${top}H${wide}L39 0Z`, '#f0a52c') +
    flat(`M${wide * 0.45} ${top}H${wide}L39 0H22Z`, '#c97a17', 'opacity=".7"') +
    (foam > 1
      ? `<g clip-path="url(#rfm-pint)">${flat(`M${-wide} ${top + 2}L${-foamWide} ${foamTop}H${foamWide}L${wide} ${top + 2}Z`, PAPER)}</g>${bubbles.join('')}`
      : '')
  )
}

/* ── Petits signes communs ── */
/** Une bulle de texte. (0, 0) : la pointe, en bas ; `aside` : le corps part vers la droite. */
export function bubble(text: string, width: number, { color = PAPER, aside = false }: { color?: string; aside?: boolean } = {}): string {
  const left = aside ? -16 : -width / 2
  const right = left + width
  const d = `M-6 -9H${left + 10}Q${left} -9 ${left} -19V-31Q${left} -41 ${left + 10} -41H${right - 10}Q${right} -41 ${right} -31V-19Q${right} -9 ${right - 10} -9H7L${aside ? -9 : 0} 2Z`
  return `${inked(d, color, 2.8)}<text x="${(left + right) / 2}" y="-18.5" text-anchor="middle" class="rfm-bubble" fill="${INK}">${text}</text>`
}
export const tick = circle(13, '#2f9e5b', ring(2.8)) + line('M-6 0-1.5 5 6.5-5', '#fff', 4)
export const cross = circle(13, RED, ring(2.8)) + line('M-5-5 5 5M5-5-5 5', '#fff', 4)

const PIP_STEP = 35
/** Une pastille par essai, à remplir d'une coche ou d'une croix. (x, y) : le milieu de la rangée. */
export function pips(parent: Element, count: number, x: number, y: number): (i: number, good: boolean) => void {
  const wide = count * PIP_STEP + 13
  const row = group(parent, `<rect x="${-wide / 2}" y="-20" width="${wide}" height="40" rx="20" fill="${PAPER}" ${ring(3)}/>`)
  place(row, x, y)
  const dots = Array.from({ length: count }, (_, i) => {
    const dot = group(row, circle(12, '#efe3c8', ring(2.6)))
    place(dot, (i - (count - 1) / 2) * PIP_STEP, 0)
    return dot
  })
  return (i, good) => {
    dots[i].innerHTML = good ? tick : cross
  }
}
