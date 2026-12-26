import { dict, tr } from './i18n';
import type { L10n } from './types';
/** Présentation d'origine. Le back-office (Site) remplace chaque rubrique ; ce fichier ne sert que tant qu'elle n'a pas été enregistrée. */
export type Item = { label: L10n; link: string };
export type Block = { k: string; on: boolean; title?: L10n };
export type Story = { big?: string; title?: L10n; text?: L10n; cta?: L10n; link?: string; image?: string | null };
export type Occasion = { label: L10n; link: string; image?: string | null };
export type Home = { blocks: Block[]; story: Story; occasions: Occasion[]; featured: number };
export type Menus = { header: Item[]; explore: Item[]; house: Item[] };
export type Theme = Record<string, string | null | undefined>;

const fr = dict('fr'), ar = dict('ar'), two = (f: (t: typeof fr) => string): L10n => ({ fr: f(fr), ar: f(ar) });
export const COLORS: [string, string, string][] = [['brand', '#3e2e2c', 'Fond foncé : en-tête, bannière, pied de page'], ['sun', '#f8d958', 'Accent : logo et boutons'], ['cream', '#f6efe5', 'Fond des pages'], ['sand', '#ecdfcd', 'Fond des blocs'], ['beige', '#d8bea0', 'Lignes et bordures'], ['cocoa', '#704b38', 'Boutons et liens'], ['caramel', '#96603c', 'Icônes et grands chiffres'], ['ink', '#35271f', 'Texte'], ['mute', '#75614f', 'Texte secondaire']];
export const DEFAULT_THEME: Theme = { logo: '/images/ciao-wordmark.png', badge: '/images/logo.png', icon: '/icons/icon-512.png', ...Object.fromEntries(COLORS.map(([k, v]) => [k, v])) };
/** Titres des blocs de l'accueil, dans l'ordre d'origine. */
export const BLOCKS: Record<string, { l: string; title: L10n }> = {
  services: { l: 'Retrait, livraison, table', title: null }, universe: { l: 'Familles de produits', title: two((t) => t.home.universe) }, featured: { l: 'Produits favoris', title: two((t) => t.home.featured) }, story: { l: 'Notre histoire', title: null },
  occasions: { l: 'Événements', title: two((t) => t.home.occasion) }, shops: { l: 'Boutiques', title: two((t) => t.home.shops) }, recipes: { l: 'Recettes', title: two((t) => t.learn.recipesTitle) }, courses: { l: 'Formations', title: two((t) => t.learn.coursesTitle) }, reviews: { l: 'Avis', title: two((t) => t.home.reviews) }, news: { l: 'Actualités', title: two((t) => t.home.news) },
};
export const DEFAULT_HOME: Home = {
  blocks: Object.entries(BLOCKS).map(([k, b]) => ({ k, on: true, ...(b.title ? { title: b.title } : {}) })), featured: 8,
  story: { big: '1997', title: two((t) => t.home.since), text: two((t) => t.home.sinceText), cta: two((t) => t.home.readStory), link: '/notre-histoire', image: '/images/geste.webp' },
  occasions: [{ image: '/images/produits/jungle.webp', link: '/carte/gateaux-anniversaire', label: two((t) => t.home.birthday) }, { image: '/images/produits/ceremonie.webp', link: '/carte/gateaux-fiancailles', label: two((t) => t.home.engagement) }, { image: '/images/produits/gateaux-soiree-opera.webp', link: '/carte/gateaux-soirees', label: two((t) => t.home.party) }],
};
const M = { menu: { link: '/carte', label: two((t) => t.nav.menu) }, shops: { link: '/restaurants', label: two((t) => t.nav.shops) }, book: { link: '/reserver', label: two((t) => t.nav.book) }, recipes: { link: '/recettes', label: two((t) => t.nav.recipes) }, courses: { link: '/formations', label: two((t) => t.nav.courses) }, story: { link: '/notre-histoire', label: two((t) => t.nav.story) }, contact: { link: '/contact', label: two((t) => t.nav.contact) } };
export const LEGAL = ['mentions-legales', 'confidentialite', 'conditions-generales'];
export const defaultMenus = (pages: { slug: string; title: L10n }[]): Menus => ({
  header: [M.menu, M.shops, M.book, M.recipes, M.courses, M.story, M.contact], explore: [M.menu, M.book, M.recipes, M.courses],
  house: [...pages.filter((x) => !LEGAL.includes(x.slug)).map((x) => ({ link: `/${x.slug}`, label: x.title })), M.contact],
});
/** Un bloc ajouté dans une version future du site reste visible, à la fin. */
export const homeOf = (v?: Partial<Home> | null): Home => { const b = (v?.blocks ?? DEFAULT_HOME.blocks).filter((x) => BLOCKS[x.k]); return { blocks: [...b, ...DEFAULT_HOME.blocks.filter((d) => !b.some((x) => x.k === d.k))], story: { ...DEFAULT_HOME.story, ...v?.story }, occasions: v?.occasions ?? DEFAULT_HOME.occasions, featured: v?.featured ?? DEFAULT_HOME.featured }; };
export const href = (link: string, l: string) => (link.startsWith('/') && !/^\/(fr|ar)(\/|$)/.test(link) ? `/${l}${link === '/' ? '' : link}` : link);
export const links = (items: Item[], l: string, has: { recipes: boolean; courses: boolean }) => items.filter((x) => (x.link !== '/recettes' || has.recipes) && (x.link !== '/formations' || has.courses)).map((x) => [href(x.link, l), tr(x.label, l)] as const);
export const themeVars = (t: Theme) => Object.fromEntries([...COLORS.filter(([k]) => t[k]).map(([k]) => [`--color-${k}`, t[k]]), ...(t.logo ? [['--logo', `url("${t.logo}")`]] : [])]) as React.CSSProperties;
/** Lisibilité selon le WCAG : 4,5 au minimum pour un texte courant. */
export const contrast = (a: string, b: string) => { const L = (h: string) => { const [r, g, c] = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * c; }; const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };
