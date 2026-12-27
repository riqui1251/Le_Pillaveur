import { MOODS } from '@/lib/moods'
import '@/styles/moods.css'

/**
 * Squelette du hub /jeux, affiché le temps que la page arrive (frontière
 * Suspense du segment, préchargée avec le lien) : les six bandes sont déjà à
 * leur couleur et à leur place, il ne manque que les mots et les personnages.
 * Le <h1> au-dessus est rendu par le layout. Aucun texte : rien à traduire, et
 * `aria-busy` suffit à un lecteur d'écran.
 */
export default function JeuxLoading() {
  return (
    <main aria-busy="true" className="mood-scope relative">
      <div className="mood-top">
        <span className="h-7 w-44 rounded-lg bg-ink/10 motion-safe:animate-pulse sm:h-9 sm:w-56" />
        <span className="h-12 w-[7.25rem] rounded-full bg-ink/10 motion-safe:animate-pulse lg:h-14" />
      </div>
      <ul className="mood-bands">
        {MOODS.map((mood) => (
          <li
            key={mood.id}
            className="mood-band"
            style={{ '--mood-color': mood.color, '--mood-ink': mood.ink } as React.CSSProperties}
          />
        ))}
      </ul>
      <div className="mood-foot h-[62px]" />
    </main>
  )
}
