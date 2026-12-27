/** Le fou de la carte joker, au trait des mascottes : un émoji prendrait le dessin (et le fond) de chaque système. */
export function JokerFace({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={className} stroke="var(--coal)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M13.5 27v4.5a10.5 10.5 0 0 0 21 0V27z" fill="var(--carton)" />
      <path d="M14 26C7 24.5 4.5 17.5 6 10.5c5.5-.5 11 2.5 13.5 8.5z" fill="var(--suit-red)" />
      <path d="M34 26c7-1.5 9.5-8.5 8-15.5-5.5-.5-11 2.5-13.5 8.5z" fill="var(--chip-blue)" />
      <path d="M15.5 25C16 16.5 19 10 24 6c5 4 8 10.5 8.5 19z" fill="var(--gold)" />
      <path d="M12.5 23.5h23v5h-23z" fill="var(--suit-red)" />
      <g fill="var(--gold)" strokeWidth="2.2">
        <circle cx="5.8" cy="10.5" r="2.9" />
        <circle cx="24" cy="5.5" r="2.9" />
        <circle cx="42.2" cy="10.5" r="2.9" />
      </g>
      <g fill="var(--coal)" stroke="none">
        <ellipse cx="19.8" cy="33" rx="1.5" ry="2" />
        <ellipse cx="28.2" cy="33" rx="1.5" ry="2" />
      </g>
      <path d="M18.5 37c3 3.2 8 3.2 11 0" fill="none" strokeWidth="2.2" />
    </svg>
  )
}
