import { Clock, Mail, MapPin, Phone } from 'lucide-react';
import Link from 'next/link';
import { tr } from '@/lib/i18n';
import { getDict, getMenus, getPages, getRestaurants } from '@/lib/server';
import { homeOf, LEGAL, links } from '@/lib/site';
import { InstallButton } from './pwa';

const SOCIAL = {
  Facebook: <path fill="currentColor" d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4a21 21 0 0 0-2.3-.1c-2.3 0-3.9 1.4-3.9 4v2.2H7.8v3h2.6V21z" />,
  Instagram: <g fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17" cy="7" r=".6" fill="currentColor" /></g>,
  TikTok: <path fill="currentColor" d="M14 3h2.9a4.6 4.6 0 0 0 4 4v3a7.6 7.6 0 0 1-3.9-1.2v6.2a6 6 0 1 1-6-6l.7.1v3.1a3 3 0 1 0 2.3 2.9z" />,
  YouTube: <><rect x="2.5" y="5.5" width="19" height="13" rx="4" fill="none" stroke="currentColor" strokeWidth="1.8" /><path fill="currentColor" d="m10 9 5.2 3-5.2 3z" /></>,
  LinkedIn: <path fill="currentColor" d="M4 9.5h3.2V20H4zM5.6 4a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8zM9.5 9.5h3v1.4c.5-.9 1.6-1.7 3.2-1.7 3.3 0 3.9 2.2 3.9 5V20h-3.2v-5.2c0-1.2 0-2.8-1.7-2.8s-2 1.3-2 2.7V20H9.5z" />,
  WhatsApp: <><path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" d="M4 20l1.2-4A8 8 0 1 1 8.3 19z" /><path fill="currentColor" d="M9.2 8.3c.3-.4.9-.4 1.1 0l.7 1.4-.7.9c.6 1.2 1.5 2 2.7 2.6l.9-.8 1.5.7c.4.2.4.7.1 1.1-1 1.3-2.7 1-4.5-.2-1.9-1.3-3-3.9-1.8-5.7z" /></>,
};
const H = ({ children }: { children: React.ReactNode }) => <h2 className="mb-4 font-ui text-base font-semibold text-sun">{children}</h2>;
const A = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className="inline-block py-1.5 text-cream/85 underline-offset-4 hover:text-cream hover:underline">{children}</Link>;

export async function Footer({ locale, settings, has }: { locale: string; settings: Record<string, any>; has: { recipes: boolean; courses: boolean } }) {
  const t = await getDict(locale), p = `/${locale}`, other = locale === 'ar' ? 'fr' : 'ar';
  const [pages, shops, menus] = await Promise.all([getPages(), getRestaurants(), getMenus()]), legal = pages.filter((x) => LEGAL.includes(x.slug)), since = homeOf(settings.home).story.big;
  const social = Object.keys(SOCIAL).map((n) => [n, settings[n.toLowerCase()]] as const).filter(([, u]) => u?.startsWith('https://'));
  return (
    <footer className="on-dark mt-24 bg-brand text-cream">
      <div className="wrap flex flex-col gap-8 pt-16 pb-12 md:flex-row md:items-center md:justify-between">
        <div><Link href={p} aria-label="CIAO CIAO" className="inline-block text-sun"><span className="wordmark w-52 sm:w-64" /></Link><p className="mt-4 max-w-sm text-lg text-cream/85">{t.foot.tagline}</p></div>
        <div className="flex flex-wrap items-center gap-3">{social.map(([n, u]) => <a key={n} href={u} rel="noopener" aria-label={n} className="grid size-12 place-items-center rounded-full border border-cream/35 hover:border-sun hover:text-sun"><svg viewBox="0 0 24 24" className="size-6" aria-hidden>{SOCIAL[n as keyof typeof SOCIAL]}</svg></a>)}<Link href={`${p}/carte`} className="btn btn-sun">{t.nav.order}</Link></div>
      </div>
      <div className="wrap"><div className="grid grid-cols-2 gap-x-8 gap-y-11 border-t border-cream/15 py-12 lg:grid-cols-[1fr_1fr_1.7fr_1.6fr]">
        <nav aria-label={t.foot.explore}><H>{t.foot.explore}</H><ul>{links(menus.explore, locale, has).map(([h, l]) => <li key={h}><A href={h}>{l}</A></li>)}</ul></nav>
        <nav aria-label={t.foot.house}><H>{t.foot.house}</H><ul>{links(menus.house, locale, has).map(([h, l]) => <li key={h}><A href={h}>{l}</A></li>)}</ul></nav>
        <nav aria-label={t.foot.shops} className="max-lg:col-span-2"><H>{t.foot.shops}</H><ul className="grid grid-cols-2 gap-x-8">{shops.map((r) => <li key={r.id}><A href={`${p}/restaurants/${r.slug}`}>{tr(r.name, locale)}</A></li>)}</ul><Link href={`${p}/restaurants#plan`} className="mt-3 inline-flex items-center gap-2 py-1.5 font-semibold text-sun underline-offset-4 hover:underline"><MapPin size={18} aria-hidden />{t.shop.onMap}</Link></nav>
        <address className="not-italic max-lg:col-span-2"><H>{t.nav.contact}</H><ul className="space-y-3.5 text-cream/85">
          {settings.address && <li className="flex gap-3"><MapPin size={20} className="mt-1 shrink-0 text-beige" aria-hidden /><bdi dir="ltr">{settings.address}</bdi></li>}
          {settings.phone && <li className="flex gap-3"><Phone size={20} className="mt-1 shrink-0 text-beige" aria-hidden /><a className="underline-offset-4 hover:text-cream hover:underline" dir="ltr" href={`tel:${settings.phone.replace(/\s/g, '')}`}>{settings.phone}</a></li>}
          {settings.email && <li className="flex gap-3"><Mail size={20} className="mt-1 shrink-0 text-beige" aria-hidden /><a className="break-all underline-offset-4 hover:text-cream hover:underline" href={`mailto:${settings.email}`}>{settings.email}</a></li>}
          <li className="flex gap-3"><Clock size={20} className="mt-1 shrink-0 text-beige" aria-hidden /><span>{tr(settings.hours, locale) || t.contact.hours}</span></li>
        </ul><InstallButton label={t.foot.install} /></address>
      </div></div>
      <div className="border-t border-cream/15"><div className="wrap flex flex-wrap items-center justify-between gap-x-8 gap-y-2 py-5 text-[.95rem] text-cream/80"><p>© {/^\d{4}$/.test(since ?? '') && `${since}–`}{new Date().getFullYear()} CIAO CIAO. {t.foot.rights}</p><ul className="flex flex-wrap gap-x-6">{legal.map((x) => <li key={x.slug}><A href={`${p}/${x.slug}`}>{tr(x.title, locale)}</A></li>)}<li><a href={`/${other}`} lang={other} hrefLang={other} className="inline-block py-1.5 hover:text-cream hover:underline">{t.nav.other}</a></li></ul></div></div>
    </footer>
  );
}
