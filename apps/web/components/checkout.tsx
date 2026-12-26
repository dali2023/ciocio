'use client';
import { LocateFixed } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { price, tr } from '@/lib/i18n';
import type { L10n } from '@/lib/types';
import { Totals, useQuote } from './cart-view';
import { ModeToggle, ShopPicker } from './shop-picker';
import { SlotPicker } from './slots';
import { useStore } from './store';
import { Field, Notice } from './ui';

import { PROMO_KEY } from './promo';
type Addr = { sector: string; line: string; details: string; lat?: number; lng?: number };
const KEY = 'cc.pending';
export function Checkout() {
  const { t, locale: l, cart, ready, restaurant, restaurants, customer, authReady, choose, clear } = useStore(), router = useRouter();
  const [addr, setAddr] = useState<Addr>({ sector: '', line: '', details: '' }), [sectors, setSectors] = useState<string[]>([]), [saved, setSaved] = useState<(Addr & { id: string; label: string; isDefault: boolean })[]>([]), [slot, setSlot] = useState<string | null>(null), [c, setC] = useState({ name: '', phone: '', email: '' }), [pay, setPay] = useState<'ON_RECEIPT' | 'ONLINE'>('ON_RECEIPT'), [note, setNote] = useState(''), [code, setCode] = useState(''), [coupon, setCoupon] = useState(''), [reward, setReward] = useState(''), [loy, setLoy] = useState<{ restaurantId: string; balance: number; rewards: { id: string; name: L10n; points: number }[] }[]>([]), [others, setOthers] = useState<{ restaurantId: string; name: L10n; fee: number }[]>([]), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [unknown, setUnknown] = useState(false);
  const delivery = cart.mode === 'DELIVERY', address = delivery && addr.sector ? { ...addr, line: addr.line.trim().length >= 3 ? addr.line : '---', details: addr.details || undefined } : undefined;
  const { quote, err: qErr, refresh } = useQuote({ address, couponCode: coupon || undefined, rewardId: reward || undefined });
  const mine = loy.find((x) => x.restaurantId === restaurant?.id), usable = mine?.rewards.filter((r) => r.points <= mine.balance) ?? [], out = quote?.issues.some((i) => i.code === 'OUT_OF_ZONE');
  useEffect(() => { api('/delivery/sectors').then(setSectors).catch(() => {}); setUnknown(!!localStorage.getItem(KEY)); setCode(localStorage.getItem(PROMO_KEY) ?? ''); }, []);
  useEffect(() => { if (!customer) return; setC((x) => ({ name: x.name || `${customer.firstName} ${customer.lastName}`, phone: x.phone || customer.phone || '', email: x.email || customer.email || '' })); api('/customers/me/loyalty').then(setLoy).catch(() => {}); api('/customers/me/addresses').then((a) => { setSaved(a); const d = a.find((x: any) => x.isDefault); if (d) use(d); }).catch(() => {}); }, [customer]);
  useEffect(() => { setSlot(null); setReward(''); if (restaurant && !restaurant.rules.payOnReceipt && restaurant.rules.payOnline) setPay('ONLINE'); else setPay('ON_RECEIPT'); }, [restaurant?.id, cart.mode]);
  useEffect(() => { if (out) api(`/delivery/restaurants?sector=${encodeURIComponent(addr.sector)}${addr.lat ? `&lat=${addr.lat}&lng=${addr.lng}` : ''}`).then(setOthers).catch(() => setOthers([])); }, [out, addr.sector, addr.lat, addr.lng]);
  const use = (a: any) => setAddr({ sector: a.sector, line: a.line, details: a.details ?? '', lat: a.lat ?? undefined, lng: a.lng ?? undefined });

  /** Envoie (ou renvoie à l'identique) la commande : la clé d'idempotence garantit l'absence de doublon. */
  const send = async (p: { key: string; body: any }) => {
    setBusy(true); setErr('');
    try {
      const o = await api('/orders', { body: p.body, headers: { 'Idempotency-Key': p.key } });
      localStorage.removeItem(KEY); const url = `/${l}/commande/${o.id}?t=${o.trackingToken}`; clear();
      if (o.paymentMethod === 'ONLINE' && o.status === 'SUBMITTED') { try { const r = await api('/payments/intent', { body: { orderId: o.id, token: o.trackingToken } }); location.assign(r.redirectUrl); return; } catch { /* le paiement reste possible depuis la page de suivi */ } }
      router.push(url);
    } catch (e) {
      const x = e as ApiError; if (x.status === 0 || x.status >= 500) setUnknown(true); else { localStorage.removeItem(KEY); setUnknown(false); setErr(x.code === 'TOTAL_CHANGED' ? t.check.totalChanged : x.message); refresh(); if (x.code === 'SLOT_UNAVAILABLE') setSlot(null); }
      setBusy(false);
    }
  };
  if (!ready) return <div className="wrap py-14"><div className="skeleton h-96" /></div>;
  if (unknown) return <div className="wrap max-w-xl py-24 text-center"><h1 className="text-3xl">{t.check.title}</h1><div className="mt-6"><Notice>{t.check.verifying}</Notice></div><button className="btn btn-primary mt-6" disabled={busy} onClick={() => { const p = localStorage.getItem(KEY); if (p) send(JSON.parse(p)); else setUnknown(false); }}>{busy ? t.check.submitting : t.check.verify}</button></div>;
  if (!cart.lines.length && !busy) return <div className="wrap py-24 text-center"><h1 className="text-4xl">{t.cart.empty}</h1><Link className="btn btn-primary mt-8" href={`/${l}/carte`}>{t.home.seeAll}</Link></div>;
  const needLogin = authReady && !customer && restaurant && !restaurant.rules.guestCheckout, blocked = !quote || quote.issues.length > 0 || !slot || busy || !!needLogin || (delivery && !addr.sector), H = ({ children }: { children: React.ReactNode }) => <h2 className="mb-4 text-2xl">{children}</h2>;
  return (
    <form className="wrap py-10" onSubmit={(e) => { e.preventDefault(); if (blocked) return; const body = { restaurantId: cart.restaurantId, fulfillment: cart.mode, items: cart.lines.map(({ productId, quantity, optionIds, note: n }) => ({ productId, quantity, optionIds, note: n })), ...(delivery ? { address: { ...addr, details: addr.details || undefined } } : {}), couponCode: coupon || undefined, rewardId: reward || undefined, slotStart: slot === 'asap' ? undefined : slot, paymentMethod: pay, contactName: c.name, contactPhone: c.phone, contactEmail: c.email || undefined, note: note || undefined, locale: l, expectedTotal: quote.total }; const p = { key: crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(''), body }; localStorage.setItem(KEY, JSON.stringify(p)); send(p); }}>
      <h1 className="text-[clamp(2.2rem,5vw,3.5rem)]">{t.check.title}</h1>
      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.7fr_1fr]"><div className="space-y-11">
        <section><H>{t.check.mode}</H><div className="flex flex-wrap gap-3"><ModeToggle /><ShopPicker /></div></section>
        {delivery && <section><H>{t.check.address}</H>{saved.length > 0 && <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label={t.check.savedAddress}>{saved.map((a) => <button key={a.id} type="button" className="choice" aria-pressed={a.line === addr.line && a.sector === addr.sector} onClick={() => use(a)}><strong className="font-ui">{a.label}</strong><span className="block text-mute">{a.line}</span></button>)}</div>}
          <div className="grid gap-5 sm:grid-cols-2"><Field label={t.check.sector}><select className="input" required value={addr.sector} onChange={(e) => setAddr({ ...addr, sector: e.target.value })}><option value="">{t.check.chooseSector}</option>{[...new Set([...sectors, ...(addr.sector ? [addr.sector] : [])])].map((s) => <option key={s}>{s}</option>)}</select></Field><Field label={t.check.line}><input className="input" required minLength={3} maxLength={250} autoComplete="street-address" value={addr.line} onChange={(e) => setAddr({ ...addr, line: e.target.value })} /></Field><Field label={t.check.details} hint={t.common.optional}><input className="input" maxLength={250} value={addr.details} onChange={(e) => setAddr({ ...addr, details: e.target.value })} /></Field><div className="self-end"><button type="button" className="btn btn-line btn-sm" onClick={() => navigator.geolocation?.getCurrentPosition((g) => setAddr((a) => ({ ...a, lat: g.coords.latitude, lng: g.coords.longitude })), () => {})}><LocateFixed size={17} />{addr.lat ? t.check.located : t.check.locate}</button></div></div>
          {out && <div className="mt-5"><Notice>{others.length ? <>{t.check.notServed} {others.map((o) => <button key={o.restaurantId} type="button" className="link me-3" onClick={() => choose(o.restaurantId)}>{tr(o.name, l)} ({price(o.fee, l)})</button>)}</> : quote!.issues.find((i) => i.code === 'OUT_OF_ZONE')!.message}</Notice></div>}{quote?.zone && <p className="mt-3 text-ok">{t.check.eta(quote.zone.etaMinutes)}</p>}</section>}
        {restaurant && <section><H>{t.check.when}</H><SlotPicker key={restaurant.id + cart.mode} restaurantId={restaurant.id} service={cart.mode} days={restaurant.rules.orderMaxDays} value={slot} onChange={setSlot} allowAsap /></section>}
        <section><H>{t.check.contact}</H>{authReady && !customer && <p className="-mt-2 mb-4 text-mute"><Link className="link" href={`/${l}/compte?retour=commander`}>{t.auth.login}</Link>. {t.check.login}</p>}<div className="grid gap-5 sm:grid-cols-2"><Field label={t.check.name}><input className="input" required minLength={2} maxLength={120} autoComplete="name" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></Field><Field label={t.check.phone}><input className="input" type="tel" dir="ltr" required autoComplete="tel" value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} /></Field><Field label={t.check.email} hint={t.common.optional}><input className="input" type="email" autoComplete="email" value={c.email} onChange={(e) => setC({ ...c, email: e.target.value })} /></Field><Field label={t.check.note} hint={t.common.optional}><input className="input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></Field></div></section>
        {restaurant && <section><H>{t.check.payment}</H><div className="flex flex-wrap gap-2">{restaurant.rules.payOnReceipt && <button type="button" className="choice font-ui font-semibold" aria-pressed={pay === 'ON_RECEIPT'} onClick={() => setPay('ON_RECEIPT')}>{t.check.onReceipt[cart.mode]}</button>}{restaurant.rules.payOnline && <button type="button" className="choice font-ui font-semibold" aria-pressed={pay === 'ONLINE'} onClick={() => setPay('ONLINE')}>{t.check.online}</button>}</div></section>}
      </div>
      <aside className="card space-y-5 p-6 lg:sticky lg:top-24"><h2 className="text-2xl">{t.check.summary}</h2><ul className="space-y-1.5">{cart.lines.map((x, i) => <li key={i} className="flex justify-between gap-3"><span><span className="num">{x.quantity} ×</span> {tr(x.name, l)}</span><span className="num shrink-0">{price((quote?.lines[i]?.unitPrice ?? x.unitPrice) * x.quantity, l)}</span></li>)}</ul>
        <div><label className="label" htmlFor="coupon">{t.check.coupon}</label><div className="mt-1.5 flex gap-2"><input id="coupon" className="input uppercase" value={code} onChange={(e) => setCode(e.target.value)} /><button type="button" className="btn btn-line btn-sm" onClick={() => setCoupon(code.trim())}>{t.check.apply}</button></div></div>
        {usable.length > 0 && <Field label={t.check.reward}><select className="input" value={reward} onChange={(e) => setReward(e.target.value)}><option value="">{t.check.noReward}</option>{usable.map((r) => <option key={r.id} value={r.id}>{tr(r.name, l)} ({r.points} {t.shop.points})</option>)}</select></Field>}
        {quote && <Totals q={quote} />}{delivery && !addr.sector && <p className="text-mute">{t.check.needAddress}</p>}{quote?.issues.filter((i) => i.code !== 'OUT_OF_ZONE').map((i) => <Notice key={i.message}>{i.message}</Notice>)}{(err || qErr) && <Notice tone="bad">{err || qErr}</Notice>}{needLogin && <Notice>{t.check.loginRequired}</Notice>}
        <button className="btn btn-primary w-full" disabled={blocked}>{busy ? t.check.submitting : t.check.submit}</button></aside></div>
    </form>
  );
}
