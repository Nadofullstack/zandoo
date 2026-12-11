import { defineConfig } from 'vite'
import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    babel({ presets: [reactCompilerPreset()] }),

    /*
     * Application installable (PWA).
     * - L'appli (JS, CSS, polices, icônes) est téléchargée à l'installation : ouverture instantanée.
     * - Lectures de l'API : réseau d'abord, cache en secours (consultation hors connexion).
     * - Compte, panier, paiement, abonnement, messagerie, notifications et administration :
     *   jamais en cache (toujours la donnée à jour, rien de sensible gardé sur l'appareil).
     * - Mise à jour proposée à l'utilisateur (registerType 'prompt'), jamais imposée.
     */
    VitePWA({
      registerType: 'prompt',
      injectRegister: false, // enregistré par <BanniereMiseAJour />
      includeAssets: ['icons/favicon-32.png', 'icons/favicon-64.png', 'icons/apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'ZANDOO — Achetez. Vendez. Progressez.',
        short_name: 'ZANDOO',
        description: "La marketplace d'Afrique de l'Ouest : achetez, vendez et livrez en toute simplicité.",
        lang: 'fr',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'any',
        background_color: '#011023',
        theme_color: '#011023',
        categories: ['shopping', 'business'],
        icons: [
          { src: '/icons/icone-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icone-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Catalogue', url: '/catalogue', icons: [{ src: '/icons/icone-192.png', sizes: '192x192' }] },
          { name: 'Mes commandes', url: '/mes-commandes', icons: [{ src: '/icons/icone-192.png', sizes: '192x192' }] },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/socket\.io\//],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Données sensibles ou qui doivent toujours être fraîches : réseau uniquement
            urlPattern: ({ url }) =>
              /^\/api\/(auth|admin|messagerie|notifications|paiements|parametres\/hors-ligne|acheteur\/panier|acheteur\/paiements|acheteur\/boutiques\/[^/]+\/abonnement|vendeur\/abonnement)(\/|$)/.test(url.pathname),
            handler: 'NetworkOnly',
          },
          {
            // Autres lectures de l'API : réseau d'abord, cache si le réseau ne répond pas
            urlPattern: ({ url, request }) => request.method === 'GET' && url.pathname.startsWith('/api/'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'zandoo-api',
              networkTimeoutSeconds: 8,
              expiration: { maxEntries: 400, maxAgeSeconds: 7 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Pièces jointes privées de la messagerie (Cloudinary « authenticated ») :
            // jamais conservées dans le cache de l'application sur l'appareil
            urlPattern: ({ url }) => url.hostname === 'res.cloudinary.com' && url.pathname.includes('/authenticated/'),
            handler: 'NetworkOnly',
          },
          {
            // Photos produits, boutiques, publicités : affichées depuis le cache, rafraîchies en arrière-plan
            urlPattern: ({ request }) => request.destination === 'image',
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'zandoo-images',
              expiration: { maxEntries: 500, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Police Hanken Grotesk (Google Fonts)
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'zandoo-polices',
              expiration: { maxEntries: 20, maxAgeSeconds: 365 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
      devOptions: { enabled: false },
    }),
  ],
})
