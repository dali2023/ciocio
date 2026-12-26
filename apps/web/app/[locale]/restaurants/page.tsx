import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ShopLocator } from '@/components/shop-actions';
import { openText, tr } from '@/lib/i18n';
import { getRestaurants, getDict, pageSeo } from '@/lib/server';
import { ExtraBlocks } from '@/components/blocks';
type P = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: P): Promise<Metadata> => { const { locale } = await params, t = await getDict(locale); return pageSeo(locale, 'restaurants', t.shop.title, t.shop.intro); };
export default async function Page({ params }: P) {
  const { locale: l } = await params, t = await getDict(l), rs = await getRestaurants();
  return <><div className="wrap py-12"><h1 className="text-[clamp(2.4rem,5vw,4rem)]">{t.shop.title}</h1><p className="mt-3 text-lg text-mute">{t.shop.intro}</p>
    <ShopLocator />
    <ul className="mt-16 grid gap-x-7 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">{rs.map((r) => { const s = [r.services.pickup && t.shop.pickup, r.services.delivery && t.shop.delivery, r.services.reservation && t.shop.reservation].filter(Boolean); return <li key={r.id} className="group relative"><div className="relative aspect-[3/2] overflow-hidden rounded-2xl bg-brand">{r.image ? <Image src={r.image} alt="" fill sizes="(max-width:640px) 92vw, 25rem" className="object-cover transition-transform duration-500 group-hover:scale-[1.03]" /> : <span className="grid h-full place-items-center text-sun"><span className="wordmark w-40" /></span>}</div>
      <div className="mt-4 flex items-baseline justify-between gap-3"><h2 className="text-2xl"><Link href={`/${l}/restaurants/${r.slug}`} className="after:absolute after:inset-0">{tr(r.name, l)}</Link></h2><span className={`font-ui text-sm font-semibold ${r.isOpen ? 'text-ok' : 'text-mute'}`}>{openText(r, t)}</span></div><p className="mt-1 text-mute"><bdi dir="ltr">{r.address}, {r.city}</bdi></p><p className="mt-1 text-cocoa">{s.join(', ') || t.shop.none}</p></li>; })}</ul></div><ExtraBlocks page="restaurants" locale={l} /></>;
}
