"use client"

import { useEffect, useRef } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { requestAgeVerification } from '@/components/legal/AgeGate'
import { useOnlineRoom } from '@/hooks/useOnlineRoom'
import { HUB_CLOSED, readHubView, sameHubView } from '@/lib/moods/view'
import { readPendingJoin } from '@/lib/pending-join'
import { getStoredPlayers } from '@/lib/players'
import { hasSeenTour, markTourSeen } from '@/lib/tour/storage'
import { useTour } from './TourProvider'

/** Un lien précis l'amène : une table à rejoindre, l'affiche d'un jeu, une partie contre les bots. */
function cameForSomething(): boolean {
  const params = new URLSearchParams(window.location.search)
  return params.has('join') || params.has('solo') || readPendingJoin() !== null || !sameHubView(readHubView(params), HUB_CLOSED)
}

/**
 * Propose le tuto à la PREMIÈRE arrivée d'un nouveau joueur sur la page des
 * jeux, une fois la porte 18 ans passée. « Nouveau » se lit sur l'appareil et
 * sur le compte : ni marque `lp-tour-seen`, ni tuto déjà vu par ce compte
 * ailleurs, ni joueur local déjà enregistré ici, ni table en ligne en cours.
 * On ne s'interpose jamais devant qui vient pour quelque chose de précis. Tout
 * le monde peut le relancer par le menu.
 *
 * Tient aussi les deux mémoires d'accord : un tuto vu sur cet appareil avant
 * la connexion est reporté sur le compte, et inversement.
 */
export function TourAutoStart() {
  const { user, loading } = useAuth()
  const { active, startTour } = useTour()
  const { room, roomResolved } = useOnlineRoom()
  const seated = room !== null
  const userId = user?.id
  const accountSeen = user?.tourSeen === true
  // Un tuto qui n'a pas pu se charger se referme sans rien retenir : une seule
  // proposition par arrivée, sinon il se reproposerait en boucle.
  const offered = useRef(false)

  useEffect(() => {
    if (loading || active || !roomResolved) return

    if (hasSeenTour()) {
      if (userId && !accountSeen) {
        void fetch('/api/auth/tour-seen', { method: 'POST', credentials: 'include' }).catch(() => undefined)
      }
      return
    }
    if (accountSeen) {
      markTourSeen('done')
      return
    }
    if (offered.current || seated || getStoredPlayers().length > 0 || cameForSomething()) return

    let cancelled = false
    void requestAgeVerification().then((verified) => {
      if (!verified || cancelled || hasSeenTour()) return
      offered.current = true
      startTour({ offered: true })
    })
    return () => {
      cancelled = true
    }
  }, [loading, active, roomResolved, seated, userId, accountSeen, startTour])

  return null
}
