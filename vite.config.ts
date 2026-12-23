import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

// https://vite.dev/config/
export default defineConfig(({ command }) => {
  // GitHub Pages serve em usuario.github.io/<repo>/ — só no build, dev server usa raiz
  const base = command === 'build' ? '/RachaScore/' : '/'

  return {
    base,
    // versão do app (fonte única: package.json), exibida em Novidades
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        // prompt: versão nova fica esperando e o app mostra "Nova versão disponível"
        // (UpdatePrompt) — não recarrega sozinho no meio de uma partida
        registerType: 'prompt',
        base,
        manifest: {
          id: base,
          name: 'RachaScore',
          short_name: 'RachaScore',
          description: 'Organiza rachas de futebol e vôlei do seu grupo de amigos',
          theme_color: '#0a0a0a',
          background_color: '#0a0a0a',
          display: 'standalone',
          start_url: base,
          scope: base,
          icons: [
            { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
            { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          // assume a página já na 1ª visita: sem isso a versão nova não controla essa página
          // e o "Atualizar" (UpdatePrompt) não recarrega
          clientsClaim: true,
          globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        },
      }),
    ],
  }
})
