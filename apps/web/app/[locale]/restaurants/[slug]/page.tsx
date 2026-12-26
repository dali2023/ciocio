import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { MapEmbed, ShopActions } from '@/components/shop-actions';
import { openText, price, tr, weekday } from '@/lib/i18n';
import { directionsUrl, placeUrl } from '@/lib/maps';
import { seo } from '@/lib/seo';
import { get, ld, siteUrl, getDict } from '@/lib/server';
import type { L10n, Restaurant } from '@/lib/types';
type P = { params: Promise<{ locale: string; slug: string }> };
const load = (s: string) => get<Restaurant>(`/restaurants/${encodeURIComponent(s)}`);
const DAYS = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export async function generateMetadata({ params }: P): Promise<Metadata> { const { locale, slug } = await params, r = await load(slug); return r ? seo(locale, `/restaurants/${slug}`, `${tr(r.name, locale)}, ${r.city}`, `${r.address}, ${r.city}`, r.image) : {}; }
export default async function Page({ params }: P) {
  const { locale: l, slug } = await params, t = await getDict(l), r = await load(slug); if (!r) notFound();
  const loy = await get<{ active: boolean; earnPoints: number; earnPer: number; rewards: { id: string; name: L10n; points: number }[] }>(`/restaurants/${r.id}/loyalty/rules`), open = r.hours.filter((h) => h.service === 'OPENING'), name = tr(r.name, l);
  return <div className="wrap py-10">
    <script type="application/ld+json" dangerouslySetInnerHTML={ld({ '@context': 'https://schema.org', '@type': 'Bakery', name: `CIAO CIAO ${name}`, url: `${siteUrl}/${l}/restaurants/${slug}`, telephone: r.phone, hasMap: placeUrl(r), ...(r.lat != null && r.lng != null ? { geo: { '@type': 'GeoCoordinates', latitude: r.lat, longitude: r.lng } } : {}), ...(r.image ? { image: new URL(r.image, siteUrl).href } : {}), address: { '@type': 'PostalAddress', streetAddress: r.address, addressLocality: r.city, addressCountry: 'TN' }, openingHoursSpecification: open.map((h) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: DAYS[h.weekday], opens: h.open, closes: h.open === h.close ? '23:59' : h.close })) })} />
    <div className="grid items-center gap-8 lg:grid-cols-[1fr_1.2fr] lg:gap-14"><div><p className={`font-ui font-semibold ${r.isOpen ? 'text-ok' : 'text-mute'}`}>{openText(r, t)}</p><h1 className="mt-2 text-[clamp(2.4rem,5vw,4.2rem)]">{name}</h1><p className="mt-4 text-lg"><bdi dir="ltr">{r.address}</bdi><br />{r.city}</p>{r.phone && <p className="mt-2 text-lg"><a className="link whitespace-nowrap" dir="ltr" href={`tel:${r.phone.replace(/\s/g, '')}`}>{r.phone}</a></p>}{r.description && <p className="mt-4">{tr(r.description, l)}</p>}<div className="mt-7"><ShopActions r={r} /></div></div>
      <div className="relative aspect-[3/2] overflow-hidden rounded-2xl bg-brand">{r.image ? <Image src={r.image} alt={name} fill preload sizes="(max-width:1024px) 92vw, 42rem" className="object-cover" /> : <span className="grid h-full place-items-center text-sun"><span className="wordmark w-56" /></span>}</div></div>
    <div className="mt-16 grid gap-12 md:grid-cols-2 lg:gap-20"><section><h2 className="text-3xl">{t.shop.hours}</h2>{!open.length ? <p className="mt-5 text-lg">{t.shop.noHours}{r.phone && <> : <a className="link whitespace-nowrap" dir="ltr" href={`tel:${r.phone.replace(/\s/g, '')}`}>{r.phone}</a></>}</p> : <dl className="mt-5">{[1, 2, 3, 4, 5, 6, 7].map((d) => { const hs = open.filter((h) => h.weekday === d); return <div key={d} className="flex justify-between border-b border-beige/70 py-2.5"><dt className="first-letter:uppercase">{weekday(d, l)}</dt><dd className="num">{!hs.length ? t.shop.closed : hs.map((h) => (h.open === h.close ? t.shop.always : <span key={h.open} dir="ltr" className="block">{h.open} – {h.close}</span>))}</dd></div>; })}</dl>}</section>
      <section><h2 className="mb-5 text-3xl">{t.shop.map}</h2><MapEmbed r={r} title={name} /><a className="btn btn-line mt-4" rel="noopener" target="_blank" href={directionsUrl(r)}>{t.shop.directions}</a></section>
      {!!r.zones?.length && <section><h2 className="text-3xl">{t.shop.zones}</h2><ul className="mt-5 space-y-4">{r.zones.map((z) => <li key={z.name}><p>{z.sectors.length ? z.sectors.join(', ') : z.name}</p><p className="num text-mute">{t.shop.fee} {price(z.fee, l)}, {t.shop.min} {price(z.minOrder, l)}. {t.check.eta(z.etaMinutes)}</p></li>)}</ul></section>}
      {loy?.active && <section><h2 className="text-3xl">{t.shop.loyalty}</h2><p className="mt-5">{t.shop.loyaltyRule(loy.earnPoints, price(loy.earnPer, l))}</p><ul className="mt-3 space-y-1">{loy.rewards.map((w) => <li key={w.id} className="flex justify-between border-b border-beige/70 py-2"><span>{tr(w.name, l)}</span><strong className="num">{w.points} {t.shop.points}</strong></li>)}</ul></section>}</div>
  </div>;
}
