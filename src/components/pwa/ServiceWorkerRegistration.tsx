"use client"

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { useLocale } from 'next-intl'
import { isPageOutdated, shouldReloadForUpdate } from '@/lib/version-refresh'

/**
 * Enregistre le service worker du site (/sw.js, généré par
 * src/app/sw.js/route.ts) : les jeux « un seul téléphone » restent jouables
 * sans réseau, dans l'app Android comme en PWA — voir src/lib/offline/.
 *
 * - Après `load` : le préchargement (une dizaine de pages, quelques dizaines
 *   de fichiers) ne doit pas concurrencer le premier affichage.
 * - L'URL porte la langue de la page (`?l=fr`) : le worker ne précharge que
 *   les pages de cette langue. Changer de langue enregistre l'autre URL, qui
 *   remplace la première (même portée « / »).
 * - En développement, pas d'enregistrement — et tout worker laissé par un
 *   build de production sur le même port est retiré : il masquerait le
 *   rechargement à chaud et servirait de vieux fichiers.
 * - Nouvelle version déployée : le worker neuf prend la main sur la page
 *   (controllerchange), qui se recharge au premier moment sans risque (voir
 *   src/lib/version-refresh.ts). Au retour au premier plan, on demande au
 *   navigateur de vérifier le worker : l'appli Android peut rester des jours
 *   ouverte sans vraie navigation.
 *
 * Ne rend rien. Un refus (navigateur sans worker, navigation privée sur
 * certains moteurs, portée refusée) est silencieux : le site marche sans.
 */
export function ServiceWorkerRegistration() {
  const locale = useLocale()
  const pathname = usePathname()
  const updatePending = useRef(false)
  const lastPathname = useRef(pathname)

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
    const workers = navigator.serviceWorker
    if (process.env.NODE_ENV !== 'production') {
      void workers
        .getRegistrations()
        .then((registrations) => Promise.all(registrations.map((registration) => registration.unregister())))
        .catch(() => {})
      return
    }
    // Sans worker aux commandes au chargement, le premier controllerchange est
    // l'installation, pas une nouvelle version.
    const hadController = workers.controller !== null
    const reloadIfSafe = () => {
      if (updatePending.current && shouldReloadForUpdate('hidden', window.location.pathname)) window.location.reload()
    }
    const onControllerChange = () => {
      if (!hadController) return
      updatePending.current = true
      void isPageOutdated().then((outdated) => {
        // Rechargée depuis le déploiement, la page a devancé le worker : la recharger
        // encore refermerait pour rien ce que le joueur a ouvert.
        if (outdated === false) updatePending.current = false
        else if (document.visibilityState === 'hidden') reloadIfSafe()
      })
    }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        reloadIfSafe()
        return
      }
      void workers
        .getRegistration()
        .then((registration) => registration?.update())
        .catch(() => {})
    }
    workers.addEventListener('controllerchange', onControllerChange)
    document.addEventListener('visibilitychange', onVisibility)

    const register = () => {
      void workers.register(`/sw.js?l=${encodeURIComponent(locale)}`, { scope: '/' }).catch(() => {})
    }
    if (document.readyState === 'complete') register()
    else window.addEventListener('load', register, { once: true })
    return () => {
      workers.removeEventListener('controllerchange', onControllerChange)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('load', register)
    }
  }, [locale])

  useEffect(() => {
    if (lastPathname.current === pathname) return
    lastPathname.current = pathname
    if (updatePending.current && shouldReloadForUpdate('navigation', pathname)) window.location.reload()
  }, [pathname])

  return null
}
