import type { Metadata } from 'next';
import { ContentCards } from '@/components/learn';
import { dict } from '@/lib/i18n';
import { seo } from '@/lib/seo';
import { getCourses } from '@/lib/server';
type P = { params: Promise<{ locale: string }> };
export const generateMetadata = async ({ params }: P): Promise<Metadata> => { const { locale } = await params, t = dict(locale).learn; return seo(locale, '/formations', t.coursesTitle, t.coursesIntro); };
export default async function Page({ params }: P) {
  const { locale } = await params, t = dict(locale).learn, items = await getCourses();
  return <div className="wrap py-12"><h1 className="text-[clamp(2.4rem,5vw,4rem)]">{t.coursesTitle}</h1><p className="mt-4 max-w-2xl text-lg">{t.coursesIntro}</p>{items.length ? <ContentCards items={items} locale={locale} /> : <p className="mt-10 text-lg text-mute">{t.noCourses}</p>}</div>;
}
