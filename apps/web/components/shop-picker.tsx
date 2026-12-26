'use client';
import { MapPin } from 'lucide-react';
import { useState } from 'react';
import { tr } from '@/lib/i18n';
import type { Mode } from '@/lib/types';
import { orderable, useStore } from './store';
import { Dialog } from './ui';
export function ModeToggle() {
  const { cart, setMode, restaurant, restaurants, t } = useStore();
  const can = (m: Mode) => (restaurant ? orderable(restaurant, m) : restaurants.some((r) => orderable(r, m)));
  return <div role="group" aria-label={t.check.mode} className="inline-flex rounded-full bg-white p-1">{(['PICKUP', 'DELIVERY'] as const).map((m) => <button key={m} type="button" disabled={!can(m)} aria-pressed={cart.mode === m} onClick={() => setMode(m)} className={`min-h-10 rounded-full px-5 font-ui text-sm font-semibold disabled:opacity-40 ${cart.mode === m ? 'bg-brand text-white' : 'hover:bg-cream'}`}>{m === 'PICKUP' ? t.shop.pickup : t.shop.delivery}</button>)}</div>;
}
export function ShopPicker({ service }: { service?: 'reservation' }) {
  const { restaurants, restaurant, choose, locale, t, cart } = useStore(), [open, setOpen] = useState(false);
  const list = restaurants.map((r) => ({ r, ok: service ? r.services.reservation : orderable(r, cart.mode) })).sort((a, b) => Number(b.ok) - Number(a.ok));
  return <>
    <button type="button" onClick={() => setOpen(true)} className="flex min-h-12 items-center gap-3 rounded-full border border-beige bg-white py-2 pe-5 ps-4 text-start hover:border-cocoa"><MapPin size={20} className="shrink-0 text-caramel" /><span className="font-ui text-[.95rem] font-semibold">{restaurant ? tr(restaurant.name, locale) : t.shop.choose}</span>{restaurant && <span className="link text-sm text-cocoa">{t.shop.change}</span>}</button>
    <Dialog open={open} onClose={() => setOpen(false)} title={t.shop.choose} closeLabel={t.nav.close}><ul className="grid gap-2">{list.map(({ r, ok }) => <li key={r.id}><button type="button" disabled={!ok} aria-pressed={restaurant?.id === r.id} onClick={() => { choose(r.id); setOpen(false); }} className="choice flex w-full items-center justify-between gap-3"><span><strong className="font-ui font-semibold">{tr(r.name, locale)}</strong><span className="block text-[.92rem] text-mute"><bdi dir="ltr">{r.address}, {r.city}</bdi></span></span><span className={`shrink-0 text-sm font-bold ${r.isOpen ? 'text-ok' : 'text-mute'}`}>{ok ? (r.isOpen ? t.shop.open : t.shop.closed) : t.menu.unavailable}</span></button></li>)}</ul></Dialog>
  </>;
}
