import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Catalog } from '@/components/catalog';
import type { BannerT } from '@/components/hero';
import { PromoCode } from '@/components/promo';
import { get, getCategories, getDict, pageSeo } from '@/lib/server';
import { ExtraBlocks } from '@/components/blocks';
import type { Product } from '@/lib/types';
type P = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: P): Promise<Metadata> => { const { locale } = await params; return pageSeo(locale, 'carte', (await getDict(locale)).menu.title, (await getDict(locale)).foot.tagline); };
export default async function Page({ params }: P) { const { locale } = await params;
  const [c, p, home] = await Promise.all([getCategories(), get<Product[]>('/products'), get<{ banners: BannerT[] }>('/content/home')]), promo = home?.banners.find((b) => b.promo)?.promo; return <>{promo && <div className="wrap pt-6"><PromoCode bar promo={promo} /></div>}<Suspense><Catalog categories={c} products={p ?? []} /></Suspense><ExtraBlocks page="carte" locale={locale} /></>; }
