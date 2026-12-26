import 'server-only';
import { cache } from 'react';
const base = process.env.API_URL ?? 'http://localhost:4000';
export async function get<T>(path: string, revalidate = 30): Promise<T | null> {
  const r = await fetch(`${base}/api/v1${path}`, { headers: { 'x-internal-key': process.env.INTERNAL_KEY ?? '' }, ...(revalidate ? { next: { revalidate } } : { cache: 'no-store' as const }) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`API ${path} : ${r.status}`);
  return r.json();
}
export const getRestaurants = cache(() => get<import('./types').Restaurant[]>('/restaurants').then((x) => x ?? []));
export const getCategories = cache(() => get<import('./types').Category[]>('/categories').then((x) => x ?? []));
export const getSettings = cache(() => get<Record<string, any>>('/content/settings').then((x) => x ?? {}));
export const siteUrl = (process.env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, '');
/** JSON-LD sans possibilité de fermer la balise script. */
export const ld = (o: unknown) => ({ __html: JSON.stringify(o).replace(/</g, '\\u003c') });
