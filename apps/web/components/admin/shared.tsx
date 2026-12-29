'use client';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { Dialog, Field, Notice } from '../ui';

export type Shop = { id: string; name: string; code: string; slug: string; status: string; timezone: string; requirePickupCode: boolean; requireDeliveryCode: boolean };
export type Me = { id: string; name: string; email: string; role: string; global: boolean; mustChangePassword: boolean; permissions: string[]; restaurants: Shop[] };
export type Ops = { kind: 'order' | 'reservation' | 'ticket'; action: string; restaurantId: string | null; id: string; number: string; status: string };
type Ctx = { me: Me; can: (p: string) => boolean; rid: string; setRid: (r: string) => void; toast: (m: string) => void; onOps: (f: (e: Ops | null) => void) => () => void; online: boolean; shop: (id: string) => Shop | undefined };
export const AdminCtx = createContext<Ctx>(null as never);
export const useAdmin = () => useContext(AdminCtx);
export const ROLES: Record<string, string> = { SUPER_ADMIN: 'Super administrateur', DIRECTION: 'Direction', MARKETING: 'Marketing', RESTAURANT_ADMIN: 'Administrateur boutique', RESERVATION_AGENT: 'Agent réservations', ORDER_AGENT: 'Agent commandes', PREPARER: 'Préparateur', COURIER: 'Livreur', ACCOUNTING: 'Comptabilité' };
export const qs = (o: Record<string, unknown>) => { const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString(); return s ? `?${s}` : ''; };

export function useLoad<T = any>(path: string | null) {
  const [d, setD] = useState<T | null>(null), [err, setErr] = useState(''), seq = useRef(0);
  const load = useCallback(async () => { if (!path) return; const n = ++seq.current; try { const x = await api<T>(path); if (n === seq.current) { setD(x); setErr(''); } } catch (e: any) { if (n === seq.current) setErr(e.message); } }, [path]);
  useEffect(() => { setD(null); load(); }, [load]); return { d, err, load };
}
export const State = ({ err, load }: { err: string; load: () => void }) => (err ? <Notice tone="bad">{err} <button className="link" onClick={load}>Réessayer</button></Notice> : <div className="skeleton h-56" />);
export const Head = ({ title, children }: { title: string; children?: React.ReactNode }) => <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl">{title}</h1><div className="flex flex-wrap items-center gap-2">{children}</div></div>;
export const TableBox = ({ children }: { children: React.ReactNode }) => <div tabIndex={0} className="card overflow-x-auto"><table className="table">{children}</table></div>;
export const Pager = ({ d, page, set }: { d: { total: number; limit: number }; page: number; set: (n: number) => void }) => { const n = Math.max(1, Math.ceil(d.total / d.limit)); return <div className="mt-4 flex items-center gap-3 text-[.95rem]"><span className="num text-mute">{d.total} résultat{d.total > 1 ? 's' : ''}</span>{n > 1 && <><button className="btn btn-line btn-sm" disabled={page <= 1} onClick={() => set(page - 1)}>Précédent</button><span className="num">{page} / {n}</span><button className="btn btn-line btn-sm" disabled={page >= n} onClick={() => set(page + 1)}>Suivant</button></>}</div>; };
export const ExportLinks = ({ path, q }: { path: string; q: Record<string, unknown> }) => <>{['csv', 'xlsx'].map((f) => <a key={f} className="btn btn-line btn-sm" download href={`/api/v1/admin/${path}/export${qs({ ...q, format: f })}`}>Export {f.toUpperCase()}</a>)}</>;
export function ShopSelect({ all = true }: { all?: boolean }) { const { me, rid, setRid } = useAdmin(); useEffect(() => { if (!all && !rid && me.restaurants[0]) setRid(me.restaurants[0].id); }, [all, rid, me, setRid]); return me.restaurants.length > 1 || !all ? <select aria-label="Boutique" className="input input-sm !w-auto" value={rid} onChange={(e) => setRid(e.target.value)}>{all && <option value="">Toutes les boutiques</option>}{me.restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select> : null; }

/* ——— Formulaires décrits par données ——— */
export type F = { k: string; l: string; t?: 'text' | 'area' | 'l10n' | 'l10narea' | 'num' | 'money' | 'bool' | 'select' | 'multi' | 'list' | 'datetime' | 'image' | 'images' | 'password' | 'email'; o?: [string, string][]; req?: boolean; hint?: string; full?: boolean; show?: (v: any) => boolean };
export const toDT = (m: number | null | undefined) => (m == null ? '' : String(m / 1000).replace('.', ','));
export const fromDT = (s: string) => { const n = Number(s.replace(/\s/g, '').replace(',', '.')); return s.trim() === '' || !isFinite(n) ? null : Math.round(n * 1000); };
const localDT = (v?: string | null) => { if (!v) return ''; const d = new Date(v); return new Date(+d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };
export function MoneyInput({ value, onChange, ...p }: { value: number | null | undefined; onChange: (m: number | null) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) { const [s, setS] = useState(toDT(value)); useEffect(() => { if (fromDT(s) !== (value ?? null)) setS(toDT(value)); }, [value]); /* eslint-disable-line */ return <input inputMode="decimal" {...p} className={`input num ${p.className ?? ''}`} value={s} onChange={(e) => { setS(e.target.value); onChange(fromDT(e.target.value)); }} />; }
export function ImageInput({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState('');
  return <span className="flex items-center gap-3">{value && <img src={value} alt="" className="size-16 rounded-lg object-cover" />}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy} className="max-w-60 text-sm" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; const b = new FormData(); b.append('file', f); setBusy(true); setErr(''); try { onChange((await api('/admin/media', { body: b })).url); } catch (x: any) { setErr(x.message); } setBusy(false); e.target.value = ''; }} />{value && <button type="button" className="link text-bad" onClick={() => onChange(null)}>Retirer</button>}{busy && 'Envoi…'}{err && <span className="text-bad">{err}</span>}</span>;
}
export function Fields({ fields, v, set }: { fields: F[]; v: any; set: (v: any) => void }) {
  const up = (k: string, x: any) => set({ ...v, [k]: x });
  return <div className="grid gap-4 sm:grid-cols-2">{fields.filter((f) => !f.show || f.show(v)).map((f) => {
    const x = v[f.k], full = f.full || ['area', 'l10n', 'l10narea', 'multi', 'image', 'images', 'list'].includes(f.t ?? ''), lab = f.l + (f.req ? '' : ''); let el: React.ReactNode;
    if (f.t === 'bool') return <label key={f.k} className="flex min-h-11 items-center gap-3 sm:self-end"><input type="checkbox" className="size-5 accent-cocoa" checked={!!x} onChange={(e) => up(f.k, e.target.checked)} />{f.l}</label>;
    if (f.t === 'l10n' || f.t === 'l10narea') { const T = f.t === 'l10n' ? 'input' : 'textarea'; return <div key={f.k} className="grid gap-4 sm:col-span-2 sm:grid-cols-2">{(['fr', 'ar'] as const).map((l) => <Field key={l} label={`${lab} (${l === 'fr' ? 'français' : 'arabe'})`}><T className="input" dir={l === 'ar' ? 'rtl' : undefined} rows={f.t === 'l10n' ? undefined : f.full ? 14 : 3} required={f.req && l === 'fr'} value={x?.[l] ?? ''} onChange={(e: any) => { const n = { ...(x ?? {}), [l]: e.target.value }; if (!n.ar) delete n.ar; up(f.k, n.fr || n.ar ? { ...n, fr: n.fr ?? '' } : null); }} /></Field>)}</div>; }
    if (f.t === 'multi') return <fieldset key={f.k} className="sm:col-span-2"><legend className="label mb-1.5">{f.l}{f.hint && <em className="ms-1 font-normal not-italic text-mute">({f.hint})</em>}</legend><div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">{f.o!.map(([id, l]) => <button key={id} type="button" aria-pressed={!!x?.includes(id)} className="choice !px-3 !py-1.5 text-sm" onClick={() => up(f.k, x?.includes(id) ? x.filter((y: string) => y !== id) : [...(x ?? []), id])}>{l}</button>)}</div></fieldset>;
    if (f.t === 'image') el = <ImageInput value={x ?? null} onChange={(u) => up(f.k, u)} />;
    else if (f.t === 'images') return <div key={f.k} className="sm:col-span-2"><p className="label mb-1.5">{f.l}</p><div className="flex flex-wrap gap-3">{(x ?? []).map((u: string, i: number) => <span key={u} className="text-center"><img src={u} alt="" className="size-20 rounded-lg object-cover" /><button type="button" className="link text-sm text-bad" onClick={() => up(f.k, x.filter((_: string, j: number) => j !== i))}>Retirer</button></span>)}</div><div className="mt-2"><ImageInput value={null} onChange={(u) => u && up(f.k, [...(x ?? []), u])} /></div></div>;
    else if (f.t === 'select') el = <select className="input" required={f.req} value={x ?? ''} onChange={(e) => up(f.k, e.target.value || null)}>{!f.req && <option value="">—</option>}{f.req && !x && <option value="" disabled>Choisir</option>}{f.o!.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select>;
    else if (f.t === 'num') el = <input type="number" className="input num" required={f.req} step="any" value={x ?? ''} onChange={(e) => up(f.k, e.target.value === '' ? null : Number(e.target.value))} />;
    else if (f.t === 'money') el = <MoneyInput required={f.req} value={x} onChange={(m) => up(f.k, m)} />;
    else if (f.t === 'area') el = <textarea className="input" rows={4} required={f.req} value={x ?? ''} onChange={(e) => up(f.k, e.target.value)} />;
    else if (f.t === 'list') el = <textarea className="input" rows={2} defaultValue={(x ?? []).join(', ')} onChange={(e) => up(f.k, e.target.value.split(/[,\n]/).map((s) => s.trim()).filter(Boolean))} />;
    else if (f.t === 'datetime') el = <input type="datetime-local" className="input" required={f.req} value={localDT(x)} onChange={(e) => up(f.k, e.target.value ? new Date(e.target.value).toISOString() : null)} />;
    else el = <input type={f.t ?? 'text'} className="input" required={f.req} autoComplete={f.t === 'password' ? 'new-password' : 'off'} value={x ?? ''} onChange={(e) => up(f.k, e.target.value || (f.req ? '' : null))} />;
    return <div key={f.k} className={full ? 'sm:col-span-2' : ''}><Field label={lab} hint={f.hint}>{el}</Field></div>;
  })}</div>;
}
/** Fenêtre d'édition : n'envoie que les champs décrits. */
export function Editor({ title, fields, value, onClose, save, remove, children }: { title: string; fields: F[]; value: any; onClose: () => void; save: (v: any) => Promise<unknown>; remove?: () => Promise<unknown>; children?: React.ReactNode }) {
  const [v, setV] = useState<any>(value), [err, setErr] = useState(''), [busy, setBusy] = useState(false), { toast } = useAdmin();
  useEffect(() => { setV(value); setErr(''); }, [value]); if (!value || !v) return null;
  const run = async (f: () => Promise<unknown>, m: string) => { setBusy(true); setErr(''); try { await f(); toast(m); onClose(); } catch (e: any) { setErr(e.message); } setBusy(false); };
  return <Dialog wide open onClose={onClose} title={title}><form onSubmit={(e) => { e.preventDefault(); const out: any = {}; for (const f of fields) if ((!f.show || f.show(v)) && v[f.k] !== undefined) out[f.k] = v[f.k]; run(() => save(out), 'Enregistré'); }}><Fields fields={fields} v={v} set={setV} />{children}{err && <div className="mt-5"><Notice tone="bad">{err}</Notice></div>}<div className="mt-6 flex flex-wrap gap-3"><button className="btn btn-primary" disabled={busy}>Enregistrer</button><button type="button" className="btn btn-line" onClick={onClose}>Annuler</button>{remove && <button type="button" className="btn ms-auto text-bad" disabled={busy} onClick={() => confirm('Supprimer définitivement ?') && run(remove, 'Supprimé')}>Supprimer</button>}</div></form></Dialog>;
}
export const put = (path: string, id: string | undefined, body: any, edit: 'PUT' | 'PATCH' = 'PATCH') => api(id ? `${path}/${id}` : path, { method: id ? edit : 'POST', body });
