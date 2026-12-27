"use client"

import { useState, type CSSProperties, type MouseEvent } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Globe, Search, WifiOff } from 'lucide-react'
import { categoriesToOffer, filterByCategory, resolveActiveCategory } from '@/components/hub/category-filter'
import { chipClass } from '@/components/ui/chip'
import { Input, pageField } from '@/components/ui/input'
import { useGameCategories } from '@/hooks/useGameCatalog'
import type { HubGame, HubGames } from '@/hooks/useHubGames'
import { Link } from '@/i18n/navigation'
import { categoryName } from '@/lib/game-catalog'
import { gamePoster } from '@/lib/moods'
import { fitTitle } from '@/lib/moods/lettering'
import { cn } from '@/lib/utils'
import { Mascot } from './Mascot'

/** Titre d'une vignette : trois colonnes sur un téléphone de 390 px. */
const TILE_TITLE = { width: 112, cap: (lines: number) => (lines === 3 ? 22 : 26) }

/**
 * Tout le catalogue, pour qui sait déjà ce qu'il cherche. Replié par défaut —
 * trente jeux d'un coup, c'est ce qui faisait fuir — mais présent dans le HTML :
 * chaque vignette est un vrai lien vers la page de son jeu, pour les moteurs
 * de recherche et le clic « nouvel onglet ». Un toucher simple ouvre l'affiche.
 */
export function AllGames({
  id,
  open,
  hub,
  onPick,
}: {
  id: string
  open: boolean
  hub: HubGames
  onPick: (game: HubGame, element: HTMLElement) => void
}) {
  const t = useTranslations('hub.jeux')
  const tMoods = useTranslations('hub.moods')
  const tOffline = useTranslations('offline')
  const locale = useLocale()
  const categories = useGameCategories()
  const [query, setQuery] = useState('')
  const [categoryId, setCategoryId] = useState<string | null>(null)

  const { games } = hub
  const offered = categoriesToOffer(categories, new Set(games.map((g) => g.id)))
  const active = resolveActiveCategory(offered, categoryId)
  const search = query.trim().toLowerCase()
  const shown = filterByCategory(games, active).filter(
    (g) => !search || [g.title, g.description, g.id].some((text) => text.toLowerCase().includes(search))
  )

  const pick = (event: MouseEvent<HTMLAnchorElement>, game: HubGame) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    onPick(game, event.currentTarget)
  }

  return (
    <section id={id} hidden={!open} aria-label={tMoods('all')} className="mood-all">
      <div className="container mx-auto max-w-6xl space-y-3 px-4 py-4 sm:px-6">
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-6 w-6 -translate-y-1/2" strokeWidth={2.4} aria-hidden />
          <Input
            type="search"
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className={cn(pageField, 'pl-[3.25rem]')}
          />
        </div>
        {offered.length > 0 && (
          <div role="group" aria-label={t('categories.label')} className="flex flex-wrap gap-2">
            {[{ id: null, label: t('categories.all') }, ...offered.map((c) => ({ id: c.id, label: categoryName(c, locale) }))].map(
              (chip) => {
                const pressed = (active?.id ?? null) === chip.id
                return (
                  <button
                    key={chip.id ?? 'all'}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => setCategoryId(chip.id)}
                    className={chipClass(pressed, 'h-11 px-4 text-[15px]')}
                  >
                    {chip.label}
                  </button>
                )
              }
            )}
          </div>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="container mx-auto max-w-6xl px-4 pb-10 pt-2 sm:px-6">
          <p className="font-poster text-[34px] leading-none">{t('emptyTitle')}</p>
          <p className="mt-2 text-base font-medium">{t('emptyHint')}</p>
        </div>
      ) : (
        <ul className="mood-tiles">
          {shown.map((game) => {
            const poster = gamePoster(game.id)
            const title = fitTitle(game.title, TILE_TITLE)
            const off = hub.isUnplayable(game)
            const note = off ? tOffline('title') : hub.needsOwnPhone(game) ? tMoods('phoneEach') : null
            return (
              <li key={game.id}>
                <Link
                  href={game.path}
                  // Une page statique se précharge ENTIÈRE : une trentaine d'un coup, pour un seul toucher.
                  prefetch={false}
                  title={game.hook}
                  data-dim={off || undefined}
                  className="mood-tile"
                  style={{ '--mood-color': poster.color, '--mood-ink': poster.ink } as CSSProperties}
                  onClick={(event) => pick(event, game)}
                >
                  <Mascot id={game.id} lazy />
                  <span
                    className="mood-tile-title"
                    data-roofed={title.roofed || undefined}
                    style={{ '--title-em': title.em.toFixed(3) } as CSSProperties}
                  >
                    {title.lines.map((line) => (
                      <span key={line}>{line} </span>
                    ))}
                  </span>
                  {note && (
                    <span className="mood-tile-note" title={note}>
                      {off ? <WifiOff aria-hidden /> : <Globe aria-hidden />}
                      <span className="sr-only">{note}</span>
                    </span>
                  )}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
