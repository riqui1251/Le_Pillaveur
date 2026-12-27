import { ImageResponse } from 'next/og'
import { OG_SIZE, OgFrame, OgHand, OgTitle, ogColors, ogFonts } from '@/lib/og/card'

export const size = OG_SIZE
export const contentType = 'image/png'
export const alt = 'Le Pillaveur — lepillaveur.fr'

/**
 * Image de partage par DÉFAUT, générée au build.
 *
 * Ce fichier n'a AUCUNE locale (il vit hors de app/[locale]) : il ne doit donc
 * porter que du texte neutre — l'ancienne accroche française s'affichait aussi
 * aux visiteurs anglais, espagnols et italiens. La phrase traduite, les cartes
 * par jeu et les cartes d'invitation sont générées à la volée par
 * /api/og?type=site|game|invite&locale=…
 */
export default async function OpengraphImage() {
  return new ImageResponse(
    (
      <OgFrame {...ogColors(null)} artX={900}>
        {await OgHand()}
        <div style={{ position: 'absolute', left: 60, top: 80, bottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 34 }}>
          <OgTitle title="Le Pillaveur" />
          <div style={{ display: 'flex', fontSize: 46, lineHeight: 1 }}>lepillaveur.fr</div>
        </div>
      </OgFrame>
    ),
    { ...size, fonts: await ogFonts() }
  )
}
