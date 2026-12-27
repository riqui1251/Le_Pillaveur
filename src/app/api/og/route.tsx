import { ImageResponse } from 'next/og'
import { getTranslations } from 'next-intl/server'
import { GAMES } from '@/lib/games'
import { OG_CARTON, OG_INK, OG_SIZE, OgBrand, OgFrame, OgHand, OgMascot, OgTitle, ogColors, ogFonts, unbroken } from '@/lib/og/card'
import { locales, type AppLocale } from '@/i18n/routing'

/**
 * Aperçus de partage DYNAMIQUES (WhatsApp, Discord, SMS…).
 *
 * Le site n'avait qu'une seule carte pour tout : la home, un jeu et une
 * invitation à une table affichaient la même image et la même phrase — or
 * l'invitation est la boucle d'acquisition n°1 (« Jean t'invite au
 * Loup-Garou »), et elle parlait des bots à quelqu'un qu'un ami attend.
 *
 * Trois variantes, toutes traduites (l'ancienne carte statique montrait du
 * français aux quatre langues) :
 * - ?type=site           → carte de marque, phrase du site ;
 * - ?type=game&game=ID    → le jeu concerné ;
 * - ?type=invite&game=ID&code=ABC123&host=Nom → qui invite, à quel jeu, et
 *   qu'un pseudo suffit.
 *
 * Aucun chiffre n'est dessiné : rien à inventer, rien à démentir.
 * Dessins et police viennent du dépôt (src/lib/og/card.tsx) : pas de fetch
 * réseau au rendu.
 */

/** Locale de l'URL, ramenée à une langue connue (défaut : français). */
function normalizeLocale(raw: string | null): AppLocale {
  return locales.includes(raw as AppLocale) ? (raw as AppLocale) : 'fr'
}

/**
 * Le pseudo de l'hôte transite par l'URL : on ne dessine que des caractères
 * imprimables, sur une seule ligne et bornés, pour qu'un lien bricolé ne
 * puisse pas faire passer un texte arbitraire pour un message du site.
 */
function sanitizeName(raw: string | null): string | null {
  if (!raw) return null
  const cleaned = Array.from(raw)
    .map((ch) => {
      // Caractères de contrôle (invisibles, parfois porteurs de mise en forme
      // bidirectionnelle) ramenés à une espace : seul du texte lisible entre
      // dans l'image.
      const code = ch.charCodeAt(0)
      return code < 0x20 || (code >= 0x7f && code <= 0x9f) ? ' ' : ch
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  if (!cleaned) return null
  return cleaned.length > 24 ? `${cleaned.slice(0, 24)}…` : cleaned
}

/** Code de table : six caractères alphanumériques, sinon rien. */
function sanitizeCode(raw: string | null): string | null {
  if (!raw) return null
  const code = raw.trim().toUpperCase()
  return /^[A-Z0-9]{6}$/.test(code) ? code : null
}

/** Le jeu doit exister au catalogue : pas d'identifiant libre dans l'image. */
function knownGameId(raw: string | null): string | null {
  if (!raw) return null
  return GAMES.some((g) => g.id === raw) ? raw : null
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const locale = normalizeLocale(params.get('locale'))
  const type = params.get('type')
  const t = await getTranslations({ locale, namespace: 'og' })
  const tCatalog = await getTranslations({ locale, namespace: 'games.catalog' })

  const gameId = knownGameId(params.get('game'))
  const gameTitle = gameId ? tCatalog(`${gameId}.title`) : null

  const fonts = await ogFonts()

  // ── Invitation à une table : le partage le plus précieux du produit ──
  if (type === 'invite') {
    const code = sanitizeCode(params.get('code'))
    const host = sanitizeName(params.get('host'))
    const headline =
      host && gameTitle
        ? t('inviteTitle', { host, game: gameTitle })
        : gameTitle
          ? t('inviteTitleAnon', { game: gameTitle })
          : t('inviteTitleBare')
    return new ImageResponse(
      (
        <OgFrame {...ogColors(gameId)}>
          {gameId ? await OgMascot({ gameId }) : await OgHand()}
          <OgBrand />
          <div style={{ position: 'absolute', left: 60, top: 180, bottom: 40, width: 580, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 26 }}>
            <div style={{ display: 'flex', flexShrink: 0, fontSize: headline.length > 46 ? 68 : headline.length > 30 ? 78 : 104, lineHeight: 0.95, letterSpacing: '-0.01em' }}>
              {unbroken(headline)}
            </div>
            {code && (
              <div
                style={{
                  display: 'flex',
                  alignSelf: 'flex-start',
                  flexShrink: 0,
                  padding: '12px 28px 16px',
                  border: `5px solid ${OG_INK}`,
                  borderRadius: 24,
                  background: OG_CARTON,
                  color: OG_INK,
                  fontSize: 72,
                  lineHeight: 0.9,
                  letterSpacing: '0.04em',
                }}
              >
                {`${code.slice(0, 3)} ${code.slice(3)}`}
              </div>
            )}
            <div style={{ display: 'flex', fontSize: 40, lineHeight: 1 }}>{t('inviteFooter')}</div>
          </div>
        </OgFrame>
      ),
      {
        ...OG_SIZE,
        fonts,
        // Une table est éphémère : on laisse les aperçus se rafraîchir vite.
        // noindex : robots.txt laisse passer tout /api/og (cartes de jeu et de
        // marque), cette carte comprise — or son URL porte le pseudo de l'hôte
        // (`host=`). Les robots d'aperçu (WhatsApp, Discord, X, Facebook)
        // ignorent l'en-tête : le partage ne change pas, Google Images ne la
        // garde pas.
        headers: { 'cache-control': 'public, max-age=300', 'x-robots-tag': 'noindex' },
      }
    )
  }

  // ── Page d'un jeu ──
  if (type === 'game' && gameId && gameTitle) {
    return new ImageResponse(
      (
        <OgFrame {...ogColors(gameId)}>
          {await OgMascot({ gameId })}
          <OgBrand />
          <div style={{ position: 'absolute', left: 60, top: 180, bottom: 44, width: 580, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 30 }}>
            <OgTitle title={gameTitle} />
            <div style={{ display: 'flex', fontSize: 46, lineHeight: 1 }}>{t('gameSubtitle')}</div>
          </div>
        </OgFrame>
      ),
      { ...OG_SIZE, fonts, headers: { 'cache-control': 'public, max-age=86400' } }
    )
  }

  // ── Carte de marque (défaut) — la phrase suit enfin la langue du lien ──
  return new ImageResponse(
    (
      <OgFrame {...ogColors(null)}>
        {await OgHand()}
        <div style={{ position: 'absolute', left: 60, top: 80, bottom: 0, width: 580, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 34 }}>
          <OgTitle title="Le Pillaveur" />
          <div style={{ display: 'flex', fontSize: 46, lineHeight: 1 }}>{t('siteTagline')}</div>
        </div>
      </OgFrame>
    ),
    { ...OG_SIZE, fonts, headers: { 'cache-control': 'public, max-age=86400' } }
  )
}
