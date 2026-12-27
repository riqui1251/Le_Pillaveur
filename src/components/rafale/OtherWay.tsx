import { Button } from '@/components/ui/button'

/** L'autre façon de jouer à La Rafale : la série solo vue du salon, ou le salon vu de la série solo. */
export function OtherWay({ title, text, cta, onClick }: { title: string; text: string; cta: string; onClick: () => void }) {
  return (
    <section className="flex items-center gap-3 rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-3">
      <div className="min-w-0 flex-1">
        <h2 className="font-poster text-[28px] leading-none">{title}</h2>
        <p className="mt-1 text-pretty text-[15px] font-medium leading-snug">{text}</p>
      </div>
      <Button variant="quiet" size="game" onClick={onClick} className="shrink-0">
        {cta}
      </Button>
    </section>
  )
}
