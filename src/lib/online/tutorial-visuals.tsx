import type { ReactNode } from 'react'
import { Pencil } from 'lucide-react'
import { PlayingCard } from '@/components/ui/PlayingCard'
import { CssDie } from '@/components/games/CssDie'
import { CasinoChip } from '@/components/games/CasinoChip'
import { LastPlacePreview, PawnButtonPreview, PotatoHopPreview } from '@/components/online/rafale/tutorial-previews'
import { cn } from '@/lib/utils'

/**
 * Facsimilés du tutoriel (Direction B « La Vitrine ») : chaque étape montre
 * une MINIATURE FIDÈLE de l'écran réel (grille de vote, carte, canvas, dé…)
 * plutôt qu'un texte seul ou un diagramme abstrait — on apprend en
 * reconnaissant l'interface, pas en la lisant. Construits sur les mêmes
 * composants que le vrai jeu (PlayingCard, CssDie, CasinoChip) pour ne jamais
 * dériver du rendu réel.
 *
 * Chaque famille est volontairement réutilisée entre plusieurs jeux qui
 * partagent le même geste (voter, dessiner, lancer un dé…) — voir
 * TUTORIAL_VISUALS en bas de fichier pour le mapping jeu → étapes.
 */

const BOX = 'flex h-28 items-center justify-center'

/** Carte à jouer miniature : rôle, mot secret ou lieu — le contenu qu'on va cacher aux autres. */
export function WordCardPreview({ label, sub, dim }: { label: string; sub?: string; dim?: string[] }) {
  return (
    <div className={BOX}>
      <PlayingCard suit="spade" rank="A" className="flex h-28 w-32 flex-col items-center justify-center gap-1 px-2 text-center">
        <span className="font-poster text-[28px] leading-none text-coal">{label}</span>
        {sub && <span className="text-[13px] font-semibold leading-tight text-coal">{sub}</span>}
        {dim && <span className="line-clamp-2 text-[13px] font-bold leading-tight text-suit-red">{dim.join(', ')}</span>}
      </PlayingCard>
    </div>
  )
}

/** Carte-champ « à remplir » : pour les étapes où on écrit (bluff, phrase de départ). */
export function InputCardPreview({ hint }: { hint: string }) {
  return (
    <div className={BOX}>
      <div className="flex h-24 w-44 flex-col items-center justify-center gap-2 rounded-2xl border-[2.5px] border-coal bg-carton px-3 text-center text-coal">
        <Pencil className="h-6 w-6 text-suit-red" strokeWidth={2.4} aria-hidden />
        <span className="text-[14px] font-bold leading-tight">{hint}</span>
      </div>
    </div>
  )
}

/** Grille de sélection (2 ou 4 cases) : vote, accusation, choix de réponse — le geste commun à la moitié des jeux. */
export function ChipGridPreview({
  items,
  highlight,
}: {
  items: { icon?: string; label: string }[]
  highlight: number
}) {
  return (
    <div className={cn(BOX, 'w-full')}>
      <div className="grid w-full max-w-[15rem] grid-cols-2 gap-2">
        {items.map((item, i) => (
          <div
            key={i}
            className={cn(
              'flex items-center gap-1.5 rounded-xl border-2 border-coal px-2.5 py-2 text-coal',
              i === highlight ? 'bg-gold' : 'bg-carton'
            )}
          >
            {item.icon && <span className="text-base leading-none">{item.icon}</span>}
            <b className="truncate text-[14px] leading-tight">{item.label}</b>
          </div>
        ))}
      </div>
    </div>
  )
}

const BUZZER_SHAPES = [
  { shape: '▲', tone: 'bg-suit-red text-cream' },
  { shape: '■', tone: 'bg-chip-blue text-cream' },
  { shape: '●', tone: 'bg-gold text-coal' },
  { shape: '◆', tone: 'bg-felt text-cream' },
] as const

/** Les 4 boutons buzzer du Grand Pillaveur — mêmes formes/couleurs que TvQuiz. */
export function BuzzerGridPreview({ highlight }: { highlight?: number }) {
  return (
    <div className={cn(BOX, 'w-full')}>
      <div className="grid w-full max-w-[13rem] grid-cols-2 gap-2">
        {BUZZER_SHAPES.map((s, i) => (
          <div
            key={i}
            className={cn(
              'flex h-11 items-center justify-center rounded-xl border-2 border-coal text-lg',
              s.tone,
              highlight === i && 'outline outline-[3px] outline-offset-2 outline-coal'
            )}
          >
            {s.shape}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Canvas de dessin — trait à main levée, pour Crobard et Téléphone Dessiné (composant PartyCanvas partagé). */
export function CanvasPreview({ badge, dim }: { badge?: string; dim?: boolean }) {
  return (
    <div className={BOX}>
      <div className="relative h-24 w-40 overflow-hidden rounded-2xl border-[2.5px] border-coal bg-carton">
        <svg viewBox="0 0 100 60" className={cn('h-full w-full', dim && 'opacity-40')}>
          <path
            d="M18 45q6-30 26-32t26 17"
            fill="none"
            stroke="#1a100b"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="66" cy="19" r="5.5" fill="none" stroke="#1a100b" strokeWidth="2.5" />
        </svg>
        {badge && (
          <span className="absolute inset-x-0 bottom-0 border-t-2 border-coal bg-gold py-0.5 text-center text-[13px] font-bold text-coal">
            {badge}
          </span>
        )}
      </div>
    </div>
  )
}

/** Dés réels (composant CssDie du jeu) — sous gobelet ou posés, pour Menteur/Petit Buveur/1220. */
export function DicePreview({ faces, cup }: { faces: number[]; cup?: boolean }) {
  return (
    <div className={BOX}>
      <div className="flex items-center gap-2">
        {cup && <span className="text-xl" aria-hidden>🥤</span>}
        <div className="flex gap-1.5">
          {faces.map((f, i) => (
            <CssDie key={i} face={f} size="lg" />
          ))}
        </div>
      </div>
    </div>
  )
}

/** Deux camps, bleu contre rouge, avec un badge d'action — Tabou et Toucher-Coulé. */
export function TeamSplitPreview({ badge, won }: { badge: string; won: boolean }) {
  return (
    <div className={BOX}>
      <div className="relative flex h-20 w-44 overflow-hidden rounded-2xl border-[2.5px] border-coal">
        <div className="flex-1 border-r-2 border-coal bg-chip-blue" />
        <div className="flex-1 bg-suit-red" />
        <span
          className={cn(
            'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-xl border-2 border-coal px-2.5 pb-0.5 pt-1.5 font-poster text-[24px] leading-none',
            won ? 'bg-emerald-600 text-cream' : 'bg-gold text-coal'
          )}
        >
          {badge}
        </span>
      </div>
    </div>
  )
}

/** Deux cartes qui se révèlent, colorées — l'identité visuelle de Purple. */
export function CardBetPreview({ colors }: { colors: [string, string] }) {
  return (
    <div className={BOX}>
      <div className="flex gap-2">
        {colors.map((c, i) => (
          <div
            key={i}
            className="flex h-20 w-14 items-center justify-center rounded-xl border-2 border-coal"
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  )
}

/** Une main de Black Jack : cartes crème en éventail et total en pastille or. */
export function BlackjackHandPreview({ cards, total }: { cards: { rank: string; suit: 'spade' | 'heart' | 'diamond' | 'club' }[]; total: string }) {
  return (
    <div className={BOX}>
      <div className="flex items-center gap-3">
        <div className="flex">
          {cards.map((c, i) => (
            <PlayingCard
              key={i}
              suit={c.suit}
              rank={c.rank}
              className={cn('flex h-20 w-14 items-center justify-center', i > 0 && '-ml-4 rotate-6')}
            >
              <span className={cn('font-poster text-[32px] leading-none', c.suit === 'heart' || c.suit === 'diamond' ? 'text-suit-red' : 'text-coal')}>
                {c.rank}
              </span>
            </PlayingCard>
          ))}
        </div>
        <span className="rounded-full border-2 border-coal bg-gold px-3 pb-0.5 pt-1 font-poster text-[26px] leading-none text-coal">{total}</span>
      </div>
    </div>
  )
}

/** Trois jetons de mise, les mêmes qu'à la table de Black Jack. */
export function StakeChipsPreview() {
  return (
    <div className={BOX}>
      <div className="flex items-end gap-2">
        {[1, 2, 3].map((n) => (
          <CasinoChip key={n} value={n} size={n === 2 ? 'lg' : 'md'} />
        ))}
      </div>
    </div>
  )
}

const PODIUM = [
  { place: 2, step: 'h-14 bg-[#cfd5da]' },
  { place: 1, step: 'h-20 bg-gold' },
  { place: 3, step: 'h-10 bg-[#d99a63]' },
] as const

/** Classement final : les trois marches. */
export function PodiumPreview() {
  return (
    <div className={BOX}>
      <div className="flex items-end gap-1.5">
        {PODIUM.map(({ place, step }) => (
          <span
            key={place}
            className={cn('flex w-14 items-center justify-center rounded-t-xl border-2 border-coal font-poster text-[34px] leading-none text-coal', step)}
          >
            {place}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Cycle nuit/jour — spécifique au Loup-Garou. */
export function NightDayPreview() {
  return (
    <div className={BOX}>
      <div className="flex h-20 w-44 overflow-hidden rounded-2xl border-[2.5px] border-coal">
        <div className="flex flex-1 items-center justify-center border-r-2 border-coal bg-chip-blue">
          <svg viewBox="0 0 24 24" className="h-10 w-10 text-cream" fill="currentColor"><path d="M12 3a9 9 0 1 0 8.94 10.06A7 7 0 0 1 12 3Z"/></svg>
        </div>
        <div className="flex flex-1 items-center justify-center bg-gold">
          <svg viewBox="0 0 24 24" className="h-10 w-10 text-coal" fill="none" stroke="currentColor" strokeWidth="2.25"><circle cx="12" cy="12" r="4.5"/><path d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" strokeLinecap="round"/></svg>
        </div>
      </div>
    </div>
  )
}

/** Piste du Petit Buveur — 30 cases, un pion posé. */
export function BoardPreview() {
  return (
    <div className={cn(BOX, 'w-full')}>
      <div className="flex w-full max-w-[15rem] gap-1">
        {Array.from({ length: 8 }, (_, i) => (
          <div
            key={i}
            className={cn('relative h-9 flex-1 rounded-md border-2 border-coal', i === 3 ? 'bg-gold' : i % 3 === 0 ? 'bg-felt' : 'bg-carton')}
          >
            {i === 3 && (
              <span className="absolute -top-4 left-1/2 -translate-x-1/2 text-xl leading-none">🎯</span>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/** Grille de tir Toucher-Coulé : la mer en bleu, touché en rouge, un rond dans l'eau pour raté. */
export function BattleshipGridPreview() {
  const cells = ['', 'miss', '', '', '', '', 'hit', 'hit', 'hit', '', 'miss', '', '', '', '', '', '', 'miss']
  return (
    <div className={BOX}>
      <div className="grid grid-cols-6 gap-[2px] overflow-hidden rounded-lg border-[2.5px] border-coal bg-coal">
        {cells.map((c, i) => (
          <span
            key={i}
            className={cn(
              'flex h-7 w-7 items-center justify-center text-cream',
              c === 'hit' ? 'bg-suit-red' : 'bg-chip-blue'
            )}
          >
            {c === 'hit' && (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            )}
            {c === 'miss' && <span className="h-3.5 w-3.5 rounded-full border-[3px] border-cream" />}
          </span>
        ))}
      </div>
    </div>
  )
}

/**
 * Mapping jeu → visuel par étape (même ordre/longueur que
 * `games.<id>.tutorial.steps` dans les messages i18n). Un jeu absent de
 * cette table affiche le tutoriel texte seul (dégradation propre).
 */
export const TUTORIAL_VISUALS: Record<string, ReactNode[]> = {
  'loup-garou': [
    <WordCardPreview key={0} label="Voyante" sub="rôle spécial" />,
    <NightDayPreview key={1} />,
    <ChipGridPreview key={2} highlight={1} items={[{ icon: '🎸', label: 'Léa' }, { icon: '🍇', label: 'Marco' }, { icon: '🦊', label: 'Sophie' }, { icon: '🤖', label: 'Hugo' }]} />,
  ],
  imposteur: [
    <WordCardPreview key={0} label="POMME" sub="ton mot secret" />,
    <InputCardPreview key={1} hint="donne un indice" />,
    <ChipGridPreview key={2} highlight={2} items={[{ icon: '🎸', label: 'Léa' }, { icon: '🍇', label: 'Marco' }, { icon: '🦊', label: 'Sophie' }, { icon: '🤖', label: 'Hugo' }]} />,
  ],
  espion: [
    <WordCardPreview key={0} label="Plage" sub="lieu secret (ou pas)" />,
    <ChipGridPreview key={1} highlight={0} items={[{ icon: '🎸', label: 'Léa' }, { icon: '🍇', label: 'Marco' }, { icon: '🦊', label: 'Sophie' }, { icon: '🤖', label: 'Hugo' }]} />,
    <ChipGridPreview key={2} highlight={-1} items={[{ label: 'Plage' }, { label: 'Hôpital' }, { label: 'École' }, { label: 'Casino' }]} />,
  ],
  quiz: [
    <BuzzerGridPreview key={0} />,
    <BuzzerGridPreview key={1} highlight={2} />,
    <PodiumPreview key={2} />,
  ],
  bluff: [
    <InputCardPreview key={0} hint="invente une fausse réponse" />,
    <ChipGridPreview key={1} highlight={1} items={[{ label: 'Réponse A' }, { label: 'Réponse B' }, { label: 'Réponse C' }, { label: 'Réponse D' }]} />,
    <PodiumPreview key={2} />,
  ],
  tabou: [
    <WordCardPreview key={0} label="GUITARE" dim={['corde', 'musique', 'jouer', 'concert']} />,
    <TeamSplitPreview key={1} badge="Trouvé !" won />,
    <TeamSplitPreview key={2} badge="Tabou !" won={false} />,
  ],
  crobard: [
    <ChipGridPreview key={0} highlight={1} items={[{ label: 'Chat' }, { label: 'Guitare' }, { label: 'Fusée' }]} />,
    <CanvasPreview key={1} />,
    <CanvasPreview key={2} dim badge="3/4 ont trouvé" />,
  ],
  'telephone-dessine': [
    <InputCardPreview key={0} hint="écris une phrase" />,
    <CanvasPreview key={1} />,
    <CanvasPreview key={2} badge="chaîne révélée" />,
  ],
  menteur: [
    <DicePreview key={0} faces={[3, 5, 1]} cup />,
    <InputCardPreview key={1} hint='« quatre 5 » ou MENTEUR !' />,
    <DicePreview key={2} faces={[1, 1, 4]} />,
    <DicePreview key={3} faces={[2, 6]} />,
  ],
  'petit-buveur': [
    <BoardPreview key={0} />,
    <DicePreview key={1} faces={[4]} />,
    <BoardPreview key={2} />,
  ],
  'toucher-coule': [
    <TeamSplitPreview key={0} badge="Flottes placées" won />,
    <BattleshipGridPreview key={1} />,
    <TeamSplitPreview key={2} badge="Qui perd boit" won={false} />,
  ],
  purple: [
    <CardBetPreview key={0} colors={['#bd2c37', '#1a100b']} />,
    <CardBetPreview key={1} colors={['#6a39ad', '#6a39ad']} />,
    <CardBetPreview key={2} colors={['#1a100b', '#1a100b']} />,
  ],
  blackjack: [
    <StakeChipsPreview key={0} />,
    <BlackjackHandPreview key={1} cards={[{ rank: 'A', suit: 'spade' }, { rank: 'R', suit: 'heart' }]} total="21" />,
    <BlackjackHandPreview key={2} cards={[{ rank: '10', suit: 'club' }, { rank: '7', suit: 'diamond' }]} total="17" />,
  ],
  '1220': [
    <DicePreview key={0} faces={[5, 6]} />,
    <DicePreview key={1} faces={[6, 6]} />,
    <DicePreview key={2} faces={[4, 6]} />,
  ],
  rafale: [<PawnButtonPreview key={0} />, <PotatoHopPreview key={1} />, <LastPlacePreview key={2} />],
}
