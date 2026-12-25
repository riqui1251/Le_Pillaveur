/* Tracé une fois pour toutes : huit marques autour du dessus, celles de devant se prolongent sur la tranche. */
const OUTLINE = 'M6 36V51A94 30 0 0 0 194 51V36A94 30 0 0 0 6 36Z'
const EDGE = 'M6 36V51A94 30 0 0 0 194 51V36Z'
const EDGE_MARKS =
  'M115.9 65.6A94 30 0 0 1 84.1 65.6V80.6A94 30 0 0 0 115.9 80.6ZM45.7 60.5A94 30 0 0 1 23.2 53.3V68.3A94 30 0 0 0 45.7 75.5ZM7.4 41.1A94 30 0 0 1 6 36V51A94 30 0 0 0 7.4 56.1ZM194 36A94 30 0 0 1 192.6 41.1V56.1A94 30 0 0 0 194 51ZM176.8 53.3A94 30 0 0 1 154.3 60.5V75.5A94 30 0 0 0 176.8 68.3Z'
const FACE_MARKS =
  'M115.9 65.6A94 30 0 0 1 84.1 65.6L88.2 57.9A69.6 22.2 0 0 0 111.8 57.9ZM45.7 60.5A94 30 0 0 1 23.2 53.3L43.2 48.8A69.6 22.2 0 0 0 59.8 54.1ZM7.4 41.1A94 30 0 0 1 7.4 30.9L31.4 32.2A69.6 22.2 0 0 0 31.4 39.8ZM23.2 18.7A94 30 0 0 1 45.7 11.5L59.8 17.9A69.6 22.2 0 0 0 43.2 23.2ZM84.1 6.4A94 30 0 0 1 115.9 6.4L111.8 14.1A69.6 22.2 0 0 0 88.2 14.1ZM154.3 11.5A94 30 0 0 1 176.8 18.7L156.8 23.2A69.6 22.2 0 0 0 140.2 17.9ZM192.6 30.9A94 30 0 0 1 192.6 41.1L168.6 39.8A69.6 22.2 0 0 0 168.6 32.2ZM176.8 53.3A94 30 0 0 1 154.3 60.5L140.2 54.1A69.6 22.2 0 0 0 156.8 48.8Z'

/** Le jeton sous chaque pion, vu de trois quarts, à la couleur de son siège (`--c`). */
export function Chip() {
  return (
    <svg className="rf-chip" viewBox="0 0 200 94" aria-hidden>
      <ellipse className="rf-chip-shadow" cx="102" cy="62" rx="98" ry="31" />
      <path className="rf-chip-glow" d={OUTLINE} />
      <path className="rf-chip-rim" d={OUTLINE} />
      <path className="rf-chip-color" d={EDGE} />
      <path className="rf-chip-marks" d={EDGE_MARKS} />
      <path className="rf-chip-shade" d={EDGE} />
      <ellipse className="rf-chip-color" cx="100" cy="36" rx="94" ry="30" />
      <path className="rf-chip-marks" d={FACE_MARKS} />
      <ellipse className="rf-chip-well" cx="100" cy="36" rx="69.6" ry="22.2" />
      <path className="rf-chip-ink" d={`${OUTLINE}M6 36A94 30 0 0 0 194 36`} />
      <path className="rf-chip-gleam" d="M22.2 27.9A81.8 26.1 0 0 1 32.4 21.3" />
    </svg>
  )
}
