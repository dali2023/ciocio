import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import Markdown from 'react-markdown';
import { CourseForm } from '@/components/course-form';
import { Facts } from '@/components/learn';
import { Notice } from '@/components/ui';
import { dateTime, duration, price, tr } from '@/lib/i18n';
import { seo } from '@/lib/seo';
import { get, getDict } from '@/lib/server';
import type { ContentFull } from '@/lib/types';
type P = { params: Promise<{ locale: string; slug: string }> };
const load = async (slug: string) => { const x = await get<ContentFull>(`/content/pages/${encodeURIComponent(decodeURIComponent(slug))}`); return x?.type === 'COURSE' ? x : null; };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { locale, slug } = await params, x = await load(slug); return x ? seo(locale, `/formations/${slug}`, tr(x.title, locale), tr(x.excerpt, locale), x.image) : {}; }
export default async function Course({ params }: P) {
  const { locale: l, slug } = await params, x = await load(slug); if (!x) notFound();
  const t = (await getDict(l)).learn, d = x.details ?? {}, past = !!d.startsAt && new Date(d.startsAt) < new Date();
  return <article className="wrap py-10">
    <p className="text-mute"><Link className="hover:underline" href={`/${l}/formations`}>{t.allCourses}</Link></p>
    <h1 className="mt-5 text-[clamp(2.4rem,5vw,4rem)]">{tr(x.title, l)}</h1><p className="mt-4 text-xl text-mute">{tr(x.excerpt, l)}</p>{d.specialist && <p className="mt-4">{t.by} <strong><bdi>{d.specialist}</bdi></strong></p>}
    <div className="mt-9 grid items-start gap-10 lg:grid-cols-[1.5fr_1fr] lg:gap-14"><div>{x.image && <div className="relative mb-8 aspect-[3/2] overflow-hidden rounded-2xl"><Image src={x.image} alt="" fill preload sizes="(max-width:1024px) 92vw, 45rem" className="object-cover" /></div>}
      <Facts rows={[[t.date, d.startsAt ? dateTime(d.startsAt, l) : t.dateSoon], [t.duration, d.durationMinutes && duration(d.durationMinutes, l)], [t.place, d.place && <bdi>{d.place}</bdi>], [t.price, d.price != null ? price(d.price, l) : t.onRequest], [t.seats, d.seats], [t.level, d.level && t.levels[d.level]]]} />
      <div className="prose-cc mt-2 text-lg"><Markdown>{tr(x.body, l)}</Markdown></div></div>
      <div className="lg:sticky lg:top-24">{past || d.full ? <Notice>{past ? t.past : t.full}</Notice> : <CourseForm courseId={x.id} />}</div></div>
  </article>;
}
