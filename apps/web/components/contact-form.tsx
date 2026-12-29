'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useStore } from './store';
import { Field, Notice } from './ui';

/** « link » rattache le message à une commande ou à une réservation : le sujet est alors connu. */
export function ContactForm({ link, who }: { link?: Record<string, string>; who?: { name?: string; email?: string | null } }) {
  const { t, locale: l, customer } = useStore(), [done, setDone] = useState<{ id: string; number: string; token: string } | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  if (done) return <Notice tone="ok"><p>{t.contact.sent}</p><p className="mt-1">{t.ticket.number} : <strong className="num" dir="ltr">{done.number}</strong>. {t.ticket.keep}</p><p className="mt-2"><Link className="link font-bold" href={`/${l}/demande/${done.id}?t=${done.token}`}>{t.ticket.follow}</Link></p></Notice>;
  const name = who?.name ?? (customer ? `${customer.firstName} ${customer.lastName}` : ''), email = who?.email ?? customer?.email ?? '';
  return <form key={customer?.id ?? ''} className="card grid gap-5 p-6 sm:grid-cols-2 sm:p-8" onSubmit={async (e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.currentTarget)); setBusy(true); setErr(''); try { setDone(await api('/contact', { body: { category: 'general', ...d, ...Object.fromEntries(Object.entries(link ?? {}).filter(([, v]) => v)), locale: l } })); } catch (x: any) { setErr(x.message); } setBusy(false); }}>
    <Field label={t.check.name}><input className="input" name="name" required minLength={2} autoComplete="name" defaultValue={name} /></Field><Field label={t.check.email}><input className="input" type="email" name="email" required autoComplete="email" defaultValue={email} /></Field>
    {!link && <><Field label={t.check.phone} hint={t.common.optional}><input className="input" type="tel" name="phone" autoComplete="tel" dir="ltr" defaultValue={customer?.phone ?? ''} /></Field><Field label={t.contact.category}><select className="input" name="category">{Object.entries(t.contact.categories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field></>}
    <div className="sm:col-span-2"><Field label={t.contact.message}><textarea className="input" name="message" rows={link ? 4 : 6} required minLength={10} maxLength={4000} /></Field></div><div className="hidden" aria-hidden><input name="website" tabIndex={-1} autoComplete="off" /></div>
    {err && <div className="sm:col-span-2"><Notice tone="bad">{err}</Notice></div>}<div><button className="btn btn-primary" disabled={busy}>{t.contact.send}</button></div></form>;
}
