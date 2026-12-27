import { ImageResponse } from 'next/og'
import { BRAND_MARK_URI } from '@/components/brand/brand-mark'

export const size = { width: 64, height: 64 }
export const contentType = 'image/png'

/** Favicon : les deux cartes du site sur le rouge du store, généré au build. */
export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#bd2c37', borderRadius: 14 }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- next/og : une image, pas une page */}
        <img src={BRAND_MARK_URI} width={43} height={54} />
      </div>
    ),
    { ...size }
  )
}
