import sharp from 'sharp'
import { mkdirSync } from 'fs'
import { CARDS_MONO, centered, square } from './brand-art.mjs'

/**
 * Génère les sources d'icônes/splash (1024/2732) à partir du MÊME dessin que
 * le favicon du site (src/app/icon.tsx) : les deux cartes sur le rouge du store.
 * Ensuite : `npx @capacitor/assets generate --android`.
 *
 * Écrit aussi la couche monochrome des icônes à thème (Android 13+) directement
 * dans android/app/src/main/res : @capacitor/assets ne la connaît pas. Elle est
 * branchée par mipmap-anydpi-v33/, que l'outil ne réécrit pas.
 */

// Couches adaptatives : le XML (mipmap-anydpi-v26/v33) ajoute déjà un inset de 16,7 %,
// la couche remplit donc exactement la zone visible (72dp). À cette échelle, le coin le
// plus éloigné du dessin reste dans la zone sûre (cercle de 66dp).
const SCALE = 1.15

const svgs = {
  // Icône pleine (stores / secours).
  'icon-only': square(1024, centered(SCALE)),
  // Adaptive : premier plan (cartes seules) sur fond transparent.
  'icon-foreground': square(1024, centered(SCALE), null),
  // Adaptive : arrière-plan rouge seul.
  'icon-background': square(1024, ''),
  // Adaptive : couche monochrome (icônes à thème), même cadrage que le premier plan.
  'icon-monochrome': square(1024, centered(SCALE, CARDS_MONO), null),
}

mkdirSync('assets', { recursive: true })
for (const [name, svg] of Object.entries(svgs)) {
  await sharp(Buffer.from(svg)).resize(1024, 1024).png().toFile(`assets/${name}.png`)
  console.log(name, 'ok')
}
const splash = Buffer.from(square(2732, centered(0.46)))
await sharp(splash).resize(2732, 2732).png().toFile('assets/splash.png')
await sharp(splash).resize(2732, 2732).png().toFile('assets/splash-dark.png')
console.log('splash ok')

// Monochrome par densité, à la taille de la zone visible (72dp) où l'inset la place :
// affichée sans agrandissement, donc nette.
const DENSITES = { ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
for (const [densite, facteur] of Object.entries(DENSITES)) {
  const cote = Math.round(72 * facteur)
  const dossier = `android/app/src/main/res/mipmap-${densite}`
  mkdirSync(dossier, { recursive: true })
  await sharp(Buffer.from(svgs['icon-monochrome'])).resize(cote, cote).png().toFile(`${dossier}/ic_launcher_monochrome.png`)
}
console.log('monochrome ok')
