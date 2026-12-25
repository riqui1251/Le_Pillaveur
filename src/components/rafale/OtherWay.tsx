import { Button } from '@/components/ui/button'

/** L'autre façon de jouer à La Rafale : la série solo vue du salon, ou le salon vu de la série solo. */
export function OtherWay({ title, text, cta, onClick }: { title: string; text: string; cta: string; onClick: () => void }) {
  return (
    <section className="flex items-center gap-3 rounded-2xl border border-gold/20 bg-felt-deep/70 px-4 py-3">
      <div className="min-w-0 flex-1">
        <h2 className="font-display text-base font-bold leading-tight text-cream">{title}</h2>
        <p className="mt-0.5 text-sm leading-snug text-cream/75">{text}</p>
      </div>
      <Button variant="quiet" size="game" onClick={onClick} className="shrink-0">
        {cta}
      </Button>
    </section>
  )
}
