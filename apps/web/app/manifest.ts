import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { tr } from '@/lib/i18n';
import { getDict, getSettings, getTheme } from '@/lib/server';
import { DEFAULT_THEME } from '@/lib/site';
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  await connection(); const [t, s, c] = await Promise.all([getDict('fr'), getSettings(), getTheme()]);
  return { id: '/', name: 'CIAO CIAO', short_name: 'CIAO CIAO', description: tr(s.seoDescription, 'fr') || t.foot.tagline, start_url: '/', scope: '/', display: 'standalone', orientation: 'any', background_color: c.brand!, theme_color: c.brand!, lang: 'fr',
    icons: c.icon !== DEFAULT_THEME.icon ? [{ src: c.icon!, sizes: '512x512' }] : [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }, { src: '/icons/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }] };
}
