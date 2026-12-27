import rafaleFront from './art/rafale-front.svg'
import rafaleBack from './art/rafale-back.svg'
import monsieur3Front from './art/monsieur-3-front.svg'
import monsieur3Back from './art/monsieur-3-back.svg'
import pmuFront from './art/pmu-front.svg'
import pmuBack from './art/pmu-back.svg'
import petitBuveurFront from './art/petit-buveur-front.svg'
import petitBuveurBack from './art/petit-buveur-back.svg'
import toucherCouleFront from './art/toucher-coule-front.svg'
import toucherCouleBack from './art/toucher-coule-back.svg'
import menteurFront from './art/menteur-front.svg'
import imposteurFront from './art/imposteur-front.svg'
import imposteurBack from './art/imposteur-back.svg'
import quizFront from './art/quiz-front.svg'
import quizBack from './art/quiz-back.svg'
import loupGarouFront from './art/loup-garou-front.svg'
import loupGarouBack from './art/loup-garou-back.svg'
import hiLoFront from './art/hi-lo-front.svg'
import hiLoBack from './art/hi-lo-back.svg'
import purpleFront from './art/purple-front.svg'
import purpleBack from './art/purple-back.svg'
import blackjackFront from './art/blackjack-front.svg'
import blackjackBack from './art/blackjack-back.svg'
import pyramideFront from './art/pyramide-front.svg'
import pyramideBack from './art/pyramide-back.svg'
import plinkoFront from './art/plinko-front.svg'
import plinkoBack from './art/plinko-back.svg'
import game1220Front from './art/1220-front.svg'
import game1220Back from './art/1220-back.svg'
import bluffFront from './art/bluff-front.svg'
import bluffBack from './art/bluff-back.svg'
import espionFront from './art/espion-front.svg'
import tabouFront from './art/tabou-front.svg'
import tabouBack from './art/tabou-back.svg'
import crobardFront from './art/crobard-front.svg'
import crobardBack from './art/crobard-back.svg'
import sansFiltreFront from './art/sans-filtre-front.svg'
import sansFiltreBack from './art/sans-filtre-back.svg'
import motsCodesFront from './art/mots-codes-front.svg'
import motsCodesBack from './art/mots-codes-back.svg'
import dilemmesFront from './art/dilemmes-front.svg'
import petitBacFront from './art/petit-bac-front.svg'
import petitBacBack from './art/petit-bac-back.svg'
import presidentFront from './art/president-front.svg'
import presidentBack from './art/president-back.svg'
import telephoneDessineFront from './art/telephone-dessine-front.svg'
import telephoneDessineBack from './art/telephone-dessine-back.svg'
import chiffrePiegeFront from './art/chiffre-piege-front.svg'
import capOuPasCapFront from './art/cap-ou-pas-cap-front.svg'
import capOuPasCapBack from './art/cap-ou-pas-cap-back.svg'
import vueDeNezFront from './art/vue-de-nez-front.svg'
import vueDeNezBack from './art/vue-de-nez-back.svg'
import frontColleFront from './art/front-colle-front.svg'
import frontColleBack from './art/front-colle-back.svg'
import coupeDuRoiFront from './art/coupe-du-roi-front.svg'
import coupeDuRoiBack from './art/coupe-du-roi-back.svg'
import patateChaudeFront from './art/patate-chaude-front.svg'
import patateChaudeBack from './art/patate-chaude-back.svg'
import pilePoilFront from './art/pile-poil-front.svg'
import degaineFront from './art/degaine-front.svg'
import degaineBack from './art/degaine-back.svg'
import doigtDuDestinFront from './art/doigt-du-destin-front.svg'
import doigtDuDestinBack from './art/doigt-du-destin-back.svg'

export type MascotArt = { front: string; back?: string }

/**
 * Les personnages des jeux, un par jeu : `front` est la vedette, `back` ce qui
 * se passe derrière elle (deux images superposées, animées séparément).
 * Importés, et non posés dans public/ : le nom servi porte l'empreinte du
 * fichier, il se garde donc en cache pour toujours, hors ligne compris
 * (src/app/sw.js/route.ts). Un jeu sans dessin garde son icône (Mascot.tsx).
 */
export const MASCOTS: Readonly<Record<string, MascotArt>> = {
  rafale: { front: rafaleFront.src, back: rafaleBack.src },
  'monsieur-3': { front: monsieur3Front.src, back: monsieur3Back.src },
  pmu: { front: pmuFront.src, back: pmuBack.src },
  'petit-buveur': { front: petitBuveurFront.src, back: petitBuveurBack.src },
  'toucher-coule': { front: toucherCouleFront.src, back: toucherCouleBack.src },
  menteur: { front: menteurFront.src },
  imposteur: { front: imposteurFront.src, back: imposteurBack.src },
  quiz: { front: quizFront.src, back: quizBack.src },
  'loup-garou': { front: loupGarouFront.src, back: loupGarouBack.src },
  'hi-lo': { front: hiLoFront.src, back: hiLoBack.src },
  purple: { front: purpleFront.src, back: purpleBack.src },
  blackjack: { front: blackjackFront.src, back: blackjackBack.src },
  pyramide: { front: pyramideFront.src, back: pyramideBack.src },
  plinko: { front: plinkoFront.src, back: plinkoBack.src },
  1220: { front: game1220Front.src, back: game1220Back.src },
  bluff: { front: bluffFront.src, back: bluffBack.src },
  espion: { front: espionFront.src },
  tabou: { front: tabouFront.src, back: tabouBack.src },
  crobard: { front: crobardFront.src, back: crobardBack.src },
  'sans-filtre': { front: sansFiltreFront.src, back: sansFiltreBack.src },
  'mots-codes': { front: motsCodesFront.src, back: motsCodesBack.src },
  dilemmes: { front: dilemmesFront.src },
  'petit-bac': { front: petitBacFront.src, back: petitBacBack.src },
  president: { front: presidentFront.src, back: presidentBack.src },
  'telephone-dessine': { front: telephoneDessineFront.src, back: telephoneDessineBack.src },
  'chiffre-piege': { front: chiffrePiegeFront.src },
  'cap-ou-pas-cap': { front: capOuPasCapFront.src, back: capOuPasCapBack.src },
  'vue-de-nez': { front: vueDeNezFront.src, back: vueDeNezBack.src },
  'front-colle': { front: frontColleFront.src, back: frontColleBack.src },
  'coupe-du-roi': { front: coupeDuRoiFront.src, back: coupeDuRoiBack.src },
  'patate-chaude': { front: patateChaudeFront.src, back: patateChaudeBack.src },
  'pile-poil': { front: pilePoilFront.src },
  degaine: { front: degaineFront.src, back: degaineBack.src },
  'doigt-du-destin': { front: doigtDuDestinFront.src, back: doigtDuDestinBack.src },
}
