import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { getSettings, siteUrl } from '@/lib/server';
export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection();
  if ((await getSettings()).demo) return { rules: { userAgent: '*', disallow: '/' } };
  return { rules: { userAgent: '*', allow: '/', disallow: ['/admin', '/api', '/*/panier', '/*/commander', '/*/commande/', '/*/compte', '/*/demande/', '/*/desabonnement', '/*/reservation/'] }, sitemap: `${siteUrl}/sitemap.xml` };
}
