'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useStore } from './store';
import { Field, Notice } from './ui';

export function CourseForm({ courseId }: { courseId: string }) {
  const { t, locale: l } = useStore(), [st, setSt] = useState<'idle' | 'busy' | 'ok'>('idle'), [err, setErr] = useState('');
  if (st === 'ok') return <Notice tone="ok">{t.learn.sent} {t.ticket.keep}</Notice>;
  return <form className="card grid gap-5 p-6" onSubmit={async (e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.currentTarget)); setSt('busy'); setErr(''); try { await api('/contact', { body: { ...d, category: 'formation', courseId, locale: l } }); setSt('ok'); } catch (x: any) { setErr(x.message); setSt('idle'); } }}>
    <div><h2 className="text-2xl">{t.learn.request}</h2><p className="mt-1 text-mute">{t.learn.requestNote}</p></div>
    <Field label={t.check.name}><input className="input" name="name" required minLength={2} autoComplete="name" /></Field>
    <Field label={t.check.phone}><input className="input" type="tel" name="phone" required autoComplete="tel" dir="ltr" /></Field>
    <Field label={t.check.email}><input className="input" type="email" name="email" required autoComplete="email" /></Field>
    <Field label={t.learn.extra}><textarea className="input" name="message" rows={4} required minLength={10} maxLength={2000} /></Field>
    <div className="hidden" aria-hidden><input name="website" tabIndex={-1} autoComplete="off" /></div>
    {err && <Notice tone="bad">{err}</Notice>}<button className="btn btn-primary" disabled={st === 'busy'}>{t.learn.request}</button></form>;
}
