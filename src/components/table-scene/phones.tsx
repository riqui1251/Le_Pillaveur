/**
 * Les deux téléphones de la table, posés à plat : le grand qu'on partage, le
 * petit que chacun a devant lui. Tracés en perspective à partir du vrai fond du
 * site (les six couleurs des envies).
 */

const drawing = { 'aria-hidden': true, focusable: false } as const

/** Un seul appareil au milieu. */
export function SharedPhone({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 368 167.4" {...drawing} className={className}>
      <path d="M7 120.5L7.8 116.1L34.9 24.2L36.2 21.1L38.1 18.2L40.6 15.4L43.6 13L47.1 10.9L50.9 9.2L54.8 8L58.9 7.3L63 7L305 7L309.1 7.3L313.2 8L317.2 9.2L320.9 10.9L324.4 13L327.4 15.4L329.9 18.2L331.9 21.1L333.1 24.2L360.2 116.1L361 120.5L361 138.2L361 142.6L360.1 146.8L358.2 150.6L355.6 154L352.1 156.7L348 158.7L343.4 160L338.4 160.4L29.6 160.4L24.6 160L20 158.7L15.9 156.7L12.5 154L9.8 150.6L8 146.8L7 142.6L7 138.2Z" fill="#0d0705" stroke="#fdeccb" strokeWidth="10" strokeLinejoin="round" paintOrder="stroke" />
      <path d="M338.4 142L343.4 141.6L348 140.4L352.1 138.4L355.6 135.8L358.2 132.5L360 128.8L361 124.7L361 120.5L360.2 116.1L333.1 24.2L331.9 21.1L329.9 18.2L327.4 15.4L324.4 13L320.9 10.9L317.2 9.2L313.2 8L309.1 7.3L305 7L63 7L58.9 7.3L54.8 8L50.9 9.2L47.1 10.9L43.6 13L40.6 15.4L38.1 18.2L36.2 21.1L34.9 24.2L7.8 116.1L7 120.5L7 124.7L8 128.8L9.8 132.5L12.5 135.8L15.9 138.4L20 140.4L24.6 141.6L29.6 142Z" fill="#1a100b" />
      <path d="M26.7 151.2L341.3 151.2" stroke="#6b5140" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <path d="M279.6 151.6L316.3 151.6" stroke="#c99a5b" strokeWidth="4.5" strokeLinecap="round" fill="none" />
      <path d="M70.3 132.9L92.5 12.8L61.6 12.8L58.9 12.9L56.2 13.4L53.5 14.3L51 15.4L48.8 16.8L46.8 18.4L45.1 20.2L43.9 22.2L43.1 24.2L17.5 116.1L17 119L17.1 121.8L17.8 124.4L19 126.8L20.7 128.9L23 130.6L25.7 131.8L28.7 132.6L31.9 132.9Z" fill="#bd2c37" />
      <path d="M69.6 132.9L127.3 132.9L138.4 12.8L91.9 12.8Z" fill="#3352cc" />
      <path d="M126.6 132.9L184.4 132.9L184.3 12.8L137.8 12.8Z" fill="#17694a" />
      <path d="M183.6 132.9L241.4 132.9L230.2 12.8L183.7 12.8Z" fill="#fcbb28" />
      <path d="M240.7 132.9L298.5 132.9L276.1 12.8L229.6 12.8Z" fill="#f2752f" />
      <path d="M297.7 132.9L336.1 132.9L339.4 132.6L342.4 131.8L345 130.6L347.3 128.9L349 126.8L350.3 124.4L350.9 121.8L351 119L350.5 116.1L324.9 24.2L324.1 22.2L322.9 20.2L321.3 18.4L319.3 16.8L317 15.4L314.5 14.3L311.9 13.4L309.2 12.9L306.5 12.8L275.6 12.8Z" fill="#6a39ad" />
      <path d="M106.9 12.8L33.4 132.9L81.3 132.9L145.4 12.8Z" fill="#fff6e2" fillOpacity=".2" />
    </svg>
  )
}

/** Celui de chacun. */
export function OwnPhone({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 103.2 79.7" {...drawing} className={className}>
      <path d="M6 54.7L6 53.3L13.9 11.3L14.3 10.4L15.1 9.5L16.2 8.6L17.7 7.9L19.5 7.2L21.5 6.7L23.7 6.3L25.9 6.1L28.3 6L74.9 6L77.2 6.1L79.5 6.3L81.7 6.7L83.7 7.2L85.5 7.9L86.9 8.6L88.1 9.5L88.9 10.4L89.3 11.3L97.2 53.3L97.2 54.7L97.2 66.5L96.7 67.9L95.7 69.3L94.2 70.5L92.3 71.6L90 72.5L87.4 73.2L84.6 73.6L81.6 73.7L21.6 73.7L18.6 73.6L15.8 73.2L13.2 72.5L10.9 71.6L9 70.5L7.5 69.3L6.5 67.9L6 66.5Z" fill="#0d0705" stroke="#fdeccb" strokeWidth="8" strokeLinejoin="round" paintOrder="stroke" />
      <path d="M81.6 61.6L84.6 61.4L87.4 61L90 60.4L92.3 59.6L94.2 58.5L95.7 57.3L96.7 56L97.2 54.7L97.2 53.3L89.3 11.3L88.9 10.4L88.1 9.5L86.9 8.6L85.5 7.9L83.7 7.2L81.7 6.7L79.5 6.3L77.3 6.1L74.9 6L28.3 6L25.9 6.1L23.7 6.3L21.5 6.7L19.5 7.2L17.7 7.9L16.2 8.6L15.1 9.5L14.3 10.4L13.9 11.3L6 53.3L6 54.7L6.5 56L7.5 57.3L9 58.5L10.9 59.6L13.2 60.4L15.8 61L18.6 61.4L21.6 61.6Z" fill="#1a100b" />
      <path d="M19.9 67.6L83.3 67.6" stroke="#6b5140" strokeWidth="2" strokeLinecap="round" fill="none" />
      <path d="M76.1 67.9L85.5 67.9" stroke="#c99a5b" strokeWidth="3.6" strokeLinecap="round" fill="none" />
      <path d="M84.7 15L84.1 11.3L83.9 10.7L83.4 10.2L82.7 9.6L81.8 9.2L80.7 8.7L79.4 8.4L78.1 8.2L76.6 8L75.2 8L28 8L26.6 8L25.1 8.2L23.8 8.4L22.5 8.7L21.4 9.2L20.5 9.6L19.8 10.2L19.3 10.7L19.1 11.3L18.5 15Z" fill="#bd2c37" />
      <path d="M85.9 22.4L84.7 14.8L18.5 14.8L17.3 22.4Z" fill="#3352cc" />
      <path d="M87.2 30.4L85.9 22.2L17.3 22.2L15.9 30.4Z" fill="#17694a" />
      <path d="M88.6 39L87.2 30.2L16 30.2L14.5 39Z" fill="#fcbb28" />
      <path d="M90.2 48.4L88.6 38.8L14.6 38.8L13 48.4Z" fill="#f2752f" />
      <path d="M81.2 58.4L83 58.3L84.8 58.1L86.4 57.7L87.8 57.2L89 56.5L90 55.8L90.6 55L90.9 54.1L91 53.3L90.1 48.1L13.1 48.1L12.2 53.3L12.2 54.1L12.6 55L13.2 55.8L14.2 56.5L15.4 57.2L16.8 57.7L18.4 58.1L20.1 58.3L22 58.4Z" fill="#6a39ad" />
      <path d="M33.7 8L16.2 58.4L27.5 58.4L42.6 8Z" fill="#fff6e2" fillOpacity=".2" />
    </svg>
  )
}
