import { Armchair, ArrowRight, Bike, Star, Store } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { BannerT, Hero } from '@/components/hero';
import { ExtraBlocks } from '@/components/blocks';
import { ProductCard } from '@/components/product-card';
import { ContentCards } from '@/components/learn';
import { openText, tr } from '@/lib/i18n';
import { seo } from '@/lib/seo';
import { get, getCategories, getCourses, getRecipes, getRestaurants, ld, siteUrl, getDict, getSettings, getTheme } from '@/lib/server';
import { BLOCKS, homeOf, href } from '@/lib/site';
import { Fragment } from 'react';
import type { L10n, Product } from '@/lib/types';

type P = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: P): Promise<Metadata> => seo((await params).locale, '');
export default async function Home({ params }: P) {
  const { locale: l } = await params, t = await getDict(l), p = `/${l}`;
  const [home, cats, featured, shops, recipes, courses, cfg, theme] = await Promise.all([get<{ banners: BannerT[]; news: { id: string; slug: string; title: L10n; excerpt: L10n; image: string | null }[]; reviews: { id: string; author: string; text: string; rating: number }[] }>('/content/home'), getCategories(), get<Product[]>('/products?featured=1'), getRestaurants(), getRecipes(), getCourses(), getSettings(), getTheme()]);
  const top = cats.filter((c) => !c.parentId), span = ['md:col-span-7', 'md:col-span-5', 'md:col-span-4', 'md:col-span-4', 'md:col-span-4'];
  const any = (k: 'pickup' | 'delivery' | 'reservation') => shops.some((s) => s.services[k]);
  const services = [{ on: any('pickup'), I: Store, h: '/carte?mode=PICKUP', a: t.home.pickup, b: t.home.pickupText }, { on: any('delivery'), I: Bike, h: '/carte?mode=DELIVERY', a: t.home.delivery, b: t.home.deliveryText }, { on: any('reservation'), I: Armchair, h: '/reserver', a: t.home.book, b: t.home.bookText }].filter((s) => s.on);
  const site = homeOf(cfg.home), s = site.story, h = (k: string) => tr(site.blocks.find((b) => b.k === k)?.title ?? null, l) || tr(BLOCKS[k].title, l);
  const learn = (k: string, path: string, items: typeof recipes, all: string) => items.length > 0 && <section className="wrap pt-24"><div className="flex flex-wrap items-end justify-between gap-4"><h2 className="text-[clamp(2rem,4vw,3.25rem)]">{h(k)}</h2><Link href={p + path} className="link font-ui font-semibold text-cocoa">{all}</Link></div><ContentCards items={items.slice(0, 3)} locale={l} level="h3" /></section>;
  /** Un bloc sans contenu reste masqué, même activé. */
  const blocks: Record<string, React.ReactNode> = {
    services: services.length > 0 && <section className="border-b border-beige/70 bg-white"><ul className="wrap grid divide-beige/70 max-md:divide-y md:grid-cols-3 md:divide-x rtl:md:divide-x-reverse">{services.map(({ I, h, a, b }) => <li key={h}><Link href={p + h} className="group flex h-full items-center gap-4 py-6 md:px-7"><I size={30} strokeWidth={1.5} className="shrink-0 text-caramel" /><span className="flex-1"><strong className="block font-ui text-[1.05rem] font-semibold">{a}</strong><span className="text-mute">{b}</span></span><ArrowRight size={20} className="flip shrink-0 text-cocoa transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" /></Link></li>)}</ul></section>,
    universe: <section className="wrap pt-20"><h2 className="max-w-2xl text-[clamp(2rem,4vw,3.25rem)]">{h('universe')}</h2>
      <ul className="mt-9 grid gap-4 md:grid-cols-12">{top.map((c, i) => <li key={c.id} className={span[i % 5]}><Link href={`${p}/carte/${c.slug}`} className="on-dark group relative block h-52 overflow-hidden rounded-2xl bg-cocoa md:h-72">{c.image && <Image src={c.image} alt="" fill sizes="(max-width:768px) 92vw, 45rem" className="object-cover transition-transform duration-700 group-hover:scale-[1.03]" />}<span className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/20 to-transparent" /><span className="absolute inset-x-6 bottom-5 font-display text-2xl text-white md:text-3xl">{tr(c.name, l)}</span></Link></li>)}</ul></section>,
    featured: !!featured?.length && <section className="wrap pt-24"><div className="flex flex-wrap items-end justify-between gap-4"><h2 className="text-[clamp(2rem,4vw,3.25rem)]">{h('featured')}</h2><Link href={`${p}/carte`} className="link font-ui font-semibold text-cocoa">{t.home.seeAll}</Link></div>
      <div className="mt-9 grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">{featured.slice(0, site.featured).map((x) => <ProductCard key={x.id} p={x} />)}</div></section>,
    story: <section className="mt-28 bg-sand"><div className="wrap grid items-center gap-12 py-16 md:grid-cols-[.8fr_1fr] md:py-0 lg:gap-24"><div className="arch relative mx-auto aspect-[4/5] w-full max-w-[27rem] overflow-hidden md:-mt-12 md:rounded-b-none">{s.image && <Image src={s.image} alt="" fill sizes="(max-width:768px) 92vw, 27rem" className="object-cover" />}</div>
      <div className="md:py-16"><p className="num font-display text-[clamp(4.5rem,10vw,8.5rem)] leading-none text-caramel">{s.big}</p><h2 className="mt-3 text-[clamp(1.9rem,3.4vw,2.9rem)]">{tr(s.title ?? null, l)}</h2><p className="mt-5 max-w-lg text-lg">{tr(s.text ?? null, l)}</p>{s.link && tr(s.cta ?? null, l) && <Link href={href(s.link, l)} className="btn btn-line mt-7 text-cocoa">{tr(s.cta ?? null, l)}</Link>}</div></div></section>,
    occasions: site.occasions.length > 0 && <section className="wrap pt-24"><h2 className="text-[clamp(2rem,4vw,3.25rem)]">{h('occasions')}</h2><ul className="mt-9 grid gap-6 md:grid-cols-3">{site.occasions.map((x, i) => <li key={i}><Link href={href(x.link, l)} className="group flex items-center gap-5 md:block"><span className="relative block aspect-square w-28 shrink-0 overflow-hidden rounded-full bg-photo md:w-full">{x.image && <Image src={x.image} alt="" fill sizes="(max-width:768px) 7rem, 24rem" className="object-cover transition-transform duration-500 group-hover:scale-105" />}</span><span className="font-display text-2xl group-hover:underline md:mt-5 md:block md:text-center">{tr(x.label, l)}</span></Link></li>)}</ul></section>,
    shops: <section className="wrap pt-24"><div className="flex flex-wrap items-end justify-between gap-4"><h2 className="text-[clamp(2rem,4vw,3.25rem)]">{h('shops')}</h2><Link href={`${p}/restaurants#plan`} className="link font-ui font-semibold text-cocoa">{t.shop.onMap}</Link></div>
      <ul className="mt-8 grid gap-x-12 md:grid-cols-2">{shops.map((r) => <li key={r.id} className="border-t border-beige"><Link href={`${p}/restaurants/${r.slug}`} className="group flex items-center justify-between gap-4 py-5"><span><strong className="font-display text-xl font-medium group-hover:underline">{tr(r.name, l)}</strong><span className="block text-mute"><bdi dir="ltr">{r.address}, {r.city}</bdi></span></span><span className={`shrink-0 font-ui text-sm font-semibold ${r.isOpen ? 'text-ok' : 'text-mute'}`}>{openText(r, t)}</span></Link></li>)}</ul></section>,
    recipes: learn('recipes', '/recettes', recipes, t.learn.allRecipes), courses: learn('courses', '/formations', courses, t.learn.allCourses),
    reviews: !!home?.reviews.length && <section className="wrap pt-24"><h2 className="text-[clamp(2rem,4vw,3.25rem)]">{h('reviews')}</h2><ul className="mt-8 grid gap-5 md:grid-cols-3">{home.reviews.map((r) => <li key={r.id} className="card p-6"><p className="flex text-caramel" role="img" aria-label={`${r.rating}/5`}>{Array.from({ length: r.rating }, (_, i) => <Star key={i} size={17} fill="currentColor" />)}</p><blockquote className="mt-3">{r.text}</blockquote><p className="mt-3 font-ui text-sm font-semibold">{r.author}</p></li>)}</ul></section>,
    news: !!home?.news.length && <section className="wrap pt-24"><h2 className="text-[clamp(2rem,4vw,3.25rem)]">{h('news')}</h2><ul className="mt-8 grid gap-6 md:grid-cols-3">{home.news.map((n) => <li key={n.id}><Link href={`${p}/${n.slug}`} className="group block">{n.image && <span className="relative mb-4 block aspect-[3/2] overflow-hidden rounded-2xl"><Image src={n.image} alt="" fill sizes="24rem" className="object-cover" /></span>}<h3 className="text-xl group-hover:underline">{tr(n.title, l)}</h3><p className="mt-1 text-mute">{tr(n.excerpt, l)}</p></Link></li>)}</ul></section>,
  };
  return (<>
    <script type="application/ld+json" dangerouslySetInnerHTML={ld({ '@context': 'https://schema.org', '@type': 'Organization', name: 'CIAO CIAO', url: siteUrl, logo: `${siteUrl}${theme.icon}`, ...(/^\d{4}$/.test(s.big ?? '') ? { foundingDate: s.big } : {}), sameAs: ['facebook', 'instagram', 'tiktok', 'youtube', 'linkedin'].map((k) => cfg[k]).filter(Boolean) })} />
    <Hero banners={home?.banners ?? []} />
    {site.blocks.map((b) => b.on && <Fragment key={b.k}>{blocks[b.k]}</Fragment>)}
    <ExtraBlocks page="accueil" locale={l} />
  </>);
}
