'use client';
import { MapPin } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { tr } from '@/lib/i18n';
import { directionsUrl, embedUrl } from '@/lib/maps';
import type { Restaurant } from '@/lib/types';
import { orderable, useStore } from './store';
export function ShopActions({ r }: { r: Restaurant }) {
  const { choose, locale, t } = useStore(), router = useRouter(), go = (p: string) => { choose(r.id); router.push(`/${locale}${p}`); };
  return <div className="flex flex-wrap gap-3">{orderable(r) && <button className="btn btn-primary" onClick={() => go('/carte')}>{t.shop.orderHere}</button>}{r.services.reservation && <button className="btn btn-line" onClick={() => go('/reserver')}>{t.shop.bookHere}</button>}{r.phone && <a className="btn btn-line" href={`tel:${r.phone.replace(/\s/g, '')}`}>{t.common.call}</a>}</div>;
}
/** Rien n'est chargé depuis Google avant que le visiteur ne le demande. */
export function MapEmbed({ r, title, on, load, className = 'aspect-[4/3]' }: { r: Restaurant; title: string; on?: boolean; load?: () => void; className?: string }) {
  const { t } = useStore(), [own, setOwn] = useState(false);
  return on ?? own ? <iframe key={r.id} title={title} loading="lazy" referrerPolicy="no-referrer" allowFullScreen className={`w-full rounded-2xl border-0 bg-sand ${className}`} src={embedUrl(r)} />
    : <button type="button" onClick={load ?? (() => setOwn(true))} className={`grid w-full place-content-center justify-items-center gap-2 rounded-2xl bg-sand p-6 text-center hover:bg-beige/60 ${className}`}><MapPin size={34} strokeWidth={1.5} className="text-caramel" /><strong className="font-ui text-lg">{t.shop.map}</strong><span className="text-mute">{t.shop.mapNote}</span></button>;
}
export function ShopLocator() {
  const { restaurants, locale, t } = useStore(), [id, setId] = useState(restaurants[0]?.id), [on, setOn] = useState(false), sel = restaurants.find((r) => r.id === id), box = useRef<HTMLDivElement>(null);
  if (!sel) return null;
  const pick = (r: Restaurant) => { setId(r.id); setOn(true); if (matchMedia('(max-width: 1023px)').matches) box.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  return <section id="plan" className="mt-10 grid scroll-mt-24 items-start gap-6 lg:grid-cols-[1fr_1.35fr] lg:gap-8">
    <div className="card divide-y divide-sand overflow-hidden lg:max-h-[38rem] lg:overflow-y-auto">{[...new Set(restaurants.map((r) => r.city))].map((city) => <div key={city} className="p-4"><h2 className="px-3 pb-2 text-2xl">{t.shop.cities[city] ?? city}</h2><ul className="space-y-1">{restaurants.filter((r) => r.city === city).map((r) => <li key={r.id} className={`rounded-xl ${r.id === id ? 'bg-cream' : ''}`}>
      <button type="button" aria-pressed={r.id === id} onClick={() => pick(r)} className="flex w-full items-start gap-3 rounded-xl p-3 text-start hover:bg-cream"><MapPin size={20} className={`mt-1 shrink-0 ${r.id === id ? 'text-cocoa' : 'text-caramel'}`} aria-hidden /><span className="flex-1"><strong className="font-ui font-semibold">{tr(r.name, locale)}</strong><span className="block text-mute"><bdi dir="ltr">{r.address}</bdi></span></span><span className={`shrink-0 text-sm font-bold ${r.isOpen ? 'text-ok' : 'text-mute'}`}>{r.isOpen ? t.shop.open : t.shop.closed}</span></button>
      {r.id === id && <p className="flex flex-wrap gap-x-6 gap-y-1 pb-3 pe-3 ps-11"><a className="link py-1 font-semibold text-cocoa" rel="noopener" target="_blank" href={directionsUrl(r)}>{t.shop.directions}</a>{r.phone && <a className="link py-1 text-cocoa" href={`tel:${r.phone.replace(/\s/g, '')}`}>{t.common.call}</a>}<Link className="link py-1 text-cocoa" href={`/${locale}/restaurants/${r.slug}`}>{t.shop.hours}</Link></p>}</li>)}</ul></div>)}</div>
    <div ref={box} className="lg:sticky lg:top-24"><MapEmbed r={sel} title={`CIAO CIAO ${tr(sel.name, locale)}`} on={on} load={() => setOn(true)} className="aspect-[4/3] lg:aspect-auto lg:h-[38rem]" /></div>
  </section>;
}
