'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';
import { dateTime } from '@/lib/i18n';
import { useStore } from './store';
import { useLive } from './tracking';
import { Badge, Field, Notice } from './ui';

export function TicketView({ id }: { id: string }) {
  const { t, locale: l } = useStore(), { d, err, load, token, setErr } = useLive(`/tickets/${id}`), [busy, setBusy] = useState(false), [text, setText] = useState(''), [n, setN] = useState(0), [note, setNote] = useState('');
  if (!d) return <div className="wrap max-w-3xl py-14">{err ? <Notice tone="bad">{err} <button className="link" onClick={load}>{t.common.retry}</button></Notice> : <div className="skeleton h-72" />}</div>;
  const act = (path: string, body: object, after: () => void) => async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setErr(''); try { await api(`/tickets/${id}/${path}`, { body: { ...body, ...(token ? { token } : {}) } }); after(); await load(); } catch (x: any) { setErr(x.message); } setBusy(false); };
  return <div className="wrap max-w-3xl py-12"><p className="num text-mute" dir="ltr">{d.number}</p><h1 className="mb-4 mt-1 text-[clamp(2rem,5vw,3rem)]">{d.subject}</h1><Badge status={d.status} label={t.ticket.status[d.status]} />
    <ol className="mt-8 space-y-4">{d.messages.map((m: any) => <li key={m.id} className={`max-w-[88%] rounded-2xl p-5 ${m.author === 'CLIENT' ? 'ms-auto bg-sand' : 'bg-white'}`}><p className="flex flex-wrap justify-between gap-x-4 text-[.95rem]"><strong>{m.author === 'CLIENT' ? t.ticket.you : m.name}</strong><span className="num text-cocoa">{dateTime(m.createdAt, l)}</span></p><p dir="auto" className="mt-1 whitespace-pre-line break-words">{m.body}</p></li>)}</ol>
    {err && <div className="mt-5"><Notice tone="bad">{err}</Notice></div>}
    {d.status === 'RESOLVED' && (d.rating ? <div className="mt-8"><Notice tone="ok">{t.ticket.thanks} {t.ticket.stars(d.rating)}</Notice></div> : <form className="card mt-8 grid gap-4 p-6" onSubmit={act('rating', { rating: n, comment: note }, () => {})}><fieldset><legend className="label mb-2">{t.ticket.rate}</legend><div className="flex gap-1" dir="ltr">{[1, 2, 3, 4, 5].map((x) => <button key={x} type="button" aria-pressed={n === x} aria-label={t.ticket.stars(x)} onClick={() => setN(x)} className="grid size-11 place-items-center text-3xl leading-none text-caramel">{x <= n ? '★' : '☆'}</button>)}</div></fieldset>{n > 0 && <><Field label={t.ticket.comment} hint={t.common.optional}><textarea className="input" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></Field><button className="btn btn-primary justify-self-start" disabled={busy}>{t.ticket.sendRate}</button></>}</form>)}
    <form className="mt-8 grid gap-4" onSubmit={act('messages', { message: text }, () => setText(''))}><Field label={t.ticket.reply} hint={d.status === 'RESOLVED' ? t.ticket.replyAgain : undefined}><textarea className="input" rows={4} required maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} /></Field><button className={`btn justify-self-start ${d.status === 'RESOLVED' ? 'btn-line' : 'btn-primary'}`} disabled={busy}>{t.ticket.send}</button></form></div>;
}
/** Un bouton à presser : certaines messageries ouvrent d'elles-mêmes les liens reçus. */
export function Unsubscribe() {
  const { t, locale: l } = useStore(), q = useSearchParams(), id = q.get('id'), token = q.get('token'), [ok, setOk] = useState(false), [err, setErr] = useState('');
  return <div className="wrap max-w-xl py-16"><h1 className="text-4xl">{t.ticket.stopTitle}</h1><div className="mt-6 space-y-5">{!id || !token ? <p>{t.ticket.stopHow}</p> : ok ? <Notice tone="ok">{t.ticket.stopped}</Notice> : <><p className="text-lg">{t.ticket.stopText}</p>{err && <Notice tone="bad">{err}</Notice>}<button className="btn btn-primary" onClick={() => api(`/journeys/unsubscribe?id=${encodeURIComponent(id)}&token=${encodeURIComponent(token)}`, { method: 'POST' }).then(() => setOk(true)).catch((e) => setErr(e.message))}>{t.ticket.stop}</button></>}{(ok || !id || !token) && <p><Link className="link" href={`/${l}/compte`}>{t.nav.account}</Link></p>}</div></div>;
}
