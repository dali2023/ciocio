'use client';
import { ChevronLeft, ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { api } from '@/lib/api';
import { flatTexts } from '@/lib/i18n';
import type { PageBlock } from '@/lib/types';
import { Notice } from '../ui';
import { F, Fields, put, State, TableBox, useAdmin, useLoad } from './shared';
import { Bar, P, swap, Tools, useSave } from './site';

/** Pages livrées avec le site, et la clé des textes qui leur servent de titre et d'introduction. */
const FIXED: [k: string, l: string, title?: string, intro?: string][] = [['accueil', 'Accueil'], ['carte', 'La carte', 'menu.title'], ['restaurants', 'Boutiques', 'shop.title', 'shop.intro'], ['reserver', 'Réserver', 'book.title', 'book.intro'], ['recettes', 'Recettes', 'learn.recipesTitle', 'learn.recipesIntro'], ['formations', 'Formations', 'learn.coursesTitle', 'learn.coursesIntro'], ['contact', 'Contact', 'contact.title', 'contact.intro']];
const T: F = { k: 'title', l: 'Titre', t: 'l10n' }, X: F = { k: 'text', l: 'Texte (Markdown)', t: 'l10narea' }, BTN: F[] = [{ k: 'cta', l: 'Bouton', t: 'l10n' }, { k: 'link', l: 'Lien du bouton', hint: '/carte ou https://…', full: true }];
const TYPES: Record<string, { l: string; f: (cats: [string, string][]) => F[] }> = {
  timeline: { l: 'Frise chronologique', f: () => [T] },
  text: { l: 'Texte', f: () => [T, X, ...BTN] }, media: { l: 'Photo et texte', f: () => [T, X, { k: 'image', l: 'Photo', t: 'image' }, { k: 'flip', l: 'Photo de l’autre côté', t: 'bool' }, ...BTN] }, gallery: { l: 'Galerie de photos', f: () => [T, { k: 'images', l: 'Photos (16 au maximum)', t: 'images' }] },
  products: { l: 'Produits', f: (c) => [T, { k: 'category', l: 'Famille', t: 'select', o: c, hint: 'vide = produits favoris' }, { k: 'count', l: 'Nombre affiché', t: 'num', hint: '8 par défaut' }, ...BTN] }, faq: { l: 'Questions et réponses', f: () => [T] }, button: { l: 'Appel à l’action', f: () => [T, X, ...BTN] }, shops: { l: 'Liste des boutiques', f: () => [T] }, reviews: { l: 'Avis clients', f: () => [T] },
};
const STEP: F[] = [{ k: 'when', l: 'Date', req: true, hint: '1997, ou Mars 2024' }, { k: 'title', l: 'Titre', t: 'l10n' }, { k: 'text', l: 'Texte', t: 'l10narea' }, { k: 'image', l: 'Photo', t: 'image' }];
const QA: F[] = [{ k: 'q', l: 'Question', t: 'l10n', req: true }, { k: 'a', l: 'Réponse', t: 'l10narea', req: true }];

function SubList({ name, fields, empty, v, set }: { name: string; fields: F[]; empty: any; v: any[]; set: (v: any[]) => void }) {
  return <ul className="mt-4 space-y-5">{v.map((x, n) => <li key={n} className="rounded-xl border border-sand p-4"><div className="mb-2 flex items-center justify-between"><strong>{x.when || `${name[0].toUpperCase()}${name.slice(1)} ${n + 1}`}</strong><Tools i={n} n={v.length} name={`${name} ${n + 1}`} move={(j) => set(swap(v, n, j))} remove={() => set(v.filter((_, j) => j !== n))} /></div><Fields v={x} set={(y) => set(v.map((z, j) => (j === n ? y : z)))} fields={fields} /></li>)}<li><button type="button" className="btn btn-line btn-sm" onClick={() => set([...v, { ...empty }])}>Ajouter une {name}</button></li></ul>;
}
function BlocksEditor({ v, set }: { v: PageBlock[]; set: (v: PageBlock[]) => void }) {
  const { d: cats } = useLoad<any[]>('/categories'), o = (cats ?? []).map((c): [string, string] => [c.slug, c.name.fr]), up = (i: number, b: PageBlock) => set(v.map((x, j) => (j === i ? b : x)));
  return <section className="card p-6"><h2 className="text-2xl">Blocs</h2><p className="mt-1 text-mute">Ils s’affichent sous le contenu de la page, dans cet ordre.</p>
    <ol className="divide-y divide-sand">{v.map((b, i) => <li key={i} className="py-6"><div className="mb-3 flex items-center justify-between gap-3"><h3 className="text-xl">{i + 1}. {TYPES[b.type]?.l ?? b.type}</h3><Tools i={i} n={v.length} name={`bloc ${i + 1}`} move={(j) => set(swap(v, i, j))} remove={() => confirm('Retirer ce bloc ?') && set(v.filter((_, j) => j !== i))} /></div>
      <Fields v={b} set={(x) => up(i, x)} fields={[...(TYPES[b.type]?.f(o) ?? []), ...(b.type === 'button' ? [] : [{ k: 'tint', l: 'Fond coloré', t: 'bool' } as F])]} />
      {b.type === 'faq' && <SubList name="question" fields={QA} empty={{ q: null, a: null }} v={b.items ?? []} set={(items) => up(i, { ...b, items })} />}{b.type === 'timeline' && <SubList name="étape" fields={STEP} empty={{ when: '' }} v={b.steps ?? []} set={(steps) => up(i, { ...b, steps })} />}</li>)}</ol>
    {v.length < 20 && <select className="input input-sm mt-4 !w-auto" aria-label="Ajouter un bloc" value="" onChange={(e) => set([...v, { type: e.target.value }])}><option value="" disabled>Ajouter un bloc…</option>{Object.entries(TYPES).map(([k, x]) => <option key={k} value={k}>{x.l}</option>)}</select>}</section>;
}
const Back = ({ title, url, onClose }: { title: string; url?: string; onClose: () => void }) => <div className="mb-5"><button type="button" className="link inline-flex min-h-11 items-center gap-1" onClick={onClose}><ChevronLeft size={18} />Toutes les pages</button><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-3xl">{title}</h2>{url && <a className="link inline-flex items-center gap-1" href={url} target="_blank" rel="noopener">Voir la page<ExternalLink size={16} /></a>}</div></div>;

export function PagesTab({ d, reload }: P) {
  const { d: all, err, load } = useLoad<any[]>('/admin/content/pages'), [fixed, setFixed] = useState(''), [ed, setEd] = useState<any>(null), F1 = FIXED.find(([k]) => k === fixed), own = (all ?? []).filter((x) => x.type === 'PAGE');
  if (F1) return <FixedPage f={F1} d={d} reload={reload} onClose={() => setFixed('')} />;
  if (ed) return <OwnPage x={ed} onClose={() => { setEd(null); load(); }} />;
  return <div className="space-y-8"><section><div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl">Vos pages</h2><button className="btn btn-primary btn-sm" onClick={() => setEd({ published: false, blocks: [] })}>Créer une page</button></div>{!all ? <State err={err} load={load} /> : <TableBox><tbody>{own.map((x) => <tr key={x.id}><td><button className="link text-start font-bold" onClick={() => setEd(x)}>{x.title.fr}</button><span className="block text-mute">/{x.slug}</span></td><td className="text-end">{x.published ? 'Publiée' : 'Non publiée'}</td></tr>)}{!own.length && <tr><td className="text-mute">Aucune page pour l’instant.</td></tr>}</tbody></TableBox>}</section>
    <section><h2 className="text-2xl">Pages du site</h2><p className="mb-3 mt-1 text-mute">Leur fonction est fixe (commander, réserver, écrire), mais titre, introduction, blocs et référencement sont à vous.</p><TableBox><tbody>{FIXED.map(([k, l]) => <tr key={k}><td><button className="link text-start font-bold" onClick={() => setFixed(k)}>{l}</button><span className="block text-mute">/{k === 'accueil' ? '' : k}</span></td><td className="text-end">{d.pages?.[k]?.blocks?.length ? `${d.pages[k].blocks.length} bloc${d.pages[k].blocks.length > 1 ? 's' : ''}` : ''}</td></tr>)}</tbody></TableBox></section></div>;
}

function FixedPage({ f: [k, l, title, intro], d, reload, onClose }: P & { f: (typeof FIXED)[number]; onClose: () => void }) {
  const base = { fr: flatTexts('fr'), ar: flatTexts('ar') }, val = (key?: string) => (key ? { fr: d.texts?.fr?.[key] ?? base.fr[key], ar: d.texts?.ar?.[key] ?? base.ar[key] } : null), [h, setH] = useState<any>({ title: val(title), intro: val(intro) }), [v, setV] = useState<any>({ blocks: [], ...d.pages?.[k] }), s = useSave('pages', reload), { toast } = useAdmin(), [err, setErr] = useState('');
  const save = async () => {
    setErr('');
    // Titre et introduction sont des textes du site : ils restent rangés avec les autres, dans l'onglet Textes.
    try { if (title) { const t = { fr: { ...d.texts?.fr }, ar: { ...d.texts?.ar } }; for (const g of ['fr', 'ar'] as const) for (const [key, x] of [[title, h.title?.[g]], [intro, h.intro?.[g]]] as const) if (key) { if (!x?.trim() || x === base[g][key]) delete t[g][key]; else t[g][key] = x; } await api('/admin/site/texts', { method: 'PUT', body: { value: t } }); } } catch (e: any) { setErr(e.message); toast('Non enregistré'); return; }
    await s.save({ ...d.pages, [k]: v });
  };
  return <div><Back title={l} url={`/fr${k === 'accueil' ? '' : `/${k}`}`} onClose={onClose} /><div className="space-y-6">{k === 'accueil' ? <p>L’ordre et les titres des blocs d’origine se règlent dans l’onglet Accueil. Ici, ajoutez vos propres blocs en bas de l’accueil.</p> : <><section className="card p-6"><h2 className="mb-4 text-2xl">En-tête</h2><Fields v={h} set={setH} fields={[T, ...(intro ? [{ k: 'intro', l: 'Introduction', t: 'l10narea' } as F] : [])]} /></section></>}
    <BlocksEditor v={v.blocks} set={(blocks) => setV({ ...v, blocks })} />
    {k !== 'accueil' && <section className="card p-6"><h2 className="mb-4 text-2xl">Google et partage</h2><Fields v={v} set={setV} fields={[{ k: 'seoTitle', l: 'Titre dans Google', t: 'l10n', hint: 'vide = titre de la page' }, { k: 'seoDescription', l: 'Description', t: 'l10narea' }, { k: 'image', l: 'Image de partage', t: 'image' }]} /></section>}</div>{err && <div className="mt-4"><Notice tone="bad">{err}</Notice></div>}<Bar s={s} save={save} /></div>;
}

const slugify = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function OwnPage({ x, onClose }: { x: any; onClose: () => void }) {
  const [v, setV] = useState<any>({ ...x, blocks: x.blocks ?? [], body: x.body?.fr || x.body?.ar ? x.body : null }), [err, setErr] = useState(''), [busy, setBusy] = useState(false), { toast } = useAdmin();
  const run = async (f: () => Promise<unknown>, m: string) => { setBusy(true); setErr(''); try { await f(); toast(m); onClose(); } catch (e: any) { setErr(e.message); setBusy(false); } };
  // L'adresse suit le titre tant que la page n'existe pas et qu'on ne l'a pas choisie soi-même.
  const set = (n: any) => setV(!x.id && n.title?.fr !== v.title?.fr && (v.slug ?? '') === slugify(v.title?.fr ?? '') ? { ...n, slug: slugify(n.title?.fr ?? '') } : n);
  const send = () => { const { title, slug, excerpt = null, body = null, image = null, blocks, seoDescription = null, published, publishAt = null, unpublishAt = null } = v; return put('/admin/content/pages', x.id, { type: 'PAGE', title, slug, excerpt, body, image, blocks, seoDescription, published, publishAt, unpublishAt }, 'PUT'); };
  return <form onSubmit={(e) => { e.preventDefault(); run(send, 'Enregistré'); }}><Back title={x.id ? x.title.fr : 'Nouvelle page'} url={x.id && x.published ? `/fr/${x.slug}` : undefined} onClose={onClose} /><div className="space-y-6">
    <section className="card p-6"><h2 className="mb-4 text-2xl">En-tête</h2><Fields v={v} set={set} fields={[{ ...T, req: true }, { k: 'slug', l: 'Adresse web', req: true, hint: 'minuscules et tirets : nos-coffrets' }, { k: 'excerpt', l: 'Chapeau', t: 'l10narea' }, { k: 'image', l: 'Photo', t: 'image' }, { k: 'body', l: 'Texte (Markdown)', t: 'l10narea', hint: 'facultatif si vous ajoutez des blocs' }]} /></section>
    <BlocksEditor v={v.blocks} set={(blocks) => setV({ ...v, blocks })} />
    <section className="card p-6"><h2 className="mb-4 text-2xl">Publication</h2><Fields v={v} set={setV} fields={[{ k: 'published', l: 'Publiée', t: 'bool', full: true }, { k: 'publishAt', l: 'Publier à partir du', t: 'datetime' }, { k: 'unpublishAt', l: 'Dépublier le', t: 'datetime' }, { k: 'seoDescription', l: 'Description pour Google', t: 'l10n' }]} /><p className="mt-4 text-mute">Une page publiée s’ajoute seule au pied de page. Si vous avez modifié les menus, ajoutez-la vous-même dans l’onglet Menus.</p></section></div>
    <div className="sticky bottom-0 z-10 mt-6 space-y-3 bg-cream py-4">{err && <Notice tone="bad">{err}</Notice>}<div className="flex flex-wrap gap-3"><button className="btn btn-primary" disabled={busy}>Enregistrer</button><button type="button" className="btn btn-line" onClick={onClose}>Annuler</button>{x.id && <button type="button" className="btn ms-auto text-bad" disabled={busy} onClick={() => confirm('Supprimer cette page ? Cette action est définitive.') && run(() => api(`/admin/content/pages/${x.id}`, { method: 'DELETE' }), 'Page supprimée')}>Supprimer</button>}</div></div></form>;
}
