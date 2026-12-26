import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Catalog } from '@/components/catalog';
import { dict } from '@/lib/i18n';
import { seo } from '@/lib/seo';
import { get, getCategories } from '@/lib/server';
import type { Product } from '@/lib/types';
type P = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: P): Promise<Metadata> => { const { locale } = await params; return seo(locale, '/carte', dict(locale).menu.title, dict(locale).foot.tagline); };
export default async function Page() { const [c, p] = await Promise.all([getCategories(), get<Product[]>('/products')]); return <Suspense><Catalog categories={c} products={p ?? []} /></Suspense>; }
