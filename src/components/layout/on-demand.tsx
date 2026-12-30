"use client"

import { Component, createContext, useContext, useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { useToast } from '@/components/ui/toast'
import { reportClientError } from '@/lib/client-error-report'
import { reloadOnStaleBundle } from '@/lib/stale-bundle'
import { shouldReloadForUpdate } from '@/lib/version-refresh'

/**
 * Ce qui se charge À CÔTÉ de la page (panneaux de la barre, coin, compte,
 * tuto, vocal, cartes de fin) : son échec ne coûte que lui.
 *
 * L'erreur d'un `dynamic()` remonte à la barrière d'erreur la plus proche.
 * Pour ces morceaux, c'était celle de la page entière : toucher son pion en
 * pleine partie locale, le réseau tombé, remplaçait le jeu par l'écran
 * d'erreur (29/12/2026).
 *
 * `create` fabrique un `dynamic()` NEUF, ce n'est pas un composant : React
 * retient l'échec d'un morceau, le même ne se chargerait plus jamais.
 *
 * Le contenu d'une page (le plateau d'un jeu, un onglet du classement) ne
 * passe pas par ici : sans lui, l'écran d'erreur est la bonne réponse.
 */
class Shield extends Component<
  { missing?: ReactNode; onError: (error: Error) => void; children: ReactNode },
  { broken: boolean }
> {
  state = { broken: false }

  static getDerivedStateFromError() {
    return { broken: true }
  }

  componentDidCatch(error: Error) {
    reportClientError(error)
    this.props.onError(error)
  }

  render() {
    return this.state.broken ? (this.props.missing ?? null) : this.props.children
  }
}

export type PanelStage = 'idle' | 'on' | 'failed'

/** Monté à sa première ouverture, puis laissé en place. Après un échec, plus rien tant que le joueur ne rouvre pas. */
export function nextPanelStage(stage: PanelStage, open: boolean): PanelStage {
  if (open) return stage === 'idle' ? 'on' : stage
  return stage === 'failed' ? 'idle' : stage
}

const PanelWait = createContext<{ open: boolean; cancel?: () => void }>({ open: true })

/** Pour le voile de chargement : ce panneau est-il toujours attendu, et comment y renoncer. */
export const usePanelWait = () => useContext(PanelWait)

/** Sous la barre : en bas, il couvrirait les boutons du jeu. Au-dessus des écrans de fin et du tuto. */
const MESSAGE_PLACE =
  'pointer-events-none bottom-auto top-[calc(var(--bar-h)+var(--fringe-h)+0.5rem)] z-[140] w-max max-w-[calc(100vw-2rem)] [&_button]:pointer-events-auto'

/**
 * Un panneau que le joueur ouvre. En échec, il se referme (`close`), un court
 * message le dit, et la prochaine ouverture repart de zéro. `quiet` : il
 * s'ouvrait de lui-même, personne n'attend d'explication.
 */
export function onDemandPanel<P extends object>(
  create: () => ComponentType<P>,
  close: (props: P) => void
): ComponentType<P & { quiet?: boolean }> {
  let Panel = create()
  return function OnDemandPanel(props: P & { quiet?: boolean }) {
    const t = useTranslations('errors.panel')
    const { showToast } = useToast()
    const [stage, setStage] = useState<PanelStage>('idle')
    // Sans propriété `open` (le tuto), un panneau monté est un panneau ouvert.
    const { open = true } = props as { open?: boolean }
    const now = nextPanelStage(stage, open)
    if (now !== stage) setStage(now)
    if (now !== 'on') return null

    const fail = (error: Error) => {
      Panel = create()
      setStage('failed')
      // Refermé pendant qu'il chargeait : le joueur n'attend plus rien.
      if (!open) return
      close(props)
      // Page d'une version périmée : la recharger ramène le fichier, mais jamais en partie.
      if (shouldReloadForUpdate('overlay', window.location.pathname) && reloadOnStaleBundle(error)) return
      if (props.quiet) return
      showToast({ message: t(navigator.onLine === false ? 'offline' : 'failed'), duration: 5000, className: MESSAGE_PLACE })
    }

    return (
      <PanelWait.Provider value={{ open, cancel: () => close(props) }}>
        <Shield onError={fail}>
          <Panel {...props} />
        </Shield>
      </PanelWait.Provider>
    )
  }
}

/** Premier délai avant de redemander un morceau que personne n'a ouvert ; il double à chaque échec. */
const PIECE_RETRY_MS = 20_000

/**
 * Un morceau que la page montre d'elle-même : en échec, `missing` tient sa
 * place sans rien dire, et il se redemande plus tard ou au retour du réseau.
 */
export function onDemandPiece<P extends object>(create: () => ComponentType<P>, missing: ReactNode = null): ComponentType<P> {
  let Piece = create()
  return function OnDemandPiece(props: P) {
    const [failures, setFailures] = useState(0)
    const [resting, setResting] = useState(false)

    useEffect(() => {
      if (!resting) return
      const retry = () => setResting(false)
      const timer = window.setTimeout(retry, PIECE_RETRY_MS * 2 ** (failures - 1))
      window.addEventListener('online', retry)
      return () => {
        window.clearTimeout(timer)
        window.removeEventListener('online', retry)
      }
    }, [resting, failures])

    if (resting) return missing
    return (
      <Shield
        missing={missing}
        onError={() => {
          Piece = create()
          setFailures((count) => count + 1)
          setResting(true)
        }}
      >
        <Piece {...props} />
      </Shield>
    )
  }
}
