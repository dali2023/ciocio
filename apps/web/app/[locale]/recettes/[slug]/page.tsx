import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Markdown from 'react-markdown';
import { Facts } from '@/components/learn';
import { duration, tr } from '@/lib/i18n';
import { seo } from '@/lib/seo';
import { get, ld, siteUrl, getDict } from '@/lib/server';
import type { ContentFull } from '@/lib/types';
type P = { params: Promise<{ locale: string; slug: string }> };
const load = async (slug: string) => { const x = await get<ContentFull>(`/content/pages/${encodeURIComponent(decodeURIComponent(slug))}`); return x?.type === 'RECIPE' ? x : null; };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { locale, slug } = await params, x = await load(slug); return x ? seo(locale, `/recettes/${slug}`, tr(x.title, locale), tr(x.excerpt, locale), x.image) : {}; }
export default async function Recipe({ params }: P) {
  const { locale: l, slug } = await params, x = await load(slug); if (!x) notFound();
  const t = (await getDict(l)).learn, d = x.details ?? {}, ingredients = tr(d.ingredients, l).split('\n').map((s) => s.trim()).filter(Boolean), steps = tr(x.body, l);
  const product = d.productSlug ? await get<{ slug: string }>(`/products/${encodeURIComponent(d.productSlug)}`) : null;
  const iso = (m?: number | null) => (m ? `PT${m}M` : undefined);
  return <article className="wrap py-10">
    <script type="application/ld+json" dangerouslySetInnerHTML={ld({ '@context': 'https://schema.org', '@type': 'Recipe', name: tr(x.title, l), description: tr(x.excerpt, l), image: x.image ? [new URL(x.image, siteUrl).href] : undefined, author: { '@type': 'Organization', name: 'CIAO CIAO' }, prepTime: iso(d.prepMinutes), cookTime: iso(d.cookMinutes), recipeYield: d.servings ? String(d.servings) : undefined, recipeIngredient: ingredients, recipeInstructions: steps.split('\n').map((s) => s.replace(/^\s*\d+\.\s*/, '').trim()).filter(Boolean).map((text) => ({ '@type': 'HowToStep', text })) })} />
    <p className="text-mute"><Link className="hover:underline" href={`/${l}/recettes`}>{t.allRecipes}</Link></p>
    <div className="mt-5 grid items-center gap-8 lg:grid-cols-2 lg:gap-14"><div><h1 className="text-[clamp(2.4rem,5vw,4rem)]">{tr(x.title, l)}</h1><p className="mt-4 text-xl text-mute">{tr(x.excerpt, l)}</p>{d.specialist && <p className="mt-4">{t.by} <strong><bdi>{d.specialist}</bdi></strong></p>}<div className="mt-7"><Facts rows={[[t.prep, d.prepMinutes && duration(d.prepMinutes, l)], [t.cook, d.cookMinutes && duration(d.cookMinutes, l)], [t.servings, d.servings], [t.difficulty, d.difficulty && t.levels[d.difficulty]]]} /></div></div>
      {x.image && <div className="relative aspect-[6/5] overflow-hidden rounded-2xl"><Image src={x.image} alt="" fill preload sizes="(max-width:1024px) 92vw, 40rem" className="object-cover" /></div>}</div>
    <div className="mt-14 grid items-start gap-10 lg:grid-cols-[1fr_1.6fr] lg:gap-16">{ingredients.length > 0 && <section className="card p-6 lg:sticky lg:top-24"><h2 className="text-2xl">{t.ingredients}</h2><ul className="mt-4 divide-y divide-sand">{ingredients.map((i) => <li key={i} className="py-2.5">{i}</li>)}</ul></section>}
      <section><h2 className="text-3xl">{t.steps}</h2><div className="prose-cc mt-4 text-lg"><Markdown>{steps}</Markdown></div>{product && <aside className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-sand p-6"><div><h2 className="text-2xl">{t.noTime}</h2><p className="mt-1">{t.noTimeText}</p></div><Link href={`/${l}/produit/${product.slug}`} className="btn btn-primary">{t.orderIt}</Link></aside>}</section></div>
  </article>;
}
