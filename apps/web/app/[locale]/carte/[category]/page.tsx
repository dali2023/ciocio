import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { Catalog } from '@/components/catalog';
import { tr } from '@/lib/i18n';
import { seo } from '@/lib/seo';
import { get, getCategories } from '@/lib/server';
import type { Product } from '@/lib/types';
type P = { params: Promise<{ locale: string; category: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { locale, category } = await params, c = (await getCategories()).find((x) => x.slug === category); return c ? seo(locale, `/carte/${category}`, tr(c.name, locale), undefined, c.image) : {}; }
export default async function Page({ params }: P) { const { category } = await params, [c, p] = await Promise.all([getCategories(), get<Product[]>('/products')]), cur = c.find((x) => x.slug === category); if (!cur) notFound(); return <Suspense><Catalog categories={c} products={p ?? []} current={cur} /></Suspense>; }
