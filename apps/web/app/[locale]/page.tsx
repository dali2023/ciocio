import { Armchair, ArrowRight, Bike, Star, Store } from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { BannerT, Hero } from '@/components/hero';
import { ProductCard } from '@/components/product-card';
import { ContentCards } from '@/components/learn';
import { dict, tr } from '@/lib/i18n';
import { seo } from '@/lib/seo';
import { get, getCategories, getCourses, getRecipes, getRestaurants, ld, siteUrl } from '@/lib/server';
import type { L10n, Product } from '@/lib/types';

type P = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: P): Promise<Metadata> => seo((await params).locale, '');
export default async function Home({ params }: P) {
  const { locale: l } = await params, t = dict(l), p = `/${l}`;
  const [home, cats, featured, shops, recipes, courses] = await Promise.all([get<{ banners: BannerT[]; news: { id: string; slug: string; title: L10n; excerpt: L10n; image: string | null }[]; reviews: { id: string; author: string; text: string; rating: number }[] }>('/content/home'), getCategories(), get<Product[]>('/products?featured=1'), getRestaurants(), getRecipes(), getCourses()]);
  const top = cats.filter((c) => !c.parentId), span = ['md:col-span-7', 'md:col-span-5', 'md:col-span-4', 'md:col-span-4', 'md:col-span-4'];
  const any = (k: 'pickup' | 'delivery' | 'reservation') => shops.some((s) => s.services[k]);
  const services = [{ on: any('pickup'), I: Store, h: '/carte?mode=PICKUP', a: t.home.pickup, b: t.home.pickupText }, { on: any('delivery'), I: Bike, h: '/carte?mode=DELIVERY', a: t.home.delivery, b: t.home.deliveryText }, { on: any('reservation'), I: Armchair, h: '/reserver', a: t.home.book, b: t.home.bookText }].filter((s) => s.on);
  return (<>
    <script type="application/ld+json" dangerouslySetInnerHTML={ld({ '@context': 'https://schema.org', '@type': 'Organization', name: 'CIAO CIAO', url: siteUrl, logo: `${siteUrl}/icons/icon-512.png`, foundingDate: '1997' })} />
    <Hero banners={home?.banners ?? []} />
    {services.length > 0 && <section className="border-b border-beige/70 bg-white"><ul className="wrap grid divide-beige/70 max-md:divide-y md:grid-cols-3 md:divide-x rtl:md:divide-x-reverse">{services.map(({ I, h, a, b }) => <li key={h}><Link href={p + h} className="group flex h-full items-center gap-4 py-6 md:px-7"><I size={30} strokeWidth={1.5} className="shrink-0 text-caramel" /><span className="flex-1"><strong className="block font-ui text-[1.05rem] font-semibold">{a}</strong><span className="text-mute">{b}</span></span><ArrowRight size={20} className="flip shrink-0 text-cocoa transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1" /></Link></li>)}</ul></section>}

    <section className="wrap pt-20"><h2 className="max-w-2xl text-[clamp(2rem,4vw,3.25rem)]">{t.home.universe}</h2>
      <ul className="mt-9 grid gap-4 md:grid-cols-12">{top.map((c, i) => <li key={c.id} className={span[i % 5]}><Link href={`${p}/carte/${c.slug}`} className="on-dark group relative block h-52 overflow-hidden rounded-2xl bg-cocoa md:h-72">{c.image && <Image src={c.image} alt="" fill sizes="(max-width:768px) 92vw, 45rem" className="object-cover transition-transform duration-700 group-hover:scale-[1.03]" />}<span className="absolute inset-0 bg-gradient-to-t from-ink/85 via-ink/20 to-transparent" /><span className="absolute inset-x-6 bottom-5 font-display text-2xl text-white md:text-3xl">{tr(c.name, l)}</span></Link></li>)}</ul></section>

    {!!featured?.length && <section className="wrap pt-24"><div className="flex flex-wrap items-end justify-between gap-4"><h2 className="text-[clamp(2rem,4vw,3.25rem)]">{t.home.featured}</h2><Link href={`${p}/carte`} className="link font-ui font-semibold text-cocoa">{t.home.seeAll}</Link></div>
      <div className="mt-9 grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">{featured.slice(0, 8).map((x) => <ProductCard key={x.id} p={x} />)}</div></section>}

    <section className="mt-28 bg-sand"><div className="wrap grid items-center gap-12 py-16 md:grid-cols-[.8fr_1fr] md:py-0 lg:gap-24"><div className="arch relative mx-auto aspect-[4/5] w-full max-w-[27rem] overflow-hidden md:-mt-12 md:rounded-b-none"><Image src="/images/geste.webp" alt="" fill sizes="(max-width:768px) 92vw, 27rem" className="object-cover" /></div>
      <div className="md:py-16"><p className="num font-display text-[clamp(4.5rem,10vw,8.5rem)] leading-none text-caramel">1997</p><h2 className="mt-3 text-[clamp(1.9rem,3.4vw,2.9rem)]">{t.home.since}</h2><p className="mt-5 max-w-lg text-lg">{t.home.sinceText}</p><Link href={`${p}/notre-histoire`} className="btn btn-line mt-7 text-cocoa">{t.home.readStory}</Link></div></div></section>

    <section className="wrap pt-24"><h2 className="text-[clamp(2rem,4vw,3.25rem)]">{t.home.occasion}</h2><ul className="mt-9 grid gap-6 md:grid-cols-3">{[['jungle', 'gateaux-anniversaire', t.home.birthday], ['ceremonie', 'gateaux-fiancailles', t.home.engagement], ['gateaux-soiree-opera', 'gateaux-soirees', t.home.party]].map(([img, c, label]) => <li key={c}><Link href={`${p}/carte/${c}`} className="group flex items-center gap-5 md:block"><span className="relative block aspect-square w-28 shrink-0 overflow-hidden rounded-full bg-[#e4e1ea] md:w-full"><Image src={`/images/produits/${img}.webp`} alt="" fill sizes="(max-width:768px) 7rem, 24rem" className="object-cover transition-transform duration-500 group-hover:scale-105" /></span><span className="font-display text-2xl group-hover:underline md:mt-5 md:block md:text-center">{label}</span></Link></li>)}</ul></section>

    <section className="wrap pt-24"><div className="flex flex-wrap items-end justify-between gap-4"><h2 className="text-[clamp(2rem,4vw,3.25rem)]">{t.home.shops}</h2><Link href={`${p}/restaurants#plan`} className="link font-ui font-semibold text-cocoa">{t.shop.onMap}</Link></div>
      <ul className="mt-8 grid gap-x-12 md:grid-cols-2">{shops.map((r) => <li key={r.id} className="border-t border-beige"><Link href={`${p}/restaurants/${r.slug}`} className="group flex items-center justify-between gap-4 py-5"><span><strong className="font-display text-xl font-medium group-hover:underline">{tr(r.name, l)}</strong><span className="block text-mute"><bdi dir="ltr">{r.address}, {r.city}</bdi></span></span><span className={`shrink-0 font-ui text-sm font-semibold ${r.isOpen ? 'text-ok' : 'text-mute'}`}>{r.isOpen ? t.shop.open : t.shop.closed}</span></Link></li>)}</ul></section>

    {([['/recettes', recipes, t.learn.recipesTitle, t.learn.allRecipes], ['/formations', courses, t.learn.coursesTitle, t.learn.allCourses]] as const).map(([h, items, title, all]) => items.length > 0 && <section key={h} className="wrap pt-24"><div className="flex flex-wrap items-end justify-between gap-4"><h2 className="text-[clamp(2rem,4vw,3.25rem)]">{title}</h2><Link href={p + h} className="link font-ui font-semibold text-cocoa">{all}</Link></div><ContentCards items={items.slice(0, 3)} locale={l} level="h3" /></section>)}
    {!!home?.reviews.length && <section className="wrap pt-24"><h2 className="text-[clamp(2rem,4vw,3.25rem)]">{t.home.reviews}</h2><ul className="mt-8 grid gap-5 md:grid-cols-3">{home.reviews.map((r) => <li key={r.id} className="card p-6"><p className="flex text-caramel" role="img" aria-label={`${r.rating}/5`}>{Array.from({ length: r.rating }, (_, i) => <Star key={i} size={17} fill="currentColor" />)}</p><blockquote className="mt-3">{r.text}</blockquote><p className="mt-3 font-ui text-sm font-semibold">{r.author}</p></li>)}</ul></section>}
    {!!home?.news.length && <section className="wrap pt-24"><h2 className="text-[clamp(2rem,4vw,3.25rem)]">{t.home.news}</h2><ul className="mt-8 grid gap-6 md:grid-cols-3">{home.news.map((n) => <li key={n.id}><Link href={`${p}/${n.slug}`} className="group block">{n.image && <span className="relative mb-4 block aspect-[3/2] overflow-hidden rounded-2xl"><Image src={n.image} alt="" fill sizes="24rem" className="object-cover" /></span>}<h3 className="text-xl group-hover:underline">{tr(n.title, l)}</h3><p className="mt-1 text-mute">{tr(n.excerpt, l)}</p></Link></li>)}</ul></section>}
  </>);
}
