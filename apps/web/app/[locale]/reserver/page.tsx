import type { Metadata } from 'next';
import { getDict } from '@/lib/server'; import { Booking } from '@/components/booking';  import { seo } from '@/lib/seo';
export const generateMetadata = async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> => { const { locale } = await params, t = await getDict(locale); return seo(locale, '/reserver', t.book.title, t.book.intro); };
export default function Page() { return <Booking />; }
