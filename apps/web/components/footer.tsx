import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import Link from 'next/link';
import { dict, tr } from '@/lib/i18n';
import { get, getRestaurants } from '@/lib/server';
import type { L10n } from '@/lib/types';
import { InstallButton } from './pwa';

const LEGAL = ['mentions-legales', 'confidentialite', 'conditions-generales'];
const SOCIAL = {
  Facebook: <path fill="currentColor" d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4a21 21 0 0 0-2.3-.1c-2.3 0-3.9 1.4-3.9 4v2.2H7.8v3h2.6V21z" />,
  Instagram: <g fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17" cy="7" r=".6" fill="currentColor" /></g>,
};
const H = ({ children }: { children: React.ReactNode }) => <h2 className="mb-4 font-ui text-base font-semibold text-sun">{children}</h2>;
const A = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className="inline-block py-1.5 text-cream/85 underline-offset-4 hover:text-cream hover:underline">{children}</Link>;

export async function Footer({ locale, settings, recipes, courses }: { locale: string; settings: Record<string, any>; recipes: boolean; courses: boolean }) {
  const t = dict(locale), p = `/${locale}`, other = locale === 'ar' ? 'fr' : 'ar';
  const [pages, shops] = await Promise.all([get<{ slug: string; title: L10n }[]>('/content/pages?type=PAGE').then((x) => x ?? []), getRestaurants()]);
  const legal = pages.filter((x) => LEGAL.includes(x.slug)), house = pages.filter((x) => !LEGAL.includes(x.slug));
  const social = (['Facebook', 'Instagram'] as const).map((n) => [n, settings[n.toLowerCase()]] as const).filter(([, u]) => u?.startsWith('https://'));
  const explore = [['/carte', t.nav.menu], ['/reserver', t.nav.book], ...(recipes ? [['/recettes', t.nav.recipes]] : []), ...(courses ? [['/formations', t.nav.courses]] : [])];
  return (
    <footer className="on-dark mt-24 bg-brand text-cream">
      <div className="wrap flex flex-col gap-8 pt-16 pb-12 md:flex-row md:items-center md:justify-between">
        <div><Link href={p} aria-label="CIAO CIAO" className="inline-block text-sun"><span className="wordmark w-52 sm:w-64" /></Link><p className="mt-4 max-w-sm text-lg text-cream/85">{t.foot.tagline}</p></div>
        <div className="flex flex-wrap items-center gap-3">{social.map(([n, u]) => <a key={n} href={u} rel="noopener" aria-label={n} className="grid size-12 place-items-center rounded-full border border-cream/35 hover:border-sun hover:text-sun"><svg viewBox="0 0 24 24" className="size-6" aria-hidden>{SOCIAL[n]}</svg></a>)}<Link href={`${p}/carte`} className="btn btn-sun">{t.nav.order}</Link></div>
      </div>
      <div className="wrap"><div className="grid grid-cols-2 gap-x-8 gap-y-11 border-t border-cream/15 py-12 lg:grid-cols-[1fr_1fr_1.7fr_1.6fr]">
        <nav aria-label={t.foot.explore}><H>{t.foot.explore}</H><ul>{explore.map(([h, l]) => <li key={h}><A href={p + h}>{l}</A></li>)}</ul></nav>
        <nav aria-label={t.foot.house}><H>{t.foot.house}</H><ul>{house.map((x) => <li key={x.slug}><A href={`${p}/${x.slug}`}>{tr(x.title, locale)}</A></li>)}<li><A href={`${p}/contact`}>{t.nav.contact}</A></li></ul></nav>
        <nav aria-label={t.foot.shops} className="max-lg:col-span-2"><H>{t.foot.shops}</H><ul className="grid grid-cols-2 gap-x-8">{shops.map((r) => <li key={r.id}><A href={`${p}/restaurants/${r.slug}`}>{tr(r.name, locale)}</A></li>)}</ul><Link href={`${p}/restaurants#plan`} className="mt-3 inline-flex items-center gap-2 py-1.5 font-semibold text-sun underline-offset-4 hover:underline"><MapPin size={18} aria-hidden />{t.shop.onMap}</Link></nav>
        <address className="not-italic max-lg:col-span-2"><H>{t.nav.contact}</H><ul className="space-y-3.5 text-cream/85">
          {settings.address && <li className="flex gap-3"><MapPin size={20} className="mt-1 shrink-0 text-beige" aria-hidden /><bdi dir="ltr">{settings.address}</bdi></li>}
          {settings.phone && <li className="flex gap-3"><Phone size={20} className="mt-1 shrink-0 text-beige" aria-hidden /><a className="underline-offset-4 hover:text-cream hover:underline" dir="ltr" href={`tel:${settings.phone.replace(/\s/g, '')}`}>{settings.phone}</a></li>}
          {settings.email && <li className="flex gap-3"><Mail size={20} className="mt-1 shrink-0 text-beige" aria-hidden /><a className="break-all underline-offset-4 hover:text-cream hover:underline" href={`mailto:${settings.email}`}>{settings.email}</a></li>}
          <li className="flex gap-3"><Clock size={20} className="mt-1 shrink-0 text-beige" aria-hidden /><span>{t.contact.hours}</span></li>
        </ul><InstallButton label={t.foot.install} /></address>
      </div></div>
      <div className="border-t border-cream/15"><div className="wrap flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-5 text-[.95rem] text-cream/80"><p>© 1997–{new Date().getFullYear()} CIAO CIAO. {t.foot.rights}</p><ul className="flex flex-wrap gap-x-6">{legal.map((x) => <li key={x.slug}><A href={`${p}/${x.slug}`}>{tr(x.title, locale)}</A></li>)}<li><a href={`/${other}`} lang={other} hrefLang={other} className="inline-block py-1.5 hover:text-cream hover:underline">{t.nav.other}</a></li></ul></div></div>
    </footer>
  );
}
