import sharp from 'sharp'
import { mkdirSync } from 'fs'
import { centered, square } from './brand-art.mjs'

/**
 * Icônes PWA du SITE (public/icons/icon-*.png) : même dessin que le favicon
 * et l'app Capacitor. Déclarées « any maskable » dans public/manifest.json :
 * le motif tient dans la zone sûre des masques Android (cercle de 80 %).
 * Usage : node gen-pwa-icons.mjs (depuis mobile/, sharp y est installé).
 */

const svg = square(1024, centered(1.05))

const SIZES = [72, 96, 128, 144, 152, 192, 384, 512]
const OUT = '../public/icons'
mkdirSync(OUT, { recursive: true })
for (const size of SIZES) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(`${OUT}/icon-${size}x${size}.png`)
  console.log(`icon-${size}x${size}.png ok`)
}
