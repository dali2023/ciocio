'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Restaurant } from '@/lib/types';
import { orderable, useStore } from './store';
export function ShopActions({ r }: { r: Restaurant }) {
  const { choose, locale, t } = useStore(), router = useRouter(), go = (p: string) => { choose(r.id); router.push(`/${locale}${p}`); };
  return <div className="flex flex-wrap gap-3">{orderable(r) && <button className="btn btn-primary" onClick={() => go('/carte')}>{t.shop.orderHere}</button>}{r.services.reservation && <button className="btn btn-line" onClick={() => go('/reserver')}>{t.shop.bookHere}</button>}{r.phone && <a className="btn btn-line" href={`tel:${r.phone.replace(/\s/g, '')}`}>{t.common.call}</a>}</div>;
}
export function MapEmbed({ query, title }: { query: string; title: string }) {
  const { t } = useStore(), [on, setOn] = useState(false), q = encodeURIComponent(query);
  return <div>{on ? <iframe title={title} loading="lazy" referrerPolicy="no-referrer" className="aspect-[4/3] w-full rounded-2xl border-0" src={`https://www.google.com/maps?q=${q}&output=embed`} /> : <button type="button" onClick={() => setOn(true)} className="grid aspect-[4/3] w-full place-content-center gap-1 rounded-2xl bg-sand text-center hover:bg-beige/60"><strong className="font-ui">{t.shop.map}</strong><span className="text-sm text-mute">{t.shop.mapNote}</span></button>}<a className="link mt-3 inline-block text-cocoa" rel="noopener" href={`https://www.google.com/maps/dir/?api=1&destination=${q}`}>{t.shop.directions}</a></div>;
}
