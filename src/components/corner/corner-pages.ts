import type { useTranslations } from 'next-intl'
import type { CornerRecord } from '@/lib/corner/view'
import type { SlatePage } from './room-parts'

type Translate = ReturnType<typeof useTranslations<'corner'>>

/** Les pages de l'ardoise qui racontent les parties d'un joueur, après celle de son niveau. */
export function recordPages(t: Translate, record: CornerRecord, mine: boolean, gameTitle: (id: string) => string | undefined): SlatePage[] {
  if (record.games === 0) return [{ title: t('slate.empty'), small: t(mine ? 'slate.emptyYours' : 'slate.emptyTheirs') }]
  const pages: SlatePage[] = [
    {
      title: t('slate.wins', { count: record.wins }),
      middle: t('slate.games', { count: record.games }),
      small: record.streak >= 2 ? t('slate.streak', { weeks: record.streak }) : undefined,
    },
  ]
  const favorite = record.favorite && gameTitle(record.favorite.gameId)
  if (record.favorite && favorite) {
    pages.push({ title: t(mine ? 'slate.yours' : 'slate.theirs'), middle: favorite, small: t('slate.wins', { count: record.favorite.wins }) })
  }
  return pages
}

/** L'ardoise d'un autre : son niveau et ses parties, puis son jeu. Sans `level`, on ne le connaît pas encore. */
export function visitPages(t: Translate, level: number | undefined, record: CornerRecord | null, gameTitle: (id: string) => string | undefined): SlatePage[] {
  const title = level === undefined ? '…' : t('level', { level })
  if (!record) return [{ title }]
  if (record.games === 0) return [{ title, small: t('slate.emptyTheirs') }]
  const first = { title, middle: t('slate.wins', { count: record.wins }), small: t('slate.games', { count: record.games }) }
  return [first, ...recordPages(t, record, false, gameTitle).slice(1)]
}

/** L'ardoise lue à voix haute. */
export const slateLabel = (t: Translate, page: SlatePage) =>
  t('room.slate', { text: [page.title, page.middle, page.small].filter(Boolean).join(', ') })
