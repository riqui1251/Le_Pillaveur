"use client"

import { Link } from "@/i18n/navigation"
import { useEffect, useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import { ChevronDown, X } from "lucide-react"
import { usePlayers } from "@/hooks/usePlayers"
import { useSelectedPlayers } from "@/hooks/useSelectedPlayers"
import { useAuth } from "@/hooks/useAuth"
import { useNightSummary } from "@/lib/gameMetrics-i18n"
import { GameIconById } from "@/components/hub/GameIconById"

/**
 * Le pont « table de l'appareil → compte » se referme pour de bon :
 * une proposition qui revient à chaque passage sur le hub devient un bandeau
 * publicitaire. Une seule clé, côté navigateur.
 */
const BRIDGE_DISMISSED_KEY = "lp-local-bridge-dismissed"

/** Joueurs connus de l'appareil ET assis à la table. */
function useSelectedLocalPlayers() {
  const { players, loading } = usePlayers()
  const { selectedIds } = useSelectedPlayers()
  const selectedPlayers = useMemo(
    () => players.filter((p) => selectedIds.includes(p.id)),
    [players, selectedIds]
  )
  return { selectedPlayers, loading }
}

/**
 * Records de la table et pont vers le compte, SOUS les envies du hub :
 * ce qu'on va chercher entre deux parties, jamais ce qui doit passer avant le
 * choix du jeu. Ne rend rien tant qu'il n'y a ni record ni pont à montrer.
 */
export function TableRecordsPanel() {
  const t = useTranslations("hub.selectedPlayers")
  const tAwards = useTranslations("hub.nightAwards")
  const { selectedPlayers, loading } = useSelectedLocalPlayers()
  const { user } = useAuth()

  // Masqué par défaut : le premier rendu (serveur puis hydratation) ne connaît
  // pas encore le localStorage — afficher le pont puis le retirer ferait
  // sauter la page sous les doigts du groupe.
  const [bridgeHidden, setBridgeHidden] = useState(true)

  useEffect(() => {
    try {
      setBridgeHidden(window.localStorage.getItem(BRIDGE_DISMISSED_KEY) === "1")
    } catch {
      // stockage indisponible : on propose le pont, il ne sera juste pas mémorisé
      setBridgeHidden(false)
    }
  }, [])

  const dismissBridge = () => {
    setBridgeHidden(true)
    try {
      window.localStorage.setItem(BRIDGE_DISMISSED_KEY, "1")
    } catch {
      // rien à mémoriser
    }
  }

  // Palmarès de la table : replié par défaut, et surtout jamais poussé entre
  // deux parties — c'est le groupe qui va le chercher quand il veut se
  // chambrer, pas l'application qui s'invite.
  const [awardsOpen, setAwardsOpen] = useState(false)
  const nightSummary = useNightSummary(selectedPlayers)

  if (loading) return null

  // Un compte invité (scan de QR, purgé après 90 jours) ne garde rien : on lui
  // propose le vrai compte.
  const hasAccount = Boolean(user && !user.isGuest)
  // Le pont n'apparaît QUE quand la table est constituée : avant, le groupe
  // est encore en train de s'installer, et rien n'est joué à quoi rattacher
  // une proposition. Le hub est le seul écran qui le porte — jamais un jeu.
  const showBridge = !bridgeHidden && !hasAccount && selectedPlayers.length > 0
  // Un bouton qui ouvre un panneau vide ne vaut pas la place qu'il prend :
  // il faut au moins un titre ou un jeu fétiche à montrer.
  const showAwards = Boolean(
    nightSummary && (nightSummary.lines.length > 0 || nightSummary.topGame)
  )

  if (!showAwards && !showBridge) return null

  return (
    <div className="mx-auto mt-6 max-w-3xl divide-y-2 divide-dashed divide-line/40 rounded-[18px] border-[2.5px] border-line bg-sheet px-4 py-1">
      {/* Records de la table : les compteurs par joueur existaient depuis
          toujours (parties, victoires, gorgées) sans être montrés nulle part.
          Ils tiennent ici en trois lignes, REPLIÉES : de quoi se chambrer
          entre deux parties quand le groupe le demande, jamais un rapport
          qui s'impose. Rien du tout tant qu'aucune partie n'a été jouée.

          Ces chiffres sont CUMULÉS depuis la création des joueurs, pas ceux de
          la soirée (cf. le périmètre en tête de la section « Records » de
          gameMetrics) : les libellés doivent donc annoncer des records, jamais
          un bilan de soirée — sans quoi le panneau ment sur ce qu'il compte. */}
      {showAwards && nightSummary && (
        <div className="py-1.5">
          <button
            type="button"
            onClick={() => setAwardsOpen((open) => !open)}
            aria-expanded={awardsOpen}
            className="flex min-h-[44px] w-full items-center gap-2 rounded-lg py-2 text-left text-[15px]"
          >
            <span className="font-bold">{tAwards("toggle")}</span>
            <span className="ml-auto truncate font-medium text-ink/80">{nightSummary.headline}</span>
            <ChevronDown
              className={`h-5 w-5 shrink-0 transition-transform ${awardsOpen ? "rotate-180" : ""}`}
              strokeWidth={2.4}
              aria-hidden
            />
          </button>

          {awardsOpen && (
            <ul className="mt-1 space-y-1.5 pb-1">
              {nightSummary.lines.map((line) => (
                <li key={line.id} className="flex items-baseline gap-2 text-sm">
                  <span aria-hidden>{line.icon}</span>
                  <span className="shrink-0 font-semibold text-pop">{line.title}</span>
                  <span className="min-w-0 flex-1 truncate text-ink/80">{line.detail}</span>
                </li>
              ))}
              {nightSummary.topGame && (
                <li className="flex items-center gap-1.5 pt-0.5 text-sm text-ink/75">
                  {nightSummary.topGameId && (
                    <span aria-hidden>
                      <GameIconById id={nightSummary.topGameId} surface="auto" className="block h-5 w-5 shrink-0" />
                    </span>
                  )}
                  <span className="min-w-0">{nightSummary.topGame}</span>
                </li>
              )}
            </ul>
          )}
        </div>
      )}

      {/* Pont vers la suite : autour d'un appareil, rien n'a jamais proposé de
          garder les joueurs sur un compte. Une ligne, sous la table déjà
          constituée, refermable une bonne fois. */}
      {showBridge && (
        <div className="flex items-center gap-1 py-2.5">
          <p className="min-w-0 flex-1 text-sm leading-snug text-ink/80">
            {t("bridge.guestText")}{" "}
            <Link
              href="/compte"
              className="font-semibold text-pop underline underline-offset-2 transition-colors hover:text-pop"
            >
              {t("bridge.guestCta")}
            </Link>
          </p>
          <button
            type="button"
            onClick={dismissBridge}
            aria-label={t("bridge.dismiss")}
            title={t("bridge.dismiss")}
            className="touch-target flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink/75 transition-colors hover:bg-ink/10 hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      )}
    </div>
  )
}
