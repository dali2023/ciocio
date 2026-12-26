'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useStore } from './store';
import { Field, Notice } from './ui';
export function ContactForm() {
  const { t } = useStore(), [st, setSt] = useState<'idle' | 'busy' | 'ok'>('idle'), [err, setErr] = useState('');
  if (st === 'ok') return <Notice tone="ok">{t.contact.sent}</Notice>;
  return <form className="card grid gap-5 p-6 sm:grid-cols-2 sm:p-8" onSubmit={async (e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.currentTarget)); setSt('busy'); setErr(''); try { await api('/contact', { body: d }); setSt('ok'); } catch (x: any) { setErr(x.message); setSt('idle'); } }}>
    <Field label={t.check.name}><input className="input" name="name" required minLength={2} autoComplete="name" /></Field><Field label={t.check.email}><input className="input" type="email" name="email" required autoComplete="email" /></Field><Field label={t.check.phone} hint={t.common.optional}><input className="input" type="tel" name="phone" autoComplete="tel" dir="ltr" /></Field><Field label={t.contact.category}><select className="input" name="category">{Object.entries(t.contact.categories).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
    <div className="sm:col-span-2"><Field label={t.contact.message}><textarea className="input" name="message" rows={6} required minLength={10} maxLength={4000} /></Field></div><div className="hidden" aria-hidden><input name="website" tabIndex={-1} autoComplete="off" /></div>
    {err && <div className="sm:col-span-2"><Notice tone="bad">{err}</Notice></div>}<div><button className="btn btn-primary" disabled={st === 'busy'}>{t.contact.send}</button></div></form>;
}
