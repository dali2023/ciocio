import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Catalog } from '@/components/catalog';
import type { BannerT } from '@/components/hero';
import { PromoCode } from '@/components/promo';
import { seo } from '@/lib/seo';
import { get, getCategories, getDict } from '@/lib/server';
import type { Product } from '@/lib/types';
type P = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: P): Promise<Metadata> => { const { locale } = await params; return seo(locale, '/carte', (await getDict(locale)).menu.title, (await getDict(locale)).foot.tagline); };
export default async function Page() { const [c, p, home] = await Promise.all([getCategories(), get<Product[]>('/products'), get<{ banners: BannerT[] }>('/content/home')]), promo = home?.banners.find((b) => b.promo)?.promo; return <>{promo && <div className="wrap pt-6"><PromoCode bar promo={promo} /></div>}<Suspense><Catalog categories={c} products={p ?? []} /></Suspense></>; }
