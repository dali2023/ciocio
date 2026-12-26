'use client';
import { Heart, Plus } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { price, tr } from '@/lib/i18n';
import type { Product } from '@/lib/types';
import { useStore } from './store';
export function ProductCard({ p, live, eager }: { p: Product; live?: boolean; eager?: boolean }) {
  const { locale, t, add, toast, customer, toggleFav, cart } = useStore(), name = tr(p.name, locale), href = `/${locale}/produit/${p.slug}`, fav = customer?.favoriteProductIds.includes(p.id);
  const can = live && p.available && (cart.mode === 'PICKUP' ? p.pickup : p.delivery), amount = live ? p.price : p.priceFrom;
  return (
    <article className="group relative flex flex-col">
      <div className="relative aspect-[4/3.4] overflow-hidden rounded-2xl bg-[#e4e1ea]">{p.images[0] && <Image src={p.images[0]} alt="" fill sizes="(max-width:640px) 46vw, (max-width:1024px) 30vw, 19rem" loading={eager ? 'eager' : 'lazy'} className={`object-cover transition-transform duration-500 group-hover:scale-[1.04] ${live && !p.available ? 'opacity-60 grayscale-[.4]' : ''}`} />}
        {live && !can && <span className="absolute start-2.5 top-2.5 rounded-full bg-white px-3 py-1 font-ui text-xs font-semibold">{t.menu.unavailable}</span>}</div>
      <div className="flex flex-1 items-start justify-between gap-2 pt-3"><div><h3 className="font-ui text-[1rem] font-semibold leading-snug"><Link href={href} className="after:absolute after:inset-0">{name}</Link></h3>
        <p className="num mt-0.5 text-cocoa">{amount == null ? <span className="text-mute">{t.common.noPrice}</span> : <>{(!live || p.hasOptions) && <span className="text-mute">{t.common.from} </span>}{price(amount, locale)}</>}</p></div>
        {can && (p.hasOptions ? <Link href={href} className="btn btn-line btn-sm relative z-10 max-sm:hidden">{t.menu.configure}</Link> : <button type="button" aria-label={`${t.menu.add} : ${name}`} className="relative z-10 grid size-11 shrink-0 place-items-center rounded-full bg-cocoa text-white hover:bg-brand" onClick={() => { add({ productId: p.id, slug: p.slug, name: p.name, image: p.images[0], quantity: 1, optionIds: [], optionLabels: [], unitPrice: p.price! }); toast(t.menu.added); }}><Plus size={20} /></button>)}
      </div>
      {customer && <button type="button" aria-pressed={fav} aria-label={fav ? t.menu.unfavorite : t.menu.favorite} onClick={() => toggleFav(p.id)} className="absolute end-2 top-2 z-10 grid size-10 place-items-center rounded-full bg-white/90"><Heart size={18} fill={fav ? 'currentColor' : 'none'} className="text-cocoa" /></button>}
    </article>
  );
}
