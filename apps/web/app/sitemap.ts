import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { get, getCategories, getRestaurants, siteUrl } from '@/lib/server';
import type { Product } from '@/lib/types';
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const [cats, rs, ps, pages] = await Promise.all([getCategories(), getRestaurants(), get<Product[]>('/products'), get<{ slug: string }[]>('/content/pages')]);
  const paths = ['', '/carte', '/restaurants', '/reserver', '/contact', ...cats.map((c) => `/carte/${c.slug}`), ...rs.map((r) => `/restaurants/${r.slug}`), ...(ps ?? []).map((p) => `/produit/${p.slug}`), ...(pages ?? []).map((p) => `/${p.slug}`)];
  return paths.map((p) => ({ url: `${siteUrl}/fr${p}`, alternates: { languages: { fr: `${siteUrl}/fr${p}`, ar: `${siteUrl}/ar${p}` } } }));
}
