const basePath = process.env.NEXT_PUBLIC_BASE_PATH || '';

// Politique de sécurité du contenu : restreint les sources autorisées tout en
// restant compatible avec le runtime Next.js, Tailwind (styles inline),
// canvas/confetti (blob/data en images et médias, worker blob: pour le rendu
// hors thread principal), le HMR en développement (ws/wss) et
// Google Identity Services (script + iframe + XHR vers accounts.google.com).
const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://accounts.google.com",
  // Sans worker-src, un Worker retombe sur script-src, où 'self' ne couvre
  // jamais blob: — canvas-confetti (new Worker(blob)) échouait en silence à
  // CHAQUE écran de fin et dessinait sur le thread principal.
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' ws: wss: https://accounts.google.com",
  "media-src 'self' data: blob:",
  "frame-src 'self' https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
  {
    // microphone=(self) : requis pour le vocal WebRTC (getUserMedia). Sans ça,
    // le micro est bloqué au niveau de la PAGE et échoue « alors que la
    // permission navigateur est accordée ». camera/geolocation restent coupés.
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(self), geolocation=(), browsing-topics=()',
  },
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
];

// Version du site sur chaque réponse : une page restée ouverte pendant un
// déploiement refuse le contenu d'une autre version (src/lib/version-guard.ts).
const buildSha = process.env.NEXT_PUBLIC_BUILD_SHA;
const buildHeader = buildSha ? [{ key: 'x-lp-build', value: buildSha }] : [];

const createNextIntlPlugin = require('next-intl/plugin')

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [...securityHeaders, ...buildHeader],
      },
    ];
  },
  async redirects() {
    return [
      {
        // Doublon d'hôte : www servait une copie du site en 200, Google l'indexait à côté du domaine nu.
        source: '/:path*',
        has: [{ type: 'host', value: 'www.lepillaveur.fr' }],
        destination: 'https://lepillaveur.fr/:path*',
        statusCode: 301,
      },
      {
        // Les règles n'existent qu'en français : redirection PERMANENTE des
        // URLs nues (indexées par Google à côté des /fr/ — signal divisé).
        // Les autres pages nues restent sur la détection de langue next-intl.
        source: '/regles/:gameId',
        destination: '/fr/regles/:gameId',
        permanent: true,
      },
      {
        // Même cas que les règles : les listes /idees n'existent qu'en français.
        source: '/idees/:slug',
        destination: '/fr/idees/:slug',
        permanent: true,
      },
    ];
  },
  ...(basePath ? { basePath, assetPrefix: basePath } : {}),
  reactStrictMode: true,
  eslint: {
    // Activer la vérification ESLint pendant le build
    ignoreDuringBuilds: false,
  },
  // Activer la vérification des types pour le build
  typescript: {
    ignoreBuildErrors: false,
    // Sans les fichiers de test : Next ignore leurs erreurs, mais les lire
    // dépassait la mémoire du VPS. `npm run deploy` les vérifie avant l'envoi.
    tsconfigPath: 'tsconfig.build.json',
  },
  // next/image n'est pas utilisé dans l'application : on désactive l'Image
  // Optimizer pour supprimer l'endpoint /_next/image (réduction de la surface
  // d'attaque : DoS via remotePatterns, content injection, cache poisoning).
  images: {
    unoptimized: true,
  },
  // Compression pour améliorer les performances
  compress: true,
  // Optimiser pour les appareils mobiles
  experimental: {
    // Désactivation de l'optimisation CSS qui requiert le module 'critters'
    // optimizeCss: true, 
    scrollRestoration: true,
  }
};

module.exports = withNextIntl(nextConfig); 