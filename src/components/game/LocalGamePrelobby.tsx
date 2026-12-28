"use client"

import { Children, useId, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { ChevronDown } from 'lucide-react'
import type { Player } from '@/lib/players'
import { getGameById } from '@/lib/games'
import { gameTableHref } from '@/lib/moods/view'
import { defaultPawnLook } from '@/lib/pawns/look'
import { getColorFromClass } from '@/lib/playerUtils'
import { cn } from '@/lib/utils'
import { Link } from '@/i18n/navigation'
import { GameHeading } from '@/components/game/GameHeading'
import { GameFixedActionBar, gameActionBarPadding } from '@/components/game/GameFixedActionBar'
import { BackLink } from '@/components/layout/BackLink'
import { SectionTitle } from '@/components/layout/PageTitle'
import { CoasterDisc, PawnCoaster } from '@/components/pawns/PawnCoaster'
import { Button, buttonVariants } from '@/components/ui/button'
import { tileClass } from '@/components/ui/chip'
import { useLocalTablePawns } from '@/hooks/useTablePawns'

interface LocalGamePrelobbyProps {
  gameId: string
  players?: Player[]
  minPlayers?: number
  onStart: () => void
  startLabel?: string
  startDisabled?: boolean
  description?: string
  children?: ReactNode
  secondaryAction?: ReactNode
  /** Jeu à un joueur (La Rafale) : ni section Joueurs, ni table à réunir, ni jauge « Fait boire ». */
  alone?: boolean
}

/**
 * Avant-partie commun des jeux locaux « un seul téléphone » : l'affiche du
 * jeu, la table, puis ses réglages.
 *
 * L'action du moment (« Commencer la partie », ou « Sélectionner les joueurs »
 * tant qu'il en manque) vit dans une barre FIXE en bas, dans la zone du
 * pouce : en fin de flux, après l'en-tête, les joueurs et les options du jeu,
 * elle tombait hors de l'écran du joueur qui reçoit le téléphone.
 */
export function LocalGamePrelobby({
  gameId,
  players = [],
  minPlayers,
  onStart,
  startLabel,
  startDisabled = false,
  description,
  children,
  secondaryAction,
  alone = false,
}: LocalGamePrelobbyProps) {
  const tCommon = useTranslations('common')
  const tPlayers = useTranslations('players')
  const { looks } = useLocalTablePawns(players)

  const min = minPlayers ?? getGameById(gameId)?.localMinPlayers ?? 2
  // « Qui joue ? », sur l'affiche du jeu : la table se change là où elle s'est faite.
  const playersHref = gameTableHref(gameId)
  const needMore = !alone && players.length < min
  const empty = players.length === 0
  const tall = !needMore && Boolean(secondaryAction)
  const hasSettings = Children.toArray(children).length > 0

  return (
    // Pas de `py`/`sm:py-*` : un `sm:py-8` l'emportait dès 640 px sur le
    // padding de la barre fixe, qui recouvrait alors la fin de la page.
    <div className={cn('mx-auto w-full max-w-lg', hasSettings && 'lg:max-w-5xl', gameActionBarPadding(tall ? 'tall' : 'default'))}>
      <BackLink href={alone ? '/' : '/jeux'}>{tCommon(alone ? 'home' : 'backToGames')}</BackLink>

      <div className={cn('mt-1 space-y-7', hasSettings && 'lg:grid lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start lg:gap-10 lg:space-y-0')}>
        <div className="space-y-6">
          <GameHeading gameId={gameId} description={description} drinks={!alone} />

          {!alone && (
            <section>
              <div className="mb-2.5 flex items-baseline justify-between gap-3">
                <SectionTitle>{tCommon('players')}</SectionTitle>
                {/* À 0 joueur, le bouton de la barre fait exactement ce geste : le lien l'aurait répété. */}
                {!empty && (
                  <Link
                    href={playersHref}
                    className="relative text-base font-bold underline decoration-line/40 decoration-2 underline-offset-4 after:absolute after:-inset-3 after:content-[''] hover:decoration-line"
                  >
                    {tCommon('modify')}
                  </Link>
                )}
              </div>
              <ul className="grid grid-cols-4 gap-x-2 gap-y-1 sm:grid-cols-5">
                {players.map((p) => (
                  <li key={p.id} className="min-w-0">
                    <PawnCoaster
                      look={looks.get(p.id) ?? defaultPawnLook(p.id)}
                      name={p.name}
                      color={getColorFromClass(p.preferences.color)}
                      tick={false}
                      small
                    />
                  </li>
                ))}
                {/* Les places vides : la table attend ses joueurs. */}
                {Array.from({ length: Math.min(Math.max(min - players.length, 0), 4) }, (_, i) => (
                  <li key={`place-${i}`} aria-hidden className="min-w-0 opacity-50">
                    <CoasterDisc color="" on={false} className="aspect-square w-full" />
                  </li>
                ))}
              </ul>
              {needMore && (
                <p className="mt-2 text-base font-semibold leading-snug">
                  {tPlayers('selectionStatus.needMore', { min, current: players.length })}
                </p>
              )}
            </section>
          )}
        </div>

        {hasSettings && <div className="space-y-5">{children}</div>}
      </div>

      <GameFixedActionBar maxWidthClass="max-w-lg">
        {needMore ? (
          <Link href={playersHref} className={buttonVariants({ variant: 'primary', size: 'page', className: 'w-full' })}>
            {tPlayers('selectTitle')}
          </Link>
        ) : (
          <div className="space-y-2.5">
            <Button
              type="button"
              variant="primary"
              size="page"
              data-tour="prelobby-start"
              onClick={onStart}
              disabled={startDisabled}
              className="w-full"
            >
              {startLabel ?? tPlayers('startGame')}
            </Button>
            {secondaryAction}
          </div>
        )}
      </GameFixedActionBar>
    </div>
  )
}

interface PrelobbySectionProps {
  label: string
  action?: ReactNode
  children: ReactNode
  className?: string
}

export function PrelobbySection({ label, action, children, className }: PrelobbySectionProps) {
  return (
    <section className={cn('rounded-[18px] border-[2.5px] border-line bg-sheet p-4 sm:p-5', className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-poster text-[28px] leading-none text-pop sm:text-[32px]">{label}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

interface PrelobbyDisclosureProps {
  label: string
  open: boolean
  onToggle: () => void
  children: ReactNode
  className?: string
}

/**
 * Section repliable (règles du jeu…) : tout l'en-tête est le bouton, le
 * contenu se déplie en CSS pur (grille 0fr → 1fr) et reste dans le DOM à
 * hauteur nulle, masqué aux lecteurs d'écran — aucun vide une fois replié.
 */
export function PrelobbyDisclosure({ label, open, onToggle, children, className }: PrelobbyDisclosureProps) {
  const panelId = useId()
  return (
    <section data-tour="prelobby-rules" className={cn('rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-1.5 sm:px-5', className)}>
      <h2 className="font-poster text-[28px] leading-none text-pop sm:text-[32px]">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex min-h-[3rem] w-full items-center justify-between gap-3 text-left"
        >
          {label}
          <ChevronDown
            className={cn('h-6 w-6 shrink-0 text-ink transition-transform duration-200', open && 'rotate-180')}
            strokeWidth={3}
            aria-hidden
          />
        </button>
      </h2>
      <div
        id={panelId}
        aria-hidden={!open}
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-200 ease-out',
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        )}
      >
        <div className="overflow-hidden">
          <div className="border-t-2 border-dashed border-line/40 pb-3 pt-3.5">{children}</div>
        </div>
      </div>
    </section>
  )
}

interface PrelobbyChoiceProps {
  active: boolean
  onClick: () => void
  title: string
  description?: string
  icon?: ReactNode
  className?: string
}

export function PrelobbyChoice({
  active,
  onClick,
  title,
  description,
  icon,
  className,
}: PrelobbyChoiceProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={tileClass(active, cn('flex min-h-[3.25rem] w-full flex-col items-start justify-center gap-0.5 px-3 py-2.5 text-left', className))}
    >
      {icon && (
        <span aria-hidden className="mb-0.5 text-xl leading-none">
          {icon}
        </span>
      )}
      <span className="text-base font-bold leading-tight">{title}</span>
      {description && <span className="text-sm font-medium leading-snug">{description}</span>}
    </button>
  )
}
