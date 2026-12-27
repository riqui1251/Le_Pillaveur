"use client"

import { useEffect } from "react"
import { usePathname, useRouter } from "@/i18n/navigation"
import { useSelectedPlayers } from "@/hooks/useSelectedPlayers"
import { useAuth } from "@/hooks/useAuth"
import { LOCAL_PLAY_COOKIE } from "@/lib/auth-cookies"
import { gameTableHref } from "@/lib/moods/view"
import { asksWho } from "@/lib/moods/ways"
import { resolveNextGame } from "@/lib/next-game-path"

/** Le visiteur a déjà joué autour de cet appareil (cookie posé au premier départ). */
function hasPlayedHere(): boolean {
  if (typeof document === "undefined") return false
  return document.cookie
    .split(";")
    .some((c) => c.trim().startsWith(`${LOCAL_PLAY_COOKIE}=1`))
}

/**
 * Garde des pages de jeu : ouverte sans table (favori, lien, joueurs effacés),
 * la page renvoie à l'affiche du jeu, qui demande qui joue et y ramène.
 */
export function useRequireSelectedPlayers() {
  const router = useRouter()
  const pathname = usePathname()
  const { user, loading } = useAuth()
  const isOnline = user?.playMode === "online"
  const { selectedIds } = useSelectedPlayers()
  const ready = isOnline || selectedIds.length > 0

  useEffect(() => {
    // Attendre l'auth : sinon on redirige avant de savoir que le joueur a sa
    // table en ligne (race au montage de la page).
    if (loading || ready) return
    // Visiteur qui n'a jamais joué ici : il regarde la vitrine — Googlebot
    // inclus, sinon tout le catalogue finirait redirigé. Ce hook ne sert qu'à
    // cette redirection : rien ne doit conditionner un RENDU à son résultat,
    // sous peine de servir un HTML vide tant que l'auth n'a pas répondu.
    if (!user && !hasPlayedHere()) return
    const game = resolveNextGame(pathname)
    // Aucune table à réunir : on y joue seul, sans prénoms, ou chacun chez soi.
    if (game && (game.onlineOnly || !asksWho(game, "ici"))) return
    // Un jeu retiré du catalogue n'a plus d'affiche : ses joueurs se choisissent sur /joueurs.
    router.replace(game ? gameTableHref(game.id) : "/joueurs")
  }, [loading, ready, router, user, pathname])

  return { selectedIds, isOnline }
}
