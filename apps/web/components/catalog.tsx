'use client';
import { Search } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { tr } from '@/lib/i18n';
import type { Category, Product } from '@/lib/types';
import { ProductCard } from './product-card';
import { ModeToggle, ShopPicker } from './shop-picker';
import { orderable, useStore } from './store';
import { Notice } from './ui';
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Sans <Suspense> autour : une hydratation en deux temps se décale quand le panier est restauré entre-temps. */
export function Catalog({ categories, products, current }: { categories: Category[]; products: Product[]; current?: Category }) {
  const { t, locale, restaurant, ready, setMode } = useStore(), sp = useSearchParams(), [q, setQ] = useState(''), [only, setOnly] = useState(false), [live, setLive] = useState<{ id: string; categories: Category[]; products: Product[] } | null>(null), [err, setErr] = useState(''), [n, setN] = useState(0);
  useEffect(() => { const m = sp.get('mode'); if (ready && (m === 'PICKUP' || m === 'DELIVERY')) setMode(m); /* eslint-disable-next-line */ }, [ready]);
  useEffect(() => { if (!restaurant || !orderable(restaurant)) { setLive(null); return; } let on = true; setErr(''); api(`/restaurants/${restaurant.id}/catalog`).then((r) => on && setLive({ id: restaurant.id, ...r })).catch((e) => on && setErr(e.message)); return () => { on = false; }; }, [restaurant, n]);
  const isLive = !!live && live.id === restaurant?.id, all = isLive ? live!.products : products, cats = isLive ? live!.categories : categories;
  const tops = cats.filter((c) => !c.parentId), root = current?.parentId ? cats.find((c) => c.id === current.parentId) : current, subs = root ? cats.filter((c) => c.parentId === root.id) : [];
  const shown = useMemo(() => all.filter((p) => { if (current && p.categoryId !== current.id && !cats.some((c) => c.id === p.categoryId && c.parentId === current.id)) return false; if (only && isLive && !p.available) return false; return !q || norm(`${p.name?.fr} ${p.name?.ar ?? ''} ${p.sku}`).includes(norm(q)); }), [all, cats, current, only, q, isLive]);
  const groups = cats.filter((c) => shown.some((p) => p.categoryId === c.id)), chip = (on: boolean) => `inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-5 font-ui text-[.94rem] font-semibold ${on ? 'bg-brand text-white' : 'bg-white hover:bg-sand'}`;
  return (
    <div className="wrap py-10">
      <h1 className="text-[clamp(2.4rem,5vw,4rem)]">{current ? tr(current.name, locale) : t.menu.title}</h1>
      <div className="mt-6 flex flex-wrap items-center gap-3"><ShopPicker /><ModeToggle /><label className="relative min-w-60 flex-1 md:max-w-xs md:ms-auto"><span className="sr-only">{t.menu.search}</span><Search size={18} className="absolute start-4 top-1/2 -translate-y-1/2 text-mute" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.menu.search} className="input !rounded-full !ps-11" /></label></div>
      <nav aria-label={t.menu.title} className="sticky top-[4.5rem] z-20 -mx-5 mt-5 overflow-x-auto bg-cream px-5 py-3 [scrollbar-width:none]"><ul className="flex gap-2"><li><Link className={chip(!current)} href={`/${locale}/carte`} aria-current={!current ? 'page' : undefined}>{t.common.all}</Link></li>{tops.map((c) => <li key={c.id}><Link className={chip(root?.id === c.id)} href={`/${locale}/carte/${c.slug}`} aria-current={current?.id === c.id ? 'page' : undefined}>{tr(c.name, locale)}</Link></li>)}</ul></nav>
      {subs.length > 0 && <ul aria-label={t.menu.subs} className="mt-2 flex flex-wrap gap-x-6 gap-y-1">{subs.map((c) => <li key={c.id}><Link href={`/${locale}/carte/${c.slug}`} aria-current={current?.id === c.id ? 'page' : undefined} className={`inline-block py-2 ${current?.id === c.id ? 'font-bold underline decoration-caramel decoration-2 underline-offset-8' : 'text-cocoa hover:underline'}`}>{tr(c.name, locale)}</Link></li>)}</ul>}
      <div className="mt-4 space-y-3">{ready && !restaurant && <p className="text-mute">{t.menu.pickShop}</p>}{restaurant && !orderable(restaurant) && <Notice>{t.menu.noOrder}</Notice>}{err && <Notice tone="bad">{err} <button className="link" onClick={() => setN(n + 1)}>{t.common.retry}</button></Notice>}{isLive && <label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-cocoa" checked={only} onChange={(e) => setOnly(e.target.checked)} />{t.menu.availableOnly}</label>}</div>
      {!shown.length ? <div className="py-20 text-center"><p className="text-xl">{t.menu.none}</p>{(q || only) && <button className="btn btn-line mt-5" onClick={() => { setQ(''); setOnly(false); }}>{t.menu.clear}</button>}</div>
        : groups.map((c, gi) => <section key={c.id} className="pt-10">{c.id !== current?.id && <h2 className="mb-6 text-3xl">{tr(c.name, locale)}</h2>}<div className="grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">{shown.filter((p) => p.categoryId === c.id).map((p, i) => <ProductCard key={p.id} p={p} live={isLive} eager={gi === 0 && i < 4} />)}</div></section>)}
    </div>
  );
}
