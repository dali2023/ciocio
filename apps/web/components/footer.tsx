import Image from 'next/image';
import Link from 'next/link';
import { dict, tr } from '@/lib/i18n';
import { get } from '@/lib/server';
import type { L10n } from '@/lib/types';
import { InstallButton } from './pwa';

export async function Footer({ locale, settings, recipes, courses }: { locale: string; settings: Record<string, any>; recipes: boolean; courses: boolean }) {
  const t = dict(locale), p = `/${locale}`, pages = (await get<{ slug: string; title: L10n }[]>('/content/pages?type=PAGE')) ?? [], ext = (u?: string) => (u?.startsWith('https://') ? u : undefined);
  return (
    <footer className="on-dark mt-24 bg-brand text-cream"><div className="wrap grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.3fr]">
      <div><Image src="/images/logo.png" alt="CIAO CIAO, depuis 1997" width={104} height={104} /><p className="mt-4 max-w-xs text-cream/85">{t.foot.tagline}</p><InstallButton label={t.foot.install} /></div>
      <nav aria-label={t.foot.explore}><h2 className="mb-3 font-ui text-base font-semibold">{t.foot.explore}</h2><ul className="space-y-2 text-cream/85">{[['/carte', t.nav.menu], ['/restaurants', t.nav.shops], ['/reserver', t.nav.book], ...(recipes ? [['/recettes', t.nav.recipes]] : []), ...(courses ? [['/formations', t.nav.courses]] : [])].map(([h, l]) => <li key={h}><Link className="hover:underline" href={p + h}>{l}</Link></li>)}</ul></nav>
      <nav aria-label={t.foot.help}><h2 className="mb-3 font-ui text-base font-semibold">{t.foot.help}</h2><ul className="space-y-2 text-cream/85"><li><Link className="hover:underline" href={`${p}/contact`}>{t.nav.contact}</Link></li>{pages.map((x) => <li key={x.slug}><Link className="hover:underline" href={`${p}/${x.slug}`}>{tr(x.title, locale)}</Link></li>)}</ul></nav>
      <address className="space-y-2 not-italic text-cream/85"><h2 className="mb-3 font-ui text-base font-semibold text-cream">{t.nav.contact}</h2>{settings.address && <p><bdi dir="ltr">{settings.address}</bdi></p>}{settings.phone && <p><a className="hover:underline" dir="ltr" href={`tel:${settings.phone.replace(/\s/g, '')}`}>{settings.phone}</a></p>}{settings.email && <p><a className="hover:underline" href={`mailto:${settings.email}`}>{settings.email}</a></p>}<p className="flex gap-4 pt-1">{ext(settings.facebook) && <a className="link" href={settings.facebook} rel="noopener">Facebook</a>}{ext(settings.instagram) && <a className="link" href={settings.instagram} rel="noopener">Instagram</a>}</p></address>
    </div><p className="wrap border-t border-white/15 py-5 text-sm text-cream/75">© {new Date().getFullYear()} CIAO CIAO. {t.foot.rights}</p></footer>
  );
}
