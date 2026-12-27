import { ImageResponse } from 'next/og'
import { BRAND_MARK_URI } from '@/components/brand/brand-mark'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

/** Icône iOS : le même dessin que le favicon, sans coins (iOS les arrondit). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#bd2c37' }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- next/og : une image, pas une page */}
        <img src={BRAND_MARK_URI} width={104} height={130} />
      </div>
    ),
    { ...size }
  )
}
