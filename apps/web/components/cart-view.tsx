'use client';
import { Trash2 } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { price, tr } from '@/lib/i18n';
import type { Product, Quote } from '@/lib/types';
import { ProductCard } from './product-card';
import { ModeToggle, ShopPicker } from './shop-picker';
import { useStore } from './store';
import { Notice, Stepper } from './ui';
/** Recalcul serveur du panier ; seul ce total fait foi. */
export function useQuote(extra: Record<string, unknown> = {}) {
  const { cart, ready } = useStore(), [quote, setQuote] = useState<Quote | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [n, setN] = useState(0);
  const body = cart.restaurantId && cart.lines.length ? JSON.stringify({ restaurantId: cart.restaurantId, fulfillment: cart.mode, items: cart.lines.map(({ productId, quantity, optionIds, note }) => ({ productId, quantity, optionIds, note })), ...extra }) : '';
  useEffect(() => { if (!ready || !body) { setQuote(null); return; } let on = true; setBusy(true); const h = setTimeout(() => api<Quote>('/cart/validate', { body: JSON.parse(body) }).then((q) => { if (on) { setQuote(q); setErr(''); } }).catch((e) => on && (setErr(e.message), setQuote(null))).finally(() => on && setBusy(false)), 250); return () => { on = false; clearTimeout(h); }; }, [body, ready, n]);
  return { quote, err, busy, refresh: () => setN((x) => x + 1) };
}
export function Totals({ q }: { q: Quote }) { const { t, locale: l, cart } = useStore(), row = 'flex justify-between'; return <dl className="num space-y-2"><div className={row}><dt>{t.cart.subtotal}</dt><dd>{price(q.subtotal, l)}</dd></div>{q.discount > 0 && <div className={`${row} text-ok`}><dt>{t.cart.discount}</dt><dd>−{price(q.discount, l)}</dd></div>}{cart.mode === 'DELIVERY' && <div className={row}><dt>{t.cart.delivery}</dt><dd>{q.zone ? price(q.deliveryFee, l) : '—'}</dd></div>}<div className={`${row} border-t border-beige pt-3 font-ui text-xl font-bold`}><dt>{t.cart.total}</dt><dd>{price(q.total, l)}</dd></div></dl>; }
export function CartView() {
  const { t, locale: l, cart, ready, setQty, restaurant } = useStore(), { quote, err, busy, refresh } = useQuote();
  if (!ready) return <div className="wrap py-14"><div className="skeleton h-64" /></div>;
  if (!cart.lines.length) return <div className="wrap py-24 text-center"><h1 className="text-4xl">{t.cart.empty}</h1><p className="mt-3 text-lg text-mute">{t.cart.emptyText}</p><Link className="btn btn-primary mt-8" href={`/${l}/carte`}>{t.home.seeAll}</Link></div>;
  return <div className="wrap py-10"><h1 className="text-[clamp(2.2rem,5vw,3.5rem)]">{t.cart.title}</h1><div className="mt-6 flex flex-wrap gap-3"><ShopPicker /><ModeToggle /></div>
    <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.7fr_1fr]"><div><ul className="divide-y divide-beige/70 border-y border-beige/70">{cart.lines.map((x, i) => { const iss = quote?.issues.filter((s) => s.line === i) ?? [], ql = quote?.lines.length === cart.lines.length ? quote.lines[i] : undefined; return <li key={x.productId + x.optionIds.join() + (x.note ?? '')} className="flex gap-4 py-5"><span className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-sand sm:size-24">{x.image && <Image src={x.image} alt="" fill sizes="96px" className="object-cover" />}</span><div className="min-w-0 flex-1"><div className="flex justify-between gap-3"><Link href={`/${l}/produit/${x.slug}`} className="font-ui font-semibold hover:underline">{tr(x.name, l)}</Link><span className="num shrink-0 font-bold">{price(ql?.total ?? x.unitPrice * x.quantity, l)}</span></div>{x.optionLabels.length > 0 && <p className="text-mute">{x.optionLabels.map((o) => tr(o, l)).join(', ')}</p>}{x.note && <p className="text-mute">« {x.note} »</p>}{iss.map((s) => <p key={s.message} className="mt-1 text-bad">{s.message}</p>)}<div className="mt-3 flex items-center gap-3"><Stepper value={x.quantity} onChange={(n) => setQty(i, n)} less={t.cart.less} more={t.cart.more} /><button className="grid size-11 place-items-center rounded-full text-mute hover:bg-sand hover:text-bad" aria-label={`${t.cart.remove} ${tr(x.name, l)}`} onClick={() => setQty(i, 0)}><Trash2 size={19} /></button></div></div></li>; })}</ul><Together /></div>
      <aside className="card space-y-5 p-6 lg:sticky lg:top-24">{!restaurant && <Notice>{t.menu.pickShop}</Notice>}{err && <Notice tone="bad">{err} <button className="link" onClick={refresh}>{t.common.retry}</button></Notice>}{quote && <Totals q={quote} />}{quote?.issues.filter((s) => s.line === undefined).map((s) => <Notice key={s.message}>{s.message}</Notice>)}{quote && !quote.issues.length ? <Link className="btn btn-primary w-full" aria-busy={busy} href={`/${l}/commander`}>{t.cart.checkout}</Link> : <button className="btn btn-primary w-full" disabled>{quote?.issues.length ? t.cart.fix : t.cart.checkout}</button>}</aside></div></div>;
}

/** Produits que d'autres clients de la boutique ont pris avec ceux du panier. Rien à montrer : rien ne s'affiche. */
function Together() {
  const { t, cart } = useStore(), [ps, setPs] = useState<Product[]>([]), shop = cart.restaurantId, ids = [...new Set(cart.lines.map((x) => x.productId))].sort().join(',');
  useEffect(() => { if (!shop || !ids) return; let on = true; api<string[]>(`/suggestions?restaurantId=${shop}&ids=${ids}`).then(async (s) => { const all = s.length ? await api<Product[]>(`/products?restaurantId=${shop}`) : []; if (on) setPs(s.map((id) => all.find((p) => p.id === id)).filter((p): p is Product => !!p && !!p.available && (cart.mode === 'PICKUP' ? !!p.pickup : !!p.delivery)).slice(0, 3)); }).catch(() => {}); return () => { on = false; }; }, [shop, ids, cart.mode]);
  return ps.length ? <section className="mt-10"><h2 className="text-2xl">{t.ticket.together}</h2><div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3">{ps.map((p) => <ProductCard key={p.id} p={p} live />)}</div></section> : null;
}
