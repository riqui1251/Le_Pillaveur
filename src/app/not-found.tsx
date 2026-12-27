/* eslint-disable @next/next/no-html-link-for-pages --
   Ces pages REMPLACENT le document entier : elles vivent au-dessus de
   l'application (leur propre <html>/<body>, ni Tailwind ni next-intl). Une
   navigation par <Link> tenterait un routage côté client depuis un arbre
   cassé ou absent ; le <a> provoque un rechargement complet, qui est
   précisément ce qu'on veut pour repartir d'une application saine. */
/**
 * 404 des URL qui n'atteignent JAMAIS le segment de langue (fichier absent,
 * chemin exclu du middleware…). Elle vit au-dessus de [locale] : ni next-intl
 * (donc texte court en français, la langue par défaut du site), ni la feuille
 * Tailwind chargée par le layout de langue — d'où des styles en ligne aux
 * couleurs du site et un empilement de polices avec repli (celles du site ne
 * sont chargées que sous [locale]).
 * Le layout racine ne rend que ses enfants : c'est donc ici qu'on pose
 * <html> et <body>.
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

export default function RootNotFound() {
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
          <p style={{ margin: 0, fontFamily: DISPLAY_FONT, fontSize: '120px', lineHeight: 0.8, fontWeight: 900, color: RED }}>
            404
          </p>
          <h1 style={{ margin: 0, fontFamily: DISPLAY_FONT, fontSize: '34px', lineHeight: 1, fontWeight: 900 }}>
            Cette carte n&apos;est pas dans le jeu
          </h1>
          <p style={{ margin: 0, maxWidth: '28rem', fontSize: '17px', lineHeight: 1.45, fontWeight: 500 }}>
            La page a changé de place, la table a été fermée, ou le lien s&apos;est perdu en route.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '12px', marginTop: '20px' }}>
            {/* Liens nus (pas de <Link> next-intl hors du fournisseur) : le
                préfixe de langue est obligatoire, on vise donc /fr. */}
            <a
              href="/fr" style={{ ...BUTTON, backgroundColor: SHEET, color: INK }}
            >
              Retour à l&apos;accueil
            </a>
            <a
              href="/fr/jeux" style={{ ...BUTTON, backgroundColor: RED, color: SHEET }}
            >
              Voir les jeux
            </a>
          </div>
        </main>
      </body>
    </html>
  )
}
