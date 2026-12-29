import type { SpeechBox } from '@/lib/corner/speech'

/** Une réplique en l'air, sa pointe vers celui qui parle. Muette pour un lecteur d'écran : c'est à qui la pose de la dire. */
export function SpeechBubble({ box, delay = 0 }: { box: SpeechBox; delay?: number }) {
  const { padding } = box
  return (
    <span aria-hidden className="pointer-events-none absolute z-10 block" style={{ left: box.left, top: box.bottom, width: box.width }}>
      <span
        className="absolute inset-x-0 bottom-0 block animate-[corner-speak_.34s_cubic-bezier(.3,1.5,.4,1)_backwards] whitespace-nowrap border-[2.5px] border-coal bg-carton text-center font-poster leading-[.96] text-coal motion-reduce:animate-none"
        style={{
          padding: `${padding.top}px 0 ${padding.bottom}px`,
          borderRadius: box.radius,
          fontSize: box.size,
          transformOrigin: `${box.origin}px 114%`,
          animationDelay: `${delay}s`,
        }}
      >
        {box.lines.map((line, i) => (
          <span key={i} className="block">
            {line}
          </span>
        ))}
        <svg width={26} height={18} viewBox="0 0 26 18" className="absolute -bottom-[16.5px]" style={{ left: box.tail }}>
          <path d="M3 2.75L13 14.5L23 2.75" className="fill-carton stroke-coal" strokeWidth={2.5} strokeLinejoin="round" />
          <path d="M3.6 .2H22.4L20 4.4H6Z" className="fill-carton" />
        </svg>
      </span>
    </span>
  )
}
