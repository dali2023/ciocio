'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { tr } from '@/lib/i18n';
import { SlotPicker } from './slots';
import { useStore } from './store';
import { Field, Notice, Stepper } from './ui';
export function Booking() {
  const { t, locale: l, restaurants, restaurant, customer, ready } = useStore(), router = useRouter(), list = restaurants.filter((r) => r.services.reservation), [rid, setRid] = useState<string | null>(null), [party, setParty] = useState(2), [slot, setSlot] = useState<string | null>(null), [c, setC] = useState({ name: '', phone: '', email: '', comment: '' }), [err, setErr] = useState(''), [busy, setBusy] = useState(false), r = list.find((x) => x.id === rid);
  useEffect(() => { if (ready && !rid && restaurant?.services.reservation) setRid(restaurant.id); }, [ready]); // eslint-disable-line
  useEffect(() => { if (customer) setC((x) => ({ ...x, name: x.name || `${customer.firstName} ${customer.lastName}`, phone: x.phone || customer.phone || '', email: x.email || customer.email || '' })); }, [customer]);
  const f = (k: keyof typeof c) => ({ value: c[k], onChange: (e: any) => setC({ ...c, [k]: e.target.value }) });
  return <div className="wrap max-w-4xl py-12"><h1 className="text-[clamp(2.4rem,5vw,4rem)]">{t.book.title}</h1><p className="mt-4 max-w-2xl text-lg">{t.book.intro}</p>{!list.length ? <div className="mt-8"><Notice>{t.book.none}</Notice></div> :
    <form className="mt-10 space-y-11" onSubmit={async (e) => { e.preventDefault(); if (!slot || busy) return; setBusy(true); setErr(''); try { const x = await api('/reservations', { body: { restaurantId: rid, startsAt: slot, partySize: party, contactName: c.name, contactPhone: c.phone, contactEmail: c.email || undefined, comment: c.comment || undefined, locale: l } }); router.push(`/${l}/reservation/${x.id}?t=${x.trackingToken}`); } catch (x: any) { setErr(x.message); setBusy(false); } }}>
      <section><h2 className="mb-4 text-2xl">{t.check.shop}</h2><div className="grid gap-2 sm:grid-cols-2">{list.map((x) => <button key={x.id} type="button" className="choice" aria-pressed={x.id === rid} onClick={() => { setRid(x.id); setSlot(null); setParty(Math.min(party, x.rules.resMaxParty)); }}><strong className="font-ui">{tr(x.name, l)}</strong><span className="block text-mute"><bdi dir="ltr">{x.address}, {x.city}</bdi></span></button>)}</div></section>
      {r && <><section><h2 className="mb-4 text-2xl">{t.book.people}</h2><Stepper value={party} onChange={(n) => { setParty(n); setSlot(null); }} max={r.rules.resMaxParty} less={t.cart.less} more={t.cart.more} /><p className="mt-3 text-mute">{t.book.group(r.rules.resMaxParty)} <a className="link" dir="ltr" href={`tel:${r.phone?.replace(/\s/g, '')}`}>{r.phone}</a></p></section>
        <section><h2 className="mb-4 text-2xl">{t.check.when}</h2><SlotPicker key={r.id} restaurantId={r.id} service="RESERVATION" days={r.rules.resMaxDays} party={party} value={slot} onChange={setSlot} /></section>
        <section><h2 className="mb-4 text-2xl">{t.check.contact}</h2><div className="grid gap-5 sm:grid-cols-2"><Field label={t.check.name}><input className="input" required minLength={2} maxLength={120} autoComplete="name" {...f('name')} /></Field><Field label={t.check.phone}><input className="input" type="tel" dir="ltr" required autoComplete="tel" {...f('phone')} /></Field><Field label={t.check.email} hint={t.common.optional}><input className="input" type="email" autoComplete="email" {...f('email')} /></Field><Field label={t.book.comment} hint={t.common.optional}><input className="input" maxLength={500} {...f('comment')} /></Field></div></section>
        {err && <Notice tone="bad">{err}</Notice>}<button className="btn btn-primary" disabled={!slot || busy}>{busy ? t.check.submitting : t.book.submit}</button></>}
    </form>}</div>;
}
