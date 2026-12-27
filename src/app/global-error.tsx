/* eslint-disable @next/next/no-html-link-for-pages --
   Ces pages REMPLACENT le document entier : elles vivent au-dessus de
   l'application (leur propre <html>/<body>, ni Tailwind ni next-intl). Une
   navigation par <Link> tenterait un routage côté client depuis un arbre
   cassé ou absent ; le <a> provoque un rechargement complet, qui est
   précisément ce qu'on veut pour repartir d'une application saine. */
'use client'

import { useEffect } from 'react'
// Sans dépendance, volontairement : ce module est le seul import qu'on
// s'autorise ici (voir l'en-tête ci-dessous).
import { reportClientError } from '@/lib/client-error-report'

/**
 * Dernier filet : erreur survenue DANS le layout racine (ou dans un rendu
 * si tôt que [locale]/error.tsx n'existe pas encore). Ce composant REMPLACE
 * tout le document, il vit donc hors du fournisseur next-intl : impossible
 * d'y traduire quoi que ce soit — le texte est assumé court et en français,
 * la langue par défaut du site. Il n'a pas non plus la feuille Tailwind du
 * layout de langue, d'où les styles en ligne aux couleurs
 * du site et un empilement de polices avec repli.
 */

const PAPER = '#fdeccb'
const SHEET = '#fffaf0'
const INK = '#1a100b'
const RED = '#bd2c37'

const DISPLAY_FONT = '"Sofia Sans Extra Condensed", "Arial Narrow", Impact, sans-serif'
const TEXT_FONT = '"Source Sans 3", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'

const BUTTON = {
  display: 'inline-block',
  padding: '13px 22px',
  borderRadius: '16px',
  border: `2.5px solid ${INK}`,
  fontFamily: TEXT_FONT,
  fontSize: '17px',
  fontWeight: 700,
  textDecoration: 'none',
} as const

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('Erreur globale :', error)
    // En plus de la console : le plantage remonte au serveur (Supervision),
    // avec le digest que le joueur voit à l'écran pour le retrouver.
    reportClientError(error, { digest: error?.digest })
  }, [error])

  return (
    <html lang="fr">
      <body style={{ margin: 0 }}>
        <main
          style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            padding: '32px 20px',
            textAlign: 'center',
            backgroundColor: PAPER,
            color: INK,
            fontFamily: TEXT_FONT,
          }}
        >
          <h1 style={{ margin: 0, fontFamily: DISPLAY_FONT, fontSize: '40px', lineHeight: 1, fontWeight: 900 }}>
            La partie s&apos;est arrêtée net
          </h1>
          <p style={{ margin: 0, maxWidth: '28rem', fontSize: '17px', lineHeight: 1.45, fontWeight: 500 }}>
            Une erreur inattendue a interrompu la page. Réessayez, ou repartez de l&apos;accueil.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '12px', marginTop: '20px' }}>
            <button
              type="button"
              onClick={reset}
              style={{ ...BUTTON, backgroundColor: RED, color: SHEET, cursor: 'pointer' }}
            >
              Réessayer
            </button>
            {/* Préfixe de langue obligatoire (localePrefix « always ») : /fr. */}
            <a
              href="/fr" style={{ ...BUTTON, backgroundColor: SHEET, color: INK }}
            >
              Retour à l&apos;accueil
            </a>
            <a
              href="/fr/jeux" style={{ ...BUTTON, backgroundColor: SHEET, color: INK }}
            >
              Voir les jeux
            </a>
          </div>

          {error?.digest ? (
            <p style={{ marginTop: '24px', fontSize: '14px', opacity: 0.8 }}>Code : {error.digest}</p>
          ) : null}
        </main>
      </body>
    </html>
  )
}
