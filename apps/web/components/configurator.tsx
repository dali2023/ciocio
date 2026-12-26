'use client';
import { Heart } from 'lucide-react';
import { useState } from 'react';
import { price, tr } from '@/lib/i18n';
import type { ProductDetail } from '@/lib/types';
import { ModeToggle, ShopPicker } from './shop-picker';
import { useStore } from './store';
import { Notice, Stepper } from './ui';
export function Configurator({ p }: { p: ProductDetail }) {
  const { t, locale: l, restaurant, cart, add, toast, customer, toggleFav, choose } = useStore(), [sel, setSel] = useState<string[]>(() => p.optionGroups.filter((g) => g.min === 1 && g.max === 1 && !g.dependsOnOptionId && g.options[0]).map((g) => g.options[0].id)), [qty, setQty] = useState(1), [note, setNote] = useState('');
  const offer = p.offers.find((o) => o.restaurantId === restaurant?.id), groups = p.optionGroups.filter((g) => !g.dependsOnOptionId || sel.includes(g.dependsOnOptionId)), chosen = groups.flatMap((g) => g.options.filter((o) => sel.includes(o.id)));
  const base = offer?.price ?? (p.offers.length ? Math.min(...p.offers.map((o) => o.price)) : null), unit = base == null ? null : base + chosen.reduce((a, o) => a + o.priceDelta, 0);
  const missing = groups.find((g) => g.options.filter((o) => sel.includes(o.id)).length < g.min), can = offer?.available && (cart.mode === 'PICKUP' ? offer.pickup : offer.delivery), fav = customer?.favoriteProductIds.includes(p.id);
  const pick = (g: (typeof groups)[0], id: string) => setSel((s) => { const mine = g.options.map((o) => o.id), n = s.filter((x) => mine.includes(x)); let out = g.max === 1 ? (s.includes(id) && g.min === 0 ? s.filter((x) => x !== id) : [...s.filter((x) => !mine.includes(x)), id]) : s.includes(id) ? s.filter((x) => x !== id) : n.length < g.max ? [...s, id] : s; p.optionGroups.filter((d) => d.dependsOnOptionId && !out.includes(d.dependsOnOptionId)).forEach((d) => { const ids = d.options.map((o) => o.id); out = out.filter((x) => !ids.includes(x)); }); return out; });
  return (
    <div>
      <p className="num text-2xl text-cocoa">{unit == null ? t.common.noPrice : <>{!offer && <span className="text-base text-mute">{t.common.from} </span>}{price(unit, l)}</>}</p>
      <div className="mt-6 flex flex-wrap gap-3"><ShopPicker /><ModeToggle /></div>
      {groups.map((g) => <fieldset key={g.id} className="mt-7"><legend className="font-ui font-semibold">{tr(g.name, l)} <span className="font-normal text-mute">({g.min > 0 ? t.common.required : t.common.optional}) {g.max === 1 ? '' : g.min ? t.menu.atLeast(g.min, g.max) : t.menu.upTo(g.max)}</span></legend><div className="mt-3 flex flex-wrap gap-2">{g.options.map((o) => <button key={o.id} type="button" aria-pressed={sel.includes(o.id)} onClick={() => pick(g, o.id)} className="choice"><span className="font-ui text-[.95rem] font-semibold">{tr(o.name, l)}</span>{o.priceDelta !== 0 && <span className="num ms-2 text-mute">{o.priceDelta > 0 ? '+' : '−'}{price(Math.abs(o.priceDelta), l)}</span>}</button>)}</div></fieldset>)}
      {p.offers.length > 0 && <label className="field mt-7"><span>{t.menu.note} <em className="font-normal not-italic text-mute">({t.common.optional})</em></span><textarea className="input" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} /></label>}
      {restaurant && !offer && <div className="mt-6"><Notice>{t.menu.notHere}{p.offers.length > 0 && <span className="mt-2 flex flex-wrap gap-2">{p.offers.map((o) => <button key={o.restaurantId} type="button" className="link" onClick={() => choose(o.restaurantId)}>{tr(o.restaurant, l)}</button>)}</span>}</Notice></div>}
      {offer && !can && <div className="mt-6"><Notice>{t.menu.unavailable}</Notice></div>}
      <div className="mt-7 flex flex-wrap items-center gap-3"><Stepper value={qty} onChange={setQty} less={t.cart.less} more={t.cart.more} /><button type="button" className="btn btn-primary flex-1 sm:flex-none sm:px-9" disabled={!can || !!missing} onClick={() => { add({ productId: p.id, slug: p.slug, name: p.name, image: p.images[0], quantity: qty, optionIds: chosen.map((o) => o.id), optionLabels: chosen.map((o) => o.name), unitPrice: unit!, note: note.trim() || undefined }); toast(t.menu.added); }}>{t.menu.add}{can && unit != null && <span className="num font-normal">{price(unit * qty, l)}</span>}</button>
        {customer && <button type="button" aria-pressed={fav} aria-label={fav ? t.menu.unfavorite : t.menu.favorite} onClick={() => toggleFav(p.id)} className="grid size-12 place-items-center rounded-full border border-beige bg-white text-cocoa"><Heart size={20} fill={fav ? 'currentColor' : 'none'} /></button>}</div>
    </div>
  );
}
