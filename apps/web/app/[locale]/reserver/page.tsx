import type { Metadata } from 'next'; import { Booking } from '@/components/booking'; import { dict } from '@/lib/i18n'; import { seo } from '@/lib/seo';
export const generateMetadata = async ({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> => { const { locale } = await params, t = dict(locale); return seo(locale, '/reserver', t.book.title, t.book.intro); };
export default function Page() { return <Booking />; }
