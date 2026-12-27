"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FullscreenButton } from "@/components/ui/fullscreen-button"
import { useFullscreenLayoutContext } from "@/components/providers/FullscreenLayoutProvider"
import { cn } from "@/lib/utils"
import { gameActionBarPadding, useGameBottomBarInset } from "@/components/game/GameFixedActionBar"

export interface GameShellProps {
  title: string
  /** Ligne courte sous le titre (manche, joueur du tour…), en contenu inline. */
  headerSubtitle?: React.ReactNode
  children: React.ReactNode
  backHref?: string
  onBack?: () => void
  headerRight?: React.ReactNode
  actionBar?: React.ReactNode
  maxWidth?: number | string
  center?: boolean
  showFullscreen?: boolean
  fill?: boolean
  className?: string
  contentClassName?: string
}

export function GameShell({
  title,
  headerSubtitle,
  children,
  backHref = "/jeux",
  onBack,
  headerRight,
  actionBar,
  maxWidth = 900,
  center = false,
  // Le bouton plein écran vit désormais dans le bandeau du site (Navbar) :
  // celui du header de jeu ne s'affiche plus que sur demande explicite.
  showFullscreen = false,
  fill = false,
  className,
  contentClassName,
}: GameShellProps) {
  const t = useTranslations('common')
  const { isFullscreen } = useFullscreenLayoutContext()
  const actionBarInset = useGameBottomBarInset("pr-3 sm:pr-4")
  const surfaceStyle = {
    "--game-max-w": typeof maxWidth === "number" ? `${maxWidth}px` : maxWidth,
  } as React.CSSProperties

  return (
    <div
      data-tour="game-screen"
      className={cn(
        "relative flex flex-col",
        fill ? "min-h-[100dvh]" : "min-h-[70vh]",
        className
      )}
    >
      {/* Accroché SOUS la barre du site et sa frange : à top-0, l'en-tête
          passait dessous et ses boutons devenaient intouchables. Le cache
          au-dessus évite de voir le jeu défiler entre deux festons. En plein
          écran, c'est .content-container qui défile, sous la barre : là, top-0
          colle déjà sous elle. */}
      <header
        className={cn(
          "sticky z-30 border-b-2 border-dashed border-line/40 bg-paper",
          "before:absolute before:inset-x-0 before:bottom-full before:h-[var(--fringe-h)] before:bg-paper before:content-['']",
          isFullscreen ? "top-0" : "top-[calc(var(--bar-h)+var(--fringe-h))]"
        )}
      >
        <div
          className="game-surface flex items-center gap-3 px-0.5 py-2 sm:gap-4 sm:px-4 sm:py-3"
          style={surfaceStyle}
        >
          {onBack ? (
            <Button variant="outline" size="gameIcon" onClick={onBack} aria-label={t('back')} className="shrink-0">
              <ArrowLeft className="h-5 w-5" strokeWidth={2.6} />
            </Button>
          ) : (
            <Button asChild variant="outline" size="gameIcon" className="shrink-0">
              <Link href={backHref} aria-label={t('back')}>
                <ArrowLeft className="h-5 w-5" strokeWidth={2.6} />
              </Link>
            </Button>
          )}

          {/* Le nom du jeu est déjà sur la barre du site : dès que la partie a
              où en être (manche, cartes restantes), c'est cela qui s'affiche. */}
          <div className="min-w-0 flex-1 font-poster text-[30px] leading-[1.15] sm:text-[40px]">
            <h1 className={headerSubtitle ? "sr-only" : "truncate"}>{title}</h1>
            {headerSubtitle && <p className="truncate">{headerSubtitle}</p>}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {headerRight}
            {showFullscreen && <FullscreenButton className="h-11 w-11 rounded-xl border-2 border-line bg-sheet" />}
          </div>
        </div>
      </header>

      <main
        className={cn(
          "game-surface flex w-full flex-1 flex-col px-0.5 py-4 sm:px-4",
          center && "justify-center",
          actionBar && gameActionBarPadding("default"),
          contentClassName
        )}
        style={surfaceStyle}
      >
        {children}
      </main>

      {actionBar && (
        <div data-tour="game-action" className="fixed inset-x-0 bottom-0 z-30 border-t-[2.5px] border-line bg-sheet">
          <div
            className={cn("game-surface flex items-center gap-2 pl-3 pt-3 sm:pl-4", actionBarInset)}
            style={surfaceStyle}
          >
            {actionBar}
          </div>
        </div>
      )}
    </div>
  )
}

export default GameShell
