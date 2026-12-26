import type { Metadata } from 'next';
import { getDict, pageSeo } from '@/lib/server';
import { ExtraBlocks } from '@/components/blocks'; import { Booking } from '@/components/booking'; 
export const generateMetadata = async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> => { const { locale } = await params, t = await getDict(locale); return pageSeo(locale, 'reserver', t.book.title, t.book.intro); };
export default async function Page({ params }: { params: Promise<{ locale: string }> }) { const { locale } = await params; return <><Booking /><ExtraBlocks page="reserver" locale={locale} /></>; }
