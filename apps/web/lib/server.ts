import 'server-only';
import { cache } from 'react';
import { dict, tr } from './i18n';
import { seo } from './seo';
import { DEFAULT_THEME, defaultMenus, type Menus, type Theme } from './site';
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
export const getDict = cache(async (l: string) => dict(l, (await getSettings()).texts?.[l]));
export const getTheme = cache(async (): Promise<Theme> => ({ ...DEFAULT_THEME, ...Object.fromEntries(Object.entries((await getSettings()).theme ?? {}).filter(([, v]) => v)) as Theme }));
export const getPages = cache(() => get<{ slug: string; title: import('./types').L10n }[]>('/content/pages?type=PAGE').then((x) => x ?? []));
export const getMenus = cache(async (): Promise<Menus> => (await getSettings()).menus ?? defaultMenus(await getPages()));
/** Référencement d'une page du site, remplaçable dans le back-office. */
export async function pageSeo(l: string, k: string, title?: string, description?: string) { const p = (await getSettings()).pages?.[k]; return seo(l, `/${k}`, tr(p?.seoTitle, l) || title, tr(p?.seoDescription, l) || description, p?.image); }
type C = import('./types').Content;
export const getRecipes = cache(() => get<C[]>('/content/pages?type=RECIPE').then((x) => x ?? []));
/** Formations à venir : les dates passées disparaissent d'elles-mêmes, celles sans date sont en dernier. */
export const getCourses = cache(async () => {
  const at = (c: C) => (c.details?.startsAt ? +new Date(c.details.startsAt) : Infinity);
  return ((await get<C[]>('/content/pages?type=COURSE')) ?? []).filter((c) => at(c) > Date.now()).sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b)));
});
export const siteUrl = (process.env.PUBLIC_URL ?? 'http://localhost:3000').replace(/\/$/, '');
/** JSON-LD sans possibilité de fermer la balise script. */
export const ld = (o: unknown) => ({ __html: JSON.stringify(o).replace(/</g, '\\u003c') });
