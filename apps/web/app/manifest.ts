import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return { id: '/', name: 'CIAO CIAO', short_name: 'CIAO CIAO', description: 'Croissanterie, pâtisserie et glacerie depuis 1997.', start_url: '/', scope: '/', display: 'standalone', orientation: 'any', background_color: '#3e2e2c', theme_color: '#3e2e2c', lang: 'fr',
    icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icons/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] };
}
