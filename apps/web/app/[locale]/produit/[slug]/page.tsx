import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { Configurator } from '@/components/configurator';
import { tr } from '@/lib/i18n';
import { seo } from '@/lib/seo';
import { get, ld, siteUrl, getDict } from '@/lib/server';
import type { ProductDetail } from '@/lib/types';
type P = { params: Promise<{ locale: string; slug: string }> };
const load = (s: string) => get<ProductDetail>(`/products/${encodeURIComponent(s)}`, 10);
export async function generateMetadata({ params }: P): Promise<Metadata> { const { locale, slug } = await params, p = await load(decodeURIComponent(slug)); return p ? seo(locale, `/produit/${p.slug}`, tr(p.name, locale), tr(p.description, locale), p.images[0]) : {}; }
export default async function Page({ params }: P) {
  const { locale: l, slug: raw } = await params, slug = decodeURIComponent(raw), t = await getDict(l), p = await load(slug);
  if (!p) { const alt = slug.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); /* anciennes adresses : croissant_nature */ if (alt && alt !== slug && (await load(alt))) permanentRedirect(`/${l}/produit/${alt}`); notFound(); }
  const name = tr(p.name, l), prices = p.offers.map((o) => o.price);
  return (
    <div className="wrap py-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld({ '@context': 'https://schema.org', '@type': 'Product', name, sku: p.sku, image: p.images.map((i) => new URL(i, siteUrl).href), brand: { '@type': 'Brand', name: 'CIAO CIAO' }, ...(prices.length ? { offers: { '@type': 'AggregateOffer', priceCurrency: 'TND', lowPrice: Math.min(...prices) / 1000, highPrice: Math.max(...prices) / 1000, offerCount: prices.length, availability: p.offers.some((o) => o.available) ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' } } : {}) })} />
      <nav aria-label="Fil d’Ariane" className="text-mute"><Link className="hover:underline" href={`/${l}/carte`}>{t.menu.title}</Link> / <Link className="hover:underline" href={`/${l}/carte/${p.category.slug}`}>{tr(p.category.name, l)}</Link></nav>
      <div className="mt-6 grid gap-10 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
        <div className="space-y-4">{!p.images.length && <div className="grid aspect-[6/5] place-items-center rounded-2xl bg-brand"><span className="wordmark w-52 text-sun" /></div>}{p.images.map((i, k) => <div key={i} className="relative aspect-[6/5] overflow-hidden rounded-2xl bg-photo"><Image src={i} alt={k ? '' : name} fill preload={k === 0} sizes="(max-width:1024px) 92vw, 42rem" className="object-cover" /></div>)}</div>
        <div><h1 className="text-[clamp(2.2rem,4.4vw,3.5rem)]">{name}</h1>{p.description && <p className="mt-4 text-lg">{tr(p.description, l)}</p>}<div className="mt-4"><Configurator p={p} /></div>
          <div className="mt-9 border-t border-beige pt-5 text-[.97rem]"><p>{p.allergens.length ? <><strong>{t.menu.allergens} : </strong>{p.allergens.join(', ')}</> : t.menu.noAllergens}</p>{p.nutrition && Object.keys(p.nutrition).length > 0 && <details className="mt-3"><summary className="font-bold">{t.menu.nutrition}</summary><dl className="mt-2">{Object.entries(p.nutrition).map(([k, v]) => <div key={k} className="flex justify-between border-b border-sand py-1"><dt>{k}</dt><dd>{v}</dd></div>)}</dl></details>}</div></div>
      </div>
    </div>
  );
}
