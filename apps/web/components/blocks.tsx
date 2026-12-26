import { Star } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import Markdown from 'react-markdown';
import { openText, tr } from '@/lib/i18n';
import { get, getCategories, getDict, getRestaurants, getSettings } from '@/lib/server';
import { href } from '@/lib/site';
import type { PageBlock, Product } from '@/lib/types';
import { ProductCard } from './product-card';

/** Blocs ajoutés depuis le back-office (Site, Pages) sous le contenu propre d'une page. */
export async function ExtraBlocks({ page, locale }: { page: string; locale: string }) { return <Blocks blocks={(await getSettings()).pages?.[page]?.blocks} locale={locale} />; }
export async function Blocks({ blocks, locale: l }: { blocks?: PageBlock[] | null; locale: string }) {
  if (!blocks?.length) return null;
  const has = (k: string) => blocks.some((b) => b.type === k), t = await getDict(l);
  const [products, cats, shops, home] = await Promise.all([has('products') ? get<Product[]>('/products').then((x) => x ?? []) : [], has('products') ? getCategories() : [], has('shops') ? getRestaurants() : [], has('reviews') ? get<{ reviews: { id: string; author: string; text: string; rating: number }[] }>('/content/home') : null]);
  const button = (b: PageBlock, c = '') => b.link && tr(b.cta, l) && <Link href={href(b.link, l)} className={`btn btn-primary ${c}`}>{tr(b.cta, l)}</Link>;
  const text = (b: PageBlock, c = '') => tr(b.text, l) && <div className={`prose-cc text-lg ${c}`}><Markdown>{tr(b.text, l)}</Markdown></div>;
  const body = (b: PageBlock) => {
    const title = tr(b.title, l) && <h2 className="text-[clamp(1.9rem,3.5vw,2.8rem)]">{tr(b.title, l)}</h2>;
    switch (b.type) {
      case 'text': return <div className="max-w-3xl">{title}{text(b, 'mt-4')}{button(b, 'mt-6')}</div>;
      // Frise : une ligne centrale et des étapes alternées sur ordinateur, une ligne au bord sur mobile.
      case 'timeline': return !!b.steps?.length && <>{title && <div className="mb-10">{title}</div>}<ol className="timeline">{b.steps.map((s, i) => <li key={i}><div className="timeline-text"><h2 className="font-display text-[clamp(3rem,6vw,5rem)] leading-none text-caramel">{s.when}</h2>{tr(s.title, l) && <h3 className="mt-3 text-2xl">{tr(s.title, l)}</h3>}{tr(s.text, l) && <div className="prose-cc mt-3 text-lg"><Markdown>{tr(s.text, l)}</Markdown></div>}</div>{s.image && <div className="timeline-photo relative aspect-[3/2] overflow-hidden rounded-2xl"><Image src={s.image} alt="" fill sizes="(max-width:768px) 84vw, 32rem" className="object-cover" /></div>}</li>)}</ol></>;
      case 'media': return <div className="grid items-center gap-8 md:grid-cols-2 md:gap-14">{b.image && <div className={`relative aspect-[4/3] overflow-hidden rounded-2xl ${b.flip ? 'md:order-2' : ''}`}><Image src={b.image} alt="" fill sizes="(max-width:768px) 92vw, 38rem" className="object-cover" /></div>}<div>{title}{text(b, 'mt-4')}{button(b, 'mt-6')}</div></div>;
      case 'gallery': return !!b.images?.length && <>{title}<ul className="mt-7 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">{b.images.map((u, i) => <li key={i} className="relative aspect-square overflow-hidden rounded-2xl"><Image src={u} alt="" fill sizes="(max-width:768px) 46vw, 19rem" className="object-cover" /></li>)}</ul></>;
      case 'products': { const c = cats.find((x) => x.slug === b.category), shown = products.filter((p) => (c ? p.categoryId === c.id || cats.some((x) => x.id === p.categoryId && x.parentId === c.id) : p.featured)).slice(0, b.count ?? 8); return shown.length > 0 && <>{title}<div className="mt-7 grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">{shown.map((p) => <ProductCard key={p.id} p={p} />)}</div>{button(b, 'mt-9')}</>; }
      case 'faq': return !!b.items?.length && <div className="max-w-3xl">{title}<div className="mt-5 divide-y divide-beige border-y border-beige">{b.items.map((x, i) => <details key={i} className="group py-1"><summary className="flex min-h-12 cursor-pointer items-center justify-between gap-4 py-2 text-lg font-semibold">{tr(x.q, l)}<span aria-hidden className="text-2xl text-caramel transition-transform group-open:rotate-45">+</span></summary><div className="prose-cc pb-5"><Markdown>{tr(x.a, l)}</Markdown></div></details>)}</div></div>;
      case 'button': return <div className="rounded-3xl bg-brand px-6 py-12 text-center text-cream">{title}{text(b, 'mx-auto mt-3 max-w-2xl')}{b.link && tr(b.cta, l) && <Link href={href(b.link, l)} className="btn btn-sun mt-7">{tr(b.cta, l)}</Link>}</div>;
      case 'shops': return shops.length > 0 && <>{title}<ul className="mt-7 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">{shops.map((r) => <li key={r.id} className="border-t border-beige pt-4"><Link className="font-display text-xl hover:underline" href={`/${l}/restaurants/${r.slug}`}>{tr(r.name, l)}</Link><p className="mt-1 text-mute"><bdi dir="ltr">{r.address}, {r.city}</bdi></p><p className={`mt-1 text-sm font-semibold ${r.isOpen ? 'text-ok' : 'text-mute'}`}>{openText(r, t)}</p></li>)}</ul></>;
      case 'reviews': return !!home?.reviews.length && <>{title}<ul className="mt-7 grid gap-5 md:grid-cols-3">{home.reviews.map((r) => <li key={r.id} className="card p-6"><p className="flex text-caramel" role="img" aria-label={`${r.rating}/5`}>{Array.from({ length: r.rating }, (_, i) => <Star key={i} size={17} fill="currentColor" />)}</p><blockquote className="mt-3">{r.text}</blockquote><p className="mt-3 font-ui text-sm font-semibold">{r.author}</p></li>)}</ul></>;
      default: return null;
    }
  };
  return <>{blocks.map((b, i) => { const x = body(b); return x && <section key={i} className={b.tint ? 'mt-16 bg-sand py-16' : 'pt-16'}><div className="wrap">{x}</div></section>; })}</>;
}
